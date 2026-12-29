// src/screens/teacher/TeacherDashboard.js
// PURPOSE: Teacher's home screen with shortcut cards to notices, surveys, and profile
import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { COLORS } from '../../theme';
import { useAuth } from '../../context/AuthContext';

const TeacherDashboard = ({ navigation }) => {
  // space taken by the phone's top bar
  const insets = useSafeAreaInsets();

  // FROM AuthContext: saved at login as { user, teacher }
  const { session } = useAuth();
  const user = session?.user || {};       // comes from the USERS table
  const teacher = session?.teacher || {}; // comes from the TEACHERS table

  return (
    <View style={styles.container}>
      {/* Green header */}
      <View style={[styles.header, { paddingTop: insets.top + 12 }]}>
        <Text style={styles.greeting}>Welcome 👋</Text>
        <Text style={styles.name}>{user.name || 'Teacher'}</Text>
        <Text style={styles.subText}>
          {teacher.teacher_code || '—'} · {teacher.designation || 'Teacher'}
        </Text>
      </View>

      <View style={styles.body}>
        {/* GOES TO TeacherPostNotice (AdminPostNotice -> POST /notices) */}
        <TouchableOpacity
          style={styles.card}
          onPress={() => navigation.navigate('TeacherPostNotice')}
        >
          <Text style={styles.cardEmoji}>📢</Text>
          <Text style={styles.cardLabel}>Post Notice</Text>
          <Text style={styles.cardArrow}>›</Text>
        </TouchableOpacity>

        {/* GOES TO the Notices tab (TeacherNoticeBoard -> GET /notices) */}
        <TouchableOpacity
          style={styles.card}
          onPress={() => navigation.navigate('Notices')}
        >
          <Text style={styles.cardEmoji}>📋</Text>
          <Text style={styles.cardLabel}>View Notices</Text>
          <Text style={styles.cardArrow}>›</Text>
        </TouchableOpacity>

        {/* GOES TO TeacherCreateSurvey (AdminCreateSurvey -> POST /surveys) */}
        <TouchableOpacity
          style={styles.card}
          onPress={() => navigation.navigate('TeacherCreateSurvey')}
        >
          <Text style={styles.cardEmoji}>📝</Text>
          <Text style={styles.cardLabel}>Create Survey</Text>
          <Text style={styles.cardArrow}>›</Text>
        </TouchableOpacity>

        {/* GOES TO TeacherSurveys (AdminSurveys -> GET /surveys?role=teacher) */}
        <TouchableOpacity
          style={styles.card}
          onPress={() => navigation.navigate('TeacherSurveys')}
        >
          <Text style={styles.cardEmoji}>📊</Text>
          <Text style={styles.cardLabel}>View Surveys</Text>
          <Text style={styles.cardArrow}>›</Text>
        </TouchableOpacity>

        {/* GOES TO the Profile tab */}
        <TouchableOpacity style={styles.card} onPress={() => navigation.navigate('Profile')}>
          <Text style={styles.cardEmoji}>👤</Text>
          <Text style={styles.cardLabel}>My Profile</Text>
          <Text style={styles.cardArrow}>›</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  header: {
    backgroundColor: COLORS.primaryGreen,
    paddingHorizontal: 18,
    paddingBottom: 24,
    borderBottomLeftRadius: 24,
    borderBottomRightRadius: 24,
  },
  greeting: { fontSize: 13, color: 'rgba(255,255,255,0.78)', marginBottom: 2 },
  name: { fontSize: 21, fontWeight: '800', color: COLORS.white },
  subText: { fontSize: 12, color: 'rgba(255,255,255,0.68)', marginTop: 2 },
  body: { padding: 16 },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: COLORS.white,
    borderRadius: 16,
    padding: 16,
    marginBottom: 12,
    elevation: 2,
  },
  cardEmoji: { fontSize: 22 },
  cardLabel: { flex: 1, fontSize: 14, fontWeight: '700', color: COLORS.textPrimary },
  cardArrow: { fontSize: 20, color: COLORS.textSubtitle },
});

export default TeacherDashboard;