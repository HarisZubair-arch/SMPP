import React, { useState, useEffect } from 'react';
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
import * as advisorApi from '../../api/advisorApi';
import DepartmentSelector from '../../components/DepartmentSelector';
import NoticeImagePicker from '../../components/NoticeImagePicker';
import { getNoticeImageUrl, uploadNoticeImage } from '../../utils/noticeImages';
import DateTimePicker from '@react-native-community/datetimepicker';

// Dropdown and chip option lists used across the notice composer
const CATEGORY_OPTIONS = ['Academic', 'Facility', 'Event', 'Update'];
const DEPT_OPTIONS = ['CS', 'SE', 'AI'];
const BATCH_OPTIONS = ['21', '22', '23', '24', '25', '26'];
const SEMESTER_OPTIONS = ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th'];
const GENDER_OPTIONS = ['All', 'Male', 'Female'];
const FEEDBACK_BUTTON_PRESETS = ['I Applied', 'I Attended', 'I Registered'];
const MAX_FEEDBACK_QUESTIONS = 3;
const ALERT_LEAD_OPTIONS = [
  { label: 'No Alert', value: 'none' },
  { label: '1 Day Before', value: '1_day' },
  { label: '1 Week Before', value: '1_week' },
];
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

// Factory for a single OR-group inside target_audience (AND rules apply within a group)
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

const parseJsonArray = (val) => {
  if (!val) return [];
  if (Array.isArray(val)) return val;
  try {
    const parsed = JSON.parse(val);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

const normalizeFeedbackQuestionInputs = (val) => {
  const list = parseJsonArray(val)
    .map((q) => (typeof q === 'string' ? q : String(q?.question || q || '')))
    .map((q) => q.trim())
    .filter(Boolean)
    .slice(0, MAX_FEEDBACK_QUESTIONS);
  return list.length > 0 ? list : [''];
};

const toBoolFlag = (val) => val === true || val === 1 || val === '1';

const parseDateTimeValue = (val) => {
  if (!val) return null;
  if (val instanceof Date) return Number.isNaN(val.getTime()) ? null : new Date(val.getTime());
  const str = String(val).trim();
  const dateOnlyMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(str);
  if (dateOnlyMatch) {
    return new Date(
      Number(dateOnlyMatch[1]),
      Number(dateOnlyMatch[2]) - 1,
      Number(dateOnlyMatch[3]),
      12,
      0,
      0
    );
  }
  const d = new Date(str);
  return Number.isNaN(d.getTime()) ? null : d;
};

// Formats a Date in Pakistan local time (PKT, 12-hour AM/PM)
const formatPktDateTime = (date) => {
  if (!date) return '';
  try {
    return `${date.toLocaleString('en-US', {
      timeZone: 'Asia/Karachi',
      month: 'short',
      day: '2-digit',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    })} PKT`;
  } catch {
    return date.toLocaleString();
  }
};

// Returns 'AM' or 'PM' for a Date in Asia/Karachi
const getPktPeriod = (date) => {
  if (!date) return 'AM';
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: 'Asia/Karachi',
      hour: 'numeric',
      hour12: true,
    }).formatToParts(date);
    const period = parts.find((p) => p.type === 'dayPeriod')?.value;
    return period === 'PM' ? 'PM' : 'AM';
  } catch {
    return date.getHours() >= 12 ? 'PM' : 'AM';
  }
};

// Switches AM/PM while preserving the 12-hour clock value
const applyPeriodToDate = (date, nextPeriod) => {
  const base = date ? new Date(date.getTime()) : new Date();
  const currentPeriod = getPktPeriod(base);
  if (currentPeriod === nextPeriod) return base;
  const shiftMs = nextPeriod === 'PM' ? 12 * 60 * 60 * 1000 : -12 * 60 * 60 * 1000;
  return new Date(base.getTime() + shiftMs);
};

// Computes alert_at from deadline + lead option ('1_day' | '1_week' | 'none')
const computeAlertAt = (deadlineDate, alertBefore) => {
  if (!deadlineDate || !alertBefore || alertBefore === 'none') return null;
  const offsetDays = alertBefore === '1_week' ? 7 : alertBefore === '1_day' ? 1 : 0;
  if (!offsetDays) return null;
  return new Date(deadlineDate.getTime() - offsetDays * 24 * 60 * 60 * 1000).toISOString();
};

// Converts an optional CGPA text input to a finite number or null
const parseOptionalCgpa = (raw) => {
  if (raw === null || raw === undefined) return null;
  const trimmed = String(raw).trim();
  if (trimmed === '') return null;
  const num = Number(trimmed);
  return Number.isFinite(num) ? num : NaN;
};

// Validates a (min, max) CGPA pair and returns an error message or empty string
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
      const val = typeof item === 'object' ? item.value : item;
      const label = typeof item === 'object' ? item.label : item;
      const active = value === val;
      return (
        <TouchableOpacity
          key={val}
          activeOpacity={0.75}
          onPress={() => onChange(val)}
          style={[styles.chip, active && styles.chipActive]}
        >
          <Text style={[styles.chipText, active && styles.chipTextActive]}>{label}</Text>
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

const AdminPostNotice = ({ navigation, route }) => {
  const insets = useSafeAreaInsets();
  const { session } = useAuth();

  const editNotice = route?.params?.editNotice || null;
  const isEditing = Boolean(editNotice?.id);

  const role = String(session?.user?.role || '').toLowerCase();
  const isTeacher = role === 'teacher';
  const userId = session?.user?.id;

  // Advisor section lookup (teachers only)
  const [advisorSection, setAdvisorSection] = useState(null);
  const [advisorOnly, setAdvisorOnly] = useState(false);

  // Core notice content & optional media/schedule state (PKT 12-hour AM/PM)
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('');
  const [description, setDescription] = useState('');
  const [image, setImage] = useState(null);
  const [existingImageUrl, setExistingImageUrl] = useState(null);

  const [noticeDate, setNoticeDate] = useState(null);
  const [pickerTarget, setPickerTarget] = useState(null);
  const [alertBefore, setAlertBefore] = useState('none');
  const [expiresAt, setExpiresAt] = useState(null);

  // Comment moderation, pin, and two-way feedback configuration
  const [disableComments, setDisableComments] = useState(false);
  const [isPinned, setIsPinned] = useState(false);
  const [feedbackEnabled, setFeedbackEnabled] = useState(false);
  const [feedbackButtonLabel, setFeedbackButtonLabel] = useState('I Applied');
  const [feedbackQuestions, setFeedbackQuestions] = useState(['']);

  // Legacy single-rule audience targeting state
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

  // Alumni-only override flag
  const [excludeCurrentStudent, setExcludeCurrentStudent] = useState(false);

  // Alumni targeting options
  const [includeAlumni, setIncludeAlumni] = useState(false);
  const [alumniEmploymentStatus, setAlumniEmploymentStatus] = useState('All');
  const [selectedAlumniTechs, setSelectedAlumniTechs] = useState([]);

  // Multi-group OR targeting state
  const [useMultiGroups, setUseMultiGroups] = useState(false);
  const [groups, setGroups] = useState([createEmptyGroup()]);

  // Submission & validation UI state
  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState({});

  // Modal visibility flags
  const [showCategoryModal, setShowCategoryModal] = useState(false);
  const [showFromModal, setShowFromModal] = useState(false);
  const [showToModal, setShowToModal] = useState(false);
  const [showGenderModal, setShowGenderModal] = useState(false);
  const [showAlumniEmpModal, setShowAlumniEmpModal] = useState(false);

  // Pre-fill form when editing an existing notice
  useEffect(() => {
    if (!editNotice) {
      setExistingImageUrl(null);
      return;
    }

    setTitle(editNotice.title || '');
    setCategory(editNotice.category || '');
    setDescription(editNotice.description || '');
    setNoticeDate(parseDateTimeValue(editNotice.notice_date));
    setAlertBefore(editNotice.alert_before || 'none');
    setExpiresAt(parseDateTimeValue(editNotice.expires_at));
    setImage(null);
    setExistingImageUrl(editNotice.image_url || null);

    setDisableComments(toBoolFlag(editNotice.comments_disabled));
    setIsPinned(toBoolFlag(editNotice.is_pinned));

    const fbEnabled = toBoolFlag(editNotice.feedback_enabled);
    setFeedbackEnabled(fbEnabled);
    setFeedbackButtonLabel(editNotice.feedback_button_label || 'I Applied');
    setFeedbackQuestions(normalizeFeedbackQuestionInputs(editNotice.feedback_questions));

    const parsedGroups = parseJsonArray(editNotice.target_audience);
    if (parsedGroups.length > 0 && typeof parsedGroups[0] === 'object') {
      setUseMultiGroups(true);
      setGroups(
        parsedGroups.map((g) => {
          const secs = parseJsonArray(g.sections);
          return {
            departments: parseJsonArray(g.departments),
            batches: parseJsonArray(g.batches),
            semesters: parseJsonArray(g.semesters),
            sections: secs,
            gender: g.gender || 'All',
            status: parseJsonArray(g.status),
            employment_status: parseJsonArray(g.employment_status),
            technologies: parseJsonArray(g.technologies),
            sectionText: secs.join(', '),
            min_cgpa: g.min_cgpa !== null && g.min_cgpa !== undefined ? String(g.min_cgpa) : '',
            max_cgpa: g.max_cgpa !== null && g.max_cgpa !== undefined ? String(g.max_cgpa) : '',
          };
        })
      );
    } else {
      setUseMultiGroups(false);
      setGroups([createEmptyGroup()]);
    }

    const exclStudent = toBoolFlag(editNotice.exclude_current_student);
    setExcludeCurrentStudent(exclStudent);
    setDepartmentMode(editNotice.department_mode || 'all');
    setSelectedDepartments(parseJsonArray(editNotice.department_targets));
    setSelectedBatches(exclStudent ? [] : parseJsonArray(editNotice.batch_targets));
    setSelectedStudentTechs(exclStudent ? [] : parseJsonArray(editNotice.student_technologies));
    setSemesterFrom(editNotice.semester_from || (exclStudent ? null : '1st'));
    setSemesterTo(editNotice.semester_to || (exclStudent ? null : '8th'));
    setGenderTarget(editNotice.gender || (exclStudent ? null : 'All'));
    setSectionTarget(editNotice.section || '');
    setMinCgpa(
      editNotice.min_cgpa !== null && editNotice.min_cgpa !== undefined
        ? String(editNotice.min_cgpa)
        : ''
    );
    setMaxCgpa(
      editNotice.max_cgpa !== null && editNotice.max_cgpa !== undefined
        ? String(editNotice.max_cgpa)
        : ''
    );

    const hasAlumni = toBoolFlag(editNotice.include_alumni);
    setIncludeAlumni(hasAlumni);
    setAlumniEmploymentStatus(editNotice.alumni_employment_status || 'All');
    setSelectedAlumniTechs(parseJsonArray(editNotice.alumni_technologies));
    setAdvisorOnly(false);
    setErrors({});
  }, [editNotice]);

  // Load assigned advisor section for teacher accounts (create mode only)
  useEffect(() => {
    let active = true;
    if (isEditing || !isTeacher || !userId) {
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
  }, [isEditing, isTeacher, userId]);

  const effectiveAdvisorOnly = Boolean(!isEditing && isTeacher && advisorSection && advisorOnly);
  const effectiveMultiGroups = !effectiveAdvisorOnly && useMultiGroups;
  const oldFiltersDisabled = effectiveAdvisorOnly || effectiveMultiGroups || excludeCurrentStudent;

  const mergeDateAndTime = (baseDate, pickedValue, mode) => {
    const current = baseDate ? new Date(baseDate.getTime()) : new Date();
    const picked = new Date(pickedValue.getTime());
    if (mode === 'date') {
      current.setFullYear(picked.getFullYear(), picked.getMonth(), picked.getDate());
    } else {
      current.setHours(picked.getHours(), picked.getMinutes(), 0, 0);
    }
    return current;
  };

  const handlePickerChange = (event, selectedValue) => {
    const currentTarget = pickerTarget;
    if (Platform.OS !== 'ios') setPickerTarget(null);
    if (event?.type === 'dismissed' || !selectedValue) return;

    if (currentTarget === 'deadline_date') {
      setNoticeDate((prev) => mergeDateAndTime(prev, selectedValue, 'date'));
      setErrors((e) => ({ ...e, schedule: '' }));
    } else if (currentTarget === 'deadline_time') {
      setNoticeDate((prev) => mergeDateAndTime(prev, selectedValue, 'time'));
      setErrors((e) => ({ ...e, schedule: '' }));
    } else if (currentTarget === 'expire_date') {
      setExpiresAt((prev) => mergeDateAndTime(prev, selectedValue, 'date'));
      setErrors((e) => ({ ...e, schedule: '' }));
    } else if (currentTarget === 'expire_time') {
      setExpiresAt((prev) => mergeDateAndTime(prev, selectedValue, 'time'));
      setErrors((e) => ({ ...e, schedule: '' }));
    }
  };

  const toggleItem = (setter, value) => {
    setter((current) =>
      current.includes(value) ? current.filter((item) => item !== value) : [...current, value]
    );
  };

  const handleFeedbackQuestionChange = (index, text) => {
    setFeedbackQuestions((prev) => prev.map((q, i) => (i === index ? text : q)));
  };

  const handleAddFeedbackQuestion = () => {
    setFeedbackQuestions((prev) =>
      prev.length >= MAX_FEEDBACK_QUESTIONS ? prev : [...prev, '']
    );
  };

  const handleRemoveFeedbackQuestion = (index) => {
    setFeedbackQuestions((prev) => {
      const next = prev.filter((_, i) => i !== index);
      return next.length > 0 ? next : [''];
    });
  };

  const getCleanFeedbackQuestions = () =>
    feedbackQuestions
      .map((q) => String(q || '').trim())
      .filter(Boolean)
      .slice(0, MAX_FEEDBACK_QUESTIONS);

  const handleToggleExcludeCurrentStudent = () => {
    if (effectiveAdvisorOnly) return;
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

  const handleToggleAdvisorOnly = (nextVal) => {
    setAdvisorOnly(nextVal);
    if (nextVal) {
      setUseMultiGroups(false);
      setExcludeCurrentStudent(false);
      setSelectedBatches([]);
      setSelectedStudentTechs([]);
      setIncludeAlumni(false);
      setAlumniEmploymentStatus('All');
      setSelectedAlumniTechs([]);
      setErrors({});
    }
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

  const validate = () => {
    const e = {};
    if (!title.trim()) e.title = 'Title is required.';
    if (!category) e.category = 'Select a category.';
    if (!description.trim()) {
      e.description = 'Description is required.';
    } else if (description.trim().length < 20) {
      e.description = 'Minimum 20 characters required.';
    }
    if (feedbackEnabled && !feedbackButtonLabel.trim()) {
      e.feedbackButtonLabel = 'Enter a button label (e.g., I Applied or I Attended).';
    }

    if (!isEditing) {
      if (alertBefore !== 'none' && !noticeDate) {
        e.schedule = 'Select a deadline date & time when using 1 Day or 1 Week alert.';
      } else if (noticeDate && expiresAt && expiresAt.getTime() <= noticeDate.getTime()) {
        e.schedule = 'Auto-delete time must be after the deadline date & time.';
      }

      if (
        !effectiveAdvisorOnly &&
        !effectiveMultiGroups &&
        !excludeCurrentStudent &&
        departmentMode === 'include' &&
        selectedDepartments.length === 0
      ) {
        e.department = 'Choose at least one department.';
      }

      if (!effectiveAdvisorOnly) {
        if (effectiveMultiGroups) {
          groups.forEach((g, idx) => {
            const msg = validateCgpaPair(g.min_cgpa, g.max_cgpa, `Group ${idx + 1}`);
            if (msg) e[`group_cgpa_${idx}`] = msg;
          });
        } else if (!oldFiltersDisabled) {
          const msg = validateCgpaPair(minCgpa, maxCgpa);
          if (msg) e.cgpa = msg;
        }
      }
    }

    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const buildNoticePayload = (image_url, pinFlag) => {
    const targetAudiencePayload = effectiveMultiGroups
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
    const effectiveAlertBefore = noticeDate ? alertBefore : 'none';
    const computedAlertAt = computeAlertAt(noticeDate, effectiveAlertBefore);
    const cleanFeedbackLabel = feedbackEnabled
      ? feedbackButtonLabel.trim().slice(0, 60) || 'Give Feedback'
      : null;
    const cleanFeedbackQuestions = feedbackEnabled ? getCleanFeedbackQuestions() : [];

    return {
      posted_by: userId,
      role: session?.user?.role || 'admin',
      title: title.trim(),
      category,
      description: description.trim(),
      image_url,
      notice_date: noticeDate ? noticeDate.toISOString() : null,
      alert_before: effectiveAlertBefore,
      alert_at: computedAlertAt,
      expires_at: expiresAt ? expiresAt.toISOString() : null,
      advisor_only: effectiveAdvisorOnly,
      comments_disabled: disableComments,
      is_pinned: Boolean(pinFlag),
      feedback_enabled: feedbackEnabled,
      feedback_button_label: cleanFeedbackLabel,
      feedback_questions: cleanFeedbackQuestions,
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
      include_alumni: effectiveAdvisorOnly || effectiveMultiGroups ? false : includeAlumni,
      alumni_employment_status:
        !effectiveAdvisorOnly && !effectiveMultiGroups && includeAlumni
          ? alumniEmploymentStatus
          : null,
      alumni_technologies:
        !effectiveAdvisorOnly && !effectiveMultiGroups && includeAlumni ? selectedAlumniTechs : [],
      exclude_current_student:
        effectiveAdvisorOnly || effectiveMultiGroups ? false : excludeCurrentStudent,
      target_audience: targetAudiencePayload,
    };
  };

  const submitNoticeWithPin = async (image_url, pinFlag) => {
    setLoading(true);
    try {
      const payload = buildNoticePayload(image_url, pinFlag);

      await noticeApi.createNotice(payload);
      Alert.alert(
        'Notice Published!',
        effectiveAdvisorOnly
          ? `Your notice has been published to ${advisorSection.department} · ${advisorSection.semester} · Sec ${advisorSection.section}.`
          : pinFlag
            ? 'Your priority notice has been published and pinned to the notice board.'
            : 'Your notice has been published to the student portal.',
        [{ text: 'OK', onPress: () => navigation.goBack() }]
      );
    } catch (err) {
      const isPinLimit =
        pinFlag && (err?.status === 409 || err?.code === 'PIN_LIMIT_REACHED');

      if (isPinLimit) {
        Alert.alert(
          'Pin Limit Reached (4/4)',
          err.message ||
            'Maximum of 4 pinned notices reached. Unpin one first or publish without pinning.',
          [
            { text: 'Cancel', style: 'cancel' },
            {
              text: 'Publish Without Pinning',
              onPress: () => submitNoticeWithPin(image_url, false),
            },
          ]
        );
        return;
      }

      Alert.alert('Error', err.message || 'Could not publish notice.');
    } finally {
      setLoading(false);
    }
  };

  const handlePublish = async () => {
    if (!validate()) return;

    if (isEditing) {
      setLoading(true);
      try {
        const cleanFeedbackLabel = feedbackEnabled
          ? feedbackButtonLabel.trim().slice(0, 60) || 'Give Feedback'
          : null;
        const cleanFeedbackQuestions = feedbackEnabled ? getCleanFeedbackQuestions() : [];

        await noticeApi.updateNotice(editNotice.id, {
          title: title.trim(),
          category,
          description: description.trim(),
          feedback_enabled: feedbackEnabled,
          feedback_button_label: cleanFeedbackLabel,
          feedback_questions: cleanFeedbackQuestions,
        });
        Alert.alert('Notice Updated!', 'Title, category, description, and feedback settings saved.', [
          { text: 'OK', onPress: () => navigation.goBack() },
        ]);
      } catch (err) {
        Alert.alert('Error', err.message || 'Could not update notice.');
      } finally {
        setLoading(false);
      }
      return;
    }

    if (!userId) {
      Alert.alert('Error', 'Missing admin reference. Please log in again.');
      return;
    }

    setLoading(true);
    let image_url = existingImageUrl;
    try {
      if (image) {
        image_url = await uploadNoticeImage(image);
      }
    } catch (err) {
      setLoading(false);
      Alert.alert('Error', err.message || 'Could not upload notice image.');
      return;
    }

    await submitNoticeWithPin(image_url, isPinned);
  };

  const pickerMode =
    pickerTarget === 'deadline_date' || pickerTarget === 'expire_date' ? 'date' : 'time';
  const pickerValue =
    pickerTarget === 'expire_date' || pickerTarget === 'expire_time'
      ? expiresAt || new Date()
      : noticeDate || new Date();

  const deadlinePeriod = getPktPeriod(noticeDate);
  const expirePeriod = getPktPeriod(expiresAt);
  const computedAlertPreview = computeAlertAt(noticeDate, alertBefore);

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

          <Text style={styles.headerTitle}>{isEditing ? 'Edit Notice' : 'Post Notice'}</Text>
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

            {!isEditing && (
              <View style={styles.fieldWrapper}>
                <Text style={styles.fieldLabel}>Deadline Date & Time (PKT · 12h AM/PM)</Text>
                <View style={styles.rangeRow}>
                  <TouchableOpacity
                    activeOpacity={0.75}
                    style={[styles.dropdown, styles.flex]}
                    onPress={() => setPickerTarget('deadline_date')}
                  >
                    <Text style={noticeDate ? styles.dropdownSelected : styles.dropdownPlaceholder}>
                      {noticeDate
                        ? noticeDate.toLocaleDateString('en-US', {
                            timeZone: 'Asia/Karachi',
                            month: 'short',
                            day: '2-digit',
                            year: 'numeric',
                          })
                        : 'Pick date'}
                    </Text>
                    <Text style={styles.dropdownArrow}>📅</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    activeOpacity={0.75}
                    style={[styles.dropdown, styles.flex]}
                    onPress={() => setPickerTarget('deadline_time')}
                  >
                    <Text style={noticeDate ? styles.dropdownSelected : styles.dropdownPlaceholder}>
                      {noticeDate
                        ? noticeDate.toLocaleTimeString('en-US', {
                            timeZone: 'Asia/Karachi',
                            hour: 'numeric',
                            minute: '2-digit',
                            hour12: true,
                          })
                        : '12:00 PM'}
                    </Text>
                    <Text style={styles.dropdownArrow}>🕒</Text>
                  </TouchableOpacity>
                </View>

                {noticeDate ? (
                  <View style={styles.scheduleMetaRow}>
                    <View style={styles.ampmRow}>
                      {['AM', 'PM'].map((period) => {
                        const active = deadlinePeriod === period;
                        return (
                          <TouchableOpacity
                            key={period}
                            activeOpacity={0.75}
                            style={[styles.periodChip, active && styles.chipActive]}
                            onPress={() =>
                              setNoticeDate((prev) => applyPeriodToDate(prev, period))
                            }
                          >
                            <Text style={[styles.chipText, active && styles.chipTextActive]}>
                              {period}
                            </Text>
                          </TouchableOpacity>
                        );
                      })}
                    </View>
                    <TouchableOpacity
                      onPress={() => {
                        setNoticeDate(null);
                        setAlertBefore('none');
                      }}
                    >
                      <Text style={styles.cancelText}>Remove deadline</Text>
                    </TouchableOpacity>
                  </View>
                ) : null}

                <Text style={styles.miniLabelSpaced}>Login Alert Before Deadline</Text>
                <ChipRow
                  items={ALERT_LEAD_OPTIONS}
                  value={alertBefore}
                  onChange={(val) => {
                    setAlertBefore(val);
                    setErrors((e) => ({ ...e, schedule: '' }));
                  }}
                />
                {computedAlertPreview ? (
                  <Text style={styles.excludeHint}>
                    Alert triggers at: {formatPktDateTime(new Date(computedAlertPreview))}
                  </Text>
                ) : null}

                <Text style={styles.miniLabelSpaced}>Auto-Delete Time (PKT · 12h AM/PM)</Text>
                <View style={styles.rangeRow}>
                  <TouchableOpacity
                    activeOpacity={0.75}
                    style={[styles.dropdown, styles.flex]}
                    onPress={() => setPickerTarget('expire_date')}
                  >
                    <Text style={expiresAt ? styles.dropdownSelected : styles.dropdownPlaceholder}>
                      {expiresAt
                        ? expiresAt.toLocaleDateString('en-US', {
                            timeZone: 'Asia/Karachi',
                            month: 'short',
                            day: '2-digit',
                            year: 'numeric',
                          })
                        : 'Pick delete date'}
                    </Text>
                    <Text style={styles.dropdownArrow}>🗑️</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    activeOpacity={0.75}
                    style={[styles.dropdown, styles.flex]}
                    onPress={() => setPickerTarget('expire_time')}
                  >
                    <Text style={expiresAt ? styles.dropdownSelected : styles.dropdownPlaceholder}>
                      {expiresAt
                        ? expiresAt.toLocaleTimeString('en-US', {
                            timeZone: 'Asia/Karachi',
                            hour: 'numeric',
                            minute: '2-digit',
                            hour12: true,
                          })
                        : '12:00 PM'}
                    </Text>
                    <Text style={styles.dropdownArrow}>🕒</Text>
                  </TouchableOpacity>
                </View>

                {expiresAt ? (
                  <View style={styles.scheduleMetaRow}>
                    <View style={styles.ampmRow}>
                      {['AM', 'PM'].map((period) => {
                        const active = expirePeriod === period;
                        return (
                          <TouchableOpacity
                            key={period}
                            activeOpacity={0.75}
                            style={[styles.periodChip, active && styles.chipActive]}
                            onPress={() =>
                              setExpiresAt((prev) => applyPeriodToDate(prev, period))
                            }
                          >
                            <Text style={[styles.chipText, active && styles.chipTextActive]}>
                              {period}
                            </Text>
                          </TouchableOpacity>
                        );
                      })}
                    </View>
                    <TouchableOpacity onPress={() => setExpiresAt(null)}>
                      <Text style={styles.cancelText}>Remove auto-delete</Text>
                    </TouchableOpacity>
                  </View>
                ) : null}

                {errors.schedule ? <Text style={styles.errorText}>{errors.schedule}</Text> : null}

                {pickerTarget ? (
                  <DateTimePicker
                    value={pickerValue}
                    mode={pickerMode}
                    is24Hour={false}
                    locale="en-US"
                    display={Platform.OS === 'ios' ? 'spinner' : 'default'}
                    minimumDate={pickerMode === 'date' ? new Date() : undefined}
                    onChange={handlePickerChange}
                  />
                ) : null}
              </View>
            )}

            {!isEditing && (
              <View style={styles.fieldWrapper}>
                <Text style={styles.fieldLabel}>Notice Image (Optional)</Text>
                <NoticeImagePicker
                  image={
                    image || (existingImageUrl ? { uri: getNoticeImageUrl(existingImageUrl) } : null)
                  }
                  onChange={(nextImg) => {
                    setImage(nextImg);
                    if (!nextImg) setExistingImageUrl(null);
                  }}
                />
              </View>
            )}

            <View style={[styles.fieldWrapper, isEditing && styles.lastField]}>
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

            {/* Two-way Feedback & Review configuration (available in both create & edit) */}
            <View style={[styles.fieldWrapper, isEditing && styles.lastField]}>
              <View style={styles.switchRow}>
                <View style={styles.switchTextCol}>
                  <Text style={[styles.fieldLabel, styles.switchLabel]}>
                    Enable Feedback & Review
                  </Text>
                  <Text style={styles.helperSubtext}>
                    Show a custom action button, star rating, and questions for students
                  </Text>
                </View>
                <Switch
                  value={feedbackEnabled}
                  trackColor={{ false: '#dcdcdc', true: COLORS.lightGreen }}
                  thumbColor={feedbackEnabled ? COLORS.primaryGreen : '#f4f3f4'}
                  onValueChange={(val) => {
                    setFeedbackEnabled(val);
                    setErrors((e) => ({ ...e, feedbackButtonLabel: '' }));
                  }}
                />
              </View>

              {feedbackEnabled && (
                <View style={styles.alumniBox}>
                  <Text style={styles.miniLabel}>Quick Action Button Presets</Text>
                  <ChipRow
                    items={FEEDBACK_BUTTON_PRESETS}
                    value={feedbackButtonLabel}
                    onChange={(preset) => {
                      setFeedbackButtonLabel(preset);
                      setErrors((e) => ({ ...e, feedbackButtonLabel: '' }));
                    }}
                  />

                  <Text style={styles.miniLabelSpaced}>Action Button Label</Text>
                  <TextInput
                    style={[styles.input, errors.feedbackButtonLabel && styles.inputError]}
                    placeholder="e.g. I Applied, I Attended, I Registered"
                    placeholderTextColor={COLORS.placeholder}
                    maxLength={60}
                    value={feedbackButtonLabel}
                    onChangeText={(txt) => {
                      setFeedbackButtonLabel(txt);
                      setErrors((e) => ({ ...e, feedbackButtonLabel: '' }));
                    }}
                  />
                  {errors.feedbackButtonLabel ? (
                    <Text style={styles.errorText}>{errors.feedbackButtonLabel}</Text>
                  ) : null}

                  <Text style={styles.miniLabelSpaced}>
                    Custom Feedback Questions (Optional · up to {MAX_FEEDBACK_QUESTIONS})
                  </Text>
                  {feedbackQuestions.map((q, idx) => (
                    <View key={idx} style={styles.questionRow}>
                      <TextInput
                        style={[styles.input, styles.flex]}
                        placeholder={`Question ${idx + 1} (e.g. How useful was this?)`}
                        placeholderTextColor={COLORS.placeholder}
                        value={q}
                        onChangeText={(txt) => handleFeedbackQuestionChange(idx, txt)}
                      />
                      {feedbackQuestions.length > 1 && (
                        <TouchableOpacity
                          onPress={() => handleRemoveFeedbackQuestion(idx)}
                          style={styles.removeQuestionBtn}
                        >
                          <Text style={styles.removeGroupText}>✕</Text>
                        </TouchableOpacity>
                      )}
                    </View>
                  ))}

                  {feedbackQuestions.length < MAX_FEEDBACK_QUESTIONS && (
                    <TouchableOpacity
                      style={styles.addGroupBtn}
                      onPress={handleAddFeedbackQuestion}
                    >
                      <Text style={styles.addGroupText}>+ Add Question</Text>
                    </TouchableOpacity>
                  )}
                </View>
              )}
            </View>

            {!isEditing && (
              <>
                {isTeacher && advisorSection ? (
                  <View style={styles.advisorBanner}>
                    <View style={styles.switchTextCol}>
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
                  style={[styles.fieldWrapper, effectiveAdvisorOnly && styles.disabledBlock]}
                  pointerEvents={effectiveAdvisorOnly ? 'none' : 'auto'}
                >
                  <View style={styles.switchRow}>
                    <View style={styles.switchTextCol}>
                      <Text style={[styles.fieldLabel, styles.switchLabel]}>
                        Use Custom Target Groups
                      </Text>
                      <Text style={styles.helperSubtext}>
                        Target 1 or more groups (disables the filters below)
                      </Text>
                    </View>
                    <Switch
                      value={effectiveMultiGroups}
                      onValueChange={(val) => {
                        setUseMultiGroups(val);
                        setErrors({});
                      }}
                    />
                  </View>
                </View>

                {effectiveMultiGroups && (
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
                        <View style={styles.rangeRow}>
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

                <View
                  style={oldFiltersDisabled && styles.disabledBlock}
                  pointerEvents={oldFiltersDisabled ? 'none' : 'auto'}
                >
                  <View style={styles.fieldWrapper}>
                    <Text style={styles.fieldLabel}>Target Departments</Text>
                    <DepartmentSelector
                      mode={departmentMode}
                      selected={selectedDepartments}
                      onModeChange={setDepartmentMode}
                      onToggle={(val) => toggleItem(setSelectedDepartments, val)}
                    />
                    {errors.department ? (
                      <Text style={styles.errorText}>{errors.department}</Text>
                    ) : null}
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
                    <View style={styles.rangeRow}>
                      <TouchableOpacity
                        activeOpacity={0.75}
                        disabled={oldFiltersDisabled}
                        style={[styles.dropdown, styles.flex]}
                        onPress={() => setShowFromModal(true)}
                      >
                        <Text
                          style={semesterFrom ? styles.dropdownSelected : styles.dropdownPlaceholder}
                        >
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
                        <Text
                          style={semesterTo ? styles.dropdownSelected : styles.dropdownPlaceholder}
                        >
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
                      <Text
                        style={genderTarget ? styles.dropdownSelected : styles.dropdownPlaceholder}
                      >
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
                    <View style={styles.rangeRow}>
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

                <View
                  style={[
                    styles.fieldWrapper,
                    (effectiveAdvisorOnly || effectiveMultiGroups) && styles.disabledBlock,
                  ]}
                  pointerEvents={effectiveAdvisorOnly || effectiveMultiGroups ? 'none' : 'auto'}
                >
                  <TouchableOpacity
                    activeOpacity={0.75}
                    style={styles.excludeCheckboxRow}
                    onPress={handleToggleExcludeCurrentStudent}
                  >
                    <View
                      style={[
                        styles.checkboxBox,
                        excludeCurrentStudent && styles.checkboxBoxChecked,
                      ]}
                    >
                      {excludeCurrentStudent && <Text style={styles.checkboxTick}>✓</Text>}
                    </View>
                    <Text style={styles.excludeCheckboxLabel}>exclude current student</Text>
                  </TouchableOpacity>

                  {excludeCurrentStudent ? (
                    <Text style={styles.excludeHint}>
                      Department, batch, semester, student technology, gender, section, and CGPA
                      filters are cleared. Only alumni options remain active.
                    </Text>
                  ) : null}
                </View>

                <View
                  style={[
                    styles.fieldWrapper,
                    styles.lastField,
                    (effectiveAdvisorOnly || effectiveMultiGroups) && styles.disabledBlock,
                  ]}
                  pointerEvents={effectiveAdvisorOnly || effectiveMultiGroups ? 'none' : 'auto'}
                >
                  <View style={styles.switchRow}>
                    <View style={styles.switchTextCol}>
                      <Text style={[styles.fieldLabel, styles.switchLabel]}>Include Alumni</Text>
                      <Text style={styles.helperSubtext}>
                        Target alumni by employment status & technology track
                      </Text>
                    </View>

                    <Switch
                      value={includeAlumni}
                      disabled={effectiveAdvisorOnly || effectiveMultiGroups}
                      onValueChange={(val) => {
                        setIncludeAlumni(val);
                        if (!val) {
                          setAlumniEmploymentStatus('All');
                          setSelectedAlumniTechs([]);
                        }
                      }}
                    />
                  </View>

                  {includeAlumni && !effectiveAdvisorOnly && !effectiveMultiGroups && (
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
                      <MultiChipRow
                        items={ALUMNI_TECHNOLOGY_OPTIONS}
                        selected={selectedAlumniTechs}
                        onToggle={(val) => toggleItem(setSelectedAlumniTechs, val)}
                        showCheck
                      />
                    </View>
                  )}
                </View>
              </>
            )}
          </View>

          {!isEditing && (
            <>
              <TouchableOpacity
                activeOpacity={0.75}
                style={styles.disableCommentsRow}
                onPress={() => setIsPinned((prev) => !prev)}
              >
                <View style={[styles.checkboxBox, isPinned && styles.checkboxBoxChecked]}>
                  {isPinned && <Text style={styles.checkboxTick}>✓</Text>}
                </View>
                <Text style={styles.disableCommentsLabel}>Priority Notice (Pin to top · max 4)</Text>
              </TouchableOpacity>

              <TouchableOpacity
                activeOpacity={0.75}
                style={styles.disableCommentsRow}
                onPress={() => setDisableComments((prev) => !prev)}
              >
                <View
                  style={[styles.checkboxBox, disableComments && styles.checkboxBoxChecked]}
                >
                  {disableComments && <Text style={styles.checkboxTick}>✓</Text>}
                </View>
                <Text style={styles.disableCommentsLabel}>disable comments</Text>
              </TouchableOpacity>
            </>
          )}

          <PillButton
            title={isEditing ? '💾  SAVE CHANGES' : '📢  PUBLISH NOTICE'}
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
  scrollContent: { paddingHorizontal: 16, paddingTop: 18 },
  card: { backgroundColor: COLORS.white, borderRadius: 18, padding: 18, marginBottom: 14, elevation: 2 },
  fieldWrapper: { marginBottom: 16 },
  lastField: { marginBottom: 4 },
  disabledBlock: { opacity: 0.45 },
  disabledInput: { opacity: 0.5 },
  advisorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#e8f5e9',
    borderRadius: 14,
    padding: 14,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#c8e6c9',
    gap: 12,
  },
  advisorTitle: { fontSize: 14, fontWeight: '800', color: '#1d7837' },
  advisorSub: { fontSize: 12, color: '#1b5e20', marginTop: 2 },
  fieldLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.textSubtitle,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
    marginBottom: 7,
  },
  switchTextCol: { flex: 1, paddingRight: 10 },
  switchLabel: { marginBottom: 2 },
  helperSubtext: { fontSize: 12, color: COLORS.textSubtitle },
  input: {
    backgroundColor: COLORS.cardFill,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 14,
    color: COLORS.textPrimary,
  },
  questionRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8 },
  removeQuestionBtn: {
    paddingHorizontal: 10,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: '#fff0f0',
  },
  textarea: { minHeight: 126, textAlignVertical: 'top' },
  inputError: { borderColor: COLORS.errorRed, borderWidth: 1.5 },
  errorText: { fontSize: 12, color: COLORS.errorRed, marginTop: 5, fontWeight: '600' },
  charCount: { fontSize: 11, color: COLORS.placeholder, textAlign: 'right', marginTop: 4 },
  dropdown: {
    backgroundColor: COLORS.cardFill,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  dropdownSelected: { fontSize: 14, color: COLORS.textPrimary, fontWeight: '500' },
  dropdownPlaceholder: { fontSize: 14, color: COLORS.placeholder },
  dropdownArrow: { fontSize: 15, color: COLORS.textSubtitle },
  scheduleMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 8,
    gap: 10,
  },
  ampmRow: { flexDirection: 'row', gap: 6 },
  periodChip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 14,
    backgroundColor: COLORS.cardFill,
    borderWidth: 1,
    borderColor: '#dcdcdc',
  },
  rangeRow: { flexDirection: 'row', gap: 10 },
  excludeCheckboxRow: { flexDirection: 'row', alignItems: 'center', marginTop: 12, gap: 8 },
  disableCommentsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 4,
    marginBottom: 14,
  },
  disableCommentsLabel: { fontSize: 14, color: COLORS.textPrimary, fontWeight: '600' },
  checkboxBox: {
    width: 18,
    height: 18,
    borderRadius: 4,
    borderWidth: 1.5,
    borderColor: COLORS.textSubtitle,
    backgroundColor: COLORS.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkboxBoxChecked: { backgroundColor: COLORS.primaryGreen, borderColor: COLORS.primaryGreen },
  checkboxTick: { fontSize: 12, fontWeight: '800', color: COLORS.white, lineHeight: 14 },
  excludeCheckboxLabel: { fontSize: 13, color: COLORS.textPrimary, fontWeight: '500' },
  excludeHint: { fontSize: 11, color: COLORS.accentGreen, marginTop: 6, fontWeight: '600', lineHeight: 16 },
  switchRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  alumniBox: { marginTop: 12, padding: 14, borderRadius: 14, backgroundColor: COLORS.background },
  groupHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
  groupTitle: { fontSize: 14, fontWeight: '800', color: COLORS.textPrimary },
  removeGroupText: { fontSize: 12, fontWeight: '700', color: COLORS.errorRed },
  addGroupBtn: {
    marginTop: 12,
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: COLORS.accentGreen,
    alignItems: 'center',
  },
  addGroupText: { fontSize: 13, fontWeight: '700', color: COLORS.accentGreen },
  miniLabel: { fontSize: 12, fontWeight: '700', color: COLORS.textSubtitle, marginBottom: 8 },
  miniLabelSpaced: { fontSize: 12, fontWeight: '700', color: COLORS.textSubtitle, marginTop: 14, marginBottom: 8 },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: '#dcdcdc',
  },
  chipActive: { backgroundColor: COLORS.lightGreen, borderColor: COLORS.accentGreen },
  chipText: { fontSize: 12, fontWeight: '600', color: COLORS.textPrimary },
  chipTextActive: { color: COLORS.accentGreen, fontWeight: '700' },
  cancelBtn: { alignItems: 'center', paddingVertical: 12, marginTop: 4 },
  cancelText: { color: COLORS.textSubtitle, fontSize: 14, fontWeight: '600' },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 22,
  },
  dropdownModal: {
    backgroundColor: COLORS.white,
    borderRadius: 20,
    width: '100%',
    paddingTop: 8,
    paddingBottom: 6,
    elevation: 8,
  },
  dropdownTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: COLORS.textPrimary,
    paddingHorizontal: 20,
    paddingVertical: 13,
  },
  divider: { height: 1, backgroundColor: COLORS.cardFill },
  dropdownScroll: { maxHeight: 320 },
  dropdownOption: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.cardFill,
  },
  dropdownOptionActive: { backgroundColor: COLORS.lightGreen },
  dropdownOptionText: { fontSize: 14, color: COLORS.textPrimary },
  dropdownOptionTextActive: { color: COLORS.accentGreen, fontWeight: '700' },
  checkmark: { fontSize: 15, color: COLORS.accentGreen, fontWeight: '700' },
});

export default AdminPostNotice;