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
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { COLORS } from '../../theme';
import { PillButton, LabeledInput } from '../../components';
import NoticeImagePicker from '../../components/NoticeImagePicker';
import { useAuth } from '../../context/AuthContext';
import * as surveyApi from '../../api/surveyApi';
import DepartmentSelector from '../../components/DepartmentSelector';

// Semester range ke options
const SEMESTER_OPTIONS = ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th'];

// Gender target ke options
const GENDER_OPTIONS = ['All', 'Male', 'Female'];

// Deadline quick presets (days from now; null = no deadline)
const DEADLINE_PRESETS = [
  { label: 'No deadline', days: null },
  { label: '1 day', days: 1 },
  { label: '3 days', days: 3 },
  { label: '7 days', days: 7 },
];

// Alumni employment options
const EMPLOYMENT_OPTIONS = ['Any', 'Employed', 'Self-Employed', 'Higher Studies', 'Job Seeker'];

// Alumni technology chips
const TECH_OPTIONS = ['React Native', 'Node.js', '.NET', 'SQL', 'Python'];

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

  // Targeting states (same as notice)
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
    if (departmentMode !== 'all' && selectedDepartments.length === 0) {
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

      await surveyApi.createSurvey({
        title: title.trim(),
        description: description.trim() || null,
        image_url: imageUrl,
        closes_at: closesAtIso,
        created_by: session.user.id,
        role: session.user.role || 'admin',
        options,
        department_mode: departmentMode,
        department_targets: departmentMode === 'all' ? [] : selectedDepartments,
        semester_from: semesterFrom,
        semester_to: semesterTo,
        gender: genderTarget,
        section: section.trim() || null,
        include_alumni: includeAlumni,
        alumni_employment_status: alumniEmployment === 'Any' ? null : alumniEmployment,
        alumni_technologies: includeAlumni ? selectedTechs : [],
        exclude_current_student: excludeCurrentStudent,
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

            {includeAlumni ? (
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