import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  Modal,
  Alert,
  TextInput,
  Switch,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { COLORS } from '../../theme';
import { PillButton } from '../../components';
import { useAuth } from '../../context/AuthContext';
import * as noticeApi from '../../api/noticeApi';
import DepartmentSelector from '../../components/DepartmentSelector';
import NoticeImagePicker from '../../components/NoticeImagePicker';
import { uploadNoticeImage } from '../../utils/noticeImages';
import DateTimePicker from '@react-native-community/datetimepicker';

const CATEGORY_OPTIONS = ['Academic', 'Facility', 'Event', 'Update'];
const DEPT_OPTIONS = ['CS', 'SE', 'AI'];
const SEMESTER_OPTIONS = ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th'];
const GENDER_OPTIONS = ['All', 'Male', 'Female'];
const STATUS_OPTIONS = ['current', 'alumni'];
const ALUMNI_EMPLOYMENT_OPTIONS = [
  'All',
  'Employed',
  'Unemployed',
  'Higher Studies',
  'Business / Freelancing',
];
const GROUP_EMPLOYMENT_OPTIONS = [
  'Employed',
  'Unemployed',
  'Higher Studies',
  'Business / Freelancing',
];
const ALUMNI_TECHNOLOGY_OPTIONS = [
  'Web Development',
  'Mobile App Development',
  'AI / Data Science',
  'Full Stack Web/Mobile',
  'UI / UX Design',
  'DevOps / Cloud',
  'Cyber Security',
];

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

const DropdownModal = ({ visible, onClose, options, onSelect, selected, title: modalTitle }) => (
  <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
    <TouchableOpacity style={styles.modalOverlay} activeOpacity={1} onPress={onClose}>
      <TouchableOpacity activeOpacity={1} style={styles.dropdownModal} onPress={() => {}}>
        <Text style={styles.dropdownTitle}>{modalTitle}</Text>
        <View style={styles.divider} />

        <ScrollView showsVerticalScrollIndicator={false} style={styles.dropdownScroll}>
          {options.map((opt) => {
            const isSelected = selected === opt;
            return (
              <TouchableOpacity
                key={opt}
                activeOpacity={0.75}
                style={[styles.dropdownOption, isSelected && styles.dropdownOptionActive]}
                onPress={() => {
                  onSelect(opt);
                  onClose();
                }}
              >
                <Text
                  style={[styles.dropdownOptionText, isSelected && styles.dropdownOptionTextActive]}
                >
                  {opt}
                </Text>
                {isSelected && <Text style={styles.checkmark}>✓</Text>}
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </TouchableOpacity>
    </TouchableOpacity>
  </Modal>
);

const AdminPostNotice = ({ navigation }) => {
  const insets = useSafeAreaInsets();
  const { session } = useAuth();

  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('');
  const [description, setDescription] = useState('');
  const [image, setImage] = useState(null);
  const [noticeDate, setNoticeDate] = useState(null);
  const [showDatePicker, setShowDatePicker] = useState(false);

  const [departmentMode, setDepartmentMode] = useState('all');
  const [selectedDepartments, setSelectedDepartments] = useState([]);
  const [semesterFrom, setSemesterFrom] = useState('1st');
  const [semesterTo, setSemesterTo] = useState('8th');
  const [genderTarget, setGenderTarget] = useState('All');
  const [sectionTarget, setSectionTarget] = useState('');

  const [excludeCurrentStudent, setExcludeCurrentStudent] = useState(false);

  const [includeAlumni, setIncludeAlumni] = useState(false);
  const [alumniEmploymentStatus, setAlumniEmploymentStatus] = useState('All');
  const [selectedAlumniTechs, setSelectedAlumniTechs] = useState([]);

  const [useMultiGroups, setUseMultiGroups] = useState(false);
  const [groups, setGroups] = useState([createEmptyGroup()]);

  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState({});

  const [showCategoryModal, setShowCategoryModal] = useState(false);
  const [showFromModal, setShowFromModal] = useState(false);
  const [showToModal, setShowToModal] = useState(false);
  const [showGenderModal, setShowGenderModal] = useState(false);
  const [showAlumniEmpModal, setShowAlumniEmpModal] = useState(false);

  const oldFiltersDisabled = useMultiGroups || excludeCurrentStudent;

  const handleToggleExcludeCurrentStudent = () => {
    setExcludeCurrentStudent((prev) => {
      const nextVal = !prev;
      if (nextVal) {
        setDepartmentMode('all');
        setSelectedDepartments([]);
        setSemesterFrom(null);
        setSemesterTo(null);
        setGenderTarget(null);
        setSectionTarget('');
      } else {
        setSemesterFrom('1st');
        setSemesterTo('8th');
        setGenderTarget('All');
      }
      return nextVal;
    });
  };

  const toggleDepartment = (code) =>
    setSelectedDepartments((current) =>
      current.includes(code) ? current.filter((item) => item !== code) : [...current, code]
    );

  const toggleAlumniTech = (tech) =>
    setSelectedAlumniTechs((current) =>
      current.includes(tech) ? current.filter((item) => item !== tech) : [...current, tech]
    );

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

  const validate = () => {
    const e = {};
    if (!title.trim()) e.title = 'Title is required.';
    if (!category) e.category = 'Select a category.';
    if (
      !useMultiGroups &&
      !excludeCurrentStudent &&
      departmentMode === 'include' &&
      selectedDepartments.length === 0
    ) {
      e.department = 'Choose at least one department.';
    }
    if (!description.trim()) {
      e.description = 'Description is required.';
    } else if (description.trim().length < 20) {
      e.description = 'Minimum 20 characters required.';
    }
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const handlePublish = async () => {
    if (!validate()) return;
    if (!session?.user?.id) {
      Alert.alert('Error', 'Missing admin reference. Please log in again.');
      return;
    }

    setLoading(true);
    try {
      const image_url = await uploadNoticeImage(image);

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

      await noticeApi.createNotice({
        posted_by: session.user.id,
        title: title.trim(),
        category,
        description: description.trim(),
        image_url,
        notice_date: noticeDate
          ? `${noticeDate.getFullYear()}-${String(noticeDate.getMonth() + 1).padStart(2, '0')}-${String(noticeDate.getDate()).padStart(2, '0')}`
          : null,
        department_mode: oldFiltersDisabled ? 'all' : departmentMode,
        department_targets: oldFiltersDisabled ? [] : selectedDepartments,
        course_targets: [],
        semester_from: oldFiltersDisabled ? null : semesterFrom,
        semester_to: oldFiltersDisabled ? null : semesterTo,
        gender: oldFiltersDisabled ? null : genderTarget,
        section: oldFiltersDisabled ? null : sectionTarget.trim(),
        include_alumni: useMultiGroups ? false : includeAlumni,
        alumni_employment_status: !useMultiGroups && includeAlumni ? alumniEmploymentStatus : null,
        alumni_technologies: !useMultiGroups && includeAlumni ? selectedAlumniTechs : [],
        exclude_current_student: useMultiGroups ? false : excludeCurrentStudent,
        target_audience: targetAudiencePayload,
      });

      Alert.alert(
        'Notice Published!',
        'Your notice has been published to the student portal.',
        [{ text: 'OK', onPress: () => navigation.goBack() }]
      );
    } catch (err) {
      Alert.alert('Error', err.message || 'Could not publish notice.');
    } finally {
      setLoading(false);
    }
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

          <Text style={styles.headerTitle}>Post Notice</Text>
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
          <View style={styles.card}>
            <View style={styles.fieldWrapper}>
              <Text style={styles.fieldLabel}>Notice Title</Text>
              <TextInput
                style={[styles.input, errors.title && styles.inputError]}
                placeholder="Enter a clear, descriptive title..."
                placeholderTextColor={COLORS.placeholder}
                value={title}
                onChangeText={(t) => {
                  setTitle(t);
                  setErrors((e) => ({ ...e, title: '' }));
                }}
              />
              {errors.title ? <Text style={styles.errorText}>{errors.title}</Text> : null}
            </View>

            <View style={styles.fieldWrapper}>
              <Text style={styles.fieldLabel}>Category</Text>
              <TouchableOpacity
                activeOpacity={0.75}
                style={[styles.dropdown, errors.category && styles.inputError]}
                onPress={() => setShowCategoryModal(true)}
              >
                <Text style={category ? styles.dropdownSelected : styles.dropdownPlaceholder}>
                  {category || 'Select category...'}
                </Text>
                <Text style={styles.dropdownArrow}>▾</Text>
              </TouchableOpacity>
              {errors.category ? <Text style={styles.errorText}>{errors.category}</Text> : null}
            </View>

            <View style={styles.fieldWrapper}>
              <Text style={styles.fieldLabel}>Event / Deadline Date (Optional)</Text>
              <TouchableOpacity
                activeOpacity={0.75}
                style={styles.dropdown}
                onPress={() => setShowDatePicker(true)}
              >
                <Text style={noticeDate ? styles.dropdownSelected : styles.dropdownPlaceholder}>
                  {noticeDate ? noticeDate.toLocaleDateString() : 'Choose event or deadline date'}
                </Text>
                <Text style={styles.dropdownArrow}>📅</Text>
              </TouchableOpacity>

              {noticeDate ? (
                <TouchableOpacity onPress={() => setNoticeDate(null)} style={styles.removeDateBtn}>
                  <Text style={styles.cancelText}>Remove date</Text>
                </TouchableOpacity>
              ) : null}

              {showDatePicker ? (
                <DateTimePicker
                  value={noticeDate || new Date()}
                  mode="date"
                  display={Platform.OS === 'ios' ? 'spinner' : 'default'}
                  minimumDate={new Date()}
                  onChange={(event, selectedDate) => {
                    if (Platform.OS !== 'ios') setShowDatePicker(false);
                    if (selectedDate) setNoticeDate(selectedDate);
                  }}
                />
              ) : null}
            </View>

            <View style={styles.fieldWrapper}>
              <Text style={styles.fieldLabel}>Notice Image (Optional)</Text>
              <NoticeImagePicker image={image} onChange={setImage} />
            </View>

            <View style={styles.fieldWrapper}>
              <Text style={styles.fieldLabel}>Description</Text>
              <TextInput
                style={[styles.input, styles.textarea, errors.description && styles.inputError]}
                placeholder="Write the full notice content here..."
                placeholderTextColor={COLORS.placeholder}
                value={description}
                onChangeText={(t) => {
                  setDescription(t);
                  setErrors((e) => ({ ...e, description: '' }));
                }}
                multiline
                numberOfLines={6}
                textAlignVertical="top"
              />
              <Text style={styles.charCount}>{description.length} characters</Text>
              {errors.description ? <Text style={styles.errorText}>{errors.description}</Text> : null}
            </View>

            {/* Multi-Group Targeting Switch */}
            <View style={styles.fieldWrapper}>
              <View style={styles.switchRow}>
                <View style={styles.switchTextCol}>
                  <Text style={[styles.fieldLabel, styles.switchLabel]}>
                    Use Custom Target Groups
                  </Text>
                  <Text style={styles.helperSubtext}>
                    Target 1 or more groups (disables the filters below)
                  </Text>
                </View>
                <Switch value={useMultiGroups} onValueChange={setUseMultiGroups} />
              </View>
            </View>

            {useMultiGroups && (
              <View style={styles.fieldWrapper}>
                {groups.map((group, index) => (
                  <View key={index} style={styles.alumniBox}>
                    <View style={styles.groupHeaderRow}>
                      <Text style={styles.groupTitle}>Group {index + 1}</Text>
                      {groups.length > 1 && (
                        <TouchableOpacity onPress={() => removeGroup(index)}>
                          <Text style={styles.removeGroupText}>Remove</Text>
                        </TouchableOpacity>
                      )}
                    </View>

                    <Text style={styles.miniLabel}>Departments (empty = All)</Text>
                    <View style={styles.chipWrap}>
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

                    <Text style={styles.miniLabelSpaced}>Semesters (empty = All)</Text>
                    <View style={styles.chipWrap}>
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

                    <Text style={styles.miniLabelSpaced}>Sections (comma separated, optional)</Text>
                    <TextInput
                      style={styles.input}
                      placeholder="e.g. A, B, 7B"
                      placeholderTextColor={COLORS.placeholder}
                      value={group.sectionText}
                      onChangeText={(txt) => setGroupField(index, 'sectionText', txt)}
                    />

                    <Text style={styles.miniLabelSpaced}>Gender</Text>
                    <View style={styles.chipWrap}>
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

                    <Text style={styles.miniLabelSpaced}>Status (empty = Both)</Text>
                    <View style={styles.chipWrap}>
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

                    <Text style={styles.miniLabelSpaced}>Employment Status (optional)</Text>
                    <View style={styles.chipWrap}>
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

                    <Text style={styles.miniLabelSpaced}>Technologies (optional)</Text>
                    <View style={styles.chipWrap}>
                      {ALUMNI_TECHNOLOGY_OPTIONS.map((tech) => {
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
            <View style={oldFiltersDisabled && styles.disabledBlock} pointerEvents={oldFiltersDisabled ? 'none' : 'auto'}>
              <View style={styles.fieldWrapper}>
                <Text style={styles.fieldLabel}>Target Departments</Text>
                <DepartmentSelector
                  mode={departmentMode}
                  selected={selectedDepartments}
                  onModeChange={setDepartmentMode}
                  onToggle={toggleDepartment}
                />
                {errors.department ? <Text style={styles.errorText}>{errors.department}</Text> : null}
              </View>

              <View style={styles.fieldWrapper}>
                <Text style={styles.fieldLabel}>Target Semester Range</Text>
                <View style={styles.rangeRow}>
                  <TouchableOpacity
                    activeOpacity={0.75}
                    disabled={oldFiltersDisabled}
                    style={[styles.dropdown, styles.flex]}
                    onPress={() => setShowFromModal(true)}
                  >
                    <Text style={semesterFrom ? styles.dropdownSelected : styles.dropdownPlaceholder}>
                      From: {semesterFrom || 'None'}
                    </Text>
                    <Text style={styles.dropdownArrow}>▾</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    activeOpacity={0.75}
                    disabled={oldFiltersDisabled}
                    style={[styles.dropdown, styles.flex]}
                    onPress={() => setShowToModal(true)}
                  >
                    <Text style={semesterTo ? styles.dropdownSelected : styles.dropdownPlaceholder}>
                      To: {semesterTo || 'None'}
                    </Text>
                    <Text style={styles.dropdownArrow}>▾</Text>
                  </TouchableOpacity>
                </View>
              </View>

              <View style={styles.fieldWrapper}>
                <Text style={styles.fieldLabel}>Target Gender</Text>
                <TouchableOpacity
                  activeOpacity={0.75}
                  disabled={oldFiltersDisabled}
                  style={styles.dropdown}
                  onPress={() => setShowGenderModal(true)}
                >
                  <Text style={genderTarget ? styles.dropdownSelected : styles.dropdownPlaceholder}>
                    {genderTarget || 'None'}
                  </Text>
                  <Text style={styles.dropdownArrow}>▾</Text>
                </TouchableOpacity>
              </View>

              <View style={styles.fieldWrapper}>
                <Text style={styles.fieldLabel}>Target Section (Optional)</Text>
                <TextInput
                  style={[styles.input, oldFiltersDisabled && styles.disabledInput]}
                  placeholder="e.g. 7B, 6A (Leave empty for all sections)"
                  placeholderTextColor={COLORS.placeholder}
                  value={sectionTarget}
                  editable={!oldFiltersDisabled}
                  onChangeText={setSectionTarget}
                />
              </View>
            </View>

            <View style={[styles.fieldWrapper, useMultiGroups && styles.disabledBlock]} pointerEvents={useMultiGroups ? 'none' : 'auto'}>
              <TouchableOpacity
                activeOpacity={0.75}
                style={styles.excludeCheckboxRow}
                onPress={handleToggleExcludeCurrentStudent}
              >
                <View style={[styles.checkboxBox, excludeCurrentStudent && styles.checkboxBoxChecked]}>
                  {excludeCurrentStudent && <Text style={styles.checkboxTick}>✓</Text>}
                </View>
                <Text style={styles.excludeCheckboxLabel}>exclude current student</Text>
              </TouchableOpacity>

              {excludeCurrentStudent ? (
                <Text style={styles.excludeHint}>
                  Department, semester, gender, and section filters are cleared. Only alumni options remain active.
                </Text>
              ) : null}
            </View>

            <View style={[styles.fieldWrapper, styles.lastField, useMultiGroups && styles.disabledBlock]} pointerEvents={useMultiGroups ? 'none' : 'auto'}>
              <View style={styles.switchRow}>
                <View style={styles.switchTextCol}>
                  <Text style={[styles.fieldLabel, styles.switchLabel]}>Include Alumni</Text>
                  <Text style={styles.helperSubtext}>
                    Target alumni by employment status & technology track
                  </Text>
                </View>

                <Switch
                  value={includeAlumni}
                  disabled={useMultiGroups}
                  onValueChange={(val) => {
                    setIncludeAlumni(val);
                    if (!val) {
                      setAlumniEmploymentStatus('All');
                      setSelectedAlumniTechs([]);
                    }
                  }}
                />
              </View>

              {includeAlumni && !useMultiGroups && (
                <View style={styles.alumniBox}>
                  <Text style={styles.miniLabel}>Alumni Employment Status</Text>
                  <TouchableOpacity
                    activeOpacity={0.75}
                    style={styles.dropdown}
                    onPress={() => setShowAlumniEmpModal(true)}
                  >
                    <Text style={styles.dropdownSelected}>{alumniEmploymentStatus}</Text>
                    <Text style={styles.dropdownArrow}>▾</Text>
                  </TouchableOpacity>

                  <Text style={styles.miniLabelSpaced}>
                    Alumni Technology Track (Optional — select multiple)
                  </Text>
                  <View style={styles.chipWrap}>
                    {ALUMNI_TECHNOLOGY_OPTIONS.map((tech) => {
                      const active = selectedAlumniTechs.includes(tech);
                      return (
                        <TouchableOpacity
                          key={tech}
                          activeOpacity={0.75}
                          onPress={() => toggleAlumniTech(tech)}
                          style={[styles.chip, active && styles.chipActive]}
                        >
                          <Text style={[styles.chipText, active && styles.chipTextActive]}>
                            {active ? `✓ ${tech}` : tech}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </View>
              )}
            </View>
          </View>

          <PillButton
            title="📢  PUBLISH NOTICE"
            onPress={handlePublish}
            loading={loading}
          />

          <TouchableOpacity
            activeOpacity={0.75}
            style={styles.cancelBtn}
            onPress={() => navigation.goBack()}
          >
            <Text style={styles.cancelText}>Cancel</Text>
          </TouchableOpacity>
        </ScrollView>
      </KeyboardAvoidingView>

      <DropdownModal
        visible={showFromModal}
        onClose={() => setShowFromModal(false)}
        options={SEMESTER_OPTIONS}
        onSelect={(val) => setSemesterFrom(val)}
        selected={semesterFrom}
        title="From Semester"
      />
      <DropdownModal
        visible={showToModal}
        onClose={() => setShowToModal(false)}
        options={SEMESTER_OPTIONS}
        onSelect={(val) => setSemesterTo(val)}
        selected={semesterTo}
        title="To Semester"
      />
      <DropdownModal
        visible={showCategoryModal}
        onClose={() => setShowCategoryModal(false)}
        options={CATEGORY_OPTIONS}
        onSelect={(val) => {
          setCategory(val);
          setErrors((e) => ({ ...e, category: '' }));
        }}
        selected={category}
        title="Select Category"
      />
      <DropdownModal
        visible={showGenderModal}
        onClose={() => setShowGenderModal(false)}
        options={GENDER_OPTIONS}
        onSelect={(val) => setGenderTarget(val)}
        selected={genderTarget}
        title="Select Target Gender"
      />
      <DropdownModal
        visible={showAlumniEmpModal}
        onClose={() => setShowAlumniEmpModal(false)}
        options={ALUMNI_EMPLOYMENT_OPTIONS}
        onSelect={(val) => setAlumniEmploymentStatus(val)}
        selected={alumniEmploymentStatus}
        title="Alumni Employment Status"
      />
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
  scrollContent: { paddingHorizontal: 16, paddingTop: 18 },
  card: { backgroundColor: COLORS.white, borderRadius: 18, padding: 18, marginBottom: 14, elevation: 2 },
  fieldWrapper: { marginBottom: 16 },
  lastField: { marginBottom: 4 },
  disabledBlock: { opacity: 0.45 },
  disabledInput: { opacity: 0.5 },
  fieldLabel: { fontSize: 12, fontWeight: '700', color: COLORS.textSubtitle, textTransform: 'uppercase', letterSpacing: 0.4, marginBottom: 7 },
  switchTextCol: { flex: 1, paddingRight: 10 },
  switchLabel: { marginBottom: 2 },
  helperSubtext: { fontSize: 12, color: COLORS.textSubtitle },
  input: { backgroundColor: COLORS.cardFill, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12, fontSize: 14, color: COLORS.textPrimary },
  textarea: { minHeight: 126, textAlignVertical: 'top' },
  inputError: { borderColor: COLORS.errorRed, borderWidth: 1.5 },
  errorText: { fontSize: 12, color: COLORS.errorRed, marginTop: 5, fontWeight: '600' },
  charCount: { fontSize: 11, color: COLORS.placeholder, textAlign: 'right', marginTop: 4 },
  dropdown: { backgroundColor: COLORS.cardFill, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  dropdownSelected: { fontSize: 14, color: COLORS.textPrimary, fontWeight: '500' },
  dropdownPlaceholder: { fontSize: 14, color: COLORS.placeholder },
  dropdownArrow: { fontSize: 15, color: COLORS.textSubtitle },
  removeDateBtn: { marginTop: 6, alignSelf: 'flex-start' },
  rangeRow: { flexDirection: 'row', gap: 10 },
  excludeCheckboxRow: { flexDirection: 'row', alignItems: 'center', marginTop: 12, gap: 8 },
  checkboxBox: { width: 18, height: 18, borderRadius: 4, borderWidth: 1.5, borderColor: COLORS.textSubtitle, backgroundColor: COLORS.white, alignItems: 'center', justifyContent: 'center' },
  checkboxBoxChecked: { backgroundColor: COLORS.primaryGreen, borderColor: COLORS.primaryGreen },
  checkboxTick: { fontSize: 12, fontWeight: '800', color: COLORS.white, lineHeight: 14 },
  excludeCheckboxLabel: { fontSize: 13, color: COLORS.textPrimary, fontWeight: '500' },
  excludeHint: { fontSize: 11, color: COLORS.accentGreen, marginTop: 6, fontWeight: '600', lineHeight: 16 },
  switchRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  alumniBox: { marginTop: 12, padding: 14, borderRadius: 14, backgroundColor: COLORS.background },
  groupHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
  groupTitle: { fontSize: 14, fontWeight: '800', color: COLORS.textPrimary },
  removeGroupText: { fontSize: 12, fontWeight: '700', color: COLORS.errorRed },
  addGroupBtn: { marginTop: 12, paddingVertical: 12, borderRadius: 12, borderWidth: 1.5, borderColor: COLORS.accentGreen, alignItems: 'center' },
  addGroupText: { fontSize: 13, fontWeight: '700', color: COLORS.accentGreen },
  miniLabel: { fontSize: 12, fontWeight: '700', color: COLORS.textSubtitle, marginBottom: 8 },
  miniLabelSpaced: { fontSize: 12, fontWeight: '700', color: COLORS.textSubtitle, marginTop: 14, marginBottom: 8 },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 20, backgroundColor: COLORS.white, borderWidth: 1, borderColor: '#dcdcdc' },
  chipActive: { backgroundColor: COLORS.lightGreen, borderColor: COLORS.accentGreen },
  chipText: { fontSize: 12, fontWeight: '600', color: COLORS.textPrimary },
  chipTextActive: { color: COLORS.accentGreen, fontWeight: '700' },
  cancelBtn: { alignItems: 'center', paddingVertical: 12, marginTop: 4 },
  cancelText: { color: COLORS.textSubtitle, fontSize: 14, fontWeight: '600' },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'center', alignItems: 'center', paddingHorizontal: 22 },
  dropdownModal: { backgroundColor: COLORS.white, borderRadius: 20, width: '100%', paddingTop: 8, paddingBottom: 6, elevation: 8 },
  dropdownTitle: { fontSize: 16, fontWeight: '800', color: COLORS.textPrimary, paddingHorizontal: 20, paddingVertical: 13 },
  divider: { height: 1, backgroundColor: COLORS.cardFill },
  dropdownScroll: { maxHeight: 320 },
  dropdownOption: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20, paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: COLORS.cardFill },
  dropdownOptionActive: { backgroundColor: COLORS.lightGreen },
  dropdownOptionText: { fontSize: 14, color: COLORS.textPrimary },
  dropdownOptionTextActive: { color: COLORS.accentGreen, fontWeight: '700' },
  checkmark: { fontSize: 15, color: COLORS.accentGreen, fontWeight: '700' },
});

export default AdminPostNotice;