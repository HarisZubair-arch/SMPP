import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  Image,
  StyleSheet,
  TouchableOpacity,
  FlatList,
  StatusBar,
  TextInput,
  Alert,
  Modal,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { launchImageLibrary } from 'react-native-image-picker';
import { COLORS } from '../../theme';
import { useAuth } from '../../context/AuthContext';
import * as noticeApi from '../../api/noticeApi';
import * as commentApi from '../../api/commentApi';
import { getNoticeImageUrl, uploadNoticeImage } from '../../utils/noticeImages';

const CATEGORY_COLORS = {
  Academic: { bg: '#e8f5e9', text: '#1d7837' },
  Update: { bg: '#fff3e0', text: '#e65100' },
  Event: { bg: '#e3f2fd', text: '#1565c0' },
  Facility: { bg: '#fce4ec', text: '#880e4f' },
};

const DEPT_NAMES = {
  BSCS: 'Computer Science',
  CS: 'Computer Science',
  BSSE: 'Software Engineering',
  SE: 'Software Engineering',
  BSAI: 'AI (Artificial Intelligence)',
  AI: 'AI (Artificial Intelligence)',
  ALUMNI: 'Alumni',
};

const formatDate = (iso) => {
  if (!iso) return '';
  return new Date(iso).toLocaleDateString('en-US', {
    month: 'short',
    day: '2-digit',
    year: 'numeric',
  });
};

const formatTime = (iso) => {
  if (!iso) return '';
  return new Date(iso).toLocaleString('en-US', {
    month: 'short',
    day: '2-digit',
    hour: 'numeric',
    minute: '2-digit',
  });
};

const getInitials = (name = '') =>
  name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join('') || '?';

function parseJsonList(val) {
  if (!val) return [];
  if (Array.isArray(val)) return val;
  try {
    const parsed = JSON.parse(val);
    return Array.isArray(parsed) ? parsed : [String(val)];
  } catch {
    return String(val).trim() ? [String(val).trim()] : [];
  }
}

const audienceOf = (item) => {
  // 1. Check Custom Target Groups first
  if (item.target_audience) {
    let groups = [];
    try {
      groups = Array.isArray(item.target_audience)
        ? item.target_audience
        : JSON.parse(item.target_audience);
    } catch {
      groups = [];
    }

    if (groups.length > 0) {
      const text = [];
      for (let i = 0; i < groups.length; i++) {
        const g = groups[i];
        const parts = [];

        if (g.departments && g.departments.length > 0) parts.push(g.departments.join(', '));
        else parts.push('All Depts');

        if (g.semesters && g.semesters.length > 0) parts.push('Sem ' + g.semesters.join(', '));
        if (g.sections && g.sections.length > 0) parts.push('Sec ' + g.sections.join(', '));
        if (g.gender && g.gender !== 'All') parts.push(g.gender);
        if (g.status && g.status.length > 0) parts.push(g.status.join('/'));
        if (g.employment_status && g.employment_status.length > 0) parts.push(g.employment_status.join(', '));
        if (g.technologies && g.technologies.length > 0) parts.push('Tech: ' + g.technologies.join(', '));

        text.push('Group ' + (i + 1) + ': ' + parts.join(' · '));
      }
      return text.join(' | ');
    }
  }

  // 2. Old filters fallback (if no custom groups)
  const targets = parseJsonList(item.department_targets);
  const dept =
    item.department_mode === 'include'
      ? `Only ${targets.map((code) => DEPT_NAMES[code] || code).join(', ')}`
      : item.department_mode === 'exclude'
        ? `All except ${targets.map((code) => DEPT_NAMES[code] || code).join(', ')}`
        : 'All Departments';

  const sem =
    item.semester_from && item.semester_to
      ? `Semester ${item.semester_from}–${item.semester_to}`
      : 'All Semesters';

  let base = `${dept} · ${sem}`;

  if (item.include_alumni) {
    base += ' · Alumni';
    if (item.alumni_employment_status && item.alumni_employment_status !== 'All') {
      base += ` (${item.alumni_employment_status})`;
    }
  }

  if (item.exclude_current_student) {
    base += ' · Excluded Current Student';
  }

  return base;
};

const NoticeSeparator = () => <View style={styles.listSeparator} />;

const NoticeBadges = ({ notice, showOfficial = false }) => {
  const cat = CATEGORY_COLORS[notice.category] || {
    bg: COLORS.lightGreen,
    text: COLORS.accentGreen,
  };
  return (
    <View style={styles.modalBadgeRow}>
      {showOfficial ? (
        <View style={styles.officialBadge}>
          <Text style={styles.officialText}>● OFFICIAL</Text>
        </View>
      ) : (
        <View style={[styles.tag, { backgroundColor: cat.bg }]}>
          <Text style={[styles.tagText, { color: cat.text }]}>{notice.category}</Text>
        </View>
      )}
      {notice.include_alumni ? (
        <View style={styles.alumniBadge}>
          <Text style={styles.alumniBadgeText}>ALUMNI</Text>
        </View>
      ) : null}
    </View>
  );
};

const AdminNoticeBoard = ({ navigation, route }) => {
  const insets = useSafeAreaInsets();
  const { session } = useAuth();
  const currentUser = session?.user;
  const userId = currentUser?.id;

  const [notices, setNotices] = useState([]);
  const [search, setSearch] = useState('');
  const [selectedNotice, setSelectedNotice] = useState(null);
  const [loading, setLoading] = useState(true);

  const [comments, setComments] = useState([]);
  const [commentsLoading, setCommentsLoading] = useState(false);
  const [commentText, setCommentText] = useState('');
  const [commentImage, setCommentImage] = useState(null);
  const [postingComment, setPostingComment] = useState(false);

  const loadNotices = useCallback(async () => {
    setLoading(true);
    try {
      const data = await noticeApi.getAllNotices({
        search: search || undefined,
        user_id: userId,
      });
      setNotices(Array.isArray(data) ? data : []);
    } catch (err) {
      Alert.alert('Error', err.message || 'Could not load notices.');
    } finally {
      setLoading(false);
    }
  }, [search, userId]);

  useEffect(() => {
    const t = setTimeout(loadNotices, 350);
    return () => clearTimeout(t);
  }, [loadNotices]);

  useEffect(() => {
    const dashboardNotice = route?.params?.selectedNotice;
    if (dashboardNotice) {
      setSelectedNotice(dashboardNotice);
      navigation.setParams({ selectedNotice: undefined });
    }
  }, [route?.params?.selectedNotice, navigation]);

  const loadComments = useCallback(async (noticeId) => {
    setCommentsLoading(true);
    try {
      const data = await commentApi.getComments(noticeId);
      setComments(Array.isArray(data) ? data : []);
    } catch (err) {
      // Silent fail
    } finally {
      setCommentsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (selectedNotice) {
      setCommentText('');
      setCommentImage(null);
      loadComments(selectedNotice.id);
    } else {
      setComments([]);
    }
  }, [selectedNotice, loadComments]);

  const handlePickCommentImage = async () => {
    try {
      const result = await launchImageLibrary({
        mediaType: 'photo',
        selectionLimit: 1,
        quality: 0.8,
      });
      if (result.didCancel) return;
      if (result.errorCode) {
        Alert.alert('Image picker error', result.errorMessage || 'Could not open the photo gallery.');
        return;
      }
      const asset = result.assets && result.assets[0];
      if (asset?.uri) setCommentImage(asset);
    } catch (err) {
      Alert.alert('Image picker error', err.message || 'Could not choose an image.');
    }
  };

  const handleAddComment = async () => {
    const trimmed = commentText.trim();
    if ((!trimmed && !commentImage) || !selectedNotice || !userId) return;
    setPostingComment(true);
    try {
      const uploadedUrl = commentImage ? await uploadNoticeImage(commentImage) : null;
      const newComment = await commentApi.addComment(
        selectedNotice.id,
        userId,
        trimmed,
        uploadedUrl
      );
      setComments((prev) => [...prev, newComment]);
      setCommentText('');
      setCommentImage(null);
    } catch (err) {
      Alert.alert('Error', err.message || 'Could not post comment.');
    } finally {
      setPostingComment(false);
    }
  };

  const handleDeleteComment = (comment) => {
    Alert.alert('Delete Comment', 'Are you sure you want to delete this comment?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            await commentApi.deleteComment(comment.id, userId, currentUser.role);
            setComments((prev) => prev.filter((c) => c.id !== comment.id));
          } catch (err) {
            Alert.alert('Error', err.message || 'Could not delete comment.');
          }
        },
      },
    ]);
  };

  const canSubmitComment = (commentText.trim().length > 0 || !!commentImage) && !postingComment;

  const handleDelete = (id) => {
    Alert.alert(
      'Archive Notice',
      'This will remove it from the active Notice Board. Continue?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              await noticeApi.deleteNotice(id);
              setNotices((prev) => prev.filter((n) => n.id !== id));
              setSelectedNotice(null);
            } catch (err) {
              Alert.alert('Error', err.message || 'Could not delete notice.');
            }
          },
        },
      ]
    );
  };

  const renderItem = ({ item }) => {
    const cat = CATEGORY_COLORS[item.category] || { bg: COLORS.lightGreen, text: COLORS.accentGreen };

    return (
      <TouchableOpacity
        activeOpacity={0.8}
        style={styles.card}
        onPress={() => setSelectedNotice(item)}
      >
        <View style={styles.badgeRow}>
          <NoticeBadges notice={item} showOfficial />
        </View>

        <View style={styles.cardTop}>
          <View style={[styles.tag, { backgroundColor: cat.bg }]}>
            <Text style={[styles.tagText, { color: cat.text }]}>{item.category}</Text>
          </View>
          <Text style={styles.cardDate}>{formatDate(item.created_at)}</Text>
        </View>

        {item.image_url ? (
          <Image
            source={{ uri: getNoticeImageUrl(item.image_url) }}
            style={styles.cardImage}
            resizeMode="cover"
          />
        ) : null}

        <Text style={styles.cardTitle}>{item.title}</Text>
        {item.notice_date ? (
          <Text style={styles.cardDate}>📅 Event / deadline: {formatDate(item.notice_date)}</Text>
        ) : null}
        <Text style={styles.cardAudience}>👥 {audienceOf(item)}</Text>

        <View style={styles.actionRow}>
          <TouchableOpacity
            activeOpacity={0.8}
            style={styles.deleteBtn}
            onPress={() => handleDelete(item.id)}
          >
            <Text style={styles.deleteIcon}>🗑</Text>
            <Text style={styles.deleteBtnText}>Delete</Text>
          </TouchableOpacity>
        </View>
      </TouchableOpacity>
    );
  };

  return (
    <View style={styles.container}>
      <StatusBar translucent backgroundColor="transparent" barStyle="light-content" />

      <View style={[styles.header, { paddingTop: insets.top + 10 }]}>
        <View style={styles.headerRow}>
          <TouchableOpacity
            activeOpacity={0.75}
            style={styles.backBtn}
            onPress={() => navigation.goBack()}
          >
            <Text style={styles.backArrow}>←</Text>
          </TouchableOpacity>

          <Text style={styles.headerTitle}>Manage Notices</Text>

          <TouchableOpacity
            activeOpacity={0.8}
            style={styles.addBtn}
            onPress={() => navigation.navigate('AdminPostNotice', {})}
          >
            <Text style={styles.addBtnText}>+ New</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.searchBar}>
          <Text style={styles.searchIcon}>🔍</Text>
          <TextInput
            style={styles.searchInput}
            placeholder="Search notices..."
            placeholderTextColor={COLORS.placeholder}
            value={search}
            onChangeText={setSearch}
          />
          {search.length > 0 && (
            <TouchableOpacity onPress={() => setSearch('')}>
              <Text style={styles.clearBtn}>✕</Text>
            </TouchableOpacity>
          )}
        </View>
      </View>

      <Text style={styles.resultCount}>
        {loading ? 'Loading…' : `${notices.length} notice${notices.length !== 1 ? 's' : ''}`}
      </Text>

      <FlatList
        data={notices}
        keyExtractor={(item) => String(item.id)}
        renderItem={renderItem}
        contentContainerStyle={[styles.listContent, { paddingBottom: Math.max(insets.bottom, 20) + 24 }]}
        ItemSeparatorComponent={NoticeSeparator}
        showsVerticalScrollIndicator={false}
        onRefresh={loadNotices}
        refreshing={loading}
        ListEmptyComponent={
          !loading && (
            <View style={styles.emptyBox}>
              <Text style={styles.emptyEmoji}>📭</Text>
              <Text style={styles.emptyText}>No notices found</Text>
            </View>
          )
        }
      />

      <Modal
        visible={!!selectedNotice}
        transparent
        animationType="slide"
        onRequestClose={() => setSelectedNotice(null)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.modalOverlay}
        >
          <View style={[styles.modalCard, { paddingBottom: Math.max(insets.bottom, 20) }]}>
            {selectedNotice && (
              <>
                <View style={styles.modalHandle} />

                <View style={styles.modalTopRow}>
                  <NoticeBadges notice={selectedNotice} />
                  <Text style={styles.cardDate}>{formatDate(selectedNotice.created_at)}</Text>
                </View>

                <Text style={styles.modalTitle}>{selectedNotice.title}</Text>
                {selectedNotice.notice_date ? (
                  <Text style={styles.cardDate}>
                    📅 Event / deadline: {formatDate(selectedNotice.notice_date)}
                  </Text>
                ) : null}
                {selectedNotice.image_url ? (
                  <Image
                    source={{ uri: getNoticeImageUrl(selectedNotice.image_url) }}
                    style={styles.modalImage}
                    resizeMode="contain"
                  />
                ) : null}
                <Text style={styles.modalAudience}>👥 Target: {audienceOf(selectedNotice)}</Text>

                <View style={styles.divider} />

                <ScrollView showsVerticalScrollIndicator={false} style={styles.modalScroll}>
                  <Text style={styles.modalBody}>{selectedNotice.description}</Text>
                  {selectedNotice.posted_by_name ? (
                    <Text style={styles.modalPostedBy}>Posted by {selectedNotice.posted_by_name}</Text>
                  ) : null}

                  <View style={styles.commentsDivider} />
                  <Text style={styles.commentsHeader}>
                    💬 Comments {comments.length > 0 ? `(${comments.length})` : ''}
                  </Text>

                  {commentsLoading ? (
                    <Text style={styles.commentsEmpty}>Loading comments…</Text>
                  ) : comments.length === 0 ? (
                    <Text style={styles.commentsEmpty}>No comments yet.</Text>
                  ) : (
                    comments.map((c) => (
                      <View key={c.id} style={styles.commentRow}>
                        <View style={styles.commentAvatar}>
                          <Text style={styles.commentAvatarText}>{getInitials(c.name)}</Text>
                        </View>

                        <View style={styles.commentBody}>
                          <View style={styles.commentMetaRow}>
                            <Text style={styles.commentName}>{c.name}</Text>
                            {c.role === 'admin' && (
                              <View style={styles.adminBadge}>
                                <Text style={styles.adminBadgeText}>ADMIN</Text>
                              </View>
                            )}
                            <Text style={styles.commentTime}>{formatTime(c.created_at)}</Text>
                          </View>

                          {c.comment_text ? (
                            <Text style={styles.commentText}>{c.comment_text}</Text>
                          ) : null}

                          {c.image_url ? (
                            <Image
                              source={{ uri: getNoticeImageUrl(c.image_url) }}
                              style={styles.commentImage}
                              resizeMode="cover"
                            />
                          ) : null}
                        </View>

                        <TouchableOpacity
                          activeOpacity={0.75}
                          onPress={() => handleDeleteComment(c)}
                          style={styles.commentDeleteBtn}
                        >
                          <Text style={styles.commentDeleteIcon}>🗑</Text>
                        </TouchableOpacity>
                      </View>
                    ))
                  )}
                </ScrollView>

                {commentImage ? (
                  <View style={styles.commentPreviewRow}>
                    <Image
                      source={{ uri: commentImage.uri }}
                      style={styles.commentPreviewThumb}
                      resizeMode="cover"
                    />
                    <Text style={styles.commentPreviewLabel} numberOfLines={1}>
                      {commentImage.fileName || 'Attached image'}
                    </Text>
                    <TouchableOpacity
                      onPress={() => setCommentImage(null)}
                      style={styles.removePreviewBtn}
                    >
                      <Text style={styles.removePreviewText}>✕</Text>
                    </TouchableOpacity>
                  </View>
                ) : null}

                <View style={styles.commentInputRow}>
                  <TouchableOpacity
                    activeOpacity={0.75}
                    style={styles.commentAttachBtn}
                    onPress={handlePickCommentImage}
                    disabled={postingComment}
                  >
                    <Text style={styles.commentAttachIcon}>🖼</Text>
                  </TouchableOpacity>

                  <TextInput
                    style={styles.commentInput}
                    placeholder="Write a comment..."
                    placeholderTextColor={COLORS.placeholder}
                    value={commentText}
                    onChangeText={setCommentText}
                    multiline
                  />

                  <TouchableOpacity
                    activeOpacity={0.8}
                    style={[styles.commentSendBtn, !canSubmitComment && styles.commentSendBtnDisabled]}
                    onPress={handleAddComment}
                    disabled={!canSubmitComment}
                  >
                    <Text style={styles.commentSendText}>{postingComment ? '...' : 'Send'}</Text>
                  </TouchableOpacity>
                </View>

                <View style={styles.modalActions}>
                  <TouchableOpacity
                    activeOpacity={0.8}
                    style={styles.modalCloseBtn}
                    onPress={() => setSelectedNotice(null)}
                  >
                    <Text style={styles.modalCloseText}>Close</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    activeOpacity={0.8}
                    style={styles.modalDeleteBtn}
                    onPress={() => handleDelete(selectedNotice.id)}
                  >
                    <Text style={styles.modalDeleteText}>🗑  Delete Notice</Text>
                  </TouchableOpacity>
                </View>
              </>
            )}
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  header: { backgroundColor: COLORS.primaryGreen, paddingHorizontal: 18, paddingBottom: 16 },
  headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 },
  backBtn: { width: 34, height: 34, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  backArrow: { fontSize: 22, color: COLORS.white, fontWeight: '600' },
  headerTitle: { fontSize: 18, fontWeight: '800', color: COLORS.white },
  addBtn: { backgroundColor: 'rgba(255,255,255,0.2)', paddingHorizontal: 13, paddingVertical: 6, borderRadius: 20, borderWidth: 1, borderColor: 'rgba(255,255,255,0.38)' },
  addBtnText: { color: COLORS.white, fontWeight: '700', fontSize: 12 },
  searchBar: { flexDirection: 'row', alignItems: 'center', backgroundColor: COLORS.white, borderRadius: 13, paddingHorizontal: 12, paddingVertical: 9, gap: 8 },
  searchIcon: { fontSize: 15 },
  searchInput: { flex: 1, fontSize: 14, color: COLORS.textPrimary, paddingVertical: 0 },
  clearBtn: { fontSize: 14, color: COLORS.textSubtitle, paddingHorizontal: 4, fontWeight: '700' },
  resultCount: { paddingHorizontal: 18, paddingTop: 12, paddingBottom: 4, fontSize: 11, color: COLORS.textSubtitle, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.5 },
  listContent: { paddingHorizontal: 16, paddingTop: 8 },
  listSeparator: { height: 12 },
  card: { backgroundColor: COLORS.white, borderRadius: 16, padding: 16, elevation: 2 },
  badgeRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 10, flexWrap: 'wrap' },
  modalBadgeRow: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  officialBadge: { alignSelf: 'flex-start', backgroundColor: COLORS.lightGreen, paddingHorizontal: 10, paddingVertical: 3, borderRadius: 20 },
  officialText: { fontSize: 10, fontWeight: '800', color: COLORS.accentGreen, letterSpacing: 0.5 },
  alumniBadge: { backgroundColor: '#ede7f6', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 20 },
  alumniBadgeText: { fontSize: 10, fontWeight: '800', color: '#4527a0', letterSpacing: 0.4 },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  cardImage: { width: '100%', height: 150, borderRadius: 12, marginTop: 4, marginBottom: 10, backgroundColor: COLORS.cardFill },
  tag: { paddingHorizontal: 10, paddingVertical: 3, borderRadius: 20 },
  tagText: { fontSize: 11, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.4 },
  cardDate: { fontSize: 12, color: COLORS.textSubtitle, marginBottom: 2 },
  cardTitle: { fontSize: 15, fontWeight: '700', color: COLORS.textPrimary, marginBottom: 4, lineHeight: 21 },
  cardAudience: { fontSize: 12, color: COLORS.textSubtitle, marginTop: 2, marginBottom: 12, lineHeight: 17 },
  actionRow: { flexDirection: 'row', gap: 10 },
  deleteBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, backgroundColor: '#fff0f0', paddingVertical: 9, borderRadius: 12 },
  deleteIcon: { fontSize: 13 },
  deleteBtnText: { fontSize: 13, fontWeight: '700', color: COLORS.errorRed },
  emptyBox: { alignItems: 'center', paddingVertical: 56 },
  emptyEmoji: { fontSize: 38, marginBottom: 10 },
  emptyText: { fontSize: 14, color: COLORS.textSubtitle, fontWeight: '600' },
  modalOverlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.45)' },
  modalCard: { backgroundColor: COLORS.white, borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingHorizontal: 22, paddingTop: 14, maxHeight: '90%' },
  modalHandle: { width: 38, height: 4, backgroundColor: COLORS.cardFill, borderRadius: 2, alignSelf: 'center', marginBottom: 16 },
  modalTopRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10, gap: 8 },
  modalTitle: { fontSize: 18, fontWeight: '800', color: COLORS.textPrimary, lineHeight: 25, marginBottom: 4 },
  modalImage: { width: '100%', height: 210, borderRadius: 12, marginVertical: 10, backgroundColor: COLORS.cardFill },
  modalScroll: { maxHeight: 280 },
  modalAudience: { fontSize: 12, color: COLORS.textSubtitle, marginTop: 4, marginBottom: 12, lineHeight: 18 },
  divider: { height: 1, backgroundColor: COLORS.cardFill, marginBottom: 12 },
  modalBody: { fontSize: 14, color: COLORS.textPrimary, lineHeight: 21 },
  modalPostedBy: { fontSize: 12, color: COLORS.placeholder, marginTop: 8, fontStyle: 'italic' },
  commentsDivider: { height: 1, backgroundColor: COLORS.cardFill, marginTop: 14, marginBottom: 12 },
  commentsHeader: { fontSize: 14, fontWeight: '800', color: COLORS.textPrimary, marginBottom: 10 },
  commentsEmpty: { fontSize: 13, color: COLORS.textSubtitle, fontStyle: 'italic', marginBottom: 10 },
  commentRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, marginBottom: 12 },
  commentAvatar: { width: 32, height: 32, borderRadius: 16, backgroundColor: COLORS.lightGreen, alignItems: 'center', justifyContent: 'center' },
  commentAvatarText: { fontSize: 11, fontWeight: '800', color: COLORS.accentGreen },
  commentBody: { flex: 1 },
  commentMetaRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 2, flexWrap: 'wrap' },
  commentName: { fontSize: 13, fontWeight: '700', color: COLORS.textPrimary },
  adminBadge: { backgroundColor: COLORS.lightGreen, paddingHorizontal: 6, paddingVertical: 1, borderRadius: 8 },
  adminBadgeText: { fontSize: 9, fontWeight: '800', color: COLORS.accentGreen },
  commentTime: { fontSize: 11, color: COLORS.placeholder },
  commentText: { fontSize: 13, color: COLORS.textPrimary, lineHeight: 19 },
  commentImage: { width: '100%', height: 150, borderRadius: 10, marginTop: 6, backgroundColor: COLORS.cardFill },
  commentDeleteBtn: { padding: 4 },
  commentDeleteIcon: { fontSize: 14 },
  commentPreviewRow: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: COLORS.cardFill, borderRadius: 12, padding: 8, marginTop: 8 },
  commentPreviewThumb: { width: 40, height: 40, borderRadius: 8 },
  commentPreviewLabel: { flex: 1, fontSize: 12, color: COLORS.textPrimary, fontWeight: '600' },
  removePreviewBtn: { paddingHorizontal: 6, paddingVertical: 2 },
  removePreviewText: { fontSize: 14, color: COLORS.errorRed, fontWeight: '700' },
  commentInputRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 8, marginTop: 8, paddingTop: 10, borderTopWidth: 1, borderTopColor: COLORS.cardFill },
  commentAttachBtn: { backgroundColor: COLORS.lightGreen, borderRadius: 13, paddingHorizontal: 11, paddingVertical: 10, justifyContent: 'center', alignItems: 'center' },
  commentAttachIcon: { fontSize: 16 },
  commentInput: { flex: 1, backgroundColor: COLORS.cardFill, borderRadius: 13, paddingHorizontal: 13, paddingVertical: 9, fontSize: 13, color: COLORS.textPrimary, maxHeight: 88 },
  commentSendBtn: { backgroundColor: COLORS.accentGreen, borderRadius: 13, paddingHorizontal: 15, paddingVertical: 10 },
  commentSendBtnDisabled: { opacity: 0.45 },
  commentSendText: { color: COLORS.white, fontWeight: '700', fontSize: 13 },
  modalActions: { flexDirection: 'row', gap: 10, marginTop: 10 },
  modalCloseBtn: { flex: 1, backgroundColor: COLORS.cardFill, borderRadius: 12, paddingVertical: 12, alignItems: 'center' },
  modalCloseText: { color: COLORS.textSubtitle, fontWeight: '700', fontSize: 13 },
  modalDeleteBtn: { flex: 1, backgroundColor: '#fff0f0', borderRadius: 12, paddingVertical: 12, alignItems: 'center' },
  modalDeleteText: { color: COLORS.errorRed, fontWeight: '700', fontSize: 13 },
});

export default AdminNoticeBoard;