import React, { useEffect, useCallback, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  RefreshControl,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { COLORS } from '../../theme';
import { useAuth } from '../../context/AuthContext';
import * as adminApi from '../../api/adminApi';

// User ke naam se pehle 2 initials nikalne ka helper (avatar ke liye)
const getInitials = (name = '') =>
  name.split(' ').filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase()).join('') || '?';

// Admin ke quick navigation actions ki list
const ADMIN_ACTIONS = [
  { icon: '📢', label: 'Post New Notice', route: 'AdminPostNotice' },
  { icon: '✅', label: 'Review Pending Requests', route: 'AdminApprovals' },
  { icon: '📋', label: 'Manage All Notices', route: 'AdminNoticeBoard' },
];

// AdminProfile: Admin ki account details, quick shortcuts aur logout action dikhane wali screen
const AdminProfile = ({ navigation }) => {
  // Safe area insets aur auth session methods le rahe hain
  const insets = useSafeAreaInsets();
  const { session, logout, updateSession } = useAuth();

  // Pull-to-refresh loading indicator state
  const [refreshing, setRefreshing] = useState(false);

  // Backend se latest admin profile fetch karke session update karta hai
  // Note: updateSession ko dependency mein nahi rakha warna infinite loop ban sakta hai
  const refresh = useCallback(async () => {
    if (!session?.user?.id) return;
    setRefreshing(true);
    try {
      const admin = await adminApi.getAdminProfile(session.user.id);
      updateSession({ admin });
    } catch (err) {
      // Network error ki soorat mein existing session data dikhate hain
    } finally {
      setRefreshing(false);
    }
  }, [session?.user?.id]);

  // Initial mount par admin profile load karta hai
  useEffect(() => {
    refresh();
  }, [refresh]);

  // Session se admin aur user objects nikal rahe hain
  const admin = session?.admin || {};
  const user = session?.user || {};

  // Account information card ki rows
  const ADMIN_INFO = [
    { icon: '🪪', label: 'ADMIN CODE', value: admin.admin_code || '—', bg: '#e8f5e9' },
    { icon: '📧', label: 'EMAIL', value: admin.email || user.email || '—', bg: '#fff3e0' },
  ];

  // Session clear karke Auth screen par reset navigate karta hai
  const handleLogout = async () => {
    await logout();
    navigation.getParent()?.reset({ index: 0, routes: [{ name: 'Auth' }] });
  };

  return (
    <View style={styles.container}>
      {/* Top Green Header: Back button, title, avatar, naam aur status badge */}
      <View style={[styles.header, { paddingTop: insets.top + 12 }]}>
        <View style={styles.headerRow}>
          {/* Pichli screen par wapas jane ka back button */}
          <TouchableOpacity
            activeOpacity={0.75}
            style={styles.backBtn}
            onPress={() => navigation.goBack()}
          >
            <Text style={styles.backArrow}>←</Text>
          </TouchableOpacity>

          {/* Header title */}
          <Text style={styles.headerTitle}>Admin Profile</Text>

          <View style={styles.headerSpacer} />
        </View>

        {/* Admin Avatar, Naam aur Active Status Pill */}
        <View style={styles.avatarSection}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{getInitials(admin.name || user.name)}</Text>
          </View>

          <Text style={styles.adminName}>{admin.name || user.name || 'Admin'}</Text>

          <View style={styles.badgeRow}>
            <View style={[styles.badge, styles.activeBadge]}>
              <Text style={[styles.badgeText, styles.activeBadgeText]}>● Active</Text>
            </View>
          </View>
        </View>
      </View>

      {/* Scrollable Profile Cards aur Logout Button */}
      <ScrollView
        contentContainerStyle={[styles.scrollContent, { paddingBottom: Math.max(insets.bottom, 20) + 24 }]}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} />}
      >
        {/* Card 1: Admin Account Information */}
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Account Information</Text>
          {ADMIN_INFO.map((row, i) => (
            <View key={row.label}>
              <View style={styles.infoRow}>
                {/* Field icon container */}
                <View style={[styles.iconBox, { backgroundColor: row.bg }]}>
                  <Text style={styles.iconEmoji}>{row.icon}</Text>
                </View>

                {/* Field label aur value */}
                <View style={styles.infoContent}>
                  <Text style={styles.infoLabel}>{row.label}</Text>
                  <Text style={styles.infoValue}>{row.value}</Text>
                </View>
              </View>

              {i < ADMIN_INFO.length - 1 && <View style={styles.divider} />}
            </View>
          ))}
        </View>

        {/* Card 2: Admin Quick Navigation Actions */}
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Admin Actions</Text>
          {ADMIN_ACTIONS.map((action, index) => (
            <TouchableOpacity
              key={action.label}
              activeOpacity={0.75}
              style={[
                styles.actionItem,
                index === ADMIN_ACTIONS.length - 1 && styles.lastActionItem,
              ]}
              onPress={() => navigation.navigate(action.route, {})}
            >
              <Text style={styles.actionEmoji}>{action.icon}</Text>
              <Text style={styles.actionLabel}>{action.label}</Text>
              <Text style={styles.actionArrow}>›</Text>
            </TouchableOpacity>
          ))}
        </View>

        {/* Outlined Log Out Button */}
        <TouchableOpacity
          activeOpacity={0.8}
          style={styles.logoutBtn}
          onPress={handleLogout}
        >
          <Text style={styles.logoutText}>Log Out</Text>
        </TouchableOpacity>
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  // Full screen background
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  // Top rounded green header block
  header: {
    backgroundColor: COLORS.primaryGreen,
    paddingHorizontal: 18,
    paddingBottom: 24,
    borderBottomLeftRadius: 24,
    borderBottomRightRadius: 24,
  },
  // Header top navigation row
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  // Back button touch area
  backBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // Back arrow icon
  backArrow: {
    fontSize: 22,
    color: COLORS.white,
    fontWeight: '600',
  },
  // Header screen title
  headerTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: COLORS.white,
  },
  // Right balance spacer
  headerSpacer: {
    width: 34,
  },
  // Avatar aur naam center wrapper
  avatarSection: {
    alignItems: 'center',
  },
  // Circular initials avatar
  avatar: {
    width: 82,
    height: 82,
    borderRadius: 41,
    backgroundColor: 'rgba(255,255,255,0.2)',
    borderWidth: 2.5,
    borderColor: 'rgba(255,255,255,0.55)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  // Avatar initials text
  avatarText: {
    fontSize: 28,
    fontWeight: '900',
    color: COLORS.white,
  },
  // Admin name heading
  adminName: {
    fontSize: 21,
    fontWeight: '800',
    color: COLORS.white,
    marginBottom: 8,
  },
  // Badge row alignment
  badgeRow: {
    flexDirection: 'row',
    gap: 8,
  },
  // Base status badge pill
  badge: {
    backgroundColor: 'rgba(255,255,255,0.18)',
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 20,
  },
  // Badge label text
  badgeText: {
    fontSize: 12,
    color: 'rgba(255,255,255,0.88)',
    fontWeight: '600',
  },
  // Active status pill tint
  activeBadge: {
    backgroundColor: 'rgba(40,167,69,0.32)',
  },
  // Active status pill text
  activeBadgeText: {
    color: '#9ef0a8',
  },
  // ScrollView horizontal aur top padding
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 18,
  },
  // Clean white section card
  card: {
    backgroundColor: COLORS.white,
    borderRadius: 18,
    padding: 18,
    marginBottom: 14,
    elevation: 2,
  },
  // Uppercase section heading
  sectionTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: COLORS.textPrimary,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
    marginBottom: 14,
  },
  // Account detail row layout
  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 3,
  },
  // Rounded icon container
  iconBox: {
    width: 42,
    height: 42,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 13,
  },
  // Icon emoji size
  iconEmoji: {
    fontSize: 19,
  },
  // Info label aur value column
  infoContent: {
    flex: 1,
  },
  // Small uppercase field label
  infoLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: COLORS.textSubtitle,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
    marginBottom: 2,
  },
  // Info value text
  infoValue: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.textPrimary,
  },
  // Divider line between info rows
  divider: {
    height: 1,
    backgroundColor: COLORS.cardFill,
    marginVertical: 10,
  },
  // Action row item
  actionItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.cardFill,
  },
  // Last action item without bottom border
  lastActionItem: {
    borderBottomWidth: 0,
    paddingBottom: 2,
  },
  // Action emoji icon size
  actionEmoji: {
    fontSize: 19,
  },
  // Action label text
  actionLabel: {
    flex: 1,
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.textPrimary,
  },
  // Right chevron arrow
  actionArrow: {
    fontSize: 20,
    color: COLORS.textSubtitle,
  },
  // Outlined Log Out button
  logoutBtn: {
    borderWidth: 1.5,
    borderColor: COLORS.errorRed,
    borderRadius: 50,
    paddingVertical: 13,
    alignItems: 'center',
    backgroundColor: COLORS.white,
    marginBottom: 10,
  },
  // Log Out button text
  logoutText: {
    color: COLORS.errorRed,
    fontSize: 15,
    fontWeight: '700',
  },
});

export default AdminProfile;