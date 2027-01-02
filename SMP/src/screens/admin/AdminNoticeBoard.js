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
import * as feedbackApi from '../../api/feedbackApi';
import { getNoticeImageUrl, uploadNoticeImage } from '../../utils/noticeImages';

const MAX_PINNED_NOTICES = 4;

// Category pill palettes for notice cards and modals
const CATEGORY_COLORS = {
  Academic: { bg: '#e8f5e9', text: '#1d7837' },
  Update: { bg: '#fff3e0', text: '#e65100' },
  Event: { bg: '#e3f2fd', text: '#1565c0' },
  Facility: { bg: '#fce4ec', text: '#880e4f' },
};

// Human-readable department labels for legacy notice targeting summaries
const DEPT_NAMES = {
  BSCS: 'Computer Science',
  CS: 'Computer Science',
  BSSE: 'Software Engineering',
  SE: 'Software Engineering',
  BSAI: 'AI (Artificial Intelligence)',
  AI: 'AI (Artificial Intelligence)',
  ALUMNI: 'Alumni',
};

// Date, timestamp, and avatar helpers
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

const isCommentsDisabled = (notice) => {
  const val = notice?.comments_disabled;
  return val === true || val === 1 || val === '1';
};

const isPinnedNotice = (notice) => {
  const val = notice?.is_pinned;
  return val === true || val === 1 || val === '1';
};

const isFeedbackEnabled = (notice) => {
  const val = notice?.feedback_enabled;
  return val === true || val === 1 || val === '1';
};

// Safely normalizes JSON array strings or scalar values from API responses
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

// Formats a CGPA range consistently across groups and legacy notice fields
const formatCgpaRange = (minRaw, maxRaw) => {
  const hasMin = minRaw !== null && minRaw !== undefined && String(minRaw).trim() !== '';
  const hasMax = maxRaw !== null && maxRaw !== undefined && String(maxRaw).trim() !== '';
  if (!hasMin && !hasMax) return '';

  const minVal = hasMin ? Number(minRaw) : null;
  const maxVal = hasMax ? Number(maxRaw) : null;
  const minStr = Number.isFinite(minVal) ? minVal.toFixed(2) : String(minRaw);
  const maxStr = Number.isFinite(maxVal) ? maxVal.toFixed(2) : String(maxRaw);

  if (hasMin && hasMax) return `CGPA ${minStr}–${maxStr}`;
  if (hasMin) return `CGPA ≥ ${minStr}`;
  return `CGPA ≤ ${maxStr}`;
};

// Builds a human-readable audience label from custom OR-groups or legacy targeting fields
const audienceOf = (item) => {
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

        const departments = parseJsonList(g.departments);
        if (departments.length > 0) parts.push(departments.join(', '));
        else parts.push('All Depts');

        const semesters = parseJsonList(g.semesters);
        if (semesters.length > 0) parts.push('Sem ' + semesters.join(', '));

        const sections = parseJsonList(g.sections);
        if (sections.length > 0) parts.push('Sec ' + sections.join(', '));

        if (g.gender && g.gender !== 'All') parts.push(g.gender);

        const cgpaLabel = formatCgpaRange(g.min_cgpa, g.max_cgpa);
        if (cgpaLabel) parts.push(cgpaLabel);

        const statuses = parseJsonList(g.status);
        if (statuses.length > 0) {
          parts.push(statuses.map((s) => (s === 'alumni' ? 'Alumni' : 'Current')).join('/'));
        }

        const employment = parseJsonList(g.employment_status);
        if (employment.length > 0) {
          parts.push(employment.join(', '));
        }

        const technologies = parseJsonList(g.technologies);
        if (technologies.length > 0) {
          parts.push('Tech: ' + technologies.join(', '));
        }

        text.push('Group ' + (i + 1) + ': ' + parts.join(' · '));
      }
      return text.join(' | ');
    }
  }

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

  const legacyCgpa = formatCgpaRange(item.min_cgpa, item.max_cgpa);
  if (legacyCgpa) base += ` · ${legacyCgpa}`;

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
  const commentsOff = isCommentsDisabled(notice);
  const pinned = isPinnedNotice(notice);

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
      {pinned ? (
        <View style={styles.pinnedBadge}>
          <Text style={styles.pinnedBadgeText}>📌 PINNED</Text>
        </View>
      ) : null}
      {notice.include_alumni ? (
        <View style={styles.alumniBadge}>
          <Text style={styles.alumniBadgeText}>ALUMNI</Text>
        </View>
      ) : null}
      {commentsOff ? (
        <View style={styles.commentsOffBadge}>
          <Text style={styles.commentsOffBadgeText}>🔒 COMMENTS OFF</Text>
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
  const [pinningId, setPinningId] = useState(null);
  const [togglingCommentsId, setTogglingCommentsId] = useState(null);

  const [comments, setComments] = useState([]);
  const [commentsLoading, setCommentsLoading] = useState(false);
  const [commentText, setCommentText] = useState('');
  const [commentImage, setCommentImage] = useState(null);
  const [postingComment, setPostingComment] = useState(false);

  // Feedback summary, responses list, and poster review modal state
  const [feedbackNotice, setFeedbackNotice] = useState(null);
  const [feedbackSummary, setFeedbackSummary] = useState({ total: 0, average_rating: 0 });
  const [feedbackItems, setFeedbackItems] = useState([]);
  const [feedbackLoading, setFeedbackLoading] = useState(false);
  const [reviewingItem, setReviewingItem] = useState(null);
  const [reviewerRating, setReviewerRating] = useState(5);
  const [reviewerComment, setReviewerComment] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);

  const commentsDisabled = isCommentsDisabled(selectedNotice);
  const pinnedCount = notices.filter(isPinnedNotice).length;
  const pinLimitReached = pinnedCount >= MAX_PINNED_NOTICES;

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
    const unsubscribe = navigation.addListener('focus', () => {
      loadNotices();
    });
    return unsubscribe;
  }, [navigation, loadNotices]);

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
      // Silent fail so modal still displays the notice body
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

  const loadNoticeFeedback = useCallback(
    async (noticeId) => {
      if (!noticeId) return;
      setFeedbackLoading(true);
      try {
        const res = await feedbackApi.getNoticeFeedbackList(noticeId, {
          userId,
          role: currentUser?.role,
        });
        const payload = res?.data && !Array.isArray(res.data) ? res.data : res;
        const list = Array.isArray(payload)
          ? payload
          : Array.isArray(payload?.responses)
            ? payload.responses
            : Array.isArray(payload?.items)
              ? payload.items
              : Array.isArray(payload?.feedback)
                ? payload.feedback
                : Array.isArray(payload?.rows)
                  ? payload.rows
                  : Array.isArray(payload?.data)
                    ? payload.data
                    : [];

        const computedAvg =
          list.length > 0
            ? list.reduce((sum, item) => sum + Number(item?.rating || 0), 0) / list.length
            : 0;

        const summaryTotal =
          payload?.total ?? payload?.summary?.total ?? res?.total ?? list.length;
        const summaryAvg =
          payload?.average_rating ??
          payload?.summary?.average_rating ??
          res?.average_rating ??
          Number(computedAvg.toFixed(1));

        setFeedbackItems(list);
        setFeedbackSummary({
          total: summaryTotal,
          average_rating: summaryAvg,
        });
      } catch (err) {
        Alert.alert('Error', err?.message || 'Could not load feedback responses.');
      } finally {
        setFeedbackLoading(false);
      }
    },
    [userId, currentUser?.role]
  );

  const openFeedbackModal = (notice) => {
    if (!notice?.id) return;
    setSelectedNotice(null);
    setFeedbackNotice(notice);
    setReviewingItem(null);
    loadNoticeFeedback(notice.id);
  };

  const openReviewModal = (item) => {
    setReviewingItem(item);
    setReviewerRating(Number(item?.reviewer_rating) || 5);
    setReviewerComment(item?.reviewer_comment || '');
  };

  const handleSubmitReview = async () => {
    if (!feedbackNotice?.id || !reviewingItem?.id) return;
    setSubmittingReview(true);
    try {
      await feedbackApi.submitReviewerReply(feedbackNotice.id, reviewingItem.id, {
        reviewer_id: userId,
        reviewer_role: currentUser?.role || 'admin',
        reviewer_rating: reviewerRating,
        reviewer_comment: reviewerComment.trim(),
      });
      await loadNoticeFeedback(feedbackNotice.id);
      setReviewingItem(null);
      Alert.alert('Review Saved', 'Your response has been sent to the student.');
    } catch (err) {
      Alert.alert('Error', err?.message || 'Could not save review.');
    } finally {
      setSubmittingReview(false);
    }
  };

  const handlePickCommentImage = async () => {
    if (commentsDisabled) return;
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
    if (commentsDisabled) return;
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
            await commentApi.deleteComment(comment.id, userId, currentUser?.role);
            setComments((prev) => prev.filter((c) => c.id !== comment.id));
          } catch (err) {
            Alert.alert('Error', err.message || 'Could not delete comment.');
          }
        },
      },
    ]);
  };

  const canSubmitComment =
    !commentsDisabled && (commentText.trim().length > 0 || !!commentImage) && !postingComment;

  const handleEdit = (notice) => {
    if (!notice?.id) return;
    setSelectedNotice(null);
    navigation.navigate('AdminPostNotice', { editNotice: notice });
  };

  const handleToggleComments = async (notice) => {
    if (!notice?.id || togglingCommentsId) return;
    const nextDisabled = !isCommentsDisabled(notice);
    setTogglingCommentsId(notice.id);
    try {
      if (typeof noticeApi.toggleComments === 'function') {
        await noticeApi.toggleComments(notice.id, nextDisabled);
      } else if (typeof noticeApi.updateNotice === 'function') {
        await noticeApi.updateNotice(notice.id, { comments_disabled: nextDisabled });
      } else {
        throw new Error('Comments API is not wired in noticeApi.js.');
      }

      setNotices((prev) =>
        prev.map((n) => (n.id === notice.id ? { ...n, comments_disabled: nextDisabled } : n))
      );
      setSelectedNotice((prev) =>
        prev && prev.id === notice.id ? { ...prev, comments_disabled: nextDisabled } : prev
      );
    } catch (err) {
      Alert.alert('Error', err?.message || 'Could not update comment setting.');
    } finally {
      setTogglingCommentsId(null);
    }
  };

  const handleTogglePin = async (notice) => {
    if (!notice?.id || pinningId) return;
    const nextPinned = !isPinnedNotice(notice);
    setPinningId(notice.id);
    try {
      if (typeof noticeApi.togglePin === 'function') {
        await noticeApi.togglePin(notice.id, nextPinned);
      } else if (typeof noticeApi.updateNotice === 'function') {
        await noticeApi.updateNotice(notice.id, { is_pinned: nextPinned });
      } else {
        throw new Error('Pin API is not wired in noticeApi.js.');
      }

      setNotices((prev) =>
        prev.map((n) => (n.id === notice.id ? { ...n, is_pinned: nextPinned } : n))
      );
      setSelectedNotice((prev) =>
        prev && prev.id === notice.id ? { ...prev, is_pinned: nextPinned } : prev
      );
      await loadNotices();
    } catch (err) {
      const isPinLimit =
        nextPinned && (err?.status === 409 || err?.code === 'PIN_LIMIT_REACHED');
      Alert.alert(
        isPinLimit ? 'Pin Limit Reached (4/4)' : 'Error',
        err?.message ||
          (isPinLimit
            ? 'Maximum of 4 pinned notices reached. Unpin one first.'
            : 'Could not update pin status.')
      );
    } finally {
      setPinningId(null);
    }
  };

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
    const pinned = isPinnedNotice(item);
    const commentsOff = isCommentsDisabled(item);
    const feedbackOn = isFeedbackEnabled(item);
    const isPinBusy = pinningId === item.id;
    const isCommentsBusy = togglingCommentsId === item.id;
    const cardImgUri = getNoticeImageUrl(item.image_url);

    return (
      <TouchableOpacity
        activeOpacity={0.8}
        style={[styles.card, pinned && styles.pinnedCard]}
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

        {cardImgUri ? (
          <Image
            source={{ uri: cardImgUri }}
            style={styles.cardImage}
            resizeMode="contain"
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
            disabled={isPinBusy}
            style={[styles.pinBtn, pinned && styles.pinBtnActive, isPinBusy && styles.btnDisabled]}
            onPress={() => handleTogglePin(item)}
          >
            <Text style={[styles.pinBtnText, pinned && styles.pinBtnTextActive]}>
              {isPinBusy ? '...' : pinned ? '📌 Unpin' : '📌 Pin'}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            activeOpacity={0.8}
            style={styles.editBtn}
            onPress={() => handleEdit(item)}
          >
            <Text style={styles.editBtnText}>✏️ Edit</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.actionRowSecondary}>
          <TouchableOpacity
            activeOpacity={0.8}
            disabled={isCommentsBusy}
            style={[
              styles.commentsToggleBtn,
              commentsOff && styles.commentsToggleBtnOff,
              isCommentsBusy && styles.btnDisabled,
            ]}
            onPress={() => handleToggleComments(item)}
          >
            <Text
              style={[
                styles.commentsToggleText,
                commentsOff && styles.commentsToggleTextOff,
              ]}
            >
              {isCommentsBusy
                ? '...'
                : commentsOff
                  ? '🔓 Comments Off (Tap On)'
                  : '💬 Comments On (Tap Off)'}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            activeOpacity={0.8}
            style={styles.deleteBtn}
            onPress={() => handleDelete(item.id)}
          >
            <Text style={styles.deleteIcon}>🗑</Text>
            <Text style={styles.deleteBtnText}>Delete</Text>
          </TouchableOpacity>
        </View>

        {feedbackOn ? (
          <TouchableOpacity
            activeOpacity={0.8}
            style={styles.feedbackBtn}
            onPress={() => openFeedbackModal(item)}
          >
            <Text style={styles.feedbackBtnText}>📝 View Feedback</Text>
          </TouchableOpacity>
        ) : null}
      </TouchableOpacity>
    );
  };

  const modalImgUri = selectedNotice ? getNoticeImageUrl(selectedNotice.image_url) : null;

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

      <View style={styles.metaBar}>
        <Text style={styles.resultCount}>
          {loading ? 'Loading…' : `${notices.length} notice${notices.length !== 1 ? 's' : ''}`}
        </Text>
        <View style={[styles.pinCountPill, pinLimitReached && styles.pinCountPillFull]}>
          <Text style={[styles.pinCountText, pinLimitReached && styles.pinCountTextFull]}>
            📌 {pinnedCount}/{MAX_PINNED_NOTICES} Pinned
          </Text>
        </View>
      </View>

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
                {modalImgUri ? (
                  <Image
                    source={{ uri: modalImgUri }}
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
                    <Text style={styles.commentsEmpty}>
                      {commentsDisabled ? 'No comments on this notice.' : 'No comments yet.'}
                    </Text>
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
                              resizeMode="contain"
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

                {commentsDisabled ? (
                  <View style={styles.commentsDisabledBanner}>
                    <Text style={styles.commentsDisabledIcon}>🔒</Text>
                    <Text style={styles.commentsDisabledText}>
                      Comments are disabled for this notice.
                    </Text>
                  </View>
                ) : (
                  <>
                    {commentImage ? (
                      <View style={styles.commentPreviewRow}>
                        <Image
                          source={{ uri: commentImage.uri }}
                          style={styles.commentPreviewThumb}
                          resizeMode="contain"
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
                        style={[
                          styles.commentSendBtn,
                          !canSubmitComment && styles.commentSendBtnDisabled,
                        ]}
                        onPress={handleAddComment}
                        disabled={!canSubmitComment}
                      >
                        <Text style={styles.commentSendText}>{postingComment ? '...' : 'Send'}</Text>
                      </TouchableOpacity>
                    </View>
                  </>
                )}

                {isFeedbackEnabled(selectedNotice) ? (
                  <TouchableOpacity
                    activeOpacity={0.8}
                    style={styles.feedbackBtn}
                    onPress={() => openFeedbackModal(selectedNotice)}
                  >
                    <Text style={styles.feedbackBtnText}>📝 View Feedback</Text>
                  </TouchableOpacity>
                ) : null}

                <View style={styles.modalActions}>
                  <TouchableOpacity
                    activeOpacity={0.8}
                    style={styles.modalEditBtn}
                    onPress={() => handleEdit(selectedNotice)}
                  >
                    <Text style={styles.modalEditText}>✏️ Edit</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    activeOpacity={0.8}
                    disabled={togglingCommentsId === selectedNotice.id}
                    style={styles.modalCommentsBtn}
                    onPress={() => handleToggleComments(selectedNotice)}
                  >
                    <Text style={styles.modalCommentsText}>
                      {commentsDisabled ? '🔓 Comments On' : '🔒 Comments Off'}
                    </Text>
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

      {/* Feedback Summary & Student Responses Modal */}
      <Modal
        visible={!!feedbackNotice}
        transparent
        animationType="slide"
        onRequestClose={() => {
          setFeedbackNotice(null);
          setReviewingItem(null);
        }}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalCard, { paddingBottom: Math.max(insets.bottom, 20) }]}>
            <View style={styles.modalHandle} />
            <Text style={styles.modalTitle}>📝 Feedback Responses</Text>
            {feedbackNotice ? (
              <Text style={styles.feedbackSubtitle} numberOfLines={2}>
                {feedbackNotice.title}
              </Text>
            ) : null}

            <View style={styles.summaryRow}>
              <View style={styles.summaryCard}>
                <Text style={styles.summaryValue}>{feedbackSummary.total}</Text>
                <Text style={styles.summaryLabel}>Responses</Text>
              </View>
              <View style={styles.summaryCard}>
                <Text style={styles.summaryValue}>
                  {Number(feedbackSummary.average_rating || 0).toFixed(1)} / 5
                </Text>
                <Text style={styles.summaryLabel}>Avg Rating</Text>
              </View>
            </View>

            <Text style={styles.studentsListHeading}>
              Students Who Submitted ({feedbackItems.length})
            </Text>

            <ScrollView style={styles.feedbackScroll} showsVerticalScrollIndicator={false}>
              {feedbackLoading ? (
                <Text style={styles.commentsEmpty}>Loading feedback…</Text>
              ) : feedbackItems.length === 0 ? (
                <Text style={styles.commentsEmpty}>
                  {Number(feedbackSummary.total || 0) > 0
                    ? 'Summary count is available, but no student records were returned by the API.'
                    : 'No feedback submitted yet.'}
                </Text>
              ) : (
                feedbackItems.map((item, idx) => {
                  const studentLabel =
                    item.student_name ||
                    item.name ||
                    item.full_name ||
                    (item.student_id ? `Student #${item.student_id}` : `Student ${idx + 1}`);
                  const studentMeta = [item.arid_no, item.department, item.semester]
                    .filter(Boolean)
                    .join(' · ');
                  const hasReview =
                    (item.reviewer_rating !== null && item.reviewer_rating !== undefined) ||
                    Boolean(item.reviewer_comment);

                  return (
                    <View key={item.id ?? `${studentLabel}-${idx}`} style={styles.feedbackItemCard}>
                      <View style={styles.feedbackItemTop}>
                        <View style={styles.studentInfoCol}>
                          <Text style={styles.studentName}>{studentLabel}</Text>
                          {studentMeta ? (
                            <Text style={styles.studentMeta}>{studentMeta}</Text>
                          ) : null}
                        </View>
                        <View style={styles.actionTag}>
                          <Text style={styles.actionTagText}>
                            {item.button_label || 'Submitted'}
                          </Text>
                        </View>
                      </View>

                      <Text style={styles.ratingText}>
                        Rating: {'★'.repeat(Number(item.rating || 0))}
                        {'☆'.repeat(Math.max(0, 5 - Number(item.rating || 0)))} ({item.rating}/5)
                      </Text>

                      {Array.isArray(item.answers) && item.answers.length > 0 && (
                        <View style={styles.answersBox}>
                          {item.answers.map((ans, ansIdx) => {
                            const q = typeof ans === 'object' ? ans?.question : `Q${ansIdx + 1}`;
                            const a = typeof ans === 'object' ? ans?.answer : String(ans || '');
                            return (
                              <View key={ansIdx} style={styles.answerRow}>
                                <Text style={styles.answerQ}>{q}</Text>
                                <Text style={styles.answerA}>{a || '—'}</Text>
                              </View>
                            );
                          })}
                        </View>
                      )}

                      {hasReview ? (
                        <View style={styles.posterReviewBox}>
                          <Text style={styles.posterReviewLabel}>
                            Your Review ({item.reviewer_rating ?? '—'}/5)
                          </Text>
                          {item.reviewer_comment ? (
                            <Text style={styles.posterReviewText}>{item.reviewer_comment}</Text>
                          ) : null}
                        </View>
                      ) : null}

                      <TouchableOpacity
                        activeOpacity={0.8}
                        style={styles.replyBtn}
                        onPress={() => openReviewModal(item)}
                      >
                        <Text style={styles.replyBtnText}>
                          {hasReview ? '✏️ Edit Review' : '💬 Reply / Review'}
                        </Text>
                      </TouchableOpacity>
                    </View>
                  );
                })
              )}
            </ScrollView>

            <TouchableOpacity
              activeOpacity={0.8}
              style={styles.modalCloseBtnFull}
              onPress={() => {
                setFeedbackNotice(null);
                setReviewingItem(null);
              }}
            >
              <Text style={styles.modalCloseText}>Close</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Poster Reply / Review Modal */}
      <Modal
        visible={!!reviewingItem}
        transparent
        animationType="fade"
        onRequestClose={() => setReviewingItem(null)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.reviewModalOverlay}
        >
          <View style={styles.reviewModalCard}>
            <Text style={styles.modalTitle}>Review Student Feedback</Text>
            <Text style={styles.feedbackSubtitle}>
              {reviewingItem?.student_name || reviewingItem?.name || 'Student'}
            </Text>

            <Text style={styles.reviewLabel}>Reviewer Rating (1–5)</Text>
            <View style={styles.ratingPickerRow}>
              {[1, 2, 3, 4, 5].map((star) => {
                const active = reviewerRating >= star;
                return (
                  <TouchableOpacity
                    key={star}
                    activeOpacity={0.75}
                    onPress={() => setReviewerRating(star)}
                    style={[styles.starChip, active && styles.starChipActive]}
                  >
                    <Text style={[styles.starChipText, active && styles.starChipTextActive]}>
                      ★
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <Text style={styles.reviewLabel}>Reply / Review Comment</Text>
            <TextInput
              style={styles.reviewInput}
              placeholder="Write a review or follow-up note..."
              placeholderTextColor={COLORS.placeholder}
              value={reviewerComment}
              onChangeText={setReviewerComment}
              multiline
            />

            <View style={styles.modalActions}>
              <TouchableOpacity
                activeOpacity={0.8}
                style={styles.modalCloseBtn}
                onPress={() => setReviewingItem(null)}
                disabled={submittingReview}
              >
                <Text style={styles.modalCloseText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                activeOpacity={0.8}
                style={[styles.saveReviewBtn, submittingReview && styles.btnDisabled]}
                onPress={handleSubmitReview}
                disabled={submittingReview}
              >
                <Text style={styles.saveReviewText}>
                  {submittingReview ? 'Saving…' : 'Save Review'}
                </Text>
              </TouchableOpacity>
            </View>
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
  metaBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingTop: 12,
    paddingBottom: 4,
  },
  resultCount: {
    fontSize: 11,
    color: COLORS.textSubtitle,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  pinCountPill: {
    backgroundColor: '#fff8e1',
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#ffe082',
  },
  pinCountPillFull: {
    backgroundColor: '#fff3e0',
    borderColor: '#e65100',
  },
  pinCountText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#bf360c',
  },
  pinCountTextFull: {
    color: '#e65100',
    fontWeight: '800',
  },
  listContent: { paddingHorizontal: 16, paddingTop: 8 },
  listSeparator: { height: 12 },
  card: { backgroundColor: COLORS.white, borderRadius: 16, padding: 16, elevation: 2 },
  pinnedCard: { borderLeftWidth: 4, borderLeftColor: '#e65100' },
  badgeRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 10, flexWrap: 'wrap' },
  modalBadgeRow: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  officialBadge: { alignSelf: 'flex-start', backgroundColor: COLORS.lightGreen, paddingHorizontal: 10, paddingVertical: 3, borderRadius: 20 },
  officialText: { fontSize: 10, fontWeight: '800', color: COLORS.accentGreen, letterSpacing: 0.5 },
  pinnedBadge: { backgroundColor: '#fff3e0', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 20 },
  pinnedBadgeText: { fontSize: 10, fontWeight: '800', color: '#e65100', letterSpacing: 0.4 },
  alumniBadge: { backgroundColor: '#ede7f6', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 20 },
  alumniBadgeText: { fontSize: 10, fontWeight: '800', color: '#4527a0', letterSpacing: 0.4 },
  commentsOffBadge: { backgroundColor: COLORS.cardFill, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 20 },
  commentsOffBadgeText: { fontSize: 10, fontWeight: '800', color: COLORS.textSubtitle, letterSpacing: 0.3 },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  cardImage: {
    width: '100%',
    height: 210,
    borderRadius: 12,
    marginTop: 4,
    marginBottom: 10,
    backgroundColor: COLORS.cardFill,
  },
  tag: { paddingHorizontal: 10, paddingVertical: 3, borderRadius: 20 },
  tagText: { fontSize: 11, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.4 },
  cardDate: { fontSize: 12, color: COLORS.textSubtitle, marginBottom: 2 },
  cardTitle: { fontSize: 15, fontWeight: '700', color: COLORS.textPrimary, marginBottom: 4, lineHeight: 21 },
  cardAudience: { fontSize: 12, color: COLORS.textSubtitle, marginTop: 2, marginBottom: 12, lineHeight: 17 },
  actionRow: { flexDirection: 'row', gap: 10 },
  actionRowSecondary: { flexDirection: 'row', gap: 10, marginTop: 8 },
  pinBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#fff8e1',
    paddingVertical: 9,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#ffe082',
  },
  pinBtnActive: { backgroundColor: '#fff3e0', borderColor: '#e65100' },
  pinBtnText: { fontSize: 13, fontWeight: '700', color: '#bf360c' },
  pinBtnTextActive: { color: '#e65100' },
  editBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#e3f2fd',
    paddingVertical: 9,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#90caf9',
  },
  editBtnText: { fontSize: 13, fontWeight: '700', color: '#1565c0' },
  commentsToggleBtn: {
    flex: 1.4,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.lightGreen,
    paddingVertical: 9,
    paddingHorizontal: 8,
    borderRadius: 12,
  },
  commentsToggleBtnOff: { backgroundColor: COLORS.cardFill },
  commentsToggleText: { fontSize: 12, fontWeight: '700', color: COLORS.accentGreen },
  commentsToggleTextOff: { color: COLORS.textSubtitle },
  btnDisabled: { opacity: 0.5 },
  deleteBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, backgroundColor: '#fff0f0', paddingVertical: 9, borderRadius: 12 },
  deleteIcon: { fontSize: 13 },
  deleteBtnText: { fontSize: 13, fontWeight: '700', color: COLORS.errorRed },
  feedbackBtn: {
    marginTop: 8,
    backgroundColor: '#e8f5e9',
    borderWidth: 1,
    borderColor: '#a5d6a7',
    borderRadius: 12,
    paddingVertical: 10,
    alignItems: 'center',
  },
  feedbackBtnText: { fontSize: 13, fontWeight: '700', color: '#1d7837' },
  emptyBox: { alignItems: 'center', paddingVertical: 56 },
  emptyEmoji: { fontSize: 38, marginBottom: 10 },
  emptyText: { fontSize: 14, color: COLORS.textSubtitle, fontWeight: '600' },
  modalOverlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.45)' },
  modalCard: { backgroundColor: COLORS.white, borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingHorizontal: 22, paddingTop: 14, maxHeight: '90%' },
  modalHandle: { width: 38, height: 4, backgroundColor: COLORS.cardFill, borderRadius: 2, alignSelf: 'center', marginBottom: 16 },
  modalTopRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10, gap: 8 },
  modalTitle: { fontSize: 18, fontWeight: '800', color: COLORS.textPrimary, lineHeight: 25, marginBottom: 4 },
  feedbackSubtitle: { fontSize: 12, color: COLORS.textSubtitle, marginBottom: 10 },
  modalImage: {
    width: '100%',
    height: 260,
    borderRadius: 12,
    marginVertical: 10,
    backgroundColor: COLORS.cardFill,
  },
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
  commentImage: { width: '100%', height: 180, borderRadius: 10, marginTop: 6, backgroundColor: COLORS.cardFill },
  commentDeleteBtn: { padding: 4 },
  commentDeleteIcon: { fontSize: 14 },
  commentsDisabledBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 8,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 13,
    backgroundColor: COLORS.cardFill,
  },
  commentsDisabledIcon: { fontSize: 14 },
  commentsDisabledText: { fontSize: 13, fontWeight: '600', color: COLORS.textSubtitle },
  commentPreviewRow: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: COLORS.cardFill, borderRadius: 12, padding: 8, marginTop: 8 },
  commentPreviewThumb: { width: 48, height: 48, borderRadius: 8, backgroundColor: COLORS.white },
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
  modalEditBtn: { flex: 1, backgroundColor: '#e3f2fd', borderRadius: 12, paddingVertical: 12, alignItems: 'center' },
  modalEditText: { color: '#1565c0', fontWeight: '700', fontSize: 13 },
  modalCommentsBtn: { flex: 1, backgroundColor: COLORS.lightGreen, borderRadius: 12, paddingVertical: 12, alignItems: 'center' },
  modalCommentsText: { color: COLORS.accentGreen, fontWeight: '700', fontSize: 13 },
  modalCloseBtn: { flex: 1, backgroundColor: COLORS.cardFill, borderRadius: 12, paddingVertical: 12, alignItems: 'center' },
  modalCloseBtnFull: { backgroundColor: COLORS.cardFill, borderRadius: 12, paddingVertical: 12, alignItems: 'center', marginTop: 10 },
  modalCloseText: { color: COLORS.textSubtitle, fontWeight: '700', fontSize: 13 },
  modalDeleteBtn: { flex: 1, backgroundColor: '#fff0f0', borderRadius: 12, paddingVertical: 12, alignItems: 'center' },
  modalDeleteText: { color: COLORS.errorRed, fontWeight: '700', fontSize: 13 },
  summaryRow: { flexDirection: 'row', gap: 10, marginBottom: 12 },
  summaryCard: {
    flex: 1,
    backgroundColor: COLORS.cardFill,
    borderRadius: 14,
    paddingVertical: 12,
    alignItems: 'center',
  },
  summaryValue: { fontSize: 18, fontWeight: '800', color: COLORS.primaryGreen },
  summaryLabel: { fontSize: 11, fontWeight: '700', color: COLORS.textSubtitle, marginTop: 2 },
  studentsListHeading: {
    fontSize: 12,
    fontWeight: '800',
    color: COLORS.textSubtitle,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
    marginBottom: 8,
  },
  feedbackScroll: { maxHeight: 380 },
  feedbackItemCard: {
    backgroundColor: COLORS.background,
    borderRadius: 14,
    padding: 12,
    marginBottom: 10,
  },
  feedbackItemTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 8,
    marginBottom: 4,
  },
  studentInfoCol: { flex: 1 },
  studentName: { fontSize: 14, fontWeight: '800', color: COLORS.textPrimary },
  studentMeta: { fontSize: 11, color: COLORS.textSubtitle, marginTop: 1 },
  actionTag: { backgroundColor: COLORS.lightGreen, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 10 },
  actionTagText: { fontSize: 11, fontWeight: '700', color: COLORS.accentGreen },
  ratingText: { fontSize: 12, fontWeight: '700', color: '#e65100', marginBottom: 6 },
  answersBox: { gap: 4, marginBottom: 6 },
  answerRow: { backgroundColor: COLORS.white, borderRadius: 8, padding: 8 },
  answerQ: { fontSize: 11, fontWeight: '700', color: COLORS.textSubtitle },
  answerA: { fontSize: 12, color: COLORS.textPrimary, marginTop: 2 },
  posterReviewBox: {
    backgroundColor: '#e8f5e9',
    borderRadius: 8,
    padding: 8,
    borderLeftWidth: 3,
    borderLeftColor: COLORS.primaryGreen,
    marginBottom: 8,
  },
  posterReviewLabel: { fontSize: 11, fontWeight: '800', color: '#1d7837' },
  posterReviewText: { fontSize: 12, color: COLORS.textPrimary, marginTop: 2 },
  replyBtn: {
    backgroundColor: COLORS.primaryGreen,
    borderRadius: 10,
    paddingVertical: 8,
    alignItems: 'center',
  },
  replyBtnText: { color: COLORS.white, fontWeight: '700', fontSize: 12 },
  reviewModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.52)',
    justifyContent: 'center',
    paddingHorizontal: 20,
  },
  reviewModalCard: {
    backgroundColor: COLORS.white,
    borderRadius: 20,
    padding: 18,
  },
  reviewLabel: { fontSize: 12, fontWeight: '700', color: COLORS.textSubtitle, marginBottom: 6 },
  ratingPickerRow: { flexDirection: 'row', gap: 8, marginBottom: 12 },
  starChip: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: COLORS.cardFill,
    alignItems: 'center',
  },
  starChipActive: { backgroundColor: '#fff3e0', borderWidth: 1.5, borderColor: '#e65100' },
  starChipText: { fontSize: 18, color: COLORS.textSubtitle },
  starChipTextActive: { color: '#e65100' },
  reviewInput: {
    backgroundColor: COLORS.cardFill,
    borderRadius: 12,
    padding: 12,
    fontSize: 13,
    color: COLORS.textPrimary,
    minHeight: 84,
    textAlignVertical: 'top',
  },
  saveReviewBtn: {
    flex: 1,
    backgroundColor: COLORS.primaryGreen,
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
  },
  saveReviewText: { color: COLORS.white, fontWeight: '700', fontSize: 13 },
});

export default AdminNoticeBoard;