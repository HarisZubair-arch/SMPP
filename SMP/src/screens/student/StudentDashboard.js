import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  Image,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  RefreshControl,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { COLORS } from '../../theme';
import { useAuth } from '../../context/AuthContext';
import * as noticeApi from '../../api/noticeApi';
import * as noticeRequestApi from '../../api/noticeRequestApi';
import { getNoticeImageUrl } from '../../utils/noticeImages';

const ACTION_CARDS = [
  { id: '1', label: 'Notice Board', emoji: '📋', tab: 'Notices', bg: '#e8f5e9', color: '#1d7837' },
  { id: '2', label: 'Request Notice', emoji: '✉️', route: 'PostRequest', bg: '#e3f2fd', color: '#1565c0' },
  { id: '3', label: 'Surveys', emoji: '📊', route: 'StudentSurveys', bg: '#fff3e0', color: '#e65100' },
  { id: '4', label: 'My Profile', emoji: '👤', tab: 'Profile', bg: '#fce4ec', color: '#880e4f' },
];

const CATEGORY_COLORS = {
  Academic: { bg: '#e8f5e9', text: '#1d7837' },
  Update: { bg: '#fff3e0', text: '#e65100' },
  Event: { bg: '#e3f2fd', text: '#1565c0' },
  Facility: { bg: '#fce4ec', text: '#880e4f' },
};

const formatDate = (iso) => {
  if (!iso) return '';
  return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: '2-digit' });
};

const StudentDashboard = ({ navigation }) => {
  const insets = useSafeAreaInsets();
  const { session } = useAuth();

  const currentHour = new Date().getHours();
  const greeting =
    currentHour < 12 ? 'Good Morning' : currentHour < 17 ? 'Good Afternoon' : 'Good Evening';

  const [notices, setNotices] = useState([]);
  const [dashboardError, setDashboardError] = useState('');
  const [refreshing, setRefreshing] = useState(false);

  const userId = session?.user?.id;
  const userName = session?.user?.name;
  const student = session?.student || {};
  const isAlumni = student.status === 'alumni';

  const courseIdsKey = useMemo(() => {
    const list = Array.isArray(student?.courses) ? student.courses : [];
    return list
      .map((c) => c?.id)
      .filter(Boolean)
      .join(',');
  }, [student?.courses]);

  const loadDashboard = useCallback(async () => {
    setRefreshing(true);
    try {
      const [noticesRes] = await Promise.allSettled([
        noticeApi.getAllNotices({
          audience: isAlumni ? undefined : 'student',
          status: isAlumni ? 'alumni' : undefined,
          department: student?.program || student?.department,
          semester: isAlumni ? undefined : student?.semester,
          gender: isAlumni ? undefined : student?.gender,
          section: isAlumni ? undefined : student?.section,
          course_ids: isAlumni ? undefined : (courseIdsKey || undefined),
          employment_status: isAlumni ? student?.employment_status : undefined,
          technology_track: isAlumni ? student?.technology_track : undefined,
          limit: 5,
        }),
        userId ? noticeRequestApi.getAllRequests({ student_id: userId }) : Promise.resolve([]),
      ]);

      if (noticesRes.status === 'fulfilled' && Array.isArray(noticesRes.value)) {
        setNotices(noticesRes.value);
        setDashboardError('');
      } else if (noticesRes.status === 'rejected') {
        setNotices([]);
        setDashboardError(noticesRes.reason?.message || 'Could not load notices.');
      }
    } catch (err) {
      setDashboardError(err.message || 'Could not load dashboard.');
    } finally {
      setRefreshing(false);
    }
  }, [
    userId,
    student?.program,
    student?.department,
    student?.semester,
    student?.gender,
    student?.section,
    courseIdsKey,
    student?.employment_status,
    student?.technology_track,
    isAlumni,
  ]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const handleActionPress = (item) => {
    if (item.tab) navigation.getParent()?.navigate(item.tab);
    else if (item.route) navigation.navigate(item.route);
  };

  const initials = (userName || 'S')
    .split(' ')
    .map((w) => w[0]?.toUpperCase())
    .slice(0, 2)
    .join('');

  return (
    <View style={styles.container}>
      <View style={[styles.header, { paddingTop: insets.top + 12 }]}>
        <View style={styles.headerRow}>
          <View style={styles.flex}>
            <Text style={styles.greeting}>{greeting} 👋</Text>
            <Text style={styles.studentName} numberOfLines={1}>
              {userName || 'Student'}
            </Text>
            <Text style={styles.studentMeta} numberOfLines={1}>
              {student.arid_number || '—'} ·{' '}
              {isAlumni
                ? `${student.program || 'Program'} · Alumni`
                : `${student.program || 'Program'} · Sem ${student.semester || '—'}`}
            </Text>
          </View>

          <TouchableOpacity
            activeOpacity={0.8}
            style={styles.avatar}
            onPress={() => navigation.getParent()?.navigate('Profile')}
          >
            <Text style={styles.avatarText}>{initials}</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.statusStrip}>
          <View style={styles.statusPill}>
            <Text style={styles.statusPillText}>
              ● {isAlumni ? 'Alumni Account' : 'Active Student'}
            </Text>
          </View>
        </View>
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[styles.scrollContent, { paddingBottom: Math.max(insets.bottom, 20) + 80 }]}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={loadDashboard} />}
      >
        <Text style={styles.sectionLabel}>Quick Actions</Text>
        <View style={styles.menuGrid}>
          {ACTION_CARDS.map((item) => (
            <TouchableOpacity
              key={item.id}
              activeOpacity={0.8}
              style={styles.menuCard}
              onPress={() => handleActionPress(item)}
            >
              <View style={[styles.menuIconBox, { backgroundColor: item.bg }]}>
                <Text style={styles.menuEmoji}>{item.emoji}</Text>
              </View>
              <Text style={styles.menuLabel} numberOfLines={1}>
                {item.label}
              </Text>
              <Text style={[styles.menuArrow, { color: item.color }]}>›</Text>
            </TouchableOpacity>
          ))}
        </View>

        <View style={styles.sectionHeaderRow}>
          <Text style={styles.sectionLabel}>Latest Notices</Text>
          <TouchableOpacity
            activeOpacity={0.75}
            onPress={() => navigation.getParent()?.navigate('Notices')}
          >
            <Text style={styles.seeAllText}>View All →</Text>
          </TouchableOpacity>
        </View>

        {dashboardError ? (
          <Text style={styles.emptyText}>{dashboardError}</Text>
        ) : notices.length === 0 ? (
          <Text style={styles.emptyText}>No notices available for you right now.</Text>
        ) : (
          notices.map((item) => {
            const cat = CATEGORY_COLORS[item.category] || {
              bg: COLORS.lightGreen,
              text: COLORS.accentGreen,
            };
            return (
              <TouchableOpacity
                key={item.id}
                activeOpacity={0.8}
                style={styles.noticeRow}
                onPress={() =>
                  navigation.getParent()?.navigate('Notices', {
                    screen: 'StudentNoticeBoard',
                    params: { selectedNotice: item },
                  })
                }
              >
                {item.image_url ? (
                  <Image
                    source={{ uri: getNoticeImageUrl(item.image_url) }}
                    style={styles.noticeThumb}
                  />
                ) : (
                  <View style={styles.noticeIconBox}>
                    <Text style={styles.noticeEmoji}>📢</Text>
                  </View>
                )}

                <View style={styles.noticeContent}>
                  <View style={styles.noticeTopMeta}>
                    <View style={[styles.catBadge, { backgroundColor: cat.bg }]}>
                      <Text style={[styles.catBadgeText, { color: cat.text }]}>
                        {item.category}
                      </Text>
                    </View>
                    <Text style={styles.noticeDate}>{formatDate(item.created_at)}</Text>
                  </View>

                  <Text style={styles.noticeTitle} numberOfLines={1}>
                    {item.title}
                  </Text>

                  {item.notice_date ? (
                    <Text style={styles.noticeEventDate}>
                      📅 {formatDate(item.notice_date)}
                    </Text>
                  ) : null}
                </View>
              </TouchableOpacity>
            );
          })
        )}
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  flex: { flex: 1 },
  header: { backgroundColor: COLORS.primaryGreen, borderBottomLeftRadius: 24, borderBottomRightRadius: 24, paddingHorizontal: 18, paddingBottom: 20 },
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12, marginBottom: 14 },
  greeting: { fontSize: 13, color: 'rgba(255,255,255,0.78)', marginBottom: 2 },
  studentName: { fontSize: 21, fontWeight: '800', color: COLORS.white },
  studentMeta: { fontSize: 12, color: 'rgba(255,255,255,0.72)', marginTop: 2 },
  avatar: { width: 48, height: 48, borderRadius: 24, backgroundColor: 'rgba(255,255,255,0.2)', borderWidth: 2, borderColor: 'rgba(255,255,255,0.5)', alignItems: 'center', justifyContent: 'center' },
  avatarText: { fontSize: 15, fontWeight: '800', color: COLORS.white },
  statusStrip: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  statusPill: { backgroundColor: 'rgba(255,255,255,0.16)', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 20 },
  statusPillText: { fontSize: 12, fontWeight: '600', color: COLORS.white },
  scroll: { flex: 1 },
  scrollContent: { paddingHorizontal: 16, paddingTop: 20 },
  sectionHeaderRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12, marginTop: 4 },
  sectionLabel: { fontSize: 15, fontWeight: '800', color: COLORS.textPrimary, marginBottom: 12 },
  seeAllText: { fontSize: 13, fontWeight: '700', color: COLORS.accentGreen, marginBottom: 12 },
  menuGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginBottom: 18 },
  menuCard: { width: '48%', backgroundColor: COLORS.white, borderRadius: 16, paddingVertical: 16, paddingHorizontal: 14, alignItems: 'center', elevation: 2 },
  menuIconBox: { width: 50, height: 50, borderRadius: 14, alignItems: 'center', justifyContent: 'center', marginBottom: 9 },
  menuEmoji: { fontSize: 24 },
  menuLabel: { fontSize: 13, fontWeight: '700', color: COLORS.textPrimary, marginBottom: 2 },
  menuArrow: { fontSize: 18, fontWeight: '800', lineHeight: 20 },
  noticeRow: { flexDirection: 'row', alignItems: 'center', backgroundColor: COLORS.white, borderRadius: 14, padding: 13, marginBottom: 10, elevation: 1, gap: 12 },
  noticeThumb: { width: 46, height: 46, borderRadius: 10, backgroundColor: COLORS.cardFill },
  noticeIconBox: { width: 44, height: 44, borderRadius: 12, backgroundColor: COLORS.lightGreen, alignItems: 'center', justifyContent: 'center' },
  noticeEmoji: { fontSize: 18 },
  noticeContent: { flex: 1 },
  noticeTopMeta: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4, gap: 8 },
  catBadge: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 12 },
  catBadgeText: { fontSize: 10, fontWeight: '700', textTransform: 'uppercase' },
  noticeDate: { fontSize: 11, color: COLORS.placeholder, fontWeight: '600' },
  noticeTitle: { fontSize: 14, fontWeight: '700', color: COLORS.textPrimary },
  noticeEventDate: { fontSize: 11, color: COLORS.textSubtitle, marginTop: 2 },
  emptyText: { fontSize: 13, color: COLORS.textSubtitle, textAlign: 'center', paddingVertical: 16 },
});

export default StudentDashboard;