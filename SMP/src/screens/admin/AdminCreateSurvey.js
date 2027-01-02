import React, { useState, useEffect } from 'react';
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
import DepartmentSelector from '../../components/DepartmentSelector';
import { useAuth } from '../../context/AuthContext';
import * as surveyApi from '../../api/surveyApi';
import * as advisorApi from '../../api/advisorApi';

// Targeting options
const DEPT_OPTIONS = ['CS', 'SE', 'AI'];
const SEMESTER_OPTIONS = ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th'];
const GENDER_OPTIONS = ['All', 'Male', 'Female'];
const STATUS_OPTIONS = [
  { label: 'Current Student', value: 'current' },
  { label: 'Alumni', value: 'alumni' },
];
const EMPLOYMENT_OPTIONS = ['Any', 'Employed', 'Self-Employed', 'Higher Studies', 'Job Seeker'];
const GROUP_EMPLOYMENT_OPTIONS = ['Employed', 'Self-Employed', 'Higher Studies', 'Job Seeker'];
const TECH_OPTIONS = [
  'Web Development',
  'Mobile App Development',
  'AI / Data Science',
  'UI / UX Design',
  'Full Stack Web/Mobile',
];

// Deadline quick presets (days from now; null = no deadline)
const DEADLINE_PRESETS = [
  { label: 'No deadline', days: null },
  { label: '1 day', days: 1 },
  { label: '3 days', days: 3 },
  { label: '7 days', days: 7 },
];

// CGPA parsing & validation helpers (0.00 - 4.00, inclusive)
const parseOptionalCgpa = (raw) => {
  if (raw === null || raw === undefined) return null;
  const trimmed = String(raw).trim();
  if (trimmed === '') return null;
  const num = Number(trimmed);
  return Number.isFinite(num) ? num : NaN;
};

const validateCgpaPair = (rawMin, rawMax, labelPrefix = '') => {
  const minVal = parseOptionalCgpa(rawMin);
  const maxVal = parseOptionalCgpa(rawMax);
  const prefix = labelPrefix ? `${labelPrefix}: ` : '';

  if (Number.isNaN(minVal) || (minVal !== null && (minVal < 0 || minVal > 4))) {
    return `${prefix}Min CGPA must be between 0.00 and 4.00.`;
  }
  if (Number.isNaN(maxVal) || (maxVal !== null && (maxVal < 0 || maxVal > 4))) {
    return `${prefix}Max CGPA must be between 0.00 and 4.00.`;
  }
  if (minVal !== null && maxVal !== null && minVal > maxVal) {
    return `${prefix}Min CGPA cannot be greater than Max CGPA.`;
  }
  return '';
};

// Creates one empty custom target group
const createEmptyGroup = () => ({
  departments: [],
  semesters: [],
  gender: 'All',
  status: [],
  employment_status: [],
  technologies: [],
  sectionText: '',
  min_cgpa: '',
  max_cgpa: '',
});

// Single-select chip row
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

// Multi-select chip row (supports plain strings or { label, value } objects)
const MultiChipRow = ({ items, selected, onToggle }) => (
  <View style={styles.chipRow}>
    {items.map((item) => {
      const value = typeof item === 'object' ? item.value : item;
      const label = typeof item === 'object' ? item.label : item;
      const active = selected.includes(value);
      return (
        <TouchableOpacity
          key={value}
          activeOpacity={0.75}
          style={[styles.chip, active && styles.chipActive]}
          onPress={() => onToggle(value)}
        >
          <Text style={[styles.chipText, active && styles.chipTextActive]}>{label}</Text>
        </TouchableOpacity>
      );
    })}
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

  const role = String(session?.user?.role || '').toLowerCase();
  const isTeacher = role === 'teacher';
  const userId = session?.user?.id;

  // Advisor section lookup (teachers only)
  const [advisorSection, setAdvisorSection] = useState(null);
  const [advisorOnly, setAdvisorOnly] = useState(false);

  // Survey details
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [optionsText, setOptionsText] = useState('');
  const [imageAsset, setImageAsset] = useState(null);

  // Closing deadline
  const [deadlinePreset, setDeadlinePreset] = useState('No deadline');
  const [closesAtInput, setClosesAtInput] = useState('');

  // Multi-group targeting
  const [useMultiGroups, setUseMultiGroups] = useState(false);
  const [groups, setGroups] = useState([createEmptyGroup()]);

  // Old targeting states
  const [departmentMode, setDepartmentMode] = useState('all');
  const [selectedDepartments, setSelectedDepartments] = useState([]);
  const [semesterFrom, setSemesterFrom] = useState('1st');
  const [semesterTo, setSemesterTo] = useState('8th');
  const [genderTarget, setGenderTarget] = useState('All');
  const [section, setSection] = useState('');
  const [minCgpa, setMinCgpa] = useState('');
  const [maxCgpa, setMaxCgpa] = useState('');

  // Validation errors (keyed by field/group)
  const [errors, setErrors] = useState({});

  // Alumni & student exclusions
  const [includeAlumni, setIncludeAlumni] = useState(false);
  const [excludeCurrentStudent, setExcludeCurrentStudent] = useState(false);
  const [alumniEmployment, setAlumniEmployment] = useState('Any');
  const [selectedTechs, setSelectedTechs] = useState([]);

  const [loading, setLoading] = useState(false);

  // Load assigned advisor section for teacher accounts
  useEffect(() => {
    let active = true;
    if (!isTeacher || !userId) {
      setAdvisorSection(null);
      setAdvisorOnly(false);
      return;
    }

    const getMyAdvisorSectionFn = advisorApi?.getMyAdvisorSection;
    if (typeof getMyAdvisorSectionFn !== 'function') {
      setAdvisorSection(null);
      setAdvisorOnly(false);
      return;
    }

    getMyAdvisorSectionFn(userId)
      .then((res) => {
        if (!active) return;
        const sec = res?.advisor_section || null;
        setAdvisorSection(sec);
        if (!sec) setAdvisorOnly(false);
      })
      .catch(() => {
        if (!active) return;
        setAdvisorSection(null);
        setAdvisorOnly(false);
      });

    return () => {
      active = false;
    };
  }, [isTeacher, userId]);

  const toggleItem = (setter, value) => {
    setter((prev) =>
      prev.includes(value) ? prev.filter((item) => item !== value) : [...prev, value]
    );
  };

  // Group helpers
  const addGroup = () => setGroups((prev) => [...prev, createEmptyGroup()]);
  const removeGroup = (index) => {
    setGroups((prev) => prev.filter((_, i) => i !== index));
    setErrors((prev) => {
      const next = { ...prev };
      delete next[`group_cgpa_${index}`];
      return next;
    });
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
    setGroups((prev) => prev.map((g, i) => (i === index ? { ...g, [field]: value } : g)));
    if (field === 'min_cgpa' || field === 'max_cgpa') {
      setErrors((prev) => {
        const next = { ...prev };
        delete next[`group_cgpa_${index}`];
        return next;
      });
    }
  };

  const handleToggleAdvisorOnly = (nextVal) => {
    setAdvisorOnly(nextVal);
    if (nextVal) {
      setUseMultiGroups(false);
      setErrors({});
    }
  };

  const handleToggleMultiGroups = (nextVal) => {
    if (advisorOnly && nextVal) return;
    setUseMultiGroups(nextVal);
    setErrors({});
  };

  // Deadline preset handler
  const handleSelectDeadlinePreset = (preset) => {
    setDeadlinePreset(preset.label);
    if (preset.days === null) {
      setClosesAtInput('');
      return;
    }
    const d = new Date(Date.now() + preset.days * 24 * 60 * 60 * 1000);
    setClosesAtInput(d.toISOString().slice(0, 16));
  };

  // Upload image if needed and return URL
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
    if (!userId) {
      Alert.alert('Session error', 'Please log in again.');
      return;
    }

    const effectiveAdvisorOnly = Boolean(isTeacher && advisorSection && advisorOnly);
    const effectiveMultiGroups = !effectiveAdvisorOnly && useMultiGroups;

    if (
      !effectiveAdvisorOnly &&
      !effectiveMultiGroups &&
      departmentMode !== 'all' &&
      selectedDepartments.length === 0
    ) {
      Alert.alert('Select departments', 'Choose at least one department, or pick "All departments".');
      return;
    }

    // Validate CGPA bounds when manual targeting is active
    const nextErrors = {};
    if (!effectiveAdvisorOnly) {
      if (effectiveMultiGroups) {
        groups.forEach((g, idx) => {
          const msg = validateCgpaPair(g.min_cgpa, g.max_cgpa, `Group ${idx + 1}`);
          if (msg) nextErrors[`group_cgpa_${idx}`] = msg;
        });
      } else {
        const msg = validateCgpaPair(minCgpa, maxCgpa);
        if (msg) nextErrors.cgpa = msg;
      }
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      const firstError = Object.values(nextErrors)[0];
      Alert.alert('Invalid CGPA', firstError);
      return;
    }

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

      const targetAudiencePayload = effectiveMultiGroups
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
            min_cgpa: parseOptionalCgpa(g.min_cgpa),
            max_cgpa: parseOptionalCgpa(g.max_cgpa),
          }))
        : null;

      await surveyApi.createSurvey({
        title: title.trim(),
        description: description.trim() || null,
        image_url: imageUrl,
        closes_at: closesAtIso,
        created_by: userId,
        role: session.user.role || 'admin',
        options,
        advisor_only: effectiveAdvisorOnly,
        department_mode: effectiveAdvisorOnly || effectiveMultiGroups ? 'all' : departmentMode,
        department_targets:
          effectiveAdvisorOnly || effectiveMultiGroups || departmentMode === 'all'
            ? []
            : selectedDepartments,
        semester_from: effectiveAdvisorOnly || effectiveMultiGroups ? null : semesterFrom,
        semester_to: effectiveAdvisorOnly || effectiveMultiGroups ? null : semesterTo,
        gender: effectiveAdvisorOnly || effectiveMultiGroups ? 'All' : genderTarget,
        section: effectiveAdvisorOnly || effectiveMultiGroups ? null : section.trim() || null,
        min_cgpa: effectiveAdvisorOnly || effectiveMultiGroups ? null : parseOptionalCgpa(minCgpa),
        max_cgpa: effectiveAdvisorOnly || effectiveMultiGroups ? null : parseOptionalCgpa(maxCgpa),
        include_alumni: effectiveAdvisorOnly || effectiveMultiGroups ? false : includeAlumni,
        alumni_employment_status:
          effectiveAdvisorOnly || effectiveMultiGroups || alumniEmployment === 'Any'
            ? null
            : alumniEmployment,
        alumni_technologies:
          !effectiveAdvisorOnly && !effectiveMultiGroups && includeAlumni ? selectedTechs : [],
        exclude_current_student:
          effectiveAdvisorOnly || effectiveMultiGroups ? false : excludeCurrentStudent,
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

  const lockManualTargeting = Boolean(isTeacher && advisorSection && advisorOnly);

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
          <Text style={styles.headerTitle}>Create Survey</Text>
          <View style={styles.headerSpacer} />
        </View>
      </View>

      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.flex}
      >
        <ScrollView
          contentContainerStyle={[
            styles.scrollContent,
            { paddingBottom: Math.max(insets.bottom, 20) + 32 },
          ]}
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
                  <Text
                    style={[styles.chipText, deadlinePreset === p.label && styles.chipTextActive]}
                  >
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

            {isTeacher && advisorSection ? (
              <View style={styles.advisorBanner}>
                <View style={styles.flex}>
                  <Text style={styles.advisorTitle}>Advisor Section Only</Text>
                  <Text style={styles.advisorSub}>
                    Lock to {advisorSection.department} · {advisorSection.semester} · Sec{' '}
                    {advisorSection.section}
                  </Text>
                </View>
                <Switch
                  value={advisorOnly}
                  trackColor={{ false: '#dcdcdc', true: COLORS.lightGreen }}
                  thumbColor={advisorOnly ? COLORS.primaryGreen : '#f4f3f4'}
                  onValueChange={handleToggleAdvisorOnly}
                />
              </View>
            ) : null}

            <View
              style={lockManualTargeting && styles.disabledBlock}
              pointerEvents={lockManualTargeting ? 'none' : 'auto'}
            >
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
                  onValueChange={handleToggleMultiGroups}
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
                      <MultiChipRow
                        items={DEPT_OPTIONS}
                        selected={group.departments}
                        onToggle={(val) => toggleGroupItem(index, 'departments', val)}
                      />

                      <Text style={styles.miniLabel}>Semesters (empty = All)</Text>
                      <MultiChipRow
                        items={SEMESTER_OPTIONS}
                        selected={group.semesters}
                        onToggle={(val) => toggleGroupItem(index, 'semesters', val)}
                      />

                      <LabeledInput
                        label="Sections (comma separated, optional)"
                        value={group.sectionText}
                        onChangeText={(txt) => setGroupField(index, 'sectionText', txt)}
                        placeholder="e.g. A, B, 7B"
                      />

                      <View style={styles.cgpaRow}>
                        <View style={styles.flex}>
                          <LabeledInput
                            label="Min CGPA (optional)"
                            value={group.min_cgpa}
                            onChangeText={(txt) => setGroupField(index, 'min_cgpa', txt)}
                            placeholder="e.g. 2.50"
                            keyboardType="decimal-pad"
                          />
                        </View>
                        <View style={styles.flex}>
                          <LabeledInput
                            label="Max CGPA (optional)"
                            value={group.max_cgpa}
                            onChangeText={(txt) => setGroupField(index, 'max_cgpa', txt)}
                            placeholder="e.g. 4.00"
                            keyboardType="decimal-pad"
                          />
                        </View>
                      </View>
                      {errors[`group_cgpa_${index}`] ? (
                        <Text style={styles.errorText}>{errors[`group_cgpa_${index}`]}</Text>
                      ) : null}

                      <Text style={styles.miniLabel}>Gender</Text>
                      <ChipRow
                        items={GENDER_OPTIONS}
                        value={group.gender}
                        onChange={(val) => setGroupField(index, 'gender', val)}
                      />

                      <Text style={styles.miniLabel}>Status (empty = Both)</Text>
                      <MultiChipRow
                        items={STATUS_OPTIONS}
                        selected={group.status}
                        onToggle={(val) => toggleGroupItem(index, 'status', val)}
                      />

                      <Text style={styles.miniLabel}>Employment Status (optional)</Text>
                      <MultiChipRow
                        items={GROUP_EMPLOYMENT_OPTIONS}
                        selected={group.employment_status}
                        onToggle={(val) => toggleGroupItem(index, 'employment_status', val)}
                      />

                      <Text style={styles.miniLabel}>Technologies (optional)</Text>
                      <MultiChipRow
                        items={TECH_OPTIONS}
                        selected={group.technologies}
                        onToggle={(val) => toggleGroupItem(index, 'technologies', val)}
                      />
                    </View>
                  ))}

                  <TouchableOpacity style={styles.addGroupBtn} onPress={addGroup}>
                    <Text style={styles.addGroupText}>+ Add Another Group</Text>
                  </TouchableOpacity>
                </View>
              )}

              {/* Existing Filters — disabled when Custom Target Groups or Advisor Only is ON */}
              <View
                style={useMultiGroups && styles.disabledBlock}
                pointerEvents={useMultiGroups ? 'none' : 'auto'}
              >
                <DepartmentSelector
                  mode={departmentMode}
                  selected={selectedDepartments}
                  onModeChange={setDepartmentMode}
                  onToggle={(val) => toggleItem(setSelectedDepartments, val)}
                />

                <Text style={styles.fieldLabel}>Semester from</Text>
                <ChipRow items={SEMESTER_OPTIONS} value={semesterFrom} onChange={setSemesterFrom} />

                <Text style={styles.fieldLabel}>Semester to</Text>
                <ChipRow items={SEMESTER_OPTIONS} value={semesterTo} onChange={setSemesterTo} />

                <View style={styles.cgpaRow}>
                  <View style={styles.flex}>
                    <LabeledInput
                      label="Min CGPA (optional)"
                      value={minCgpa}
                      onChangeText={(txt) => {
                        setMinCgpa(txt);
                        setErrors((prev) => ({ ...prev, cgpa: '' }));
                      }}
                      placeholder="e.g. 2.50"
                      keyboardType="decimal-pad"
                    />
                  </View>
                  <View style={styles.flex}>
                    <LabeledInput
                      label="Max CGPA (optional)"
                      value={maxCgpa}
                      onChangeText={(txt) => {
                        setMaxCgpa(txt);
                        setErrors((prev) => ({ ...prev, cgpa: '' }));
                      }}
                      placeholder="e.g. 4.00"
                      keyboardType="decimal-pad"
                    />
                  </View>
                </View>
                {errors.cgpa ? <Text style={styles.errorText}>{errors.cgpa}</Text> : null}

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

                {includeAlumni ? (
                  <>
                    <Text style={styles.fieldLabel}>Alumni Employment Status</Text>
                    <ChipRow
                      items={EMPLOYMENT_OPTIONS}
                      value={alumniEmployment}
                      onChange={setAlumniEmployment}
                    />

                    <Text style={styles.fieldLabel}>Alumni Technologies</Text>
                    <MultiChipRow
                      items={TECH_OPTIONS}
                      selected={selectedTechs}
                      onToggle={(val) => toggleItem(setSelectedTechs, val)}
                    />
                  </>
                ) : null}
              </View>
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
  advisorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#e8f5e9',
    borderRadius: 14,
    padding: 14,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: '#c8e6c9',
    gap: 12,
  },
  advisorTitle: { fontSize: 14, fontWeight: '800', color: '#1d7837' },
  advisorSub: { fontSize: 12, color: '#1b5e20', marginTop: 2 },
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
  cgpaRow: { flexDirection: 'row', gap: 10, marginTop: 4 },
  errorText: { fontSize: 12, color: COLORS.errorRed, fontWeight: '600', marginTop: 4 },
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