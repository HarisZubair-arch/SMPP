// src/screens/teacher/TeacherProfile.js
import React, { useCallback, useEffect, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView, RefreshControl } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { COLORS } from '../../theme';
import { useAuth } from '../../context/AuthContext';
import * as teacherApi from '../../api/teacherApi';

const TeacherProfile = ({ navigation }) => {
  const insets = useSafeAreaInsets();

  // FROM AuthContext: the data saved at login
  const { session, logout, updateSession } = useAuth();

  // Boxes that hold data for this screen
  const [profile, setProfile] = useState(null);    // answer from the backend
  const [error, setError] = useState('');          // error message
  const [refreshing, setRefreshing] = useState(false); // loading spinner on/off

  const userId = session?.user?.id;

  const loadProfile = useCallback(async () => {
    if (!userId) return;   // nobody logged in, so stop
    setRefreshing(true);
    setError('');
    try {
      // GOES TO teacherApi.js (step 1), then to the backend
      const data = await teacherApi.getTeacherProfile(userId);
      setProfile(data);    // save the answer for this screen
      // also save it in AuthContext, for the dashboard
      updateSession({ teacher: { ...session.teacher, ...data } });
    } catch (err) {
      setError(err.message || 'Could not load profile.');
    } finally {
      setRefreshing(false);
    }
    // Only userId on purpose: adding session here would reload again and again
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId]);

  // Run loadProfile when the screen opens
  useEffect(() => {
    loadProfile();
  }, [loadProfile]);

    // Use backend data first. Until it arrives, use the data saved at login
  const user = session?.user || {};
  const teacher = profile || session?.teacher || {};

  // One object = one row on the screen
  const rows = [
    { label: 'TEACHER CODE', value: teacher.teacher_code },
    { label: 'DESIGNATION', value: teacher.designation },
    { label: 'EMAIL', value: teacher.email || user.email },
    { label: 'PHONE', value: teacher.phone },
  ];

  // Clear the saved login, then GO TO the Welcome screen
  const handleLogout = async () => {
    await logout();
    navigation.getParent()?.reset({ index: 0, routes: [{ name: 'Auth' }] });
  };

  // What appears on the phone
  return (
    <View style={styles.container}>
      <View style={[styles.header, { paddingTop: insets.top + 12 }]}>
        <Text style={styles.headerTitle}>Teacher Profile</Text>
        <Text style={styles.name}>{teacher.name || user.name || 'Teacher'}</Text>
      </View>

      {/* Pull down to load again */}
      <ScrollView
        contentContainerStyle={styles.body}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={loadProfile} />}
      >
        {error ? <Text style={styles.error}>⚠ {error}</Text> : null}

        <View style={styles.card}>
          {rows.map((row) => (
            <View key={row.label} style={styles.row}>
              <Text style={styles.label}>{row.label}</Text>
              <Text style={styles.value}>{row.value || '—'}</Text>
            </View>
          ))}
        </View>

        <TouchableOpacity style={styles.logoutBtn} onPress={handleLogout}>
          <Text style={styles.logoutText}>Log Out</Text>
        </TouchableOpacity>
      </ScrollView>
    </View>
  );
};
// Each name here is used above as styles.name
const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  header: {
    backgroundColor: COLORS.primaryGreen,
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingBottom: 24,
    borderBottomLeftRadius: 24,
    borderBottomRightRadius: 24,
  },
  headerTitle: { fontSize: 18, fontWeight: '800', color: COLORS.white, marginBottom: 12 },
  name: { fontSize: 21, fontWeight: '800', color: COLORS.white },
  body: { padding: 16 },
  error: { color: COLORS.errorRed, fontSize: 13, fontWeight: '600', marginBottom: 12 },
  card: {
    backgroundColor: COLORS.white,
    borderRadius: 18,
    padding: 18,
    marginBottom: 14,
    elevation: 2,
  },
  row: { paddingVertical: 8 },
  label: { fontSize: 10, fontWeight: '700', color: COLORS.textSubtitle, marginBottom: 2 },
  value: { fontSize: 14, fontWeight: '600', color: COLORS.textPrimary },
  logoutBtn: {
    borderWidth: 1.5,
    borderColor: COLORS.errorRed,
    borderRadius: 50,
    paddingVertical: 13,
    alignItems: 'center',
    backgroundColor: COLORS.white,
  },
  logoutText: { color: COLORS.errorRed, fontSize: 15, fontWeight: '700' },
});

export default TeacherProfile;