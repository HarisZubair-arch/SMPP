import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StatusBar,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { COLORS } from '../../theme';
import { LabeledInput, PillButton } from '../../components';
import { useAuth } from '../../context/AuthContext';

// LoginScreen: Yahan user role (Student ya Admin) chun kar email aur password ke zariye login karta hai
const LoginScreen = ({ navigation }) => {
  // AuthContext se login method le rahe hain
  const { login } = useAuth();

  // Form inputs aur UI states
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState('student');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Login submit karne ka handler function
  const handleLogin = async () => {
    // Pichla error clear kar rahe hain
    setError('');

    // Basic validation ke email aur password dono fill hon
    if (!email.trim() || !password) {
      setError('Please fill in all fields.');
      return;
    }

    setLoading(true);
    try {
      // Backend login API call
      await login(email.trim(), password, role);

      // Kamyab login ke baad relevant dashboard par reset navigation
      // Each role has its own screen name, registered in App.js
const dashboards = {
  student: 'StudentDashboard',
  teacher: 'TeacherDashboard',
  admin: 'AdminDashboard',
};
navigation.getParent()?.reset({
  index: 0,
  routes: [{ name: dashboards[role] }],
});
    } catch (err) {
      // Login error message display
      setError(err.message || 'Login failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={styles.container}>
      {/* Top status bar styling */}
      <StatusBar barStyle="light-content" backgroundColor={COLORS.primaryGreen} />

      {/* Top Green Header Area */}
      <View style={styles.header}>
        <SafeAreaView edges={['top']}>
          {/* Pichli screen par wapas jane ka back button */}
          <TouchableOpacity
            activeOpacity={0.75}
            onPress={() => navigation.goBack()}
            style={styles.backBtn}
          >
            <Text style={styles.backArrow}>←</Text>
          </TouchableOpacity>

          {/* Header branding aur welcome message */}
          <View style={styles.headerContent}>
            <View style={styles.logoSmall}>
              <Text style={styles.logoSmallText}>BIIT</Text>
            </View>
            <Text style={styles.headerTitle}>Welcome Back</Text>
            <Text style={styles.headerSubtitle}>Sign in to continue to your portal</Text>
          </View>
        </SafeAreaView>
      </View>

      {/* Keyboard khulne par form ko adjust rakhne wala wrapper */}
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.flex}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* Main Login Form Card */}
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Log In</Text>
            <Text style={styles.cardSubtitle}>Select your role and enter account details</Text>

            {/* Error alert banner jab login ya validation fail ho */}
            {error ? (
              <View style={styles.errorBox}>
                <Text style={styles.errorText}>⚠ {error}</Text>
              </View>
            ) : null}

            {/* Role Switcher: Student ya Admin ke darmiyan selection */}
            <View style={styles.roleToggle}>
              {/* Student role button */}
              <TouchableOpacity
                activeOpacity={0.8}
                onPress={() => setRole('student')}
                style={[styles.roleBtn, role === 'student' && styles.roleBtnActive]}
              >
                <Text style={[styles.roleBtnText, role === 'student' && styles.roleBtnTextActive]}>
                  Student
                </Text>
              </TouchableOpacity>

{/* Teacher button: sets role to 'teacher', which is sent to the login API */}
<TouchableOpacity
  activeOpacity={0.8}
  onPress={() => setRole('teacher')}
  style={[styles.roleBtn, role === 'teacher' && styles.roleBtnActive]}
>
  <Text style={[styles.roleBtnText, role === 'teacher' && styles.roleBtnTextActive]}>
    Teacher
  </Text>
</TouchableOpacity>

              {/* Admin role button */}
              <TouchableOpacity
                activeOpacity={0.8}
                onPress={() => setRole('admin')}
                style={[styles.roleBtn, role === 'admin' && styles.roleBtnActive]}
              >
                <Text style={[styles.roleBtnText, role === 'admin' && styles.roleBtnTextActive]}>
                  Admin
                </Text>
              </TouchableOpacity>
            </View>

            {/* Email input field */}
            <LabeledInput
              label="Email Address"
              placeholder="you@biit.edu.pk"
              value={email}
              onChangeText={setEmail}
              keyboardType="email-address"
              autoCapitalize="none"
              style={styles.inputSpacing}
            />

            {/* Password input field */}
            <LabeledInput
              label="Password"
              placeholder="Enter your password"
              value={password}
              onChangeText={setPassword}
              secureTextEntry
              style={styles.inputSpacing}
            />

            {/* Main Log In CTA button */}
            <PillButton
              title="Log In"
              onPress={handleLogin}
              loading={loading}
              style={styles.loginBtn}
            />

            {/* Security caption */}
            <Text style={styles.footerHint}>
              🔒 Secure access powered by BIIT Portal
            </Text>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
};

const styles = StyleSheet.create({
  // Outer container background
  container: {
    flex: 1,
    backgroundColor: COLORS.primaryGreen,
  },
  // Background surface for form area
  flex: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  // Top green header block
  header: {
    backgroundColor: COLORS.primaryGreen,
    paddingHorizontal: 22,
    paddingBottom: 26,
  },
  // Back button spacing
  backBtn: {
    marginTop: 6,
    marginBottom: 8,
    padding: 6,
    alignSelf: 'flex-start',
    borderRadius: 10,
  },
  // Back arrow icon styling
  backArrow: {
    fontSize: 22,
    color: COLORS.white,
    fontWeight: '600',
  },
  // Center header content alignment
  headerContent: {
    alignItems: 'center',
    paddingBottom: 4,
  },
  // Small BIIT logo badge
  logoSmall: {
    width: 50,
    height: 50,
    borderRadius: 14,
    backgroundColor: COLORS.white,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  // Small logo text
  logoSmallText: {
    fontSize: 16,
    fontWeight: '900',
    color: COLORS.primaryGreen,
  },
  // Header main title
  headerTitle: {
    fontSize: 22,
    fontWeight: '800',
    color: COLORS.white,
  },
  // Header subtitle
  headerSubtitle: {
    fontSize: 13,
    color: 'rgba(255,255,255,0.76)',
    marginTop: 4,
  },
  // Scrollable body padding
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: 18,
    paddingTop: 22,
    paddingBottom: 36,
  },
  // Clean white card container
  card: {
    backgroundColor: COLORS.white,
    borderRadius: 20,
    padding: 22,
    elevation: 2,
  },
  // Form heading
  cardTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: COLORS.textPrimary,
    marginBottom: 4,
  },
  // Form helper subtitle
  cardSubtitle: {
    fontSize: 13,
    color: COLORS.textSubtitle,
    marginBottom: 20,
  },
  // Spacing between input fields
  inputSpacing: {
    marginBottom: 14,
  },
  // Login button top margin
  loginBtn: {
    marginTop: 14,
  },
  // Bottom helper text
  footerHint: {
    textAlign: 'center',
    fontSize: 12,
    color: COLORS.placeholder,
    marginTop: 16,
  },
  // Error box styling
  errorBox: {
    backgroundColor: '#fff0f0',
    borderRadius: 12,
    padding: 12,
    marginBottom: 16,
    borderLeftWidth: 3,
    borderLeftColor: COLORS.errorRed,
  },
  // Error message text
  errorText: {
    color: COLORS.errorRed,
    fontSize: 13,
    fontWeight: '600',
  },
  // Segmented role switcher container
  roleToggle: {
    flexDirection: 'row',
    backgroundColor: COLORS.cardFill,
    borderRadius: 12,
    padding: 4,
    marginBottom: 18,
  },
  // Individual role tab
  roleBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 9,
    alignItems: 'center',
  },
  // Active role tab highlight
  roleBtnActive: {
    backgroundColor: COLORS.accentGreen,
  },
  // Role tab label
  roleBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.textSubtitle,
  },
  // Active role tab label
  roleBtnTextActive: {
    color: COLORS.white,
  },
});

export default LoginScreen;