import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  TextInput,
  StyleSheet,
  TouchableOpacity,
  FlatList,
  Modal,
  ScrollView,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { COLORS } from '../../theme';
import * as studentApi from '../../api/studentApi';

// Har student ya alumni avatar ke liye soft background colors
const AVATAR_COLORS = [
  '#e8f5e9', '#e3f2fd', '#fff3e0', '#fce4ec', '#f3e5f5', '#e0f7fa',
];

// Avatar text aur program badge ke matching dark colors
const TEXT_COLORS = [
  '#1d7837', '#1565c0', '#e65100', '#880e4f', '#6a1b9a', '#00695c',
];

// Technology tracks (array ya JSON string) ko clean comma-separated text mein badalne ka helper
const formatTechTracks = (techRaw) => {
  if (!techRaw) return '';
  if (Array.isArray(techRaw)) {
    const cleaned = techRaw.filter(Boolean);
    return cleaned.length > 0 ? cleaned.join(', ') : '';
  }
  try {
    const parsed = JSON.parse(techRaw);
    if (Array.isArray(parsed)) {
      const cleaned = parsed.filter(Boolean);
      return cleaned.length > 0 ? cleaned.join(', ') : '';
    }
    return String(parsed).trim();
  } catch {
    return String(techRaw).trim();
  }
};

// Directory cards ke darmiyan vertical gap component
const DirectorySeparator = () => <View style={styles.listSeparator} />;

// StudentDirectory: Students aur alumni ki searchable/refreshable list aur detail modal dikhane wali screen
const StudentDirectory = ({ navigation }) => {
  const insets = useSafeAreaInsets();

  const [activeProgram] = useState('All Programs');
  const [search, setSearch] = useState('');
  const [selectedStudent, setSelectedStudent] = useState(null);
  const [students, setStudents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadStudents = useCallback(async () => {
    setLoading(true);
    setError('');

    try {
      const data = await studentApi.getAllStudents(activeProgram, search.trim());
      setStudents(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(err.message || 'Could not load students.');
    } finally {
      setLoading(false);
    }
  }, [activeProgram, search]);

  useEffect(() => {
    const t = setTimeout(loadStudents, 350);
    return () => clearTimeout(t);
  }, [loadStudents]);

  // Search query ke mutabiq list filter karta hai (courses code/title aur technology_track bhi shamil)
  const filteredStudents = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return students;

    return students.filter((item) => {
      const name = (item.name || '').toLowerCase();
      const arid = (item.arid_number || '').toLowerCase();
      const program = (item.program || '').toLowerCase();
      const department = (item.department || '').toLowerCase();
      const semester = (item.semester || '').toLowerCase();
      const section = (item.section || '').toLowerCase();
      const email = (item.email || '').toLowerCase();
      const tech = formatTechTracks(item.technology_track).toLowerCase();
      const coursesMatch = Array.isArray(item.courses)
        ? item.courses.some(
            (c) =>
              (c.code || '').toLowerCase().includes(q) ||
              (c.title || '').toLowerCase().includes(q)
          )
        : false;

      return (
        name.includes(q) ||
        arid.includes(q) ||
        program.includes(q) ||
        department.includes(q) ||
        semester.includes(q) ||
        section.includes(q) ||
        email.includes(q) ||
        tech.includes(q) ||
        coursesMatch
      );
    });
  }, [students, search]);

  const openStudent = async (item) => {
    setSelectedStudent(item);

    try {
      const full = await studentApi.getStudentById(item.id);
      if (full) setSelectedStudent(full);
    } catch (err) {
      // Full profile fetch fail hone par bhi basic item modal open rahega
    }
  };

  const getInitials = (name = '') =>
    name
      .split(' ')
      .map((n) => n[0])
      .join('')
      .substring(0, 2)
      .toUpperCase() || '?';

  const getColor = (id) => {
    const idx = parseInt(id, 10) % AVATAR_COLORS.length;
    return {
      bg: AVATAR_COLORS[idx],
      text: TEXT_COLORS[idx],
    };
  };

  const renderStudent = ({ item }) => {
    const color = getColor(item.id);
    const isAlumni = item.status === 'alumni';

    return (
      <View style={styles.card}>
        <View style={styles.cardLeft}>
          <View style={[styles.avatar, { backgroundColor: color.bg }]}>
            <Text style={[styles.avatarText, { color: color.text }]}>
              {getInitials(item.name)}
            </Text>
          </View>

          <View style={styles.cardInfo}>
            <View style={styles.nameRow}>
              <Text style={styles.studentName} numberOfLines={1}>
                {item.name}
              </Text>
              {isAlumni && (
                <View style={styles.alumniBadge}>
                  <Text style={styles.alumniBadgeText}>ALUMNI</Text>
                </View>
              )}
            </View>

            <Text style={styles.studentRoll}>{item.arid_number}</Text>

            <View style={styles.tagRow}>
              <View style={[styles.programTag, { backgroundColor: color.bg }]}>
                <Text style={[styles.programTagText, { color: color.text }]}>
                  {item.program}
                </Text>
              </View>
              <Text style={styles.semesterText}>
                {isAlumni ? 'Alumni' : item.semester}
              </Text>
            </View>
          </View>
        </View>

        <TouchableOpacity
          activeOpacity={0.75}
          style={styles.viewBtn}
          onPress={() => openStudent(item)}
        >
          <Text style={styles.viewBtnText}>VIEW ›</Text>
        </TouchableOpacity>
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

          <Text style={styles.headerTitle}>Student Directory</Text>

          <View style={styles.headerSpacer} />
        </View>

        <View style={styles.searchBox}>
          <Text style={styles.searchIcon}>🔍</Text>
          <TextInput
            style={styles.searchInput}
            placeholder="Search name, ARID, course, section, tech..."
            placeholderTextColor="rgba(255,255,255,0.75)"
            value={search}
            onChangeText={setSearch}
            autoCapitalize="none"
            autoCorrect={false}
            returnKeyType="search"
          />
          {search.length > 0 && (
            <TouchableOpacity
              activeOpacity={0.75}
              style={styles.clearSearchBtn}
              onPress={() => setSearch('')}
            >
              <Text style={styles.clearSearchText}>✕</Text>
            </TouchableOpacity>
          )}
        </View>
      </View>

      <Text style={styles.resultCount}>
        {loading
          ? 'Loading…'
          : `${filteredStudents.length} student${filteredStudents.length !== 1 ? 's' : ''} found`}
      </Text>

      <FlatList
        data={filteredStudents}
        keyExtractor={(item) => String(item.id)}
        renderItem={renderStudent}
        contentContainerStyle={[styles.listContent, { paddingBottom: Math.max(insets.bottom, 20) + 24 }]}
        ItemSeparatorComponent={DirectorySeparator}
        showsVerticalScrollIndicator={false}
        onRefresh={loadStudents}
        refreshing={loading}
        ListEmptyComponent={
          !loading && (
            <View style={styles.emptyBox}>
              <Text style={styles.emptyEmoji}>🔍</Text>
              <Text style={styles.emptyText}>
                {error || (search.trim() ? `No match for "${search.trim()}"` : 'No students found')}
              </Text>
            </View>
          )
        }
      />

      <Modal
        visible={!!selectedStudent}
        transparent
        animationType="slide"
        onRequestClose={() => setSelectedStudent(null)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalCard, { paddingBottom: Math.max(insets.bottom, 22) + 10 }]}>
            {selectedStudent &&
              (() => {
                const color = getColor(selectedStudent.id);
                const isAlumni = selectedStudent.status === 'alumni';
                const techText = formatTechTracks(selectedStudent.technology_track);
                const hasCgpa =
                  selectedStudent.cgpa !== null &&
                  selectedStudent.cgpa !== undefined &&
                  String(selectedStudent.cgpa).trim() !== '';
                const cgpaValue = hasCgpa
                  ? Number.isFinite(Number(selectedStudent.cgpa))
                    ? Number(selectedStudent.cgpa).toFixed(2)
                    : String(selectedStudent.cgpa)
                  : '';
                const enrolledCourses = Array.isArray(selectedStudent.courses)
                  ? selectedStudent.courses
                  : [];

                const detailRows = [
                  { icon: '🎓', label: 'Program', value: selectedStudent.program },
                  { icon: '📚', label: 'Department', value: selectedStudent.department || '—' },
                  {
                    icon: '📅',
                    label: isAlumni ? 'Status' : 'Semester',
                    value: isAlumni ? 'Alumni (Graduated)' : selectedStudent.semester || '—',
                  },
                  ...(selectedStudent.section
                    ? [{ icon: '🏷️', label: 'Section', value: selectedStudent.section }]
                    : []),
                  ...(hasCgpa ? [{ icon: '📊', label: 'CGPA', value: cgpaValue }] : []),
                  ...(isAlumni && selectedStudent.employment_status
                    ? [
                        {
                          icon: '💼',
                          label: 'Employment Status',
                          value: selectedStudent.employment_status,
                        },
                      ]
                    : []),
                  ...(techText
                    ? [
                        {
                          icon: '💻',
                          label: isAlumni ? 'Technology Tracks' : 'Technology Track',
                          value: techText,
                        },
                      ]
                    : []),
                  { icon: '📧', label: 'Email', value: selectedStudent.email },
                  { icon: '📞', label: 'Phone', value: selectedStudent.phone || '—' },
                ];

                return (
                  <>
                    <View style={styles.modalHandle} />

                    <View style={styles.modalAvatarRow}>
                      <View style={[styles.modalAvatar, { backgroundColor: color.bg }]}>
                        <Text style={[styles.modalAvatarText, { color: color.text }]}>
                          {getInitials(selectedStudent.name)}
                        </Text>
                      </View>
                      <View style={styles.flex}>
                        <View style={styles.nameRow}>
                          <Text style={styles.modalName} numberOfLines={1}>
                            {selectedStudent.name}
                          </Text>
                          {isAlumni && (
                            <View style={styles.alumniBadge}>
                              <Text style={styles.alumniBadgeText}>ALUMNI</Text>
                            </View>
                          )}
                        </View>
                        <Text style={styles.modalRoll}>{selectedStudent.arid_number}</Text>
                      </View>
                    </View>

                    <View style={styles.divider} />

                    <ScrollView showsVerticalScrollIndicator={false} style={styles.modalScroll}>
                      {detailRows.map((row) => (
                        <View key={row.label} style={styles.infoRow}>
                          <Text style={styles.infoIcon}>{row.icon}</Text>
                          <View style={styles.flex}>
                            <Text style={styles.infoLabel}>{row.label}</Text>
                            <Text style={styles.infoValue}>{row.value}</Text>
                          </View>
                        </View>
                      ))}

                      {!isAlumni && (
                        <View style={styles.infoRow}>
                          <Text style={styles.infoIcon}>📖</Text>
                          <View style={styles.flex}>
                            <Text style={styles.infoLabel}>Enrolled Courses</Text>
                            {enrolledCourses.length === 0 ? (
                              <Text style={styles.noCoursesText}>No courses enrolled</Text>
                            ) : (
                              <View style={styles.courseChipWrap}>
                                {enrolledCourses.map((course) => (
                                  <View key={course.id} style={styles.courseChip}>
                                    <Text style={styles.courseChipText}>
                                      {course.code} • {course.title}
                                    </Text>
                                  </View>
                                ))}
                              </View>
                            )}
                          </View>
                        </View>
                      )}
                    </ScrollView>

                    <TouchableOpacity
                      activeOpacity={0.8}
                      style={styles.closeBtn}
                      onPress={() => setSelectedStudent(null)}
                    >
                      <Text style={styles.closeBtnText}>Close</Text>
                    </TouchableOpacity>
                  </>
                );
              })()}
          </View>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  flex: { flex: 1 },
  header: { backgroundColor: COLORS.primaryGreen, paddingHorizontal: 18, paddingBottom: 16 },
  headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  searchBox: { marginTop: 12, height: 42, borderRadius: 12, backgroundColor: 'rgba(255, 255, 255, 0.16)', paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center' },
  searchIcon: { fontSize: 14, marginRight: 8 },
  searchInput: { flex: 1, color: COLORS.white, fontSize: 14, paddingVertical: 0 },
  clearSearchBtn: { paddingHorizontal: 6, paddingVertical: 2 },
  clearSearchText: { color: COLORS.white, fontSize: 14, fontWeight: '700' },
  backBtn: { width: 34, height: 34, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  backArrow: { fontSize: 22, color: COLORS.white, fontWeight: '600' },
  headerTitle: { fontSize: 18, fontWeight: '800', color: COLORS.white },
  headerSpacer: { width: 34 },
  resultCount: { paddingHorizontal: 18, paddingTop: 14, paddingBottom: 4, fontSize: 11, color: COLORS.textSubtitle, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.5 },
  listContent: { paddingHorizontal: 16, paddingTop: 8 },
  listSeparator: { height: 10 },
  card: { backgroundColor: COLORS.white, borderRadius: 16, padding: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', elevation: 2 },
  cardLeft: { flexDirection: 'row', alignItems: 'center', flex: 1 },
  avatar: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', marginRight: 12 },
  avatarText: { fontSize: 16, fontWeight: '800' },
  cardInfo: { flex: 1 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  studentName: { fontSize: 15, fontWeight: '700', color: COLORS.textPrimary },
  alumniBadge: { backgroundColor: '#ede7f6', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 20 },
  alumniBadgeText: { fontSize: 10, fontWeight: '800', color: '#4527a0', letterSpacing: 0.4 },
  studentRoll: { fontSize: 12, color: COLORS.textSubtitle, marginTop: 2 },
  tagRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 6 },
  programTag: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 20 },
  programTagText: { fontSize: 10, fontWeight: '700', textTransform: 'uppercase' },
  semesterText: { fontSize: 12, color: COLORS.textSubtitle, fontWeight: '500' },
  viewBtn: { backgroundColor: COLORS.lightGreen, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 7, marginLeft: 8 },
  viewBtnText: { fontSize: 11, fontWeight: '800', color: COLORS.accentGreen, letterSpacing: 0.3 },
  emptyBox: { alignItems: 'center', paddingVertical: 56 },
  emptyEmoji: { fontSize: 38, marginBottom: 10 },
  emptyText: { fontSize: 14, color: COLORS.textSubtitle, fontWeight: '600' },
  modalOverlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.42)' },
  modalCard: { backgroundColor: COLORS.white, borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingHorizontal: 22, paddingTop: 14, maxHeight: '85%' },
  modalHandle: { width: 38, height: 4, backgroundColor: COLORS.cardFill, borderRadius: 2, alignSelf: 'center', marginBottom: 16 },
  modalAvatarRow: { flexDirection: 'row', alignItems: 'center', gap: 14, marginBottom: 14 },
  modalAvatar: { width: 60, height: 60, borderRadius: 30, alignItems: 'center', justifyContent: 'center' },
  modalAvatarText: { fontSize: 20, fontWeight: '800' },
  modalName: { fontSize: 19, fontWeight: '800', color: COLORS.textPrimary },
  modalRoll: { fontSize: 13, color: COLORS.textSubtitle, marginTop: 2 },
  divider: { height: 1, backgroundColor: COLORS.cardFill, marginBottom: 14 },
  modalScroll: { maxHeight: 420 },
  infoRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, marginBottom: 13 },
  infoIcon: { fontSize: 17, marginTop: 1 },
  infoLabel: { fontSize: 11, color: COLORS.textSubtitle, textTransform: 'uppercase', fontWeight: '700', letterSpacing: 0.5 },
  infoValue: { fontSize: 14, color: COLORS.textPrimary, fontWeight: '600', marginTop: 2 },
  noCoursesText: { fontSize: 13, color: COLORS.textSubtitle, marginTop: 4 },
  courseChipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 6 },
  courseChip: { backgroundColor: COLORS.lightGreen, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 12 },
  courseChipText: { fontSize: 12, fontWeight: '700', color: COLORS.accentGreen },
  closeBtn: { backgroundColor: COLORS.accentGreen, borderRadius: 50, paddingVertical: 13, alignItems: 'center', marginTop: 8 },
  closeBtnText: { color: COLORS.white, fontWeight: '700', fontSize: 14 },
});

export default StudentDirectory;