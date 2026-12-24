import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  Alert,
  Switch,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { COLORS } from '../../theme';
import { PillButton, LabeledInput } from '../../components';
import NoticeImagePicker from '../../components/NoticeImagePicker';
import { useAuth } from '../../context/AuthContext';
import * as surveyApi from '../../api/surveyApi';
import DepartmentSelector from '../../components/DepartmentSelector';

// Group targeting options
const DEPT_OPTIONS = ['CS', 'SE', 'AI'];
const SEMESTER_OPTIONS = ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th'];
const GENDER_OPTIONS = ['All', 'Male', 'Female'];
const STATUS_OPTIONS = ['current', 'alumni'];

// Deadline quick presets (days from now; null = no deadline)
const DEADLINE_PRESETS = [
  { label: 'No deadline', days: null },
  { label: '1 day', days: 1 },
  { label: '3 days', days: 3 },
  { label: '7 days', days: 7 },
];

// Alumni employment options
const EMPLOYMENT_OPTIONS = ['Any', 'Employed', 'Self-Employed', 'Higher Studies', 'Job Seeker'];
const GROUP_EMPLOYMENT_OPTIONS = ['Employed', 'Self-Employed', 'Higher Studies', 'Job Seeker'];

// Alumni technology chips
const TECH_OPTIONS = ['React Native', 'Node.js', '.NET', 'SQL', 'Python'];

// Helper to create one empty target group
const createEmptyGroup = () => ({
  departments: [],
  semesters: [],
  sections: [],
  gender: 'All',
  status: [],
  employment_status: [],
  technologies: [],
  sectionText: '',
});

// Small row where one item is selected
const ChipRow = ({ items, value, onChange }) => (
  <View style={styles.chipRow}>
    {items.map((item) => (
      <TouchableOpacity
        key={item}
        activeOpacity={0.75}
        style={[styles.chip, value === item && styles.chipActive]}
        onPress={() => onChange(item)}
      >
        <Text style={[styles.chipText, value === item && styles.chipTextActive]}>{item}</Text>
      </TouchableOpacity>
    ))}
  </View>
);

// Simple toggle row for boolean targeting flags
const ToggleRow = ({ label, value, onToggle }) => (
  <TouchableOpacity activeOpacity={0.75} style={styles.toggleRow} onPress={onToggle}>
    <Text style={styles.toggleText}>{label}</Text>
    <View style={[styles.togglePill, value && styles.togglePillActive]}>
      <Text style={[styles.togglePillText, value && styles.togglePillTextActive]}>
        {value ? 'ON' : 'OFF'}
      </Text>
    </View>
  </TouchableOpacity>
);

const AdminCreateSurvey = ({ navigation }) => {
  const insets = useSafeAreaInsets();
  const { session } = useAuth();

  // Survey details
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [optionsText, setOptionsText] = useState('');
  const [imageAsset, setImageAsset] = useState(null);

  // Closing deadline (ISO string ya null)
  const [deadlinePreset, setDeadlinePreset] = useState('No deadline');
  const [closesAtInput, setClosesAtInput] = useState('');

  // Multi-group targeting (same as notice)
  const [useMultiGroups, setUseMultiGroups] = useState(false);
  const [groups, setGroups] = useState([createEmptyGroup()]);

  // Old targeting states
  const [departmentMode, setDepartmentMode] = useState('all');
  const [selectedDepartments, setSelectedDepartments] = useState([]);
  const [semesterFrom, setSemesterFrom] = useState('1st');
  const [semesterTo, setSemesterTo] = useState('8th');
  const [genderTarget, setGenderTarget] = useState('All');
  const [section, setSection] = useState('');

  // Alumni & student exclusions
  const [includeAlumni, setIncludeAlumni] = useState(false);
  const [excludeCurrentStudent, setExcludeCurrentStudent] = useState(false);
  const [alumniEmployment, setAlumniEmployment] = useState('Any');
  const [selectedTechs, setSelectedTechs] = useState([]);

  const [loading, setLoading] = useState(false);

  // Department toggle
  const handleToggleDepartment = (value) => {
    setSelectedDepartments((prev) =>
      prev.includes(value) ? prev.filter((d) => d !== value) : [...prev, value]
    );
  };

  // Tech toggle
  const handleToggleTech = (tech) => {
    setSelectedTechs((prev) =>
      prev.includes(tech) ? prev.filter((t) => t !== tech) : [...prev, tech]
    );
  };

  // Simple group helpers
  const addGroup = () => {
    setGroups((prev) => [...prev, createEmptyGroup()]);
  };

  const removeGroup = (index) => {
    setGroups((prev) => prev.filter((_, i) => i !== index));
  };

  const toggleGroupItem = (index, field, value) => {
    setGroups((prev) =>
      prev.map((g, i) => {
        if (i !== index) return g;
        const list = g[field];
        const nextList = list.includes(value)
          ? list.filter((item) => item !== value)
          : [...list, value];
        return { ...g, [field]: nextList };
      })
    );
  };

  const setGroupField = (index, field, value) => {
    setGroups((prev) =>
      prev.map((g, i) => (i === index ? { ...g, [field]: value } : g))
    );
  };

  // Preset dabane par closesAtInput ko future date se fill karein
  const handleSelectDeadlinePreset = (preset) => {
    setDeadlinePreset(preset.label);
    if (preset.days === null) {
      setClosesAtInput('');
      return;
    }
    const d = new Date(Date.now() + preset.days * 24 * 60 * 60 * 1000);
    setClosesAtInput(d.toISOString().slice(0, 16)); // YYYY-MM-DDTHH:mm
  };

  // Image ko upload karke final URL nikalne ka simple helper
  const resolveImageUrl = async () => {
    if (!imageAsset?.uri) return null;

    if (typeof surveyApi.uploadSurveyImage === 'function') {
      const uploaded = await surveyApi.uploadSurveyImage(imageAsset);
      return uploaded?.image_url || uploaded?.url || uploaded || null;
    }

    return imageAsset.uri;
  };

  // Submit survey
  const handleSubmit = async () => {
    const options = optionsText
      .split('\n')
      .map((o) => o.trim())
      .filter(Boolean);

    if (!title.trim()) {
      Alert.alert('Missing title', 'Please enter a survey title.');
      return;
    }
    if (options.length < 2) {
      Alert.alert('Need options', 'Please enter at least 2 options, one per line.');
      return;
    }
    if (!useMultiGroups && departmentMode !== 'all' && selectedDepartments.length === 0) {
      Alert.alert('Select departments', 'Choose at least one department, or pick "All departments".');
      return;
    }
    if (!session?.user?.id) {
      Alert.alert('Session error', 'Please log in again.');
      return;
    }

    // Parse deadline if provided
    let closesAtIso = null;
    if (closesAtInput.trim()) {
      const parsed = new Date(closesAtInput.trim());
      if (Number.isNaN(parsed.getTime())) {
        Alert.alert('Invalid deadline', 'Use format YYYY-MM-DDTHH:mm or clear it.');
        return;
      }
      closesAtIso = parsed.toISOString();
    }

    setLoading(true);
    try {
      const imageUrl = await resolveImageUrl();

      const targetAudiencePayload = useMultiGroups
        ? groups.map((g) => ({
            departments: g.departments,
            semesters: g.semesters,
            sections: g.sectionText
              .split(',')
              .map((s) => s.trim())
              .filter(Boolean),
            gender: g.gender,
            status: g.status,
            employment_status: g.employment_status,
            technologies: g.technologies,
          }))
        : null;

      await surveyApi.createSurvey({
        title: title.trim(),
        description: description.trim() || null,
        image_url: imageUrl,
        closes_at: closesAtIso,
        created_by: session.user.id,
        role: session.user.role || 'admin',
        options,
        department_mode: useMultiGroups ? 'all' : departmentMode,
        department_targets: useMultiGroups || departmentMode === 'all' ? [] : selectedDepartments,
        semester_from: useMultiGroups ? null : semesterFrom,
        semester_to: useMultiGroups ? null : semesterTo,
        gender: useMultiGroups ? 'All' : genderTarget,
        section: useMultiGroups ? null : (section.trim() || null),
        include_alumni: useMultiGroups ? false : includeAlumni,
        alumni_employment_status: useMultiGroups || alumniEmployment === 'Any' ? null : alumniEmployment,
        alumni_technologies: !useMultiGroups && includeAlumni ? selectedTechs : [],
        exclude_current_student: useMultiGroups ? false : excludeCurrentStudent,
        target_audience: targetAudiencePayload,
      });

      Alert.alert('Done', 'Survey created.');
      navigation.goBack();
    } catch (err) {
      Alert.alert('Error', err.message || 'Could not create survey.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={styles.container}>
      {/* Top Green Header Bar */}
      <View style={[styles.header, { paddingTop: insets.top + 12 }]}>
        <View style={styles.headerRow}>
          <TouchableOpacity
            activeOpacity={0.75}
            style={styles.backBtn}
            onPress={() => navigation.goBack()}
          >
            <Text style={styles.backArrow}>←</Text>
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Create Survey</Text>
          <View style={styles.headerSpacer} />
        </View>
      </View>

      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.flex}
      >
        <ScrollView
          contentContainerStyle={[styles.scrollContent, { paddingBottom: Math.max(insets.bottom, 20) + 32 }]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* Card 1: Survey Details + Image */}
          <View style={styles.card}>
            <Text style={styles.sectionHeading}>Survey Details</Text>

            <LabeledInput
              label="Title"
              value={title}
              onChangeText={setTitle}
              placeholder="e.g. Library opening hours"
            />

            <LabeledInput
              label="Description (optional)"
              value={description}
              onChangeText={setDescription}
              placeholder="Short note about this survey"
              multiline
              inputStyle={styles.smallMultiline}
            />

            <LabeledInput
              label="Options (one per line)"
              value={optionsText}
              onChangeText={setOptionsText}
              placeholder={'Open late\nKeep same'}
              multiline
              inputStyle={styles.multilineInput}
            />

            <Text style={styles.fieldLabel}>Cover Image</Text>
            <NoticeImagePicker image={imageAsset} onChange={setImageAsset} />
          </View>

          {/* Card 2: Closing Deadline */}
          <View style={styles.card}>
            <Text style={styles.sectionHeading}>Closing Deadline</Text>
            <Text style={styles.helperText}>
              Is time ke baad users vote nahi kar sakenge, sirf results dikhenge.
            </Text>

            <View style={styles.chipRow}>
              {DEADLINE_PRESETS.map((p) => (
                <TouchableOpacity
                  key={p.label}
                  activeOpacity={0.75}
                  style={[styles.chip, deadlinePreset === p.label && styles.chipActive]}
                  onPress={() => handleSelectDeadlinePreset(p)}
                >
                  <Text style={[styles.chipText, deadlinePreset === p.label && styles.chipTextActive]}>
                    {p.label}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <LabeledInput
              label="Closes at (optional)"
              value={closesAtInput}
              onChangeText={(val) => {
                setDeadlinePreset('Custom');
                setClosesAtInput(val);
              }}
              placeholder="2026-12-25T18:00"
            />
          </View>

          {/* Card 3: Targeting */}
          <View style={styles.card}>
            <Text style={styles.sectionHeading}>Who can see this survey?</Text>

            {/* Custom Target Groups Switch */}
            <View style={styles.switchRow}>
              <View style={styles.flex}>
                <Text style={styles.switchTitle}>Use Custom Target Groups</Text>
                <Text style={styles.helperTextNoMargin}>
                  Target 1 or more groups (disables the filters below)
                </Text>
              </View>
              <Switch
                value={useMultiGroups}
                trackColor={{ false: '#dcdcdc', true: COLORS.lightGreen }}
                thumbColor={useMultiGroups ? COLORS.primaryGreen : '#f4f3f4'}
                onValueChange={setUseMultiGroups}
              />
            </View>

            {useMultiGroups && (
              <View style={styles.groupsContainer}>
                {groups.map((group, index) => (
                  <View key={index} style={styles.groupBox}>
                    <View style={styles.groupHeaderRow}>
                      <Text style={styles.groupTitle}>Group {index + 1}</Text>
                      {groups.length > 1 && (
                        <TouchableOpacity onPress={() => removeGroup(index)}>
                          <Text style={styles.removeGroupText}>Remove</Text>
                        </TouchableOpacity>
                      )}
                    </View>

                    <Text style={styles.miniLabel}>Departments (empty = All)</Text>
                    <View style={styles.chipRow}>
                      {DEPT_OPTIONS.map((dept) => {
                        const active = group.departments.includes(dept);
                        return (
                          <TouchableOpacity
                            key={dept}
                            onPress={() => toggleGroupItem(index, 'departments', dept)}
                            style={[styles.chip, active && styles.chipActive]}
                          >
                            <Text style={[styles.chipText, active && styles.chipTextActive]}>
                              {dept}
                            </Text>
                          </TouchableOpacity>
                        );
                      })}
                    </View>

                    <Text style={styles.miniLabel}>Semesters (empty = All)</Text>
                    <View style={styles.chipRow}>
                      {SEMESTER_OPTIONS.map((sem) => {
                        const active = group.semesters.includes(sem);
                        return (
                          <TouchableOpacity
                            key={sem}
                            onPress={() => toggleGroupItem(index, 'semesters', sem)}
                            style={[styles.chip, active && styles.chipActive]}
                          >
                            <Text style={[styles.chipText, active && styles.chipTextActive]}>
                              {sem}
                            </Text>
                          </TouchableOpacity>
                        );
                      })}
                    </View>

                    <LabeledInput
                      label="Sections (comma separated, optional)"
                      value={group.sectionText}
                      onChangeText={(txt) => setGroupField(index, 'sectionText', txt)}
                      placeholder="e.g. A, B, 7B"
                    />

                    <Text style={styles.miniLabel}>Gender</Text>
                    <View style={styles.chipRow}>
                      {GENDER_OPTIONS.map((gOpt) => {
                        const active = group.gender === gOpt;
                        return (
                          <TouchableOpacity
                            key={gOpt}
                            onPress={() => setGroupField(index, 'gender', gOpt)}
                            style={[styles.chip, active && styles.chipActive]}
                          >
                            <Text style={[styles.chipText, active && styles.chipTextActive]}>
                              {gOpt}
                            </Text>
                          </TouchableOpacity>
                        );
                      })}
                    </View>

                    <Text style={styles.miniLabel}>Status (empty = Both)</Text>
                    <View style={styles.chipRow}>
                      {STATUS_OPTIONS.map((st) => {
                        const active = group.status.includes(st);
                        return (
                          <TouchableOpacity
                            key={st}
                            onPress={() => toggleGroupItem(index, 'status', st)}
                            style={[styles.chip, active && styles.chipActive]}
                          >
                            <Text style={[styles.chipText, active && styles.chipTextActive]}>
                              {st === 'alumni' ? 'Alumni' : 'Current Student'}
                            </Text>
                          </TouchableOpacity>
                        );
                      })}
                    </View>

                    <Text style={styles.miniLabel}>Employment Status (optional)</Text>
                    <View style={styles.chipRow}>
                      {GROUP_EMPLOYMENT_OPTIONS.map((emp) => {
                        const active = group.employment_status.includes(emp);
                        return (
                          <TouchableOpacity
                            key={emp}
                            onPress={() => toggleGroupItem(index, 'employment_status', emp)}
                            style={[styles.chip, active && styles.chipActive]}
                          >
                            <Text style={[styles.chipText, active && styles.chipTextActive]}>
                              {emp}
                            </Text>
                          </TouchableOpacity>
                        );
                      })}
                    </View>

                    <Text style={styles.miniLabel}>Technologies (optional)</Text>
                    <View style={styles.chipRow}>
                      {TECH_OPTIONS.map((tech) => {
                        const active = group.technologies.includes(tech);
                        return (
                          <TouchableOpacity
                            key={tech}
                            onPress={() => toggleGroupItem(index, 'technologies', tech)}
                            style={[styles.chip, active && styles.chipActive]}
                          >
                            <Text style={[styles.chipText, active && styles.chipTextActive]}>
                              {tech}
                            </Text>
                          </TouchableOpacity>
                        );
                      })}
                    </View>
                  </View>
                ))}

                <TouchableOpacity style={styles.addGroupBtn} onPress={addGroup}>
                  <Text style={styles.addGroupText}>+ Add Another Group</Text>
                </TouchableOpacity>
              </View>
            )}

            {/* Existing Filters — visible but disabled when Custom Target Groups is ON */}
            <View
              style={useMultiGroups && styles.disabledBlock}
              pointerEvents={useMultiGroups ? 'none' : 'auto'}
            >
              <DepartmentSelector
                mode={departmentMode}
                selected={selectedDepartments}
                onModeChange={setDepartmentMode}
                onToggle={handleToggleDepartment}
              />

              <Text style={styles.fieldLabel}>Semester from</Text>
              <ChipRow items={SEMESTER_OPTIONS} value={semesterFrom} onChange={setSemesterFrom} />

              <Text style={styles.fieldLabel}>Semester to</Text>
              <ChipRow items={SEMESTER_OPTIONS} value={semesterTo} onChange={setSemesterTo} />

              <Text style={styles.fieldLabel}>Gender</Text>
              <ChipRow items={GENDER_OPTIONS} value={genderTarget} onChange={setGenderTarget} />

              <LabeledInput
                label="Section (optional)"
                value={section}
                onChangeText={setSection}
                placeholder="e.g. A, B, Morning"
              />

              <ToggleRow
                label="Include Alumni"
                value={includeAlumni}
                onToggle={() => setIncludeAlumni((v) => !v)}
              />

              <ToggleRow
                label="Exclude Current Students"
                value={excludeCurrentStudent}
                onToggle={() => setExcludeCurrentStudent((v) => !v)}
              />

              {includeAlumni && !useMultiGroups ? (
                <>
                  <Text style={styles.fieldLabel}>Alumni Employment Status</Text>
                  <ChipRow
                    items={EMPLOYMENT_OPTIONS}
                    value={alumniEmployment}
                    onChange={setAlumniEmployment}
                  />

                  <Text style={styles.fieldLabel}>Alumni Technologies</Text>
                  <View style={styles.chipRow}>
                    {TECH_OPTIONS.map((tech) => {
                      const active = selectedTechs.includes(tech);
                      return (
                        <TouchableOpacity
                          key={tech}
                          activeOpacity={0.75}
                          style={[styles.chip, active && styles.chipActive]}
                          onPress={() => handleToggleTech(tech)}
                        >
                          <Text style={[styles.chipText, active && styles.chipTextActive]}>
                            {tech}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </>
              ) : null}
            </View>
          </View>

          <PillButton title="CREATE SURVEY" onPress={handleSubmit} loading={loading} />

          <TouchableOpacity
            activeOpacity={0.75}
            style={styles.cancelBtn}
            onPress={() => navigation.goBack()}
          >
            <Text style={styles.cancelText}>Cancel</Text>
          </TouchableOpacity>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  flex: { flex: 1 },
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
  sectionHeading: { fontSize: 15, fontWeight: '800', color: COLORS.textPrimary, marginBottom: 12 },
  helperText: { fontSize: 12, color: COLORS.textSubtitle, marginBottom: 10 },
  helperTextNoMargin: { fontSize: 12, color: COLORS.textSubtitle },
  disabledBlock: { opacity: 0.45 },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 12,
    marginBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.cardFill,
    gap: 10,
  },
  switchTitle: { fontSize: 14, fontWeight: '700', color: COLORS.textPrimary },
  groupsContainer: { marginBottom: 16 },
  groupBox: {
    backgroundColor: COLORS.background,
    borderRadius: 14,
    padding: 14,
    marginBottom: 12,
  },
  groupHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  groupTitle: { fontSize: 14, fontWeight: '800', color: COLORS.textPrimary },
  removeGroupText: { fontSize: 12, fontWeight: '700', color: COLORS.errorRed },
  miniLabel: { fontSize: 12, fontWeight: '700', color: COLORS.textSubtitle, marginTop: 10, marginBottom: 6 },
  addGroupBtn: {
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: COLORS.primaryGreen,
    alignItems: 'center',
  },
  addGroupText: { fontSize: 13, fontWeight: '700', color: COLORS.primaryGreen },
  fieldLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.textSubtitle,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginTop: 14,
    marginBottom: 7,
  },
  smallMultiline: { minHeight: 65, textAlignVertical: 'top' },
  multilineInput: { minHeight: 90, textAlignVertical: 'top' },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap' },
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
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: COLORS.cardFill,
    marginTop: 8,
  },
  toggleText: { fontSize: 14, fontWeight: '600', color: COLORS.textPrimary },
  togglePill: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 12,
    backgroundColor: COLORS.cardFill,
  },
  togglePillActive: { backgroundColor: COLORS.primaryGreen },
  togglePillText: { fontSize: 12, fontWeight: '700', color: COLORS.textSubtitle },
  togglePillTextActive: { color: COLORS.white },
  cancelBtn: { alignItems: 'center', paddingVertical: 12, marginTop: 4 },
  cancelText: { color: COLORS.textSubtitle, fontSize: 14, fontWeight: '600' },
});

export default AdminCreateSurvey;