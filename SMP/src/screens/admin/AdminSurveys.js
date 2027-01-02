// src/screens/admin/AdminSurveys.js
// THIS SCREEN: Shows ALL active surveys and their vote results (used by BOTH Admin and Teacher)
// DATA IN:  session.user.role from AuthContext ('admin' or 'teacher')
//           surveyApi.getSurveys({ role }) -> GET /surveys?role=... -> SQL SURVEYS + SURVEY_OPTIONS
//           surveyApi.getSurveyResults(id) -> GET /surveys/:id/results -> SQL SURVEY_VOTES counts
// GOES TO:  TeacherCreateSurvey (if teacher) or AdminCreateSurvey (if admin) on "+ Create"
import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  FlatList,
  ActivityIndicator,
  RefreshControl,
  Alert,
  Image,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { COLORS } from '../../theme';
import { useAuth } from '../../context/AuthContext';
import * as surveyApi from '../../api/surveyApi';

// Survey close hua ya nahi (server ka is_closed ya closes_at check)
function isSurveyClosed(survey) {
  if (survey?.is_closed || survey?.status === 'closed') return true;
  if (!survey?.closes_at) return false;
  return new Date() >= new Date(survey.closes_at);
}

// Deadline ko simple text mein dikhata hai
function formatDeadline(closesAt) {
  if (!closesAt) return 'No deadline';
  const d = new Date(closesAt);
  if (Number.isNaN(d.getTime())) return 'No deadline';
  return `Closes: ${d.toLocaleString()}`;
}

function parseJsonList(val) {
  if (!val) return [];
  if (Array.isArray(val)) return val;
  try {
    const parsed = JSON.parse(val);
    return Array.isArray(parsed) ? parsed : [String(val)];
  } catch {
    return String(val).trim() ? [String(val).trim()] : [];
  }
}

// Formats a CGPA range consistently with AdminNoticeBoard.js (0 / 0.00 safe)
function formatCgpaRange(minRaw, maxRaw) {
  const hasMin = minRaw !== null && minRaw !== undefined && String(minRaw).trim() !== '';
  const hasMax = maxRaw !== null && maxRaw !== undefined && String(maxRaw).trim() !== '';
  if (!hasMin && !hasMax) return '';

  const minVal = hasMin ? Number(minRaw) : null;
  const maxVal = hasMax ? Number(maxRaw) : null;
  const minStr = Number.isFinite(minVal) ? minVal.toFixed(2) : String(minRaw);
  const maxStr = Number.isFinite(maxVal) ? maxVal.toFixed(2) : String(maxRaw);

  if (hasMin && hasMax) return `CGPA ${minStr}–${maxStr}`;
  if (hasMin) return `CGPA ≥ ${minStr}`;
  return `CGPA ≤ ${maxStr}`;
}

const AdminSurveys = ({ navigation }) => {
  const insets = useSafeAreaInsets();
  const { session } = useAuth();

  // FROM AuthContext: tells backend and navigation whether an admin or teacher is viewing
  const viewerRole = session?.user?.role || 'admin';
  const createScreen =
    viewerRole === 'teacher' ? 'TeacherCreateSurvey' : 'AdminCreateSurvey';

  const [surveys, setSurveys] = useState([]);
  const [resultsBySurvey, setResultsBySurvey] = useState({});
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  // Ek survey ke results load karke state mein rakhta hai (GET /surveys/:id/results)
  const loadSurveyResults = useCallback(async (surveyId) => {
    if (typeof surveyApi.getSurveyResults !== 'function') {
      Alert.alert('Info', 'Add getSurveyResults in surveyApi.js to view counts.');
      return;
    }

    try {
      const data = await surveyApi.getSurveyResults(surveyId);
      setResultsBySurvey((prev) => ({ ...prev, [surveyId]: data }));
    } catch (err) {
      Alert.alert('Results', err.message || 'Could not load results.');
    }
  }, []);

  // Backend se saare active surveys la kar state mein rakhta hai (GET /surveys?role=admin|teacher)
  const loadSurveys = useCallback(async () => {
    setError('');
    try {
      const data = await surveyApi.getSurveys({ role: viewerRole });
      const list = Array.isArray(data) ? data : [];
      setSurveys(list);
    } catch (err) {
      setError(err.message || 'Could not load surveys.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [viewerRole]);

  // Runs when the screen opens AND every time you come back from creating a survey
  useEffect(() => {
    const unsubscribe = navigation.addListener('focus', loadSurveys);
    return unsubscribe;
  }, [navigation, loadSurveys]);

  const handleRefresh = () => {
    setRefreshing(true);
    loadSurveys();
  };

  // Targeting summary (matches AdminNoticeBoard audienceOf CGPA formatting)
  const getTargetText = (item) => {
    if (item.target_audience) {
      let groups = [];
      try {
        groups = Array.isArray(item.target_audience)
          ? item.target_audience
          : JSON.parse(item.target_audience);
      } catch {
        groups = [];
      }

      if (Array.isArray(groups) && groups.length > 0) {
        return groups
          .map((g, i) => {
            const parts = [];
            const depts = parseJsonList(g.departments);
            parts.push(depts.length > 0 ? depts.join(', ') : 'All Depts');

            const sems = parseJsonList(g.semesters);
            if (sems.length > 0) parts.push('Sem ' + sems.join(', '));

            const secs = parseJsonList(g.sections);
            if (secs.length > 0) parts.push('Sec ' + secs.join(', '));

            if (g.gender && g.gender !== 'All') parts.push(g.gender);

            const cgpaLabel = formatCgpaRange(g.min_cgpa, g.max_cgpa);
            if (cgpaLabel) parts.push(cgpaLabel);

            const statuses = parseJsonList(g.status);
            if (statuses.length > 0) {
              parts.push(statuses.map((s) => (s === 'alumni' ? 'Alumni' : 'Current')).join('/'));
            }

            const emp = parseJsonList(g.employment_status);
            if (emp.length > 0) parts.push(emp.join(', '));

            const techs = parseJsonList(g.technologies);
            if (techs.length > 0) parts.push('Tech: ' + techs.join(', '));

            return `Group ${i + 1}: ${parts.join(' · ')}`;
          })
          .join(' | ');
      }
    }

    const mode = item.department_mode || 'all';
    const parts = [`Dept: ${mode}`];
    if (item.semester_from || item.semester_to) {
      parts.push(`Sem: ${item.semester_from || '1st'}-${item.semester_to || '8th'}`);
    }
    if (item.gender && item.gender !== 'All') parts.push(item.gender);
    if (item.section) parts.push(`Sec: ${item.section}`);

    const legacyCgpa = formatCgpaRange(item.min_cgpa, item.max_cgpa);
    if (legacyCgpa) parts.push(legacyCgpa);

    if (item.include_alumni) parts.push('Alumni');
    return parts.join(' • ');
  };

  // Survey results box (admin + teacher view)
  const renderResults = (survey) => {
    const cached = resultsBySurvey[survey.id];
    const options = cached?.options || survey.options || [];
    const totalVotes =
      cached?.total_votes ??
      options.reduce((sum, o) => sum + Number(o.votes || 0), 0);

    return (
      <View style={styles.resultsBox}>
        <View style={styles.resultsHeader}>
          <Text style={styles.resultsTitle}>Results</Text>
          <Text style={styles.totalVotesText}>{totalVotes} votes</Text>
        </View>

        {options.map((opt, idx) => {
          const id = opt.option_id || opt.id || idx;
          const votes = Number(opt.votes || 0);
          const pct =
            typeof opt.percentage === 'number'
              ? opt.percentage
              : totalVotes > 0
              ? Math.round((votes / totalVotes) * 100)
              : 0;

          return (
            <View key={id} style={styles.resultRow}>
              <View style={styles.resultTop}>
                <Text style={styles.resultLabel}>{opt.option_text}</Text>
                <Text style={styles.resultPct}>{pct}% ({votes})</Text>
              </View>
              <View style={styles.barBg}>
                <View style={[styles.barFill, { width: `${pct}%` }]} />
              </View>
            </View>
          );
        })}
      </View>
    );
  };

  const renderSurvey = ({ item }) => {
    const closed = isSurveyClosed(item);
    const hasResults = Boolean(resultsBySurvey[item.id]);

    return (
      <View style={styles.card}>
        {item.image_url ? (
          <Image source={{ uri: item.image_url }} style={styles.bannerImage} resizeMode="cover" />
        ) : null}

        <View style={styles.metaRow}>
          <View style={[styles.badge, closed ? styles.badgeClosed : styles.badgeOpen]}>
            <Text style={[styles.badgeText, closed ? styles.badgeTextClosed : styles.badgeTextOpen]}>
              {closed ? 'Closed' : 'Open'}
            </Text>
          </View>
          <Text style={styles.deadlineText}>{formatDeadline(item.closes_at)}</Text>
        </View>

        <Text style={styles.surveyTitle}>{item.title}</Text>

        {item.description ? (
          <Text style={styles.surveyDesc}>{item.description}</Text>
        ) : null}

        <Text style={styles.targetText}>{getTargetText(item)}</Text>

        <View style={styles.actionRow}>
          <TouchableOpacity
            activeOpacity={0.75}
            style={styles.resultsBtn}
            onPress={() => loadSurveyResults(item.id)}
          >
            <Text style={styles.resultsBtnText}>
              {hasResults ? 'Refresh Results' : 'View Results'}
            </Text>
          </TouchableOpacity>
        </View>

        {hasResults || closed ? renderResults(item) : null}
      </View>
    );
  };

  return (
    <View style={styles.container}>
      <View style={[styles.header, { paddingTop: insets.top + 12 }]}>
        <View style={styles.headerRow}>
          <TouchableOpacity
            activeOpacity={0.75}
            style={styles.backBtn}
            onPress={() => navigation.goBack()}
          >
            <Text style={styles.backArrow}>←</Text>
          </TouchableOpacity>

          <Text style={styles.headerTitle}>Manage Surveys</Text>

          {/* GOES TO TeacherCreateSurvey (teacher) or AdminCreateSurvey (admin) */}
          <TouchableOpacity
            activeOpacity={0.75}
            style={styles.addBtn}
            onPress={() => navigation.navigate(createScreen)}
          >
            <Text style={styles.addBtnText}>+ Create</Text>
          </TouchableOpacity>
        </View>
      </View>

      {loading ? (
        <ActivityIndicator style={styles.loader} size="large" color={COLORS.primaryGreen} />
      ) : (
        <FlatList
          data={surveys}
          keyExtractor={(item) => String(item.id)}
          renderItem={renderSurvey}
          contentContainerStyle={[styles.listContent, { paddingBottom: Math.max(insets.bottom, 20) + 32 }]}
          showsVerticalScrollIndicator={false}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={handleRefresh} />}
          ListEmptyComponent={
            <Text style={styles.emptyText}>
              {error || (session?.user?.id ? 'No surveys created yet.' : 'Please log in again.')}
            </Text>
          }
        />
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  header: { backgroundColor: COLORS.primaryGreen, paddingHorizontal: 18, paddingBottom: 16 },
  headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  backBtn: { width: 34, height: 34, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  backArrow: { fontSize: 22, color: COLORS.white, fontWeight: '600' },
  headerTitle: { fontSize: 18, fontWeight: '800', color: COLORS.white },
  addBtn: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 10, backgroundColor: COLORS.lightGreen },
  addBtnText: { fontSize: 12, fontWeight: '700', color: COLORS.primaryGreen },
  loader: { marginTop: 40 },
  listContent: { paddingHorizontal: 16, paddingTop: 16 },
  card: { backgroundColor: COLORS.white, borderRadius: 18, padding: 16, marginBottom: 14, elevation: 2 },
  bannerImage: { width: '100%', height: 150, borderRadius: 12, marginBottom: 12, backgroundColor: COLORS.cardFill },
  metaRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 },
  badge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 10 },
  badgeOpen: { backgroundColor: COLORS.lightGreen },
  badgeClosed: { backgroundColor: COLORS.cardFill },
  badgeText: { fontSize: 11, fontWeight: '700' },
  badgeTextOpen: { color: COLORS.successGreen },
  badgeTextClosed: { color: COLORS.textSubtitle },
  deadlineText: { fontSize: 11, color: COLORS.textSubtitle, fontWeight: '600' },
  surveyTitle: { fontSize: 16, fontWeight: '800', color: COLORS.textPrimary, marginBottom: 4 },
  surveyDesc: { fontSize: 13, color: COLORS.textSubtitle, marginBottom: 8, lineHeight: 18 },
  targetText: { fontSize: 12, color: COLORS.textSubtitle, marginBottom: 10, lineHeight: 17 },
  actionRow: { flexDirection: 'row', marginBottom: 8 },
  resultsBtn: { backgroundColor: COLORS.lightGreen, borderRadius: 10, paddingHorizontal: 14, paddingVertical: 9 },
  resultsBtnText: { fontSize: 13, fontWeight: '700', color: COLORS.primaryGreen },
  resultsBox: { backgroundColor: COLORS.cardFill, borderRadius: 14, padding: 12, marginTop: 4 },
  resultsHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
  resultsTitle: { fontSize: 13, fontWeight: '800', color: COLORS.textPrimary },
  totalVotesText: { fontSize: 12, fontWeight: '700', color: COLORS.textSubtitle },
  resultRow: { marginBottom: 10 },
  resultTop: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 },
  resultLabel: { fontSize: 13, color: COLORS.textPrimary, fontWeight: '600' },
  resultPct: { fontSize: 12, color: COLORS.textSubtitle, fontWeight: '700' },
  barBg: { height: 8, borderRadius: 6, backgroundColor: COLORS.white, overflow: 'hidden' },
  barFill: { height: '100%', borderRadius: 6, backgroundColor: COLORS.primaryGreen },
  emptyText: { textAlign: 'center', color: COLORS.textSubtitle, marginTop: 40 },
});

export default AdminSurveys;