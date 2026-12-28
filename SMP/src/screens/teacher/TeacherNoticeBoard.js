// src/screens/teacher/TeacherNoticeBoard.js
import { View, Text, StyleSheet, FlatList } from 'react-native';
import React, { useEffect, useState } from 'react';
import { COLORS } from '../../theme';
import * as noticeApi from '../../api/noticeApi';

const TeacherNoticeBoard = () => {
  const [notices, setNotices] = useState([]); // list from the backend, empty at first
  const [error, setError] = useState('');     // error message

  // GOES TO noticeApi.js -> GET /api/notices -> noticeController.js -> NOTICES table
  const loadNotices = async () => {
    try {
      const data = await noticeApi.getAllNotices();
      setNotices(data); // COMES BACK as a list of notices
    } catch (err) {
      setError(err.message || 'Could not load notices.');
    }
  };

  // Run once when the screen opens
  useEffect(() => {
    loadNotices();
  }, []);

    // Design of ONE card. "item" is one notice from the list
  const renderNotice = ({ item }) => (
    <View style={styles.card}>
      <Text style={styles.category}>{item.category}</Text>
      <Text style={styles.title}>{item.title}</Text>
      <Text style={styles.description}>{item.description || 'No description.'}</Text>
      <Text style={styles.footer}>
        Posted by {item.posted_by_name} · {new Date(item.created_at).toDateString()}
      </Text>
    </View>
  );

  return (
    <View style={styles.container}>
      <FlatList
        data={notices}                            // the 46 notices
        keyExtractor={(item) => String(item.id)}  // unique id for each card
        renderItem={renderNotice}                 // how to draw each one
        contentContainerStyle={styles.list}
        ListEmptyComponent={<Text style={styles.empty}>{error || 'No notices yet.'}</Text>}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  list: { padding: 16, paddingTop: 48 }, // top space keeps cards below the phone's top bar
  card: {
    backgroundColor: COLORS.white,
    borderRadius: 14,
    padding: 14,
    marginBottom: 10,
    elevation: 2,
  },
  category: { fontSize: 11, fontWeight: '700', color: COLORS.accentGreen, marginBottom: 4 },
  title: { fontSize: 15, fontWeight: '800', color: COLORS.textPrimary, marginBottom: 4 },
  description: { fontSize: 13, color: COLORS.textSubtitle },
  footer: { fontSize: 11, color: COLORS.placeholder, marginTop: 8 },
  empty: { textAlign: 'center', color: COLORS.textSubtitle },
});

export default TeacherNoticeBoard;