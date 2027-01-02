// src/screens/admin/AdminAssignAdvisors.js
import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
  Alert,
  RefreshControl,
  Modal,
  FlatList,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { COLORS } from '../../theme';
import { PillButton, LabeledInput } from '../../components';
import * as advisorApi from '../../api/advisorApi';

const DEPT_OPTIONS = ['CS', 'SE', 'AI'];
const SEMESTER_OPTIONS = ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th'];

const ChipRow = ({ items, value, onChange }) => (
  <View style={styles.chipRow}>
    {items.map((item) => {
      const active = value === item;
      return (
        <TouchableOpacity
          key={item}
          activeOpacity={0.75}
          style={[styles.chip, active && styles.chipActive]}
          onPress={() => onChange(item)}
        >
          <Text style={[styles.chipText, active && styles.chipTextActive]}>{item}</Text>
        </TouchableOpacity>
      );
    })}
  </View>
);

const AdminAssignAdvisors = ({ navigation }) => {
  const insets = useSafeAreaInsets();

  const [department, setDepartment] = useState('CS');
  const [semester, setSemester] = useState('7th');
  const [section, setSection] = useState('');
  const [selectedTeacher, setSelectedTeacher] = useState(null);

  const [teachers, setTeachers] = useState([]);
  const [assignments, setAssignments] = useState([]);
  const [dropdownOpen, setDropdownOpen] = useState(false);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [saving, setSaving] = useState(false);

  const loadData = useCallback(async () => {
    try {
      console.log(
        'advisorApi keys:',
        Object.keys(advisorApi || {}),
        typeof advisorApi?.getAdvisors,
        typeof advisorApi?.getTeachers
      );

      const getAdvisorsFn = advisorApi?.getAdvisors;
      const getTeachersFn = advisorApi?.getTeachers;

      if (typeof getAdvisorsFn !== 'function' || typeof getTeachersFn !== 'function') {
        throw new Error('advisorApi functions are not loaded. Restart Metro with --reset-cache.');
      }

      const [advisorRes, teacherRes] = await Promise.allSettled([
        getAdvisorsFn(),
        getTeachersFn(),
      ]);

      if (advisorRes.status === 'fulfilled') {
        setAssignments(Array.isArray(advisorRes.value) ? advisorRes.value : []);
      } else {
        console.error('getAdvisors failed:', advisorRes.reason);
        setAssignments([]);
        Alert.alert(
          'Error',
          String(advisorRes.reason?.message || advisorRes.reason || 'Could not load advisor assignments.')
        );
      }

      if (teacherRes.status === 'fulfilled') {
        setTeachers(Array.isArray(teacherRes.value) ? teacherRes.value : []);
      } else {
        console.error('getTeachers failed:', teacherRes.reason);
        setTeachers([]);
      }
    } catch (err) {
      console.error('loadData error:', err);
      Alert.alert('Error', String(err?.message || err || 'Could not load advisor data.'));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    const unsubscribe = navigation.addListener('focus', () => {
      loadData().catch((err) => console.error('focus loadData rejection:', err));
    });
    return unsubscribe;
  }, [navigation, loadData]);

  const handleRefresh = () => {
    setRefreshing(true);
    loadData().catch((err) => console.error('refresh loadData rejection:', err));
  };

  const handleAssign = async () => {
    const sec = section.trim().toUpperCase();

    if (!sec) {
      Alert.alert('Missing Section', 'Please enter a section (e.g. 7B).');
      return;
    }
    if (!selectedTeacher?.id) {
      Alert.alert('Select Teacher', 'Please pick a teacher from the dropdown.');
      return;
    }

    setSaving(true);
    try {
      const assignAdvisorFn = advisorApi?.assignAdvisor;
      if (typeof assignAdvisorFn !== 'function') {
        throw new Error('advisorApi.assignAdvisor is not loaded. Restart Metro with --reset-cache.');
      }

      await assignAdvisorFn({
        department,
        semester,
        section: sec,
        teacher_id: selectedTeacher.id,
      });
      Alert.alert(
        'Saved',
        `${selectedTeacher.name} assigned as advisor for ${department} · ${semester} · ${sec}.`
      );
      setSection('');
      setSelectedTeacher(null);
      await loadData();
    } catch (err) {
      console.error('assignAdvisor error:', err);
      Alert.alert('Error', String(err?.message || err || 'Could not assign advisor.'));
    } finally {
      setSaving(false);
    }
  };

  const renderTeacherOption = ({ item }) => {
    const disabled = Boolean(item.is_advisor);
    return (
      <TouchableOpacity
        activeOpacity={disabled ? 1 : 0.7}
        disabled={disabled}
        style={[styles.optionRow, disabled && styles.optionRowDisabled]}
        onPress={() => {
          setSelectedTeacher(item);
          setDropdownOpen(false);
        }}
      >
        <View style={styles.optionTextWrap}>
          <Text style={[styles.optionName, disabled && styles.optionTextDisabled]}>
            {item.name}
          </Text>
          <Text style={styles.optionSub}>
            {disabled
              ? `Already advisor: ${item.assigned_department} · ${item.assigned_semester} · Sec ${item.assigned_section}`
              : item.email || 'Available'}
          </Text>
        </View>
        {disabled ? (
          <View style={styles.assignedBadge}>
            <Text style={styles.assignedBadgeText}>Assigned</Text>
          </View>
        ) : selectedTeacher?.id === item.id ? (
          <Text style={styles.checkMark}>✓</Text>
        ) : null}
      </TouchableOpacity>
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
          <Text style={styles.headerTitle}>Assign Advisors</Text>
          <View style={styles.headerSpacer} />
        </View>
      </View>

      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: Math.max(insets.bottom, 20) + 32 },
        ]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={handleRefresh} />}
      >
        {/* Assign / Replace Form */}
        <View style={styles.card}>
          <Text style={styles.sectionHeading}>Assign Section Advisor</Text>
          <Text style={styles.helperText}>
            Each section can have only one advisor. Teachers already assigned to a section are disabled.
          </Text>

          <Text style={styles.fieldLabel}>Department</Text>
          <ChipRow items={DEPT_OPTIONS} value={department} onChange={setDepartment} />

          <Text style={styles.fieldLabel}>Semester</Text>
          <ChipRow items={SEMESTER_OPTIONS} value={semester} onChange={setSemester} />

          <LabeledInput
            label="Section"
            value={section}
            onChangeText={setSection}
            placeholder="e.g. 7B"
            autoCapitalize="characters"
          />

          <Text style={styles.fieldLabel}>Teacher</Text>
          <TouchableOpacity
            activeOpacity={0.8}
            style={styles.dropdownTrigger}
            onPress={() => setDropdownOpen(true)}
          >
            <Text
              style={[
                styles.dropdownValue,
                !selectedTeacher && styles.dropdownPlaceholder,
              ]}
            >
              {selectedTeacher ? selectedTeacher.name : 'Select a teacher...'}
            </Text>
            <Text style={styles.dropdownArrow}>▼</Text>
          </TouchableOpacity>

          <PillButton title="ASSIGN ADVISOR" onPress={handleAssign} loading={saving} />
        </View>

        {/* Current Assignments List */}
        <View style={styles.card}>
          <Text style={styles.sectionHeading}>Current Assignments</Text>

          {loading ? (
            <ActivityIndicator size="small" color={COLORS.primaryGreen} style={styles.loader} />
          ) : assignments.length === 0 ? (
            <Text style={styles.emptyText}>No advisors assigned yet.</Text>
          ) : (
            assignments.map((item) => (
              <View key={item.id} style={styles.assignmentRow}>
                <View style={styles.assignmentInfo}>
                  <Text style={styles.assignmentSection}>
                    {item.department} · {item.semester} · Sec {item.section}
                  </Text>
                  <Text style={styles.assignmentTeacher}>
                    {item.teacher_name || `Teacher #${item.teacher_id}`}
                    {item.teacher_email ? ` (${item.teacher_email})` : ''}
                  </Text>
                </View>
              </View>
            ))
          )}
        </View>
      </ScrollView>

      {/* Teacher Picker Modal */}
      <Modal
        visible={dropdownOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setDropdownOpen(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Select Teacher</Text>
              <TouchableOpacity onPress={() => setDropdownOpen(false)}>
                <Text style={styles.modalClose}>Close</Text>
              </TouchableOpacity>
            </View>

            {loading ? (
              <ActivityIndicator size="large" color={COLORS.primaryGreen} style={styles.loader} />
            ) : (
              <FlatList
                data={teachers}
                keyExtractor={(item) => String(item.id)}
                renderItem={renderTeacherOption}
                ListEmptyComponent={
                  <Text style={styles.emptyText}>No teachers found in database.</Text>
                }
              />
            )}
          </View>
        </View>
      </Modal>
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
  scrollContent: { paddingHorizontal: 16, paddingTop: 16 },
  card: {
    backgroundColor: COLORS.white,
    borderRadius: 18,
    padding: 18,
    marginBottom: 14,
    elevation: 2,
  },
  sectionHeading: { fontSize: 15, fontWeight: '800', color: COLORS.textPrimary, marginBottom: 6 },
  helperText: { fontSize: 12, color: COLORS.textSubtitle, marginBottom: 12, lineHeight: 17 },
  fieldLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.textSubtitle,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginTop: 10,
    marginBottom: 7,
  },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', marginBottom: 4 },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 16,
    backgroundColor: COLORS.cardFill,
    marginRight: 8,
    marginBottom: 8,
  },
  chipActive: { backgroundColor: COLORS.primaryGreen },
  chipText: { fontSize: 13, color: COLORS.textPrimary },
  chipTextActive: { color: COLORS.white, fontWeight: '700' },
  dropdownTrigger: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.cardFill,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 14,
    marginBottom: 16,
  },
  dropdownValue: { fontSize: 14, color: COLORS.textPrimary, fontWeight: '600' },
  dropdownPlaceholder: { color: COLORS.textSubtitle, fontWeight: '400' },
  dropdownArrow: { fontSize: 12, color: COLORS.textSubtitle },
  loader: { marginVertical: 16 },
  emptyText: {
    fontSize: 13,
    color: COLORS.textSubtitle,
    fontStyle: 'italic',
    marginTop: 6,
    textAlign: 'center',
  },
  assignmentRow: {
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: COLORS.cardFill,
  },
  assignmentInfo: { gap: 2 },
  assignmentSection: { fontSize: 14, fontWeight: '800', color: COLORS.textPrimary },
  assignmentTeacher: { fontSize: 13, color: COLORS.textSubtitle },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    backgroundColor: COLORS.white,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    padding: 18,
    maxHeight: '65%',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.cardFill,
  },
  modalTitle: { fontSize: 16, fontWeight: '800', color: COLORS.textPrimary },
  modalClose: { fontSize: 14, fontWeight: '700', color: COLORS.primaryGreen },
  optionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    paddingHorizontal: 8,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.cardFill,
  },
  optionRowDisabled: {
    opacity: 0.5,
  },
  optionTextWrap: { flex: 1, paddingRight: 10 },
  optionName: { fontSize: 14, fontWeight: '700', color: COLORS.textPrimary },
  optionTextDisabled: { color: COLORS.textSubtitle },
  optionSub: { fontSize: 12, color: COLORS.textSubtitle, marginTop: 2 },
  assignedBadge: {
    backgroundColor: COLORS.cardFill,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  assignedBadgeText: { fontSize: 11, fontWeight: '700', color: COLORS.textSubtitle },
  checkMark: { fontSize: 16, fontWeight: '800', color: COLORS.primaryGreen },
});

export default AdminAssignAdvisors;