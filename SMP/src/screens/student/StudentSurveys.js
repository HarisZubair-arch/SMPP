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

const StudentSurveys = ({ navigation }) => {
  const insets = useSafeAreaInsets();
  const { session } = useAuth();
  const student = session?.student;
  const userId = session?.user?.id;

  const targetDepartment = student?.program || student?.department;
  const semester = student?.semester;
  const section = student?.section;
  const gender = student?.gender;
  const status = student?.status || 'current';
  const employmentStatus = student?.employment_status;
  const technologyTrack = student?.technology_track;

  const [surveys, setSurveys] = useState([]);
  const [votedIds, setVotedIds] = useState([]);
  const [resultsBySurvey, setResultsBySurvey] = useState({});
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  // Closed surveys ke results la kar cache mein rakhta hai
  const loadClosedResults = useCallback(async (list) => {
    if (typeof surveyApi.getSurveyResults !== 'function') return;

    const closedItems = list.filter((s) => isSurveyClosed(s));
    if (closedItems.length === 0) return;

    const entries = await Promise.all(
      closedItems.map(async (s) => {
        try {
          const res = await surveyApi.getSurveyResults(s.id);
          return [s.id, res];
        } catch {
          return [s.id, null];
        }
      })
    );

    setResultsBySurvey((prev) => {
      const next = { ...prev };
      for (const [id, data] of entries) {
        if (data) next[id] = data;
      }
      return next;
    });
  }, []);

  const loadSurveys = useCallback(async () => {
    setError('');
    try {
      const payload = {
        department: targetDepartment,
        semester,
        section,
        gender,
        status,
        employment_status: employmentStatus,
        technology_track: technologyTrack,
      };
      console.log('STUDENT OBJECT:', student);
      console.log('SURVEY FILTER SENT:', payload);

      const data = await surveyApi.getSurveys(payload);
      const list = Array.isArray(data) ? data : [];
      setSurveys(list);
      await loadClosedResults(list);
    } catch (err) {
      setError(err.message || 'Could not load surveys.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [
    student,
    targetDepartment,
    semester,
    section,
    gender,
    status,
    employmentStatus,
    technologyTrack,
    loadClosedResults,
  ]);

  useEffect(() => {
    loadSurveys();
  }, [loadSurveys]);

  const handleRefresh = () => {
    setRefreshing(true);
    loadSurveys();
  };

  const handleVote = async (survey, option) => {
    if (isSurveyClosed(survey)) {
      Alert.alert('Closed', 'This survey is closed. You can only view results.');
      return;
    }

    try {
      await surveyApi.voteSurvey(survey.id, { optionId: option.id, userId });
      setVotedIds((prev) => [...prev, survey.id]);
      Alert.alert('Thank you', 'Your vote has been saved.');
    } catch (err) {
      const msg = String(err.message || '');
      if (msg.toLowerCase().includes('already voted')) {
        setVotedIds((prev) => [...prev, survey.id]);
      }
      if (msg.toLowerCase().includes('closed')) {
        loadSurveys();
      }
      Alert.alert('Vote', msg || 'Could not save vote.');
    }
  };

  // Read-only results (deadline ke baad)
  const renderClosedResults = (survey) => {
    const cached = resultsBySurvey[survey.id];
    const options = cached?.options || survey.options || [];
    const totalVotes =
      cached?.total_votes ??
      options.reduce((sum, o) => sum + Number(o.votes || 0), 0);

    return (
      <View style={styles.resultsBox}>
        <View style={styles.resultsHeader}>
          <Text style={styles.resultsTitle}>Results (Read-only)</Text>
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
    const voted = votedIds.includes(item.id);
    const closed = isSurveyClosed(item);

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

        {closed ? (
          renderClosedResults(item)
        ) : (
          <>
            {(item.options || []).map((option) => (
              <TouchableOpacity
                key={option.id}
                activeOpacity={0.75}
                style={[styles.optionBtn, voted && styles.optionBtnDisabled]}
                onPress={() => handleVote(item, option)}
                disabled={voted}
              >
                <Text style={styles.optionText}>{option.option_text}</Text>
              </TouchableOpacity>
            ))}

            {voted && <Text style={styles.votedText}>✓ Voted</Text>}
          </>
        )}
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

          <Text style={styles.headerTitle}>Surveys</Text>

          <View style={styles.headerSpacer} />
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
            <Text style={styles.emptyText}>{error || 'No surveys for you right now.'}</Text>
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
  headerSpacer: { width: 34 },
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
  surveyDesc: { fontSize: 13, color: COLORS.textSubtitle, marginBottom: 12, lineHeight: 18 },
  optionBtn: { backgroundColor: COLORS.lightGreen, borderRadius: 12, paddingHorizontal: 16, paddingVertical: 13, marginBottom: 8, borderWidth: 1, borderColor: COLORS.cardFill },
  optionBtnDisabled: { opacity: 0.5 },
  optionText: { fontSize: 14, color: COLORS.textPrimary, fontWeight: '600' },
  votedText: { color: COLORS.successGreen, fontWeight: '700', marginTop: 4 },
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

export default StudentSurveys;