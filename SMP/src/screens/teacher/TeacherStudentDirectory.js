// src/screens/teacher/TeacherStudentDirectory.js
// THIS SCREEN: lets a teacher search students and see basic details

import React, { useEffect, useState } from 'react';
import { View, Text, TextInput, StyleSheet, FlatList } from 'react-native';
import { COLORS } from '../../theme';                // app colours
import * as studentApi from '../../api/studentApi';  // same API file the admin uses

const TeacherStudentDirectory = () => {
  const [students, setStudents] = useState([]);  // all students
  const [search, setSearch] = useState('');      // text in the search box
  const [loading, setLoading] = useState(true);  // still loading?
  const [error, setError] = useState('');        // error message

  // Gets the students: studentApi.js -> backend -> database
  const loadStudents = async () => {
    setLoading(true);
    setError('');
    try {
      // 'All Programs' and '' = no filter
      const data = await studentApi.getAllStudents('All Programs', '');
      setStudents(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(err.message || 'Could not load students.');
    } finally {
      setLoading(false); // runs on success and on failure
    }
  };

  // Run once when the screen opens
  useEffect(() => {
    loadStudents();
  }, []);

  // Keep students whose name, ARID number or section matches the search
  const q = search.trim().toLowerCase();
  const shownStudents = students.filter((s) =>
    [s.name, s.arid_number, s.section].some((value) =>
      String(value || '').toLowerCase().includes(q)
    )
  );

  // Draws ONE student card (basic details only)
  const renderStudent = ({ item }) => (
    <View style={styles.card}>
      <Text style={styles.name}>{item.name}</Text>
      <Text style={styles.info}>{item.arid_number}</Text>
      <Text style={styles.info}>
        {item.program} · {item.status === 'alumni' ? 'Alumni' : item.semester}
        {item.section ? ` · Section ${item.section}` : ''}
      </Text>
    </View>
  );

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <TextInput
          style={styles.input}
          placeholder="Search name, ARID or section..."
          value={search}
          onChangeText={setSearch}
        />
        <Text style={styles.count}>{shownStudents.length} students</Text>
      </View>

      <FlatList
        data={shownStudents}
        keyExtractor={(item) => String(item.id)}
        renderItem={renderStudent}
        contentContainerStyle={styles.list}
        refreshing={loading}      // spinner
        onRefresh={loadStudents}  // pull down to reload
        ListEmptyComponent={
          !loading && <Text style={styles.empty}>{error || 'No students found.'}</Text>
        }
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  header: { paddingHorizontal: 16, paddingTop: 48 },
  input: { backgroundColor: COLORS.white, borderRadius: 12, padding: 10, color: COLORS.textPrimary },
  count: { fontSize: 12, color: COLORS.textSubtitle, marginTop: 8 },
  list: { padding: 16 },
  card: { backgroundColor: COLORS.white, borderRadius: 14, padding: 14, marginBottom: 10, elevation: 2 },
  name: { fontSize: 15, fontWeight: '800', color: COLORS.textPrimary },
  info: { fontSize: 13, color: COLORS.textSubtitle, marginTop: 3 },
  empty: { textAlign: 'center', color: COLORS.textSubtitle },
});

export default TeacherStudentDirectory;