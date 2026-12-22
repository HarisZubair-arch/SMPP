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
import { LabeledInput, PillButton } from '../../components';
import { useAuth } from '../../context/AuthContext';
import * as studentApi from '../../api/studentApi';

// Alumni ke liye employment status options
const EMPLOYMENT_OPTIONS = [
  'Employed',
  'Unemployed',
  'Higher Studies',
  'Business / Freelancing',
];

// Alumni ke liye technology track options (multiple select ho sakte hain)
const TECHNOLOGY_OPTIONS = [
  'Web Development',
  'Mobile App Development',
  'AI / Data Science',
  'Full Stack Web/Mobile',
  'UI / UX Design',
  'DevOps / Cloud',
  'Cyber Security',
];

// User ke naam se initials nikalne ka helper (avatar ke liye)
const getInitials = (name = '') =>
  name.split(' ').filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase()).join('') || '?';

// Database se aane wale technology_track ko array mein convert karne ka helper
// Taake purana single string aur naya JSON array dono chips mein select dikhein
const parseTechnologies = (raw) => {
  if (!raw) return [];
  if (Array.isArray(raw)) return raw;
  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) return parsed;
  } catch (e) {
    // Agar JSON string nahi hai to single value ko array bana dete hain
  }
  return [String(raw)];
};

// StudentEditProfile: Student ya Alumni ko contact info aur (alumni ke case mein) career/tech details update karne ki screen
const StudentEditProfile = ({ navigation }) => {
  // Safe area insets aur auth session/update methods le rahe hain
  const insets = useSafeAreaInsets();
  const { session, updateSession } = useAuth();
  const student = session?.student || {};
  const user = session?.user || {};

  // Check kar rahe hain ke user alumni hai ya current student
  const isAlumni = student.status === 'alumni';

  // Form states initialize kar rahe hain
  const [form, setForm] = useState({
    email: user.email || '',
    phone: student.phone || '',
    employment_status: student.employment_status || 'Employed',
    technologies: parseTechnologies(student.technology_track),
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Single form field update karne ka helper
  const update = (key, val) => setForm((f) => ({ ...f, [key]: val }));

  // Multiple technology chips select ya unselect karne ka function
  const toggleTechnology = (tech) => {
    setForm((f) => {
      const exists = f.technologies.includes(tech);
      const updatedList = exists
        ? f.technologies.filter((t) => t !== tech)
        : [...f.technologies, tech];
      return { ...f, technologies: updatedList };
    });
  };

  // Profile changes validate karke backend aur local session dono mein save karta hai
  const handleSave = async () => {
    setError('');
    if (!student.id) {
      setError('Missing student reference. Please log in again.');
      return;
    }

    // Alumni ke liye kam az kam ek technology track select hona zaroori hai
    if (isAlumni && form.technologies.length === 0) {
      setError('Please select at least one technology track.');
      return;
    }

    // Backend update payload tayyar kar rahe hain
    const payload = {
      email: form.email,
      phone: form.phone,
    };

    // Agar alumni hai to employment status aur technology tracks (JSON string) bhi shamil karte hain
    if (isAlumni) {
      payload.employment_status = form.employment_status;
      payload.technology_track = JSON.stringify(form.technologies);
    }

    setLoading(true);
    try {
      await studentApi.updateStudent(student.id, payload);

      // Local session update taake Profile screen par foran updated details dikhein
      await updateSession({
        user: { ...user, email: form.email },
        student: {
          ...student,
          phone: form.phone,
          ...(isAlumni
            ? {
                employment_status: payload.employment_status,
                technology_track: payload.technology_track,
              }
            : {}),
        },
      });

      Alert.alert('Success', 'Profile updated successfully!', [
        { text: 'OK', onPress: () => navigation.goBack() },
      ]);
    } catch (err) {
      setError(err.message || 'Could not update profile.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={styles.container}>
      {/* Top Green Header Bar */}
      <View style={[styles.header, { paddingTop: insets.top + 12 }]}>
        <View style={styles.headerRow}>
          {/* Pichli screen par wapas jane ka back button */}
          <TouchableOpacity
            activeOpacity={0.75}
            style={styles.backBtn}
            onPress={() => navigation.goBack()}
          >
            <Text style={styles.backArrow}>←</Text>
          </TouchableOpacity>

          {/* Screen header title */}
          <Text style={styles.headerTitle}>Edit Profile</Text>

          <View style={styles.headerSpacer} />
        </View>
      </View>

      {/* Keyboard khulne par form ko adjust rakhne wala wrapper */}
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.flex}
      >
        <ScrollView
          contentContainerStyle={[styles.scrollContent, { paddingBottom: Math.max(insets.bottom, 20) + 32 }]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* User Initials Avatar Section */}
          <View style={styles.avatarSection}>
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>{getInitials(user.name)}</Text>
            </View>
          </View>

          {/* Card 1: Contact Details (Student aur Alumni dono ke liye) */}
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Contact Details</Text>

            {/* Email address input */}
            <LabeledInput
              label="Email Address"
              value={form.email}
              onChangeText={(v) => update('email', v)}
              placeholder="you@biit.edu.pk"
              keyboardType="email-address"
              autoCapitalize="none"
            />

            {/* Phone number input */}
            <LabeledInput
              label="Phone Number"
              value={form.phone}
              onChangeText={(v) => update('phone', v)}
              placeholder="+92 3XX XXXXXXX"
              keyboardType="phone-pad"
              style={styles.lastInput}
            />
          </View>

          {/* Card 2: Alumni Career & Technology Track — sirf alumni users ke liye */}
          {isAlumni && (
            <View style={styles.card}>
              <Text style={styles.sectionTitle}>Career & Technology Track</Text>

              {/* Employment status single-select chips */}
              <Text style={styles.fieldLabel}>Employment Status</Text>
              <View style={styles.chipWrap}>
                {EMPLOYMENT_OPTIONS.map((statusOption) => {
                  const active = form.employment_status === statusOption;
                  return (
                    <TouchableOpacity
                      key={statusOption}
                      activeOpacity={0.75}
                      onPress={() => update('employment_status', statusOption)}
                      style={[styles.chip, active && styles.chipActive]}
                    >
                      <Text style={[styles.chipText, active && styles.chipTextActive]}>
                        {statusOption}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              {/* Technology track multi-select chips */}
              <Text style={styles.fieldLabelSpaced}>
                Technology Track (Select one or more)
              </Text>
              <View style={styles.chipWrap}>
                {TECHNOLOGY_OPTIONS.map((tech) => {
                  const active = form.technologies.includes(tech);
                  return (
                    <TouchableOpacity
                      key={tech}
                      activeOpacity={0.75}
                      onPress={() => toggleTechnology(tech)}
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

          {/* Validation ya API error alert banner */}
          {error ? (
            <View style={styles.errorBox}>
              <Text style={styles.errorText}>⚠ {error}</Text>
            </View>
          ) : null}

          {/* Admin-only fields ki information note */}
          <View style={styles.infoNote}>
            <Text style={styles.infoNoteText}>
              ℹ️ Student ID, Name, Program, and Department can only be changed by the administration.
            </Text>
          </View>

          {/* Save changes primary button */}
          <PillButton title="Save Changes" onPress={handleSave} loading={loading} />

          {/* Cancel button */}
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
  // Full screen background
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  flex: {
    flex: 1,
  },
  // Top green header bar
  header: {
    backgroundColor: COLORS.primaryGreen,
    paddingHorizontal: 18,
    paddingBottom: 16,
  },
  // Header top row alignment
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  // Back button touch area
  backBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // Back arrow icon styling
  backArrow: {
    fontSize: 22,
    color: COLORS.white,
    fontWeight: '600',
  },
  // Screen header title
  headerTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: COLORS.white,
  },
  // Right spacer for centered title
  headerSpacer: {
    width: 34,
  },
  // Scrollable content padding
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 20,
  },
  // Avatar center wrapper
  avatarSection: {
    alignItems: 'center',
    marginBottom: 20,
  },
  // Circular initials avatar
  avatar: {
    width: 84,
    height: 84,
    borderRadius: 42,
    backgroundColor: COLORS.lightGreen,
    borderWidth: 2.5,
    borderColor: COLORS.accentGreen,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // Avatar initials text
  avatarText: {
    fontSize: 26,
    fontWeight: '900',
    color: COLORS.accentGreen,
  },
  // Clean white section card
  card: {
    backgroundColor: COLORS.white,
    borderRadius: 18,
    padding: 18,
    marginBottom: 14,
    elevation: 2,
  },
  // Uppercase section heading
  sectionTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: COLORS.textPrimary,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
    marginBottom: 14,
  },
  // Last input in card without extra bottom margin
  lastInput: {
    marginBottom: 0,
  },
  // Chip group label
  fieldLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.textSubtitle,
    marginBottom: 8,
  },
  // Spaced chip group label above technology chips
  fieldLabelSpaced: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.textSubtitle,
    marginTop: 14,
    marginBottom: 8,
  },
  // Chips flex wrap container
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  // Default selectable chip
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: COLORS.cardFill,
    borderWidth: 1,
    borderColor: '#e2e2e2',
  },
  // Active selected chip highlight
  chipActive: {
    backgroundColor: COLORS.lightGreen,
    borderColor: COLORS.accentGreen,
  },
  // Chip label text
  chipText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.textPrimary,
  },
  // Active chip label text
  chipTextActive: {
    color: COLORS.accentGreen,
    fontWeight: '700',
  },
  // Error banner box
  errorBox: {
    backgroundColor: '#fff0f0',
    borderRadius: 12,
    padding: 12,
    marginBottom: 14,
    borderLeftWidth: 3,
    borderLeftColor: COLORS.errorRed,
  },
  // Error text styling
  errorText: {
    color: COLORS.errorRed,
    fontSize: 13,
    fontWeight: '600',
  },
  // Info note banner for admin-managed fields
  infoNote: {
    backgroundColor: COLORS.lightGreen,
    borderRadius: 12,
    padding: 13,
    marginBottom: 16,
  },
  // Info note text
  infoNoteText: {
    fontSize: 12,
    color: COLORS.accentGreen,
    lineHeight: 18,
    fontWeight: '600',
  },
  // Cancel button spacing
  cancelBtn: {
    alignItems: 'center',
    paddingVertical: 12,
    marginTop: 4,
  },
  // Cancel button label
  cancelText: {
    color: COLORS.textSubtitle,
    fontSize: 14,
    fontWeight: '600',
  },
});

export default StudentEditProfile;