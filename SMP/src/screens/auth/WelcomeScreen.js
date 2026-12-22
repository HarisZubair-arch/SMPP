import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  StatusBar,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { COLORS } from '../../theme';

// WelcomeScreen: Yeh app ki pehli screen hai jo user ko clean brand identity aur login ka option deti hai
const WelcomeScreen = ({ navigation }) => {
  return (
    <View style={styles.container}>
      {/* Status bar ka text aur background color theme ke mutabiq set kar rahe hain */}
      <StatusBar barStyle="light-content" backgroundColor={COLORS.primaryGreen} />

      {/* Background par subtle green tone layer */}
      <View style={styles.bgOverlay} />

      <SafeAreaView style={styles.safeArea}>
        {/* Top Brand Section: BIIT badge aur institute ka naam */}
        <View style={styles.logoContainer}>
          {/* Logo badge container */}
          <View style={styles.logoBox}>
            <Text style={styles.logoText}>BIIT</Text>
          </View>
          {/* Institute ka full name */}
          <Text style={styles.logoSubText}>
            BARANI INSTITUTE OF INFORMATION AND TECHNOLOGY
          </Text>
        </View>

        {/* Center Hero Section: Portal ka naam aur concise intro */}
        <View style={styles.centerContent}>
          {/* Main portal heading */}
          <Text style={styles.title}>BIIT STUDENT</Text>
          {/* Sub-heading */}
          <Text style={styles.subtitle}>MINI PORTAL</Text>
          {/* Minimal horizontal separator */}
          <View style={styles.dividerLine} />
          {/* Portal features ki short description */}
          <Text style={styles.description}>
            Access notices, directory, profile management, and request submissions in one unified workspace.
          </Text>
        </View>

        {/* Bottom Action Section: Primary CTA button aur footer note */}
        <View style={styles.bottomSection}>
          {/* Login screen par le jane wala main button */}
          <TouchableOpacity
            activeOpacity={0.8}
            style={styles.loginButton}
            onPress={() => navigation.navigate('Login')}
          >
            <Text style={styles.loginButtonText}>Log In</Text>
            <Text style={styles.loginArrow}>→</Text>
          </TouchableOpacity>

          {/* Footer security text */}
          <Text style={styles.footerNote}>
            BIIT Student Portal · Secure Access
          </Text>
        </View>
      </SafeAreaView>
    </View>
  );
};

const styles = StyleSheet.create({
  // Full screen green container
  container: {
    flex: 1,
    backgroundColor: COLORS.primaryGreen,
  },
  // Halka sa accent overlay depth ke liye
  bgOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: COLORS.accentGreen,
    opacity: 0.14,
  },
  // Safe area padding aur vertical spacing
  safeArea: {
    flex: 1,
    paddingHorizontal: 26,
    paddingVertical: 20,
    justifyContent: 'space-between',
  },
  // Logo section alignment
  logoContainer: {
    alignItems: 'center',
    marginTop: 20,
  },
  // Clean white badge for BIIT logo
  logoBox: {
    width: 74,
    height: 74,
    borderRadius: 18,
    backgroundColor: COLORS.white,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
    elevation: 3,
  },
  // Logo text styling
  logoText: {
    fontSize: 24,
    fontWeight: '900',
    color: COLORS.primaryGreen,
    letterSpacing: 1,
  },
  // Institute sub-label styling
  logoSubText: {
    fontSize: 11,
    color: 'rgba(255,255,255,0.78)',
    letterSpacing: 1.5,
    fontWeight: '600',
    textAlign: 'center',
    lineHeight: 16,
  },
  // Center text block
  centerContent: {
    alignItems: 'center',
    paddingHorizontal: 6,
  },
  // Main title styling
  title: {
    fontSize: 30,
    fontWeight: '900',
    color: COLORS.white,
    letterSpacing: 1.5,
    textAlign: 'center',
  },
  // Subtitle styling
  subtitle: {
    fontSize: 17,
    fontWeight: '500',
    color: 'rgba(255,255,255,0.88)',
    letterSpacing: 3.5,
    textAlign: 'center',
    marginTop: 6,
  },
  // Minimal divider line
  dividerLine: {
    width: 44,
    height: 2,
    backgroundColor: 'rgba(255,255,255,0.45)',
    borderRadius: 2,
    marginVertical: 20,
  },
  // Intro paragraph styling
  description: {
    fontSize: 14,
    color: 'rgba(255,255,255,0.82)',
    textAlign: 'center',
    lineHeight: 22,
  },
  // Bottom button aur caption wrapper
  bottomSection: {
    alignItems: 'center',
    marginBottom: 16,
  },
  // Pill-shaped white login button
  loginButton: {
    backgroundColor: COLORS.white,
    borderRadius: 50,
    paddingVertical: 14,
    paddingHorizontal: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    elevation: 3,
  },
  // Login button label
  loginButtonText: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.primaryGreen,
  },
  // Arrow icon inside button
  loginArrow: {
    fontSize: 17,
    fontWeight: '700',
    color: COLORS.primaryGreen,
  },
  // Footer note text
  footerNote: {
    marginTop: 18,
    fontSize: 12,
    color: 'rgba(255,255,255,0.55)',
    letterSpacing: 0.4,
  },
});

export default WelcomeScreen;