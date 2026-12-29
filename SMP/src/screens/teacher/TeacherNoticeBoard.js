// src/screens/teacher/TeacherNoticeBoard.js
// THIS SCREEN: watches ALL active notices with search, filters, details popup, comments, and + Post button
// DATA IN:  noticeApi.getAllNotices() -> GET /notices -> SQL NOTICES (+ posted_by_name from USERS)
//           commentApi.getComments(id) -> GET comments for the tapped notice
// DATA OUT: commentApi.addComment(...) -> saves new comment with teacher's userId
//           navigation.navigate('TeacherPostNotice') -> opens Post Notice form

// useState = the screen's memory, useEffect = run code when something happens
import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, FlatList, Image, TouchableOpacity, Modal, ScrollView, TextInput, Alert } from 'react-native';
import { COLORS } from '../../theme';                         // app colours
import { useAuth } from '../../context/AuthContext';          // who is logged in
import * as noticeApi from '../../api/noticeApi';             // notice functions
import * as commentApi from '../../api/commentApi';           // comment functions
import { getNoticeImageUrl } from '../../utils/noticeImages'; // builds the image address

const FILTERS = ['All', 'Academic', 'Facility', 'Event', 'Update']; // the filter buttons

// navigation comes from TeacherNavigator (needed for + Post button and auto-refresh on return)
const TeacherNoticeBoard = ({ navigation }) => {
  const [notices, setNotices] = useState([]);                 // all notices from backend
  const [error, setError] = useState('');                     // error message
  const [refreshing, setRefreshing] = useState(false);        // is the spinner showing?
  const [selectedNotice, setSelectedNotice] = useState(null); // tapped notice (null = popup closed)
  const [comments, setComments] = useState([]);               // comments of the open notice
  const [commentText, setCommentText] = useState('');         // what the teacher is typing
  const [search, setSearch] = useState('');                   // text in the search box
  const [category, setCategory] = useState('All');            // chosen filter

  // FROM AuthContext: teacher's logged-in user id (USERS.id)
  const { session } = useAuth();
  const userId = session?.user?.id;

  // Gets ALL active notices: noticeApi.js -> backend -> SQL NOTICES table
  // (no student/alumni filters passed, so backend returns every active notice)
  const loadNotices = async () => {
    try {
      const data = await noticeApi.getAllNotices(); // wait for the answer
      setNotices(data);                             // save them, so the cards appear
    } catch (err) {
      setError(err.message || 'Could not load notices.');
    }
  };

  // Runs when the teacher pulls the list down
  const onRefresh = async () => {
    setRefreshing(true);
    setError('');
    await loadNotices();
    setRefreshing(false);
  };

  // [] = run only once, when the screen first opens
  useEffect(() => {
    loadNotices();
  }, []);

  // Reloads notices whenever the teacher comes back to this tab (e.g. after posting a notice)
  useEffect(() => {
    const unsubscribe = navigation.addListener('focus', () => {
      loadNotices();
    });
    return unsubscribe;
  }, [navigation]);

  // Runs when a notice is opened or closed (loads comments from backend)
  useEffect(() => {
    setComments([]);    // remove the previous notice's comments
    setCommentText('');
    if (selectedNotice) {
      commentApi.getComments(selectedNotice.id)
        .then(setComments) // save the list that comes back
        .catch((err) => Alert.alert('Error', err.message || 'Could not load comments.'));
    }
  }, [selectedNotice]);

  // Runs when Send is tapped -> GOES TO commentApi.addComment -> backend -> SQL NOTICE_COMMENTS
  const handleAddComment = async () => {
    const text = commentText.trim(); // remove extra spaces
    if (!text) return;               // don't send an empty comment
    try {
      const newComment = await commentApi.addComment(selectedNotice.id, userId, text, null); // null = no image
      setComments((old) => [...old, newComment]); // show it at the bottom
      setCommentText('');                         // clear the box
    } catch (err) {
      Alert.alert('Error', err.message || 'Could not post comment.');
    }
  };

  // Keep only the notices that match BOTH the filter and the search
  const shownNotices = notices.filter(
    (n) =>
      (category === 'All' || n.category === category) &&
      (n.title || '').toLowerCase().includes(search.trim().toLowerCase())
  );

  // Draws ONE card. Tapping it opens the popup
  const renderNotice = ({ item }) => (
    <TouchableOpacity style={styles.card} onPress={() => setSelectedNotice(item)}>
      <Text style={styles.category}>{item.category}</Text>
      <Text style={styles.title}>{item.title}</Text>

      {item.image_url ? (
        <Image
          source={{ uri: getNoticeImageUrl(item.image_url) }}
          style={styles.cardImage}
          resizeMode="cover"
        />
      ) : null}

      <Text style={styles.description} numberOfLines={2}>
        {item.description || 'No description.'}
      </Text>
      <Text style={styles.footer}>
        Posted by {item.posted_by_name} · {new Date(item.created_at).toDateString()}
      </Text>
    </TouchableOpacity>
  );

  return (
    <View style={styles.container}>
      {/* Top title, + Post button, search box, and filter buttons */}
      <View style={styles.header}>
        <View style={styles.headerTop}>
          <Text style={styles.headerTitle}>Notices</Text>
          {/* GOES TO TeacherPostNotice (AdminPostNotice) */}
          <TouchableOpacity
            style={styles.postBtn}
            onPress={() => navigation.navigate('TeacherPostNotice')}
          >
            <Text style={styles.postBtnText}>+ Post</Text>
          </TouchableOpacity>
        </View>

        <TextInput
          style={styles.input}
          placeholder="Search by title..."
          value={search}
          onChangeText={setSearch}
        />
        <View style={styles.chips}>
          {FILTERS.map((f) => (
            <TouchableOpacity
              key={f}
              style={[styles.chip, category === f && styles.chipActive]}
              onPress={() => setCategory(f)}
            >
              <Text style={[styles.chipText, category === f && styles.sendText]}>{f}</Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      {/* The list of cards */}
      <FlatList
        data={shownNotices}
        keyExtractor={(item) => String(item.id)}
        renderItem={renderNotice}
        contentContainerStyle={styles.list}
        ListEmptyComponent={<Text style={styles.empty}>{error || 'No notices found.'}</Text>}
        refreshing={refreshing}
        onRefresh={onRefresh}
      />

      {/* POPUP with the full notice and its comments */}
      <Modal
        visible={!!selectedNotice}
        transparent
        animationType="slide"
        onRequestClose={() => setSelectedNotice(null)} // Android back button
      >
        <View style={styles.overlay}>
          <View style={styles.popup}>
            <ScrollView>
              <Text style={styles.category}>{selectedNotice?.category}</Text>
              <Text style={styles.title}>{selectedNotice?.title}</Text>

              {selectedNotice?.image_url ? (
                <Image
                  source={{ uri: getNoticeImageUrl(selectedNotice.image_url) }}
                  style={styles.popupImage}
                  resizeMode="contain"
                />
              ) : null}

              <Text style={styles.description}>
                {selectedNotice?.description || 'No description.'}
              </Text>

              <Text style={styles.commentsTitle}>Comments ({comments.length})</Text>
              {comments.map((c) => (
                <View key={c.id} style={styles.comment}>
                  <Text style={styles.commentName}>{c.name}</Text>
                  <Text style={styles.description}>{c.comment_text}</Text>
                </View>
              ))}
            </ScrollView>

            <TextInput
              style={styles.input}
              placeholder="Write a comment..."
              value={commentText}
              onChangeText={setCommentText}
            />
            <TouchableOpacity style={styles.sendBtn} onPress={handleAddComment}>
              <Text style={styles.sendText}>Send</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.closeBtn} onPress={() => setSelectedNotice(null)}>
              <Text style={styles.closeText}>Close</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  header: { paddingHorizontal: 16, paddingTop: 48 },
  headerTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  headerTitle: { fontSize: 20, fontWeight: '800', color: COLORS.textPrimary },
  postBtn: { backgroundColor: COLORS.accentGreen, borderRadius: 20, paddingHorizontal: 14, paddingVertical: 7 },
  postBtnText: { color: COLORS.white, fontWeight: '700', fontSize: 13 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 },
  chip: { backgroundColor: COLORS.cardFill, borderRadius: 50, paddingHorizontal: 14, paddingVertical: 7 },
  chipActive: { backgroundColor: COLORS.accentGreen },
  chipText: { fontSize: 13, color: COLORS.textSubtitle },
  list: { padding: 16 },
  card: { backgroundColor: COLORS.white, borderRadius: 14, padding: 14, marginBottom: 10, elevation: 2 },
  category: { fontSize: 11, fontWeight: '700', color: COLORS.accentGreen, marginBottom: 4 },
  title: { fontSize: 15, fontWeight: '800', color: COLORS.textPrimary, marginBottom: 4 },
  cardImage: { width: '100%', height: 148, borderRadius: 12, marginVertical: 8, backgroundColor: COLORS.cardFill },
  description: { fontSize: 13, color: COLORS.textSubtitle },
  footer: { fontSize: 11, color: COLORS.placeholder, marginTop: 8 },
  empty: { textAlign: 'center', color: COLORS.textSubtitle },
  overlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.4)' },
  popup: { backgroundColor: COLORS.white, borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 20, maxHeight: '85%' },
  popupImage: { width: '100%', height: 220, marginVertical: 10 },
  commentsTitle: { fontSize: 14, fontWeight: '800', color: COLORS.textPrimary, marginTop: 16, marginBottom: 8 },
  comment: { backgroundColor: COLORS.cardFill, borderRadius: 10, padding: 10, marginBottom: 8 },
  commentName: { fontSize: 13, fontWeight: '700', color: COLORS.textPrimary },
  input: { backgroundColor: COLORS.cardFill, borderRadius: 12, padding: 10, marginTop: 10, color: COLORS.textPrimary },
  sendBtn: { backgroundColor: COLORS.accentGreen, borderRadius: 50, padding: 12, alignItems: 'center', marginTop: 8 },
  sendText: { color: COLORS.white, fontWeight: '700' },
  closeBtn: { backgroundColor: COLORS.cardFill, borderRadius: 50, padding: 12, alignItems: 'center', marginTop: 12 },
  closeText: { fontWeight: '700', color: COLORS.textSubtitle },
});

export default TeacherNoticeBoard;