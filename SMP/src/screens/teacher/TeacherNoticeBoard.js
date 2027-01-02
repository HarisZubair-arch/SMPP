// src/screens/teacher/TeacherNoticeBoard.js
// THIS SCREEN: watches ALL active notices with search, filters, details popup, comments, and + Post button
// DATA IN:  noticeApi.getAllNotices() -> GET /notices -> SQL NOTICES (+ posted_by_name from USERS)
//           commentApi.getComments(id) -> GET comments for the tapped notice
// DATA OUT: commentApi.addComment(...) -> saves new comment with teacher's userId
//           navigation.navigate('TeacherPostNotice') -> opens Post Notice form

// useCallback = keep async fetchers stable across renders; useEffect = run side effects on mount/change
import React, { useCallback, useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  Image,
  TouchableOpacity,
  Modal,
  ScrollView,
  TextInput,
  Alert,
} from 'react-native';
import { COLORS } from '../../theme';                         // app colours
import { useAuth } from '../../context/AuthContext';          // who is logged in
import * as noticeApi from '../../api/noticeApi';             // notice functions
import * as commentApi from '../../api/commentApi';           // comment functions
import { getNoticeImageUrl } from '../../utils/noticeImages'; // builds the image address

const FILTERS = ['All', 'Academic', 'Facility', 'Event', 'Update']; // the filter buttons

const isCommentsDisabled = (notice) => {
  const val = notice?.comments_disabled;
  return val === true || val === 1 || val === '1';
};

const isPinnedNotice = (notice) => {
  const val = notice?.is_pinned;
  return val === true || val === 1 || val === '1';
};

// navigation comes from TeacherNavigator (needed for + Post button and auto-refresh on return)
const TeacherNoticeBoard = ({ navigation }) => {
  const [notices, setNotices] = useState([]);                 // all notices from backend
  const [error, setError] = useState('');                     // error message
  const [refreshing, setRefreshing] = useState(false);        // is the spinner showing?
  const [selectedNotice, setSelectedNotice] = useState(null); // tapped notice (null = popup closed)
  const [comments, setComments] = useState([]);               // comments of the open notice
  const [commentText, setCommentText] = useState('');         // what the teacher is typing
  const [postingComment, setPostingComment] = useState(false); // disables Send while saving
  const [search, setSearch] = useState('');                   // text in the search box
  const [category, setCategory] = useState('All');            // chosen filter

  // FROM AuthContext: teacher's logged-in user id (USERS.id)
  const { session } = useAuth();
  const userId = session?.user?.id;

  const commentsDisabled = isCommentsDisabled(selectedNotice);
  const selectedPinned = isPinnedNotice(selectedNotice);

  // Gets ALL active notices: noticeApi.js -> backend -> SQL NOTICES table
  // (no student/alumni/CGPA filters passed, so backend returns every active notice)
  const loadNotices = useCallback(async () => {
    try {
      const data = await noticeApi.getAllNotices(); // wait for the answer
      setNotices(Array.isArray(data) ? data : []);  // save them, so the cards appear
      setError('');
    } catch (err) {
      setError(err.message || 'Could not load notices.');
    }
  }, []);

  // Runs when the teacher pulls the list down
  const onRefresh = async () => {
    setRefreshing(true);
    setError('');
    await loadNotices();
    setRefreshing(false);
  };

  // Run once when the screen first mounts
  useEffect(() => {
    loadNotices();
  }, [loadNotices]);

  // Reloads notices whenever the teacher comes back to this tab (e.g. after posting a notice)
  useEffect(() => {
    const unsubscribe = navigation.addListener('focus', () => {
      loadNotices();
    });
    return unsubscribe;
  }, [navigation, loadNotices]);

  // Runs when a notice is opened or closed (loads comments from backend)
  useEffect(() => {
    let active = true;
    setComments([]);    // remove the previous notice's comments
    setCommentText('');

    if (selectedNotice?.id) {
      commentApi
        .getComments(selectedNotice.id)
        .then((data) => {
          if (active) setComments(Array.isArray(data) ? data : []); // save the list that comes back
        })
        .catch((err) => {
          if (active) Alert.alert('Error', err.message || 'Could not load comments.');
        });
    }

    return () => {
      active = false; // ignore late responses if the modal closes mid-request
    };
  }, [selectedNotice]);

  // Runs when Send is tapped -> GOES TO commentApi.addComment -> backend -> SQL NOTICE_COMMENTS
  const handleAddComment = async () => {
    if (commentsDisabled) return;
    const text = commentText.trim(); // remove extra spaces
    if (!text || !selectedNotice?.id || !userId || postingComment) return;
    setPostingComment(true);
    try {
      const newComment = await commentApi.addComment(selectedNotice.id, userId, text, null); // null = no image
      setComments((old) => [...old, newComment]); // show it at the bottom
      setCommentText('');                         // clear the box
    } catch (err) {
      Alert.alert('Error', err.message || 'Could not post comment.');
    } finally {
      setPostingComment(false);
    }
  };

  // Keep only the notices that match BOTH the filter and the search
  const shownNotices = notices.filter(
    (n) =>
      (category === 'All' || n.category === category) &&
      (n.title || '').toLowerCase().includes(search.trim().toLowerCase())
  );

  const canSendComment = !commentsDisabled && !postingComment && commentText.trim().length > 0;

  // Draws ONE card. Tapping it opens the popup
  const renderNotice = ({ item }) => {
    const commentsOff = isCommentsDisabled(item);
    const pinned = isPinnedNotice(item);

    return (
      <TouchableOpacity
        style={[styles.card, pinned && styles.pinnedCard]}
        onPress={() => setSelectedNotice(item)}
      >
        <View style={styles.cardMetaRow}>
          <View style={styles.badgeGroup}>
            <Text style={styles.category}>{item.category}</Text>
            {pinned ? (
              <View style={styles.pinnedBadge}>
                <Text style={styles.pinnedBadgeText}>📌 PINNED</Text>
              </View>
            ) : null}
          </View>
          {commentsOff ? (
            <View style={styles.commentsOffBadge}>
              <Text style={styles.commentsOffBadgeText}>🔒 Comments Off</Text>
            </View>
          ) : null}
        </View>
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
          Posted by {item.posted_by_name || 'Staff'} ·{' '}
          {item.created_at ? new Date(item.created_at).toDateString() : ''}
        </Text>
      </TouchableOpacity>
    );
  };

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
          placeholderTextColor={COLORS.placeholder}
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
              <View style={styles.cardMetaRow}>
                <View style={styles.badgeGroup}>
                  <Text style={styles.category}>{selectedNotice?.category}</Text>
                  {selectedPinned ? (
                    <View style={styles.pinnedBadge}>
                      <Text style={styles.pinnedBadgeText}>📌 PINNED</Text>
                    </View>
                  ) : null}
                </View>
                {commentsDisabled ? (
                  <View style={styles.commentsOffBadge}>
                    <Text style={styles.commentsOffBadgeText}>🔒 Comments Off</Text>
                  </View>
                ) : null}
              </View>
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

            {commentsDisabled ? (
              <View style={styles.commentsDisabledBanner}>
                <Text style={styles.commentsDisabledText}>
                  🔒 Comments are disabled for this notice.
                </Text>
              </View>
            ) : (
              <>
                <TextInput
                  style={styles.input}
                  placeholder="Write a comment..."
                  placeholderTextColor={COLORS.placeholder}
                  value={commentText}
                  onChangeText={setCommentText}
                />
                <TouchableOpacity
                  style={[styles.sendBtn, !canSendComment && styles.sendBtnDisabled]}
                  onPress={handleAddComment}
                  disabled={!canSendComment}
                >
                  <Text style={styles.sendText}>{postingComment ? 'Sending...' : 'Send'}</Text>
                </TouchableOpacity>
              </>
            )}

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
  pinnedCard: { borderLeftWidth: 4, borderLeftColor: '#e65100' },
  cardMetaRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 4 },
  badgeGroup: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  category: { fontSize: 11, fontWeight: '700', color: COLORS.accentGreen },
  pinnedBadge: { backgroundColor: '#fff3e0', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 12 },
  pinnedBadgeText: { fontSize: 10, fontWeight: '800', color: '#e65100' },
  commentsOffBadge: { backgroundColor: COLORS.cardFill, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 12 },
  commentsOffBadgeText: { fontSize: 10, fontWeight: '700', color: COLORS.textSubtitle },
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
  commentsDisabledBanner: {
    backgroundColor: COLORS.cardFill,
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 14,
    marginTop: 12,
    alignItems: 'center',
  },
  commentsDisabledText: { fontSize: 13, fontWeight: '600', color: COLORS.textSubtitle },
  input: { backgroundColor: COLORS.cardFill, borderRadius: 12, padding: 10, marginTop: 10, color: COLORS.textPrimary },
  sendBtn: { backgroundColor: COLORS.accentGreen, borderRadius: 50, padding: 12, alignItems: 'center', marginTop: 8 },
  sendBtnDisabled: { opacity: 0.45 },
  sendText: { color: COLORS.white, fontWeight: '700' },
  closeBtn: { backgroundColor: COLORS.cardFill, borderRadius: 50, padding: 12, alignItems: 'center', marginTop: 12 },
  closeText: { fontWeight: '700', color: COLORS.textSubtitle },
});

export default TeacherNoticeBoard;