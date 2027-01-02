import React, { useState, useEffect, useCallback } from 'react';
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
  ActivityIndicator,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import DateTimePicker from '@react-native-community/datetimepicker';
import { COLORS } from '../../theme';
import { PillButton } from '../../components';
import { useAuth } from '../../context/AuthContext';
import * as noticeRequestApi from '../../api/noticeRequestApi';
import DepartmentSelector from '../../components/DepartmentSelector';
import NoticeImagePicker from '../../components/NoticeImagePicker';
import { uploadNoticeImage } from '../../utils/noticeImages';

const CATEGORIES = ['Academic', 'Facility', 'Event', 'Update'];
const DEPT_OPTIONS = ['CS', 'SE', 'AI'];
const BATCH_OPTIONS = ['21', '22', '23', '24', '25', '26'];
const SEMESTER_OPTIONS = ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th'];
const GENDER_OPTIONS = ['All', 'Male', 'Female'];
const STATUS_OPTIONS = [
  { label: 'Current Student', value: 'current' },
  { label: 'Alumni', value: 'alumni' },
];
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
const STUDENT_TECHNOLOGY_OPTIONS = [
  'React Native',
  'Flutter',
  'iOS',
  'Web',
  'Web Development',
  'Mobile App Development',
  'AI / Data Science',
  'Full Stack Web/Mobile',
  'UI / UX Design',
  'DevOps / Cloud',
  'Cyber Security',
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
  batches: [],
  semesters: [],
  sections: [],
  gender: 'All',
  status: [],
  employment_status: [],
  technologies: [],
  sectionText: '',
  min_cgpa: '',
  max_cgpa: '',
});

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

const ChipRow = ({ items, value, onChange }) => (
  <View style={styles.chipWrap}>
    {items.map((item) => {
      const active = value === item;
      return (
        <TouchableOpacity
          key={item}
          activeOpacity={0.75}
          onPress={() => onChange(item)}
          style={[styles.chip, active && styles.chipActive]}
        >
          <Text style={[styles.chipText, active && styles.chipTextActive]}>{item}</Text>
        </TouchableOpacity>
      );
    })}
  </View>
);

const MultiChipRow = ({ items, selected, onToggle, showCheck = false }) => (
  <View style={styles.chipWrap}>
    {items.map((item) => {
      const value = typeof item === 'object' ? item.value : item;
      const label = typeof item === 'object' ? item.label : item;
      const active = selected.includes(value);
      return (
        <TouchableOpacity
          key={value}
          activeOpacity={0.75}
          onPress={() => onToggle(value)}
          style={[styles.chip, active && styles.chipActive]}
        >
          <Text style={[styles.chipText, active && styles.chipTextActive]}>
            {showCheck && active ? `✓ ${label}` : label}
          </Text>
        </TouchableOpacity>
      );
    })}
  </View>
);

const DropdownModal = ({ visible, onClose, options, onSelect, selected, title: modalTitle }) => (
  <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
    <TouchableOpacity style={styles.modalBgOverlay} activeOpacity={1} onPress={onClose}>
      <TouchableOpacity activeOpacity={1} style={styles.dropdownModalBig} onPress={() => {}}>
        <Text style={styles.dropdownTitle}>{modalTitle}</Text>
        <View style={styles.divider} />
        <ScrollView showsVerticalScrollIndicator={false} style={styles.modalOptionList}>
          {options.map((opt) => (
            <TouchableOpacity
              key={opt}
              activeOpacity={0.75}
              style={[styles.dropdownOption, selected === opt && styles.dropdownOptionActive]}
              onPress={() => {
                onSelect(opt);
                onClose();
              }}
            >
              <Text style={[styles.dropdownOptionText, selected === opt && styles.dropdownOptionTextActive]}>
                {opt}
              </Text>
              {selected === opt && <Text style={styles.checkmark}>✓</Text>}
            </TouchableOpacity>
          ))}
        </ScrollView>
      </TouchableOpacity>
    </TouchableOpacity>
  </Modal>
);

const PostRequest = ({ navigation }) => {
  const insets = useSafeAreaInsets();
  const { session } = useAuth();

  const [activeTab, setActiveTab] = useState('form');
  const [rejectedRequests, setRejectedRequests] = useState([]);
  const [loadingRejected, setLoadingRejected] = useState(false);

  const [subject, setSubject] = useState('');
  const [category, setCategory] = useState('');
  const [description, setDescription] = useState('');
  const [image, setImage] = useState(null);
  const [noticeDate, setNoticeDate] = useState(null);
  const [showDatePicker, setShowDatePicker] = useState(false);

  const [isPriority, setIsPriority] = useState(false);
  const [disableComments, setDisableComments] = useState(false);

  // Feedback / review notice request options (for alumni Option A ownership flow)
  const [feedbackEnabled, setFeedbackEnabled] = useState(false);
  const [feedbackButtonLabel, setFeedbackButtonLabel] = useState('Give Feedback');
  const [feedbackQuestions, setFeedbackQuestions] = useState(['']);

  const [departmentMode, setDepartmentMode] = useState('all');
  const [selectedDepartments, setSelectedDepartments] = useState([]);
  const [selectedBatches, setSelectedBatches] = useState([]);
  const [selectedStudentTechs, setSelectedStudentTechs] = useState([]);
  const [semesterFrom, setSemesterFrom] = useState('1st');
  const [semesterTo, setSemesterTo] = useState('8th');
  const [genderTarget, setGenderTarget] = useState('All');
  const [sectionTarget, setSectionTarget] = useState('');
  const [minCgpa, setMinCgpa] = useState('');
  const [maxCgpa, setMaxCgpa] = useState('');

  const [excludeCurrentStudent, setExcludeCurrentStudent] = useState(false);
  const [includeAlumni, setIncludeAlumni] = useState(false);
  const [alumniEmploymentStatus, setAlumniEmploymentStatus] = useState('All');
  const [selectedAlumniTechs, setSelectedAlumniTechs] = useState([]);

  const [useMultiGroups, setUseMultiGroups] = useState(false);
  const [groups, setGroups] = useState([createEmptyGroup()]);

  const [showDropdown, setShowDropdown] = useState(false);
  const [showFromModal, setShowFromModal] = useState(false);
  const [showToModal, setShowToModal] = useState(false);
  const [showGenderModal, setShowGenderModal] = useState(false);
  const [showAlumniEmpModal, setShowAlumniEmpModal] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState({});

  const oldFiltersDisabled = useMultiGroups || excludeCurrentStudent;

  const toggleItem = (setter, value) => {
    setter((current) =>
      current.includes(value) ? current.filter((item) => item !== value) : [...current, value]
    );
  };

  const handleToggleExcludeCurrentStudent = () => {
    setExcludeCurrentStudent((prev) => {
      const nextVal = !prev;
      if (nextVal) {
        setDepartmentMode('all');
        setSelectedDepartments([]);
        setSelectedBatches([]);
        setSelectedStudentTechs([]);
        setSemesterFrom(null);
        setSemesterTo(null);
        setGenderTarget(null);
        setSectionTarget('');
        setMinCgpa('');
        setMaxCgpa('');
      } else {
        setSemesterFrom('1st');
        setSemesterTo('8th');
        setGenderTarget('All');
      }
      setErrors((e) => ({ ...e, department: '', cgpa: '' }));
      return nextVal;
    });
  };

  const addGroup = () => setGroups((prev) => [...prev, createEmptyGroup()]);
  const removeGroup = (index) => {
    setGroups((prev) => prev.filter((_, i) => i !== index));
    setErrors((e) => {
      const next = { ...e };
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
      setErrors((e) => ({ ...e, [`group_cgpa_${index}`]: '' }));
    }
  };

  const updateFeedbackQuestion = (index, text) => {
    setFeedbackQuestions((prev) => prev.map((q, i) => (i === index ? text : q)));
  };

  const addFeedbackQuestion = () => {
    setFeedbackQuestions((prev) => (prev.length >= 3 ? prev : [...prev, '']));
  };

  const removeFeedbackQuestion = (index) => {
    setFeedbackQuestions((prev) => {
      const next = prev.filter((_, i) => i !== index);
      return next.length > 0 ? next : [''];
    });
  };

  const loadRejectedRequests = useCallback(async () => {
    if (!session?.student?.id) return;
    setLoadingRejected(true);
    try {
      const data = await noticeRequestApi.getAllRequests({
        status: 'rejected',
        student_id: session.student.id,
      });

      const list = Array.isArray(data) ? data : [];
      const filtered = list.filter(
        (item) =>
          item.status === 'rejected' &&
          (!item.student_id || Number(item.student_id) === Number(session.student.id))
      );
      setRejectedRequests(filtered);
    } catch (err) {
      Alert.alert('Error', err.message || 'Could not load rejected notices.');
    } finally {
      setLoadingRejected(false);
    }
  }, [session?.student?.id]);

  useEffect(() => {
    if (activeTab === 'rejected') {
      loadRejectedRequests();
    }
  }, [activeTab, loadRejectedRequests]);

  const validate = () => {
    const e = {};
    if (!subject.trim()) e.subject = 'Subject is required.';
    if (!category) e.category = 'Please select a category.';
    if (
      !useMultiGroups &&
      !excludeCurrentStudent &&
      departmentMode === 'include' &&
      selectedDepartments.length === 0
    ) {
      e.department = 'Choose at least one department.';
    }
    if (!description.trim()) e.description = 'Description is required.';
    if (description.trim().length < 20) {
      e.description = 'Please provide more detail (min 20 characters).';
    }

    if (useMultiGroups) {
      groups.forEach((g, idx) => {
        const msg = validateCgpaPair(g.min_cgpa, g.max_cgpa, `Group ${idx + 1}`);
        if (msg) e[`group_cgpa_${idx}`] = msg;
      });
    } else if (!oldFiltersDisabled) {
      const msg = validateCgpaPair(minCgpa, maxCgpa);
      if (msg) e.cgpa = msg;
    }

    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const handleSubmit = async () => {
    if (!validate()) return;
    if (!session?.student?.id) {
      Alert.alert('Error', 'Missing student reference. Please log in again.');
      return;
    }
    setLoading(true);
    try {
      const image_url = await uploadNoticeImage(image);

      const targetAudiencePayload = useMultiGroups
        ? groups.map((g) => {
            const gMin = parseOptionalCgpa(g.min_cgpa);
            const gMax = parseOptionalCgpa(g.max_cgpa);
            return {
              departments: g.departments,
              batches: g.batches,
              semesters: g.semesters,
              sections: g.sectionText
                .split(',')
                .map((s) => s.trim())
                .filter(Boolean),
              gender: g.gender,
              status: g.status,
              employment_status: g.employment_status,
              technologies: g.technologies,
              min_cgpa: Number.isNaN(gMin) ? null : gMin,
              max_cgpa: Number.isNaN(gMax) ? null : gMax,
            };
          })
        : null;

      const parsedMinCgpa = !oldFiltersDisabled ? parseOptionalCgpa(minCgpa) : null;
      const parsedMaxCgpa = !oldFiltersDisabled ? parseOptionalCgpa(maxCgpa) : null;

      const cleanQuestions = feedbackEnabled
        ? feedbackQuestions.map((q) => q.trim()).filter(Boolean).slice(0, 3)
        : [];

      await noticeRequestApi.createRequest({
        student_id: session.student.id,
        title: subject.trim(),
        category,
        description: description.trim(),
        image_url,
        notice_date: noticeDate
          ? `${noticeDate.getFullYear()}-${String(noticeDate.getMonth() + 1).padStart(2, '0')}-${String(noticeDate.getDate()).padStart(2, '0')}`
          : null,
        is_priority: isPriority,
        comments_disabled: feedbackEnabled ? false : disableComments,
        feedback_enabled: feedbackEnabled,
        feedback_button_label: feedbackEnabled
          ? (feedbackButtonLabel.trim().slice(0, 60) || 'Give Feedback')
          : null,
        feedback_questions: cleanQuestions,
        department_mode: oldFiltersDisabled ? 'all' : departmentMode,
        department_targets: oldFiltersDisabled ? [] : selectedDepartments,
        batch_targets: oldFiltersDisabled ? [] : selectedBatches,
        student_technologies: oldFiltersDisabled ? [] : selectedStudentTechs,
        course_targets: [],
        semester_from: oldFiltersDisabled ? null : semesterFrom,
        semester_to: oldFiltersDisabled ? null : semesterTo,
        gender: oldFiltersDisabled ? null : genderTarget,
        section: oldFiltersDisabled ? null : sectionTarget.trim(),
        min_cgpa: Number.isNaN(parsedMinCgpa) ? null : parsedMinCgpa,
        max_cgpa: Number.isNaN(parsedMaxCgpa) ? null : parsedMaxCgpa,
        include_alumni: useMultiGroups ? false : includeAlumni,
        alumni_employment_status: !useMultiGroups && includeAlumni ? alumniEmploymentStatus : null,
        alumni_technologies: !useMultiGroups && includeAlumni ? selectedAlumniTechs : [],
        exclude_current_student: useMultiGroups ? false : excludeCurrentStudent,
        target_audience: targetAudiencePayload,
      });

      Alert.alert(
        'Request Submitted!',
        'Your request has been submitted and is pending admin review.',
        [{ text: 'OK', onPress: () => navigation.goBack() }]
      );
    } catch (err) {
      Alert.alert('Error', err.message || 'Could not submit request.');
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

          <Text style={styles.headerTitle}>New Request</Text>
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
            <Text style={styles.sectionHeading}>Request Details</Text>

            <View style={styles.fieldWrapper}>
              <Text style={styles.fieldLabel}>Subject</Text>
              <TextInput
                style={[styles.input, errors.subject && styles.inputError]}
                placeholder="Brief subject of your request..."
                placeholderTextColor={COLORS.placeholder}
                value={subject}
                onChangeText={(t) => {
                  setSubject(t);
                  setErrors((e) => ({ ...e, subject: '' }));
                }}
              />
              {errors.subject ? <Text style={styles.errorText}>{errors.subject}</Text> : null}
            </View>

            <View style={styles.fieldWrapper}>
              <Text style={styles.fieldLabel}>Category</Text>
              <TouchableOpacity
                activeOpacity={0.75}
                style={[styles.dropdown, errors.category && styles.inputError]}
                onPress={() => setShowDropdown(true)}
              >
                <Text style={category ? styles.dropdownSelected : styles.dropdownPlaceholder}>
                  {category || 'Select a category...'}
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
                  <Text style={styles.removeDateText}>Remove date</Text>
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

            <View style={[styles.fieldWrapper, styles.lastField]}>
              <Text style={styles.fieldLabel}>Description</Text>
              <TextInput
                style={[styles.input, styles.textarea, errors.description && styles.inputError]}
                placeholder="Describe your request in detail..."
                placeholderTextColor={COLORS.placeholder}
                value={description}
                onChangeText={(t) => {
                  setDescription(t);
                  setErrors((e) => ({ ...e, description: '' }));
                }}
                multiline
                numberOfLines={5}
                textAlignVertical="top"
              />
              <Text style={styles.charCount}>{description.length} characters</Text>
              {errors.description ? <Text style={styles.errorText}>{errors.description}</Text> : null}
            </View>
          </View>

          {/* Feedback & Review Notice Request Card */}
          <View style={styles.card}>
            <View style={styles.switchRow}>
              <View style={styles.flex}>
                <Text style={styles.sectionHeadingNoMargin}>Feedback & Review Notice</Text>
                <Text style={styles.helperSubtext}>
                  After admin approval, you can view feedback and review/reply on this notice
                </Text>
              </View>
              <Switch
                value={feedbackEnabled}
                trackColor={{ false: '#dcdcdc', true: COLORS.lightGreen }}
                thumbColor={feedbackEnabled ? COLORS.primaryGreen : '#f4f3f4'}
                onValueChange={(val) => {
                  setFeedbackEnabled(val);
                  if (val) setDisableComments(false);
                }}
              />
            </View>

            {feedbackEnabled && (
              <View style={styles.alumniBox}>
                <Text style={styles.miniLabel}>Button Label (Optional)</Text>
                <TextInput
                  style={styles.dropdownWhite}
                  placeholder="Give Feedback"
                  placeholderTextColor={COLORS.placeholder}
                  value={feedbackButtonLabel}
                  maxLength={60}
                  onChangeText={setFeedbackButtonLabel}
                />

                <Text style={styles.miniLabelSpaced}>Feedback Questions (Up to 3 · Optional)</Text>
                {feedbackQuestions.map((q, idx) => (
                  <View key={idx} style={styles.questionRow}>
                    <TextInput
                      style={[styles.dropdownWhite, styles.flex]}
                      placeholder={`Question ${idx + 1}...`}
                      placeholderTextColor={COLORS.placeholder}
                      value={q}
                      onChangeText={(txt) => updateFeedbackQuestion(idx, txt)}
                    />
                    {feedbackQuestions.length > 1 && (
                      <TouchableOpacity onPress={() => removeFeedbackQuestion(idx)}>
                        <Text style={styles.removeGroupText}>Remove</Text>
                      </TouchableOpacity>
                    )}
                  </View>
                ))}

                {feedbackQuestions.length < 3 && (
                  <TouchableOpacity style={styles.addGroupBtn} onPress={addFeedbackQuestion}>
                    <Text style={styles.addGroupText}>+ Add Question</Text>
                  </TouchableOpacity>
                )}
              </View>
            )}
          </View>

          <View style={styles.card}>
            <Text style={styles.sectionHeading}>Target Audience</Text>

            <View style={styles.fieldWrapper}>
              <View style={styles.switchRow}>
                <View style={styles.flex}>
                  <Text style={styles.sectionHeadingNoMargin}>Use Custom Target Groups</Text>
                  <Text style={styles.helperSubtext}>
                    Target 1 or more groups (disables the filters below)
                  </Text>
                </View>
                <Switch
                  value={useMultiGroups}
                  trackColor={{ false: '#dcdcdc', true: COLORS.lightGreen }}
                  thumbColor={useMultiGroups ? COLORS.primaryGreen : '#f4f3f4'}
                  onValueChange={(val) => {
                    setUseMultiGroups(val);
                    setErrors({});
                  }}
                />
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
                    <MultiChipRow
                      items={DEPT_OPTIONS}
                      selected={group.departments}
                      onToggle={(val) => toggleGroupItem(index, 'departments', val)}
                    />

                    <Text style={styles.miniLabelSpaced}>Batches (empty = All)</Text>
                    <MultiChipRow
                      items={BATCH_OPTIONS}
                      selected={group.batches}
                      onToggle={(val) => toggleGroupItem(index, 'batches', val)}
                    />

                    <Text style={styles.miniLabelSpaced}>Semesters (empty = All)</Text>
                    <MultiChipRow
                      items={SEMESTER_OPTIONS}
                      selected={group.semesters}
                      onToggle={(val) => toggleGroupItem(index, 'semesters', val)}
                    />

                    <Text style={styles.miniLabelSpaced}>Sections (comma separated, optional)</Text>
                    <TextInput
                      style={styles.input}
                      placeholder="e.g. A, B, 7B"
                      placeholderTextColor={COLORS.placeholder}
                      value={group.sectionText}
                      onChangeText={(txt) => setGroupField(index, 'sectionText', txt)}
                    />

                    <Text style={styles.miniLabelSpaced}>Gender</Text>
                    <ChipRow
                      items={GENDER_OPTIONS}
                      value={group.gender}
                      onChange={(val) => setGroupField(index, 'gender', val)}
                    />

                    <Text style={styles.miniLabelSpaced}>CGPA Range (optional)</Text>
                    <View style={styles.rowGap}>
                      <TextInput
                        style={[
                          styles.input,
                          styles.flex,
                          errors[`group_cgpa_${index}`] && styles.inputError,
                        ]}
                        placeholder="Min (e.g. 3.00)"
                        placeholderTextColor={COLORS.placeholder}
                        value={group.min_cgpa}
                        keyboardType="decimal-pad"
                        onChangeText={(txt) => setGroupField(index, 'min_cgpa', txt)}
                      />
                      <TextInput
                        style={[
                          styles.input,
                          styles.flex,
                          errors[`group_cgpa_${index}`] && styles.inputError,
                        ]}
                        placeholder="Max (e.g. 4.00)"
                        placeholderTextColor={COLORS.placeholder}
                        value={group.max_cgpa}
                        keyboardType="decimal-pad"
                        onChangeText={(txt) => setGroupField(index, 'max_cgpa', txt)}
                      />
                    </View>
                    {errors[`group_cgpa_${index}`] ? (
                      <Text style={styles.errorText}>{errors[`group_cgpa_${index}`]}</Text>
                    ) : null}

                    <Text style={styles.miniLabelSpaced}>Status (empty = Both)</Text>
                    <MultiChipRow
                      items={STATUS_OPTIONS}
                      selected={group.status}
                      onToggle={(val) => toggleGroupItem(index, 'status', val)}
                    />

                    <Text style={styles.miniLabelSpaced}>Employment Status (optional)</Text>
                    <MultiChipRow
                      items={GROUP_EMPLOYMENT_OPTIONS}
                      selected={group.employment_status}
                      onToggle={(val) => toggleGroupItem(index, 'employment_status', val)}
                    />

                    <Text style={styles.miniLabelSpaced}>Technologies (optional)</Text>
                    <MultiChipRow
                      items={STUDENT_TECHNOLOGY_OPTIONS}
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

            <View style={oldFiltersDisabled && styles.disabledBlock} pointerEvents={oldFiltersDisabled ? 'none' : 'auto'}>
              <View style={styles.fieldWrapper}>
                <Text style={styles.fieldLabel}>Target Departments</Text>
                <DepartmentSelector
                  mode={departmentMode}
                  selected={selectedDepartments}
                  onModeChange={setDepartmentMode}
                  onToggle={(val) => toggleItem(setSelectedDepartments, val)}
                />
                {errors.department ? <Text style={styles.errorText}>{errors.department}</Text> : null}
              </View>

              <View style={styles.fieldWrapper}>
                <Text style={styles.fieldLabel}>Target Batch (Optional · ARID Prefix)</Text>
                <MultiChipRow
                  items={BATCH_OPTIONS}
                  selected={selectedBatches}
                  onToggle={(val) => toggleItem(setSelectedBatches, val)}
                  showCheck
                />
              </View>

              <View style={styles.fieldWrapper}>
                <Text style={styles.fieldLabel}>Target Semester Range</Text>
                <View style={styles.rowGap}>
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
                <Text style={styles.fieldLabel}>
                  Student Technology Track (7th/8th Sem · Optional)
                </Text>
                <MultiChipRow
                  items={STUDENT_TECHNOLOGY_OPTIONS}
                  selected={selectedStudentTechs}
                  onToggle={(val) => toggleItem(setSelectedStudentTechs, val)}
                  showCheck
                />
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

              <View style={styles.fieldWrapper}>
                <Text style={styles.fieldLabel}>Target CGPA Range (Optional)</Text>
                <View style={styles.rowGap}>
                  <TextInput
                    style={[
                      styles.input,
                      styles.flex,
                      oldFiltersDisabled && styles.disabledInput,
                      errors.cgpa && styles.inputError,
                    ]}
                    placeholder="Min (e.g. 3.00)"
                    placeholderTextColor={COLORS.placeholder}
                    value={minCgpa}
                    editable={!oldFiltersDisabled}
                    keyboardType="decimal-pad"
                    onChangeText={(val) => {
                      setMinCgpa(val);
                      setErrors((e) => ({ ...e, cgpa: '' }));
                    }}
                  />
                  <TextInput
                    style={[
                      styles.input,
                      styles.flex,
                      oldFiltersDisabled && styles.disabledInput,
                      errors.cgpa && styles.inputError,
                    ]}
                    placeholder="Max (e.g. 4.00)"
                    placeholderTextColor={COLORS.placeholder}
                    value={maxCgpa}
                    editable={!oldFiltersDisabled}
                    keyboardType="decimal-pad"
                    onChangeText={(val) => {
                      setMaxCgpa(val);
                      setErrors((e) => ({ ...e, cgpa: '' }));
                    }}
                  />
                </View>
                {errors.cgpa ? <Text style={styles.errorText}>{errors.cgpa}</Text> : null}
              </View>
            </View>

            <View style={[styles.fieldWrapper, styles.lastField, useMultiGroups && styles.disabledBlock]} pointerEvents={useMultiGroups ? 'none' : 'auto'}>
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
                  Department, batch, semester, student technology, gender, section, and CGPA are cleared. Only alumni options remain active.
                </Text>
              ) : null}
            </View>
          </View>

          <View style={[styles.card, useMultiGroups && styles.disabledBlock]} pointerEvents={useMultiGroups ? 'none' : 'auto'}>
            <View style={styles.switchRow}>
              <View style={styles.flex}>
                <Text style={styles.sectionHeadingNoMargin}>Include Alumni</Text>
                <Text style={styles.helperSubtext}>
                  Filter alumni by employment status and technology track
                </Text>
              </View>
              <Switch
                value={includeAlumni}
                disabled={useMultiGroups}
                trackColor={{ false: '#dcdcdc', true: COLORS.lightGreen }}
                thumbColor={includeAlumni ? COLORS.primaryGreen : '#f4f3f4'}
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
                  style={styles.dropdownWhite}
                  onPress={() => setShowAlumniEmpModal(true)}
                >
                  <Text style={styles.dropdownSelected}>{alumniEmploymentStatus}</Text>
                  <Text style={styles.dropdownArrow}>▾</Text>
                </TouchableOpacity>

                <Text style={styles.miniLabelSpaced}>
                  Alumni Technology Track (Optional — select multiple)
                </Text>
                <MultiChipRow
                  items={ALUMNI_TECHNOLOGY_OPTIONS}
                  selected={selectedAlumniTechs}
                  onToggle={(val) => toggleItem(setSelectedAlumniTechs, val)}
                  showCheck
                />
              </View>
            )}
          </View>

          <TouchableOpacity
            activeOpacity={0.75}
            style={styles.disableCommentsRow}
            onPress={() => setIsPriority((prev) => !prev)}
          >
            <View style={[styles.checkboxBox, isPriority && styles.checkboxBoxChecked]}>
              {isPriority && <Text style={styles.checkboxTick}>✓</Text>}
            </View>
            <Text style={styles.disableCommentsLabel}>Priority Notice (Request pinning · max 4)</Text>
          </TouchableOpacity>

          <TouchableOpacity
            activeOpacity={0.75}
            style={[styles.disableCommentsRow, feedbackEnabled && styles.disabledBlock]}
            disabled={feedbackEnabled}
            onPress={() => setDisableComments((prev) => !prev)}
          >
            <View style={[styles.checkboxBox, disableComments && styles.checkboxBoxChecked]}>
              {disableComments && <Text style={styles.checkboxTick}>✓</Text>}
            </View>
            <Text style={styles.disableCommentsLabel}>disable comments</Text>
          </TouchableOpacity>

          <PillButton title="SUBMIT REQUEST" onPress={handleSubmit} loading={loading} />

          <TouchableOpacity
            activeOpacity={0.75}
            style={styles.cancelBtn}
            onPress={() => navigation.goBack()}
          >
            <Text style={styles.cancelText}>Cancel</Text>
          </TouchableOpacity>

          <View style={styles.tabBar}>
            <TouchableOpacity
              activeOpacity={0.8}
              style={[styles.tabBtn, activeTab === 'form' && styles.tabBtnActive]}
              onPress={() => setActiveTab('form')}
            >
              <Text style={[styles.tabText, activeTab === 'form' && styles.tabTextActive]}>
                Request Form
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              activeOpacity={0.8}
              style={[styles.tabBtn, activeTab === 'rejected' && styles.tabBtnActive]}
              onPress={() => setActiveTab('rejected')}
            >
              <Text style={[styles.tabText, activeTab === 'rejected' && styles.tabTextActive]}>
                Rejected notice
              </Text>
            </TouchableOpacity>
          </View>

          {activeTab === 'rejected' && (
            <View style={styles.rejectedSectionCard}>
              <View style={styles.rejectedHeaderRow}>
                <Text style={styles.rejectedSectionHeader}>Rejected notice</Text>
                <TouchableOpacity onPress={loadRejectedRequests} activeOpacity={0.75}>
                  <Text style={styles.refreshLink}>Refresh</Text>
                </TouchableOpacity>
              </View>
              <View style={styles.divider} />

              {loadingRejected ? (
                <View style={styles.centerBox}>
                  <ActivityIndicator size="small" color={COLORS.primaryGreen} />
                  <Text style={styles.loadingText}>Loading rejected notices...</Text>
                </View>
              ) : rejectedRequests.length === 0 ? (
                <View style={styles.centerBox}>
                  <Text style={styles.emptyText}>No rejected notice requests found.</Text>
                </View>
              ) : (
                rejectedRequests.map((item) => (
                  <View key={item.id} style={styles.rejectedItemCard}>
                    <View style={styles.rejectedTopRow}>
                      <Text style={styles.rejectedTitle}>{item.title}</Text>
                      <View style={styles.rejectedBadge}>
                        <Text style={styles.rejectedBadgeText}>REJECTED</Text>
                      </View>
                    </View>

                    {item.category ? (
                      <Text style={styles.rejectedMeta}>Category: {item.category}</Text>
                    ) : null}

                    {item.description ? (
                      <Text style={styles.rejectedDesc}>{item.description}</Text>
                    ) : null}

                    <View style={styles.reasonBox}>
                      <Text style={styles.reasonLabel}>Rejection Reason:</Text>
                      <Text style={styles.reasonText}>
                        {item.rejection_reason || 'No reason provided by admin.'}
                      </Text>
                    </View>
                  </View>
                ))
              )}
            </View>
          )}
        </ScrollView>
      </KeyboardAvoidingView>

      <DropdownModal
        visible={showDropdown}
        onClose={() => setShowDropdown(false)}
        options={CATEGORIES}
        onSelect={(cat) => {
          setCategory(cat);
          setErrors((e) => ({ ...e, category: '' }));
        }}
        selected={category}
        title="Select Category"
      />
      <DropdownModal
        visible={showFromModal}
        onClose={() => setShowFromModal(false)}
        options={SEMESTER_OPTIONS}
        onSelect={setSemesterFrom}
        selected={semesterFrom}
        title="From Semester"
      />
      <DropdownModal
        visible={showToModal}
        onClose={() => setShowToModal(false)}
        options={SEMESTER_OPTIONS}
        onSelect={setSemesterTo}
        selected={semesterTo}
        title="To Semester"
      />
      <DropdownModal
        visible={showGenderModal}
        onClose={() => setShowGenderModal(false)}
        options={GENDER_OPTIONS}
        onSelect={setGenderTarget}
        selected={genderTarget}
        title="Select Target Gender"
      />
      <DropdownModal
        visible={showAlumniEmpModal}
        onClose={() => setShowAlumniEmpModal(false)}
        options={ALUMNI_EMPLOYMENT_OPTIONS}
        onSelect={setAlumniEmploymentStatus}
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
  scrollContent: { paddingHorizontal: 16, paddingTop: 16 },
  card: { backgroundColor: COLORS.white, borderRadius: 18, padding: 18, marginBottom: 14, elevation: 2 },
  sectionHeading: { fontSize: 15, fontWeight: '800', color: COLORS.textPrimary, marginBottom: 14 },
  sectionHeadingNoMargin: { fontSize: 15, fontWeight: '800', color: COLORS.textPrimary, marginBottom: 2 },
  fieldWrapper: { marginBottom: 16 },
  lastField: { marginBottom: 0 },
  rowGap: { flexDirection: 'row', gap: 10 },
  questionRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 8 },
  disabledBlock: { opacity: 0.45 },
  disabledInput: { opacity: 0.5 },
  fieldLabel: { fontSize: 11, fontWeight: '700', color: COLORS.textSubtitle, textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 7 },
  helperSubtext: { fontSize: 12, color: COLORS.textSubtitle, lineHeight: 17 },
  removeDateBtn: { marginTop: 6 },
  removeDateText: { color: COLORS.textSubtitle, fontSize: 12, fontWeight: '600' },
  input: { backgroundColor: COLORS.cardFill, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12, fontSize: 14, color: COLORS.textPrimary },
  textarea: { minHeight: 112, textAlignVertical: 'top' },
  inputError: { borderColor: COLORS.errorRed, borderWidth: 1.5 },
  errorText: { fontSize: 12, color: COLORS.errorRed, marginTop: 5, fontWeight: '600' },
  charCount: { fontSize: 11, color: COLORS.placeholder, textAlign: 'right', marginTop: 5 },
  dropdown: { backgroundColor: COLORS.cardFill, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  dropdownWhite: { backgroundColor: COLORS.white, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', borderWidth: 1, borderColor: '#e5e5e5' },
  dropdownSelected: { fontSize: 14, color: COLORS.textPrimary, fontWeight: '500' },
  dropdownPlaceholder: { fontSize: 14, color: COLORS.placeholder },
  dropdownArrow: { fontSize: 15, color: COLORS.textSubtitle },
  excludeCheckboxRow: { flexDirection: 'row', alignItems: 'center', marginTop: 10, gap: 9 },
  disableCommentsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 4,
    marginBottom: 14,
  },
  disableCommentsLabel: { fontSize: 14, color: COLORS.textPrimary, fontWeight: '600' },
  checkboxBox: { width: 18, height: 18, borderRadius: 5, borderWidth: 1.5, borderColor: COLORS.textSubtitle, backgroundColor: COLORS.white, alignItems: 'center', justifyContent: 'center' },
  checkboxBoxChecked: { backgroundColor: COLORS.primaryGreen, borderColor: COLORS.primaryGreen },
  checkboxTick: { fontSize: 12, fontWeight: '800', color: COLORS.white, lineHeight: 14 },
  excludeCheckboxLabel: { fontSize: 13, color: COLORS.textPrimary, fontWeight: '600' },
  excludeHint: { fontSize: 12, color: COLORS.accentGreen, marginTop: 6, fontWeight: '500', lineHeight: 17 },
  switchRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  alumniBox: { marginTop: 14, padding: 14, borderRadius: 14, backgroundColor: COLORS.background },
  groupHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
  groupTitle: { fontSize: 14, fontWeight: '800', color: COLORS.textPrimary },
  removeGroupText: { fontSize: 12, fontWeight: '700', color: COLORS.errorRed },
  addGroupBtn: { marginTop: 12, paddingVertical: 12, borderRadius: 12, borderWidth: 1.5, borderColor: COLORS.accentGreen, alignItems: 'center' },
  addGroupText: { fontSize: 13, fontWeight: '700', color: COLORS.accentGreen },
  miniLabel: { fontSize: 12, fontWeight: '700', color: COLORS.textSubtitle, marginBottom: 8 },
  miniLabelSpaced: { fontSize: 12, fontWeight: '700', color: COLORS.textSubtitle, marginTop: 14, marginBottom: 8 },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 20, backgroundColor: COLORS.white, borderWidth: 1, borderColor: '#e0e0e0' },
  chipActive: { backgroundColor: COLORS.lightGreen, borderColor: COLORS.accentGreen },
  chipText: { fontSize: 12, fontWeight: '600', color: COLORS.textPrimary },
  chipTextActive: { color: COLORS.accentGreen, fontWeight: '700' },
  cancelBtn: { alignItems: 'center', paddingVertical: 12, marginTop: 4 },
  cancelText: { color: COLORS.textSubtitle, fontSize: 14, fontWeight: '600' },
  tabBar: { flexDirection: 'row', backgroundColor: COLORS.white, borderRadius: 14, padding: 4, marginTop: 10, marginBottom: 14, elevation: 2 },
  tabBtn: { flex: 1, paddingVertical: 11, borderRadius: 11, alignItems: 'center' },
  tabBtnActive: { backgroundColor: COLORS.primaryGreen },
  tabText: { fontSize: 13, fontWeight: '700', color: COLORS.textSubtitle },
  tabTextActive: { color: COLORS.white },
  rejectedSectionCard: { backgroundColor: COLORS.white, borderRadius: 18, padding: 18, marginBottom: 14, elevation: 2 },
  rejectedHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
  rejectedSectionHeader: { fontSize: 15, fontWeight: '800', color: COLORS.textPrimary },
  refreshLink: { fontSize: 13, fontWeight: '700', color: COLORS.accentGreen },
  centerBox: { paddingVertical: 24, alignItems: 'center' },
  loadingText: { fontSize: 12, color: COLORS.textSubtitle, marginTop: 8 },
  emptyText: { fontSize: 13, color: COLORS.textSubtitle, fontWeight: '600' },
  rejectedItemCard: { backgroundColor: COLORS.background, borderRadius: 14, padding: 14, marginTop: 12, borderWidth: 1, borderColor: '#e8e8e8' },
  rejectedTopRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  rejectedTitle: { flex: 1, fontSize: 15, fontWeight: '700', color: COLORS.textPrimary },
  rejectedBadge: { backgroundColor: '#fde8e8', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8 },
  rejectedBadgeText: { fontSize: 10, fontWeight: '800', color: COLORS.errorRed },
  rejectedMeta: { fontSize: 12, color: COLORS.textSubtitle, marginTop: 4, fontWeight: '600' },
  rejectedDesc: { fontSize: 13, color: COLORS.textPrimary, marginTop: 6, lineHeight: 19 },
  reasonBox: { marginTop: 10, padding: 10, borderRadius: 10, backgroundColor: '#fff5f5', borderLeftWidth: 3, borderLeftColor: COLORS.errorRed },
  reasonLabel: { fontSize: 11, fontWeight: '800', color: COLORS.errorRed, textTransform: 'uppercase', marginBottom: 3 },
  reasonText: { fontSize: 13, color: COLORS.textPrimary, fontWeight: '500' },
  modalBgOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.42)', justifyContent: 'center', alignItems: 'center', paddingHorizontal: 22 },
  dropdownModalBig: { backgroundColor: COLORS.white, borderRadius: 20, width: '100%', paddingTop: 8, paddingBottom: 6, elevation: 8 },
  modalOptionList: { maxHeight: 320 },
  dropdownTitle: { fontSize: 16, fontWeight: '800', color: COLORS.textPrimary, paddingHorizontal: 20, paddingVertical: 14 },
  divider: { height: 1, backgroundColor: COLORS.cardFill },
  dropdownOption: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20, paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: COLORS.cardFill },
  dropdownOptionActive: { backgroundColor: COLORS.lightGreen },
  dropdownOptionText: { fontSize: 14, color: COLORS.textPrimary },
  dropdownOptionTextActive: { color: COLORS.accentGreen, fontWeight: '700' },
  checkmark: { fontSize: 16, color: COLORS.accentGreen, fontWeight: '700' },
});

export default PostRequest;