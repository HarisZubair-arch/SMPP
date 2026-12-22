import React, { useState, useEffect, useCallback } from 'react';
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
import * as studentApi from '../../api/studentApi';
import * as noticeApi from '../../api/noticeApi';
import * as noticeRequestApi from '../../api/noticeRequestApi';
import { getNoticeImageUrl } from '../../utils/noticeImages';

// Admin quick action menu cards ki configuration
const MENU_ITEMS = [
  { id: '1', label: 'Manage Notices', emoji: '📋', tab: 'Notices', bg: '#e8f5e9', color: '#1d7837' },
  { id: '2', label: 'Post Notice', emoji: '📝', route: 'AdminPostNotice', bg: '#e3f2fd', color: '#1565c0' },
  { id: '3', label: 'Manage Surveys', emoji: '🗂️', route: 'AdminSurveys', bg: '#fff3e0', color: '#e65100' },
  { id: '4', label: 'Create Survey', emoji: '📊', route: 'AdminCreateSurvey', bg: '#f3e5f5', color: '#7b1fa2' },
];

// ISO date string ko short readable format (e.g. Dec 07) mein convert karne ka helper
const formatDate = (iso) => {
  if (!iso) return '';
  return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: '2-digit' });
};

// AdminDashboard: Admin ko stats, quick actions, pending requests banner aur recent notices dikhane wali screen
const AdminDashboard = ({ navigation }) => {
  const insets = useSafeAreaInsets();
  const { session } = useAuth();

  const currentHour = new Date().getHours();
  const greeting =
    currentHour < 12 ? 'Good Morning' : currentHour < 17 ? 'Good Afternoon' : 'Good Evening';

  const [stats, setStats] = useState({ students: 0, pending: 0, notices: 0 });
  const [recentNotices, setRecentNotices] = useState([]);
  const [dashboardError, setDashboardError] = useState('');
  const [refreshing, setRefreshing] = useState(false);

  const userId = session?.user?.id;
  const adminCode = session?.admin?.admin_code;
  const userName = session?.user?.name;

  const load = useCallback(async () => {
    setRefreshing(true);
    try {
      const results = await Promise.allSettled([
        studentApi.getAllStudents(),
        noticeRequestApi.getAllRequests('pending'),
        noticeApi.getAllNotices({ limit: 5, user_id: userId }),
      ]);
      const [studentsResult, pendingResult, noticesResult] = results;

      const students =
        studentsResult.status === 'fulfilled' && Array.isArray(studentsResult.value)
          ? studentsResult.value
          : [];
      const pending =
        pendingResult.status === 'fulfilled' && Array.isArray(pendingResult.value)
          ? pendingResult.value
          : [];
      const notices =
        noticesResult.status === 'fulfilled' && Array.isArray(noticesResult.value)
          ? noticesResult.value
          : [];

      setStats({
        students: students.length,
        pending: pending.length,
        notices: notices.length,
      });
      setRecentNotices(notices);
      setDashboardError(
        noticesResult.status === 'rejected'
          ? noticesResult.reason?.message || 'Could not load recent notices.'
          : ''
      );
    } catch (err) {
      setDashboardError(err.message || 'Could not load dashboard data.');
    } finally {
      setRefreshing(false);
    }
  }, [userId]);

  useEffect(() => {
    load();
    const unsubscribe = navigation.addListener('focus', load);
    return unsubscribe;
  }, [navigation, load]);

  const openMenuItem = (item) => {
    if (item.tab) navigation.getParent()?.navigate(item.tab);
    else if (item.route) navigation.navigate(item.route);
  };

  const STAT_CARDS = [
    { id: '1', label: 'Total Students', value: String(stats.students), emoji: '🎓', bg: '#e8f5e9', text: '#1d7837' },
    { id: '2', label: 'Pending', value: String(stats.pending), emoji: '⏳', bg: '#fff3e0', text: '#e65100' },
    { id: '3', label: 'Active Notices', value: String(stats.notices), emoji: '📋', bg: '#e3f2fd', text: '#1565c0' },
  ];

  const adminInitials = (userName || 'A')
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
            <Text style={styles.adminName} numberOfLines={1}>
              {userName || 'Admin'}
            </Text>
            <Text style={styles.adminRole}>Admin Code: {adminCode || '—'}</Text>
          </View>

          <TouchableOpacity
            activeOpacity={0.8}
            style={styles.avatar}
            onPress={() => navigation.getParent()?.navigate('Profile')}
          >
            <Text style={styles.avatarText}>{adminInitials}</Text>
          </TouchableOpacity>
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.statsRow}
        >
          {STAT_CARDS.map((card) => (
            <View key={card.id} style={[styles.statCard, { backgroundColor: card.bg }]}>
              <Text style={styles.statEmoji}>{card.emoji}</Text>
              <Text style={[styles.statValue, { color: card.text }]}>{card.value}</Text>
              <Text style={[styles.statLabel, { color: card.text }]} numberOfLines={1}>
                {card.label}
              </Text>
            </View>
          ))}
        </ScrollView>
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[styles.scrollContent, { paddingBottom: Math.max(insets.bottom, 20) + 80 }]}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={load} />}
      >
        <Text style={styles.sectionLabel}>Admin Controls</Text>
        <View style={styles.menuGrid}>
          {MENU_ITEMS.map((item) => (
            <TouchableOpacity
              key={item.id}
              activeOpacity={0.8}
              style={styles.menuCard}
              onPress={() => openMenuItem(item)}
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

        <TouchableOpacity
          activeOpacity={0.8}
          style={styles.pendingBanner}
          onPress={() => navigation.getParent()?.navigate('Approvals')}
        >
          <View style={styles.pendingLeft}>
            <Text style={styles.pendingEmoji}>⏳</Text>
            <View>
              <Text style={styles.pendingTitle}>{stats.pending} Pending Requests</Text>
              <Text style={styles.pendingSub}>Tap to review and take action</Text>
            </View>
          </View>
          <Text style={styles.pendingArrow}>→</Text>
        </TouchableOpacity>

        <Text style={styles.sectionLabel}>Recent Notices</Text>
        {dashboardError ? (
          <Text style={styles.emptyText}>{dashboardError}</Text>
        ) : recentNotices.length === 0 ? (
          <Text style={styles.emptyText}>No notices yet.</Text>
        ) : (
          recentNotices.map((item) => (
            <TouchableOpacity
              key={item.id}
              activeOpacity={0.8}
              style={styles.activityRow}
              onPress={() =>
                navigation.getParent()?.navigate('Notices', {
                  screen: 'AdminNoticeBoard',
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
                <View style={styles.activityIconBox}>
                  <Text style={styles.activityEmoji}>📢</Text>
                </View>
              )}

              <View style={styles.activityContent}>
                <Text style={styles.activityAction} numberOfLines={1}>
                  {item.title}
                </Text>
                <View style={styles.metaRow}>
                  <Text style={styles.activityDetail}>{item.category}</Text>
                  {item.include_alumni ? (
                    <Text style={styles.alumniTag}>· Alumni Targeted</Text>
                  ) : null}
                </View>
                {item.notice_date ? (
                  <Text style={styles.activityDetail}>📅 {formatDate(item.notice_date)}</Text>
                ) : null}
              </View>

              <Text style={styles.activityTime}>{formatDate(item.created_at)}</Text>
            </TouchableOpacity>
          ))
        )}
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  flex: { flex: 1 },
  header: {
    backgroundColor: COLORS.primaryGreen,
    borderBottomLeftRadius: 24,
    borderBottomRightRadius: 24,
    paddingHorizontal: 18,
    paddingBottom: 20,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 12,
    marginBottom: 18,
  },
  greeting: { fontSize: 13, color: 'rgba(255,255,255,0.78)', marginBottom: 2 },
  adminName: { fontSize: 21, fontWeight: '800', color: COLORS.white },
  adminRole: { fontSize: 12, color: 'rgba(255,255,255,0.68)', marginTop: 2 },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: 'rgba(255,255,255,0.2)',
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.5)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { fontSize: 15, fontWeight: '800', color: COLORS.white },
  statsRow: { paddingRight: 4, gap: 10, paddingBottom: 2 },
  statCard: {
    borderRadius: 16,
    paddingVertical: 14,
    paddingHorizontal: 16,
    minWidth: 108,
    alignItems: 'center',
  },
  statEmoji: { fontSize: 22, marginBottom: 6 },
  statValue: { fontSize: 22, fontWeight: '900', marginBottom: 2 },
  statLabel: {
    fontSize: 10,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
    textAlign: 'center',
  },
  scroll: { flex: 1 },
  scrollContent: { paddingHorizontal: 16, paddingTop: 20 },
  sectionLabel: {
    fontSize: 15,
    fontWeight: '800',
    color: COLORS.textPrimary,
    marginBottom: 12,
    marginTop: 2,
  },
  menuGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginBottom: 18 },
  menuCard: {
    width: '48%',
    backgroundColor: COLORS.white,
    borderRadius: 16,
    paddingVertical: 16,
    paddingHorizontal: 14,
    alignItems: 'center',
    elevation: 2,
  },
  menuIconBox: {
    width: 50,
    height: 50,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 9,
  },
  menuEmoji: { fontSize: 24 },
  menuLabel: { fontSize: 13, fontWeight: '700', color: COLORS.textPrimary, marginBottom: 2 },
  menuArrow: { fontSize: 18, fontWeight: '800', lineHeight: 20 },
  pendingBanner: {
    backgroundColor: '#fff8e1',
    borderRadius: 16,
    padding: 15,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 20,
    borderLeftWidth: 4,
    borderLeftColor: '#e65100',
  },
  pendingLeft: { flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1 },
  pendingEmoji: { fontSize: 24 },
  pendingTitle: { fontSize: 14, fontWeight: '800', color: '#e65100' },
  pendingSub: { fontSize: 12, color: '#bf360c', marginTop: 2 },
  pendingArrow: { fontSize: 19, color: '#e65100', fontWeight: '800' },
  activityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.white,
    borderRadius: 14,
    padding: 13,
    marginBottom: 10,
    elevation: 1,
    gap: 12,
  },
  noticeThumb: { width: 44, height: 44, borderRadius: 10, backgroundColor: COLORS.cardFill },
  activityIconBox: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: COLORS.lightGreen,
    alignItems: 'center',
    justifyContent: 'center',
  },
  activityEmoji: { fontSize: 18 },
  activityContent: { flex: 1 },
  activityAction: { fontSize: 13, fontWeight: '700', color: COLORS.textPrimary },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2, flexWrap: 'wrap' },
  activityDetail: { fontSize: 12, color: COLORS.textSubtitle },
  alumniTag: { fontSize: 11, fontWeight: '700', color: COLORS.accentGreen },
  activityTime: { fontSize: 11, color: COLORS.placeholder, fontWeight: '600' },
  emptyText: { fontSize: 13, color: COLORS.textSubtitle, textAlign: 'center', paddingVertical: 16 },
});

export default AdminDashboard;