import React, { useState, useEffect, useCallback } from 'react';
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
import * as studentApi from '../../api/studentApi';

// User ke naam se pehle 2 initials nikalne ka helper (avatar ke liye)
const getInitials = (name = '') =>
  name.split(' ').filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase()).join('') || '?';

// Database se aane wale technology_track ko readable text mein badalne ka helper
const formatTechnologies = (raw) => {
  if (raw === null || raw === undefined || raw === '') return '';
  if (Array.isArray(raw)) return raw.filter(Boolean).join(', ');
  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed.filter(Boolean).join(', ');
    }
  } catch (e) {
    // Agar JSON string nahi hai to plain string hi return kar dete hain
  }
  return String(raw).trim();
};

const FIELD_META = {
  arid_number: { icon: '🎓', label: 'STUDENT ID', bg: '#e8f5e9', order: 1 },
  department: { icon: '🏫', label: 'DEPARTMENT', bg: '#e3f2fd', order: 2 },
  program: { icon: '📘', label: 'PROGRAM', bg: '#e8eaf6', order: 3 },
  section: { icon: '🏷️', label: 'SECTION', bg: '#f3e5f5', order: 4 },
  semester: { icon: '🗓️', label: 'SEMESTER', bg: '#e0f7fa', order: 5 },
  gender: { icon: '👤', label: 'GENDER', bg: '#fff8e1', order: 6 },
  status: { icon: '📌', label: 'STATUS', bg: '#e8f5e9', order: 7 },
  cgpa: { icon: '📊', label: 'CGPA', bg: '#e1f5fe', order: 8 },
  technology_track: { icon: '💻', label: 'TECHNOLOGY TRACK', bg: '#e0f2f1', order: 9 },
  employment_status: { icon: '💼', label: 'EMPLOYMENT STATUS', bg: '#ede7f6', order: 10 },
  email: { icon: '📧', label: 'EMAIL', bg: '#fff3e0', order: 11 },
  phone: { icon: '📞', label: 'PHONE', bg: '#fce4ec', order: 12 },
};

const HIDDEN_KEYS = new Set([
  'id',
  'user_id',
  'password',
  'courses',
  'created_at',
  'updated_at',
  'name',
  'is_email_verified',
  'is_phone_verified',
  'email_verified',
  'phone_verified',
]);

const formatLabel = (key) =>
  FIELD_META[key]?.label ||
  key
    .replace(/_/g, ' ')
    .toUpperCase();

const formatFieldValue = (key, val) => {
  if (key === 'cgpa') {
    const num = Number(val);
    return Number.isFinite(num) ? num.toFixed(2) : String(val);
  }
  if (key === 'technology_track') {
    return formatTechnologies(val);
  }
  if (Array.isArray(val)) {
    return val.filter(Boolean).join(', ');
  }
  if (typeof val === 'object') {
    return JSON.stringify(val);
  }
  return String(val).trim();
};

const StudentProfile = ({ navigation }) => {
  const insets = useSafeAreaInsets();
  const { session, logout, updateSession } = useAuth();

  const [refreshing, setRefreshing] = useState(false);
  const userId = session?.user?.id;

  const loadProfile = useCallback(
    async (showSpinner = false) => {
      if (!userId) return;
      if (showSpinner) setRefreshing(true);
      try {
        const student = await studentApi.getStudentByUserId(userId);
        if (student) {
          updateSession({ student });
        }
      } catch (err) {
        // Error aane par silent rakh kar existing session data dikhate hain
      } finally {
        if (showSpinner) setRefreshing(false);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [userId]
  );

  useEffect(() => {
    loadProfile(false);
    const unsubscribe = navigation.addListener('focus', () => {
      loadProfile(false);
    });
    return unsubscribe;
  }, [navigation, loadProfile]);

  const student = session?.student || {};
  const user = session?.user || {};
  const isAlumni = student.status === 'alumni';
  const courses = Array.isArray(student.courses) ? student.courses : [];

  // Student + user ke non-empty fields dynamically collect karo (verification flags skip)
  const mergedProfile = {
    ...student,
    ...(user.email && !student.email ? { email: user.email } : {}),
  };

  const infoRows = Object.entries(mergedProfile)
    .filter(([key, val]) => {
      if (HIDDEN_KEYS.has(key)) return false;
      if (key.toLowerCase().includes('verified')) return false;
      if (val === null || val === undefined) return false;
      if (typeof val === 'string' && val.trim() === '') return false;
      if (Array.isArray(val) && val.length === 0) return false;
      if (typeof val === 'object' && !Array.isArray(val)) return false;
      return formatFieldValue(key, val) !== '';
    })
    .map(([key, val]) => ({
      key,
      icon: FIELD_META[key]?.icon || '📄',
      label: formatLabel(key),
      value: formatFieldValue(key, val),
      bg: FIELD_META[key]?.bg || '#f1f5f9',
      order: FIELD_META[key]?.order ?? 999,
    }))
    .sort((a, b) => a.order - b.order || a.label.localeCompare(b.label));

  const ALUMNI_ROWS = [
    {
      icon: '💼',
      label: 'EMPLOYMENT STATUS',
      value: student.employment_status || 'Not specified',
      bg: '#ede7f6',
    },
    {
      icon: '💻',
      label: 'TECHNOLOGY TRACK',
      value: formatTechnologies(student.technology_track) || 'Not specified',
      bg: '#e0f2f1',
    },
  ];

  const handleLogout = async () => {
    await logout();
    navigation.getParent()?.reset({ index: 0, routes: [{ name: 'Auth' }] });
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

          <Text style={styles.headerTitle}>My Profile</Text>
          <View style={styles.headerSpacer} />
        </View>

        <View style={styles.avatarSection}>
          <View style={styles.avatarOuter}>
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>{getInitials(user.name)}</Text>
            </View>

            <TouchableOpacity activeOpacity={0.8} style={styles.cameraBtn}>
              <Text style={styles.cameraIcon}>📷</Text>
            </TouchableOpacity>
          </View>

          <Text style={styles.profileName}>{user.name || 'Student'}</Text>

          <View style={styles.badgeRow}>
            <View style={styles.badge}>
              <Text style={styles.badgeText}>
                {student.program
                  ? isAlumni
                    ? `${student.program} · Graduated`
                    : `${student.program} · Semester ${student.semester}`
                  : ''}
              </Text>
            </View>

            <View style={[styles.badge, styles.badgeGreen]}>
              <Text style={[styles.badgeText, styles.badgeGreenText]}>
                ● {isAlumni ? 'Alumni' : 'Active'}
              </Text>
            </View>
          </View>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={[styles.scrollContent, { paddingBottom: Math.max(insets.bottom, 20) + 24 }]}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={() => loadProfile(true)} />
        }
      >
        {/* Card 1: Personal Information (Dynamic) */}
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Personal Information</Text>
          {infoRows.length === 0 ? (
            <Text style={styles.emptyCoursesText}>No profile details available</Text>
          ) : (
            infoRows.map((row, i) => (
              <View key={row.key}>
                <View style={styles.infoRow}>
                  <View style={[styles.iconBox, { backgroundColor: row.bg }]}>
                    <Text style={styles.iconBoxEmoji}>{row.icon}</Text>
                  </View>

                  <View style={styles.infoContent}>
                    <Text style={styles.infoLabel}>{row.label}</Text>
                    <Text style={styles.infoValue}>{row.value}</Text>
                  </View>
                </View>

                {i < infoRows.length - 1 && <View style={styles.rowDivider} />}
              </View>
            ))
          )}
        </View>

        {/* Card 2: Enrolled Courses — sirf current students ke liye */}
        {!isAlumni && (
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Enrolled Courses</Text>
            {courses.length === 0 ? (
              <Text style={styles.emptyCoursesText}>No courses enrolled</Text>
            ) : (
              <View style={styles.courseChipWrap}>
                {courses.map((course) => (
                  <View key={course.id} style={styles.courseChip}>
                    <Text style={styles.courseChipText}>
                      {course.code} · {course.title}
                    </Text>
                  </View>
                ))}
              </View>
            )}
          </View>
        )}

        {/* Card 3: Alumni Career Details */}
        {isAlumni && (
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Alumni Career Details</Text>
            {ALUMNI_ROWS.map((row, i) => (
              <View key={row.label}>
                <View style={styles.infoRow}>
                  <View style={[styles.iconBox, { backgroundColor: row.bg }]}>
                    <Text style={styles.iconBoxEmoji}>{row.icon}</Text>
                  </View>

                  <View style={styles.infoContent}>
                    <Text style={styles.infoLabel}>{row.label}</Text>
                    <Text style={styles.infoValue}>{row.value}</Text>
                  </View>
                </View>

                {i < ALUMNI_ROWS.length - 1 && <View style={styles.rowDivider} />}
              </View>
            ))}
          </View>
        )}

        <TouchableOpacity
          activeOpacity={0.8}
          style={styles.editBtn}
          onPress={() => navigation.navigate('StudentEditProfile')}
        >
          <Text style={styles.editBtnText}>🖊  Edit Profile</Text>
        </TouchableOpacity>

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
  container: { flex: 1, backgroundColor: COLORS.background },
  header: { backgroundColor: COLORS.primaryGreen, paddingHorizontal: 18, paddingBottom: 24, borderBottomLeftRadius: 24, borderBottomRightRadius: 24 },
  headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 },
  backBtn: { width: 34, height: 34, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  backArrow: { fontSize: 22, color: COLORS.white, fontWeight: '600' },
  headerTitle: { fontSize: 18, fontWeight: '800', color: COLORS.white },
  headerSpacer: { width: 34 },
  avatarSection: { alignItems: 'center' },
  avatarOuter: { position: 'relative', marginBottom: 10 },
  avatar: { width: 82, height: 82, borderRadius: 41, backgroundColor: 'rgba(255,255,255,0.2)', borderWidth: 2.5, borderColor: 'rgba(255,255,255,0.55)', alignItems: 'center', justifyContent: 'center' },
  avatarText: { fontSize: 28, fontWeight: '900', color: COLORS.white },
  cameraBtn: { position: 'absolute', bottom: 0, right: 0, backgroundColor: COLORS.white, width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', elevation: 2 },
  cameraIcon: { fontSize: 13 },
  profileName: { fontSize: 21, fontWeight: '800', color: COLORS.white, marginBottom: 8 },
  badgeRow: { flexDirection: 'row', gap: 8, flexWrap: 'wrap', justifyContent: 'center' },
  badge: { backgroundColor: 'rgba(255,255,255,0.18)', paddingHorizontal: 12, paddingVertical: 4, borderRadius: 20 },
  badgeText: { fontSize: 12, color: 'rgba(255,255,255,0.88)', fontWeight: '600' },
  badgeGreen: { backgroundColor: 'rgba(40,167,69,0.32)' },
  badgeGreenText: { color: '#9ef0a8' },
  scrollContent: { paddingHorizontal: 16, paddingTop: 18 },
  card: { backgroundColor: COLORS.white, borderRadius: 18, padding: 18, marginBottom: 14, elevation: 2 },
  sectionTitle: { fontSize: 13, fontWeight: '800', color: COLORS.textPrimary, textTransform: 'uppercase', letterSpacing: 0.6, marginBottom: 14 },
  infoRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 3 },
  iconBox: { width: 42, height: 42, borderRadius: 12, alignItems: 'center', justifyContent: 'center', marginRight: 13 },
  iconBoxEmoji: { fontSize: 19 },
  infoContent: { flex: 1 },
  infoLabel: { fontSize: 10, fontWeight: '700', color: COLORS.textSubtitle, textTransform: 'uppercase', letterSpacing: 0.6, marginBottom: 2 },
  infoValue: { fontSize: 14, fontWeight: '600', color: COLORS.textPrimary },
  rowDivider: { height: 1, backgroundColor: COLORS.cardFill, marginVertical: 10 },
  emptyCoursesText: { fontSize: 13, color: COLORS.textSubtitle },
  courseChipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  courseChip: { backgroundColor: COLORS.lightGreen, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 14 },
  courseChipText: { fontSize: 12, fontWeight: '700', color: COLORS.accentGreen },
  editBtn: { backgroundColor: COLORS.accentGreen, borderRadius: 50, paddingVertical: 14, alignItems: 'center', marginBottom: 12, elevation: 2 },
  editBtnText: { color: COLORS.white, fontSize: 15, fontWeight: '700' },
  logoutBtn: { borderWidth: 1.5, borderColor: COLORS.errorRed, borderRadius: 50, paddingVertical: 13, alignItems: 'center', backgroundColor: COLORS.white },
  logoutText: { color: COLORS.errorRed, fontSize: 15, fontWeight: '700' },
});

export default StudentProfile;