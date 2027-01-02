import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TextInput,
  TouchableOpacity,
  Modal,
  Alert,
  ActivityIndicator,
  RefreshControl,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { COLORS } from '../../theme';
import { PillButton } from '../../components';
import { getAllStudents, updateStudent } from '../../api/studentApi';

const SEMESTER_OPTIONS = ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th'];

const DEPT_PREFIX_MAP = {
  BSAI: 'AI',
  AI: 'AI',
  BSCS: 'CS',
  CS: 'CS',
  BSSE: 'SE',
  SE: 'SE',
};

// Combines department + program into one editable string, e.g. "CS BSCS"
function formatDeptProgram(student) {
  const dept = String(student?.department || '').trim().toUpperCase();
  const prog = String(student?.program || '').trim().toUpperCase();
  if (dept && prog && prog !== dept) return `${dept} ${prog}`;
  return dept || prog || '';
}

// Parses single TextInput value (e.g. "CS BSCS", "SE-BSSE", "AI / BSAI", "BSCS")
function parseDeptProgramInput(rawValue, fallbackDept = '', fallbackProgram = '') {
  const cleaned = String(rawValue || '')
    .trim()
    .toUpperCase()
    .replace(/[\/|,-]+/g, ' ')
    .replace(/\s+/g, ' ');

  if (!cleaned) {
    return { department: fallbackDept, program: fallbackProgram };
  }

  const parts = cleaned.split(' ').filter(Boolean);
  let department = '';
  let program = '';

  if (parts.length >= 2) {
    const first = DEPT_PREFIX_MAP[parts[0]] || parts[0];
    const second = parts.slice(1).join(' ');
    if (second.startsWith('BS') && !first.startsWith('BS')) {
      department = first;
      program = second;
    } else if (first.startsWith('BS') && !second.startsWith('BS')) {
      department = DEPT_PREFIX_MAP[first] || fallbackDept;
      program = first;
    } else {
      department = first;
      program = second;
    }
  } else {
    const token = parts[0];
    if (DEPT_PREFIX_MAP[token] && token.startsWith('BS')) {
      department = DEPT_PREFIX_MAP[token];
      program = token;
    } else {
      department = DEPT_PREFIX_MAP[token] || token;
      program = fallbackProgram || (token.startsWith('BS') ? token : `BS${department}`);
    }
  }

  return { department, program };
}

const isAlumniStudent = (student) =>
  String(student?.status || 'current').trim().toLowerCase() === 'alumni';

const AdminStudentDirectory = ({ navigation }) => {
  const insets = useSafeAreaInsets();

  const [students, setStudents] = useState([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Edit modal state (current students only)
  const [editingStudent, setEditingStudent] = useState(null);
  const [deptProgramInput, setDeptProgramInput] = useState('');
  const [sectionInput, setSectionInput] = useState('');
  const [semesterInput, setSemesterInput] = useState('1st');
  const [saving, setSaving] = useState(false);

  const loadStudents = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);

    try {
      const data = await getAllStudents('All Programs');
      const list = Array.isArray(data) ? data : data?.students || [];
      setStudents(list);
    } catch (err) {
      Alert.alert('Error', err?.message || 'Could not load students.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadStudents(false);
  }, [loadStudents]);

  const filteredStudents = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return students;
    return students.filter((s) => {
      const haystack = [
        s.name,
        s.arid_number,
        s.department,
        s.program,
        s.section,
        s.semester,
        s.status,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [students, search]);

  const openEditModal = (student) => {
    if (isAlumniStudent(student)) {
      Alert.alert('Not Allowed', 'Only current students can be edited here.');
      return;
    }
    setEditingStudent(student);
    setDeptProgramInput(formatDeptProgram(student));
    setSectionInput(String(student?.section || '').trim());
    setSemesterInput(String(student?.semester || '1st').trim());
  };

  const closeEditModal = () => {
    if (saving) return;
    setEditingStudent(null);
  };

  const handleSaveStudent = async () => {
    if (!editingStudent || isAlumniStudent(editingStudent)) return;

    const { department, program } = parseDeptProgramInput(
      deptProgramInput,
      editingStudent.department,
      editingStudent.program
    );
    const section = sectionInput.trim().toUpperCase();
    const semester = semesterInput.trim();

    if (!department || !program) {
      Alert.alert('Validation', 'Enter Department + Program (e.g. CS BSCS).');
      return;
    }
    if (!section) {
      Alert.alert('Validation', 'Section is required.');
      return;
    }
    if (!semester) {
      Alert.alert('Validation', 'Semester is required.');
      return;
    }

    setSaving(true);
    try {
      const payload = { department, program, section, semester };
      await updateStudent(editingStudent.id, payload);

      setStudents((prev) =>
        prev.map((item) =>
          item.id === editingStudent.id ? { ...item, ...payload } : item
        )
      );
      setEditingStudent(null);
      Alert.alert('Updated', 'Student department/program, section, and semester saved.');
    } catch (err) {
      Alert.alert('Error', err?.message || 'Could not update student.');
    } finally {
      setSaving(false);
    }
  };

  const renderStudentItem = ({ item }) => {
    const isAlumni = isAlumniStudent(item);

    return (
      <View style={styles.card}>
        <View style={styles.cardTop}>
          <View style={styles.flex}>
            <Text style={styles.studentName}>{item.name || 'Student'}</Text>
            {item.arid_number ? (
              <Text style={styles.aridText}>{item.arid_number}</Text>
            ) : null}
          </View>

          {isAlumni ? (
            <View style={styles.alumniBadge}>
              <Text style={styles.alumniBadgeText}>Alumni</Text>
            </View>
          ) : (
            <TouchableOpacity
              activeOpacity={0.75}
              style={styles.editBtn}
              onPress={() => openEditModal(item)}
            >
              <Text style={styles.editBtnText}>Edit</Text>
            </TouchableOpacity>
          )}
        </View>

        <View style={styles.metaRow}>
          <Text style={styles.metaPill}>{formatDeptProgram(item) || 'N/A'}</Text>
          <Text style={styles.metaPill}>Sec: {item.section || '-'}</Text>
          <Text style={styles.metaPill}>Sem: {item.semester || '-'}</Text>
        </View>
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

        <TextInput
          style={styles.searchInput}
          placeholder="Search by name, ARID, dept, section, semester, status..."
          placeholderTextColor="#d9f2df"
          value={search}
          onChangeText={setSearch}
        />
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={COLORS.primaryGreen} />
        </View>
      ) : (
        <FlatList
          data={filteredStudents}
          keyExtractor={(item) => String(item.id)}
          renderItem={renderStudentItem}
          contentContainerStyle={[
            styles.listContent,
            { paddingBottom: Math.max(insets.bottom, 16) + 24 },
          ]}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => loadStudents(true)}
              colors={[COLORS.primaryGreen]}
            />
          }
          ListEmptyComponent={
            <View style={styles.center}>
              <Text style={styles.emptyText}>No students found.</Text>
            </View>
          }
        />
      )}

      <Modal
        visible={Boolean(editingStudent)}
        transparent
        animationType="fade"
        onRequestClose={closeEditModal}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.modalBackdrop}
        >
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Edit Current Student</Text>
            <Text style={styles.modalSubtitle}>
              {editingStudent?.name}{' '}
              {editingStudent?.arid_number ? `(${editingStudent.arid_number})` : ''}
            </Text>

            <Text style={styles.fieldLabel}>Department + Program</Text>
            <TextInput
              style={styles.input}
              placeholder="e.g. CS BSCS, AI BSAI, SE BSSE"
              placeholderTextColor={COLORS.placeholder}
              value={deptProgramInput}
              onChangeText={setDeptProgramInput}
              autoCapitalize="characters"
            />

            <Text style={styles.fieldLabel}>Section</Text>
            <TextInput
              style={styles.input}
              placeholder="e.g. 7B"
              placeholderTextColor={COLORS.placeholder}
              value={sectionInput}
              onChangeText={setSectionInput}
              autoCapitalize="characters"
            />

            <Text style={styles.fieldLabel}>Semester</Text>
            <View style={styles.chipWrap}>
              {SEMESTER_OPTIONS.map((sem) => {
                const active = semesterInput === sem;
                return (
                  <TouchableOpacity
                    key={sem}
                    activeOpacity={0.75}
                    style={[styles.chip, active && styles.chipActive]}
                    onPress={() => setSemesterInput(sem)}
                  >
                    <Text style={[styles.chipText, active && styles.chipTextActive]}>{sem}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <View style={styles.modalActions}>
              <PillButton title="SAVE" onPress={handleSaveStudent} loading={saving} />
              <TouchableOpacity style={styles.cancelBtn} onPress={closeEditModal} disabled={saving}>
                <Text style={styles.cancelText}>Cancel</Text>
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  flex: { flex: 1 },
  header: { backgroundColor: COLORS.primaryGreen, paddingHorizontal: 16, paddingBottom: 14 },
  headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 },
  backBtn: { width: 34, height: 34, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  backArrow: { fontSize: 22, color: COLORS.white, fontWeight: '600' },
  headerTitle: { fontSize: 18, fontWeight: '800', color: COLORS.white },
  headerSpacer: { width: 34 },
  searchInput: {
    backgroundColor: 'rgba(255,255,255,0.18)',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    color: COLORS.white,
    fontSize: 14,
  },
  listContent: { padding: 16, gap: 10 },
  card: { backgroundColor: COLORS.white, borderRadius: 16, padding: 14, elevation: 2 },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 },
  studentName: { fontSize: 15, fontWeight: '800', color: COLORS.textPrimary },
  aridText: { fontSize: 12, color: COLORS.textSubtitle, marginTop: 2 },
  editBtn: {
    backgroundColor: COLORS.lightGreen,
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 10,
  },
  editBtnText: { color: COLORS.accentGreen, fontWeight: '700', fontSize: 12 },
  alumniBadge: {
    backgroundColor: COLORS.cardFill,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 10,
  },
  alumniBadgeText: { color: COLORS.textSubtitle, fontWeight: '700', fontSize: 12 },
  metaRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 },
  metaPill: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.textPrimary,
    backgroundColor: COLORS.cardFill,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
  },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24 },
  emptyText: { color: COLORS.textSubtitle, fontSize: 14, fontWeight: '600' },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'center',
    padding: 18,
  },
  modalCard: { backgroundColor: COLORS.white, borderRadius: 20, padding: 18 },
  modalTitle: { fontSize: 17, fontWeight: '800', color: COLORS.textPrimary },
  modalSubtitle: { fontSize: 12, color: COLORS.textSubtitle, marginTop: 2, marginBottom: 12 },
  fieldLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.textSubtitle,
    textTransform: 'uppercase',
    marginTop: 10,
    marginBottom: 6,
  },
  input: {
    backgroundColor: COLORS.cardFill,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontSize: 14,
    color: COLORS.textPrimary,
  },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 18,
    backgroundColor: COLORS.cardFill,
    borderWidth: 1,
    borderColor: '#dcdcdc',
  },
  chipActive: { backgroundColor: COLORS.lightGreen, borderColor: COLORS.accentGreen },
  chipText: { fontSize: 12, fontWeight: '600', color: COLORS.textPrimary },
  chipTextActive: { color: COLORS.accentGreen, fontWeight: '700' },
  modalActions: { marginTop: 18 },
  cancelBtn: { alignItems: 'center', paddingVertical: 10, marginTop: 4 },
  cancelText: { color: COLORS.textSubtitle, fontSize: 14, fontWeight: '600' },
});

export default AdminStudentDirectory;