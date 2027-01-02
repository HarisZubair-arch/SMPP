import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  Image,
  StyleSheet,
  TouchableOpacity,
  FlatList,
  TextInput,
  Modal,
  ScrollView,
  Alert,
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

const CATEGORY_COLORS = {
  Academic: { bg: '#e8f5e9', text: '#1d7837' },
  Update: { bg: '#fff3e0', text: '#e65100' },
  Event: { bg: '#e3f2fd', text: '#1565c0' },
  Facility: { bg: '#fce4ec', text: '#880e4f' },
};

const FILTERS = ['All', 'Academic', 'Facility', 'Event', 'Update'];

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

const parseFeedbackQuestions = (val) => {
  if (!val) return [];
  if (Array.isArray(val)) {
    return val
      .map((q) => (typeof q === 'string' ? q.trim() : String(q?.question || q || '').trim()))
      .filter(Boolean);
  }
  try {
    const parsed = JSON.parse(val);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((q) => (typeof q === 'string' ? q.trim() : String(q?.question || q || '').trim()))
      .filter(Boolean);
  } catch {
    return [];
  }
};

const NoticeSeparator = () => <View style={styles.listSeparator} />;

const NoticeBadges = ({ notice }) => {
  const cat = CATEGORY_COLORS[notice.category] || {
    bg: COLORS.lightGreen,
    text: COLORS.accentGreen,
  };
  return (
    <View style={styles.badgeGroup}>
      <View style={[styles.tag, { backgroundColor: cat.bg }]}>
        <Text style={[styles.tagText, { color: cat.text }]}>{notice.category}</Text>
      </View>
      {isPinnedNotice(notice) ? (
        <View style={styles.pinnedBadge}>
          <Text style={styles.pinnedBadgeText}>📌 PINNED</Text>
        </View>
      ) : null}
      {notice.include_alumni ? (
        <View style={styles.alumniBadge}>
          <Text style={styles.alumniBadgeText}>ALUMNI</Text>
        </View>
      ) : null}
    </View>
  );
};

const StudentNoticeBoard = ({ navigation, route }) => {
  const insets = useSafeAreaInsets();
  const { session } = useAuth();
  const student = session?.student;
  const currentUser = session?.user;

  const userId = currentUser?.id;
  const isAlumni = student?.status === 'alumni';
  const targetDepartment = student?.program || student?.department;
  const semester = student?.semester;
  const gender = student?.gender;
  const section = student?.section;
  const cgpa = student?.cgpa;
  const employmentStatus = student?.employment_status;
  const technologyTrack = student?.technology_track;

  const courseIdsKey = useMemo(() => {
    const list = Array.isArray(student?.courses) ? student.courses : [];
    return list.map((c) => c?.id).filter(Boolean).join(',');
  }, [student?.courses]);

  const [search, setSearch] = useState('');
  const [activeFilter, setActiveFilter] = useState('All');
  const [selectedNotice, setSelectedNotice] = useState(null);
  const [notices, setNotices] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [comments, setComments] = useState([]);
  const [commentsLoading, setCommentsLoading] = useState(false);
  const [commentText, setCommentText] = useState('');
  const [commentImage, setCommentImage] = useState(null);
  const [postingComment, setPostingComment] = useState(false);

  // Submitter feedback state
  const [myFeedback, setMyFeedback] = useState(null);
  const [feedbackLoading, setFeedbackLoading] = useState(false);
  const [feedbackModalVisible, setFeedbackModalVisible] = useState(false);
  const [feedbackRating, setFeedbackRating] = useState(5);
  const [feedbackAnswers, setFeedbackAnswers] = useState([]);
  const [submittingFeedback, setSubmittingFeedback] = useState(false);

  // Poster / owner feedback inbox & review state (Option A: NOTICES.posted_by === userId)
  const [receivedFeedbacks, setReceivedFeedbacks] = useState([]);
  const [receivedLoading, setReceivedLoading] = useState(false);
  const [reviewTarget, setReviewTarget] = useState(null);
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);

  const commentsDisabled = isCommentsDisabled(selectedNotice);
  const feedbackEnabled = isFeedbackEnabled(selectedNotice);
  const isNoticeOwner = Boolean(
    selectedNotice &&
      userId &&
      (currentUser?.role === 'admin' ||
        String(selectedNotice.posted_by) === String(userId))
  );
  const feedbackQuestions = useMemo(
    () => parseFeedbackQuestions(selectedNotice?.feedback_questions),
    [selectedNotice?.feedback_questions]
  );

  const loadNotices = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await noticeApi.getAllNotices({
        category: activeFilter !== 'All' ? activeFilter : undefined,
        search: search || undefined,
        department: targetDepartment,
        status: student?.status || 'current',
        semester,
        gender,
        section,
        cgpa,
        employment_status: employmentStatus,
        technology_track: technologyTrack,
        course_ids: isAlumni ? undefined : (courseIdsKey || undefined),
        audience: isAlumni ? undefined : 'student',
      });
      setNotices(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(err.message || 'Could not load notices.');
    } finally {
      setLoading(false);
    }
  }, [
    activeFilter,
    search,
    targetDepartment,
    student?.status,
    isAlumni,
    employmentStatus,
    technologyTrack,
    semester,
    gender,
    section,
    cgpa,
    courseIdsKey,
  ]);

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
    } catch {
      // silent fail
    } finally {
      setCommentsLoading(false);
    }
  }, []);

  const loadMyFeedback = useCallback(async (noticeId, studentUserId) => {
    if (!noticeId || !studentUserId) {
      setMyFeedback(null);
      return;
    }
    setFeedbackLoading(true);
    try {
      const data = await feedbackApi.getMyFeedback(noticeId, studentUserId);
      setMyFeedback(data || null);
    } catch {
      setMyFeedback(null);
    } finally {
      setFeedbackLoading(false);
    }
  }, []);

  const loadReceivedFeedbacks = useCallback(async (noticeId, ownerUserId) => {
    if (!noticeId || !ownerUserId || typeof feedbackApi.getNoticeFeedbacks !== 'function') {
      setReceivedFeedbacks([]);
      return;
    }
    setReceivedLoading(true);
    try {
      const data = await feedbackApi.getNoticeFeedbacks(noticeId, ownerUserId);
      setReceivedFeedbacks(Array.isArray(data) ? data : []);
    } catch {
      setReceivedFeedbacks([]);
    } finally {
      setReceivedLoading(false);
    }
  }, []);

  useEffect(() => {
    if (selectedNotice) {
      setCommentText('');
      setCommentImage(null);
      setFeedbackModalVisible(false);
      setReviewTarget(null);
      loadComments(selectedNotice.id);

      if (isFeedbackEnabled(selectedNotice) && userId) {
        loadMyFeedback(selectedNotice.id, userId);
        const ownerCheck =
          currentUser?.role === 'admin' ||
          String(selectedNotice.posted_by) === String(userId);
        if (ownerCheck) {
          loadReceivedFeedbacks(selectedNotice.id, userId);
        } else {
          setReceivedFeedbacks([]);
        }
      } else {
        setMyFeedback(null);
        setReceivedFeedbacks([]);
      }
    } else {
      setComments([]);
      setMyFeedback(null);
      setReceivedFeedbacks([]);
      setFeedbackModalVisible(false);
      setReviewTarget(null);
    }
  }, [selectedNotice, userId, currentUser?.role, loadComments, loadMyFeedback, loadReceivedFeedbacks]);

  const openFeedbackModal = () => {
    if (!selectedNotice || !userId) {
      Alert.alert('Error', 'Please log in again to submit feedback.');
      return;
    }
    const questions = parseFeedbackQuestions(selectedNotice.feedback_questions);
    const existingAnswers = Array.isArray(myFeedback?.answers) ? myFeedback.answers : [];
    setFeedbackRating(myFeedback?.rating || 5);
    setFeedbackAnswers(
      questions.map((_, idx) => (typeof existingAnswers[idx] === 'string' ? existingAnswers[idx] : ''))
    );
    setFeedbackModalVisible(true);
  };

  const handleSubmitFeedback = async () => {
    if (!selectedNotice || !userId) return;
    setSubmittingFeedback(true);
    try {
      const buttonLabel =
        String(selectedNotice.feedback_button_label || '').trim() || 'Give Feedback';
      const cleanedAnswers = feedbackQuestions.map((question, idx) => ({
        question,
        answer: String(feedbackAnswers[idx] || '').trim(),
      }));

      await feedbackApi.submitFeedback(selectedNotice.id, {
        student_id: userId,
        button_label: buttonLabel,
        rating: feedbackRating,
        answers: cleanedAnswers,
      });

      await loadMyFeedback(selectedNotice.id, userId);
      if (isNoticeOwner) {
        await loadReceivedFeedbacks(selectedNotice.id, userId);
      }
      setFeedbackModalVisible(false);
      Alert.alert('Feedback Sent', 'Your feedback has been submitted to the notice poster.');
    } catch (err) {
      Alert.alert('Error', err.message || 'Could not submit feedback.');
    } finally {
      setSubmittingFeedback(false);
    }
  };

  const openReviewModal = (item) => {
    setReviewTarget(item);
    setReviewRating(item?.reviewer_rating || 5);
    setReviewComment(item?.reviewer_comment || '');
  };

  const handleSubmitReview = async () => {
    if (!reviewTarget || !selectedNotice || !userId) return;
    if (typeof feedbackApi.reviewFeedback !== 'function') {
      Alert.alert('Error', 'Feedback review API is not configured.');
      return;
    }
    setSubmittingReview(true);
    try {
      await feedbackApi.reviewFeedback(reviewTarget.id, {
        reviewer_user_id: userId,
        reviewer_role: currentUser?.role || 'student',
        reviewer_rating: reviewRating,
        reviewer_comment: reviewComment.trim(),
      });
      await loadReceivedFeedbacks(selectedNotice.id, userId);
      if (String(reviewTarget.student_id) === String(userId)) {
        await loadMyFeedback(selectedNotice.id, userId);
      }
      setReviewTarget(null);
      Alert.alert('Review Saved', 'Your review has been shared with the respondent.');
    } catch (err) {
      Alert.alert('Error', err.message || 'Could not save review.');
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

  const canDelete = (comment) =>
    currentUser?.role === 'admin' || String(comment.user_id) === String(userId);

  const canSubmitComment =
    !commentsDisabled && (commentText.trim().length > 0 || !!commentImage) && !postingComment;

  const renderItem = ({ item }) => {
    const cardImgUri = getNoticeImageUrl(item.image_url);
    return (
      <TouchableOpacity
        activeOpacity={0.8}
        style={[styles.card, isPinnedNotice(item) && styles.pinnedCard]}
        onPress={() => setSelectedNotice(item)}
      >
        <View style={styles.cardTop}>
          <NoticeBadges notice={item} />
          <Text style={styles.date}>{formatDate(item.created_at)}</Text>
        </View>

        {cardImgUri ? (
          <Image
            source={{ uri: cardImgUri }}
            style={styles.cardImage}
            resizeMode="contain"
          />
        ) : null}

        <Text style={styles.title}>{item.title}</Text>

        {item.notice_date ? (
          <Text style={styles.eventDateText}>📅 Event / deadline: {formatDate(item.notice_date)}</Text>
        ) : null}

        <TouchableOpacity activeOpacity={0.75} onPress={() => setSelectedNotice(item)}>
          <Text style={styles.detailsBtn}>Details →</Text>
        </TouchableOpacity>
      </TouchableOpacity>
    );
  };

  const modalImgUri = selectedNotice ? getNoticeImageUrl(selectedNotice.image_url) : null;
  const feedbackButtonLabel =
    String(selectedNotice?.feedback_button_label || '').trim() || 'Give Feedback';
  const hasPosterReview = Boolean(
    myFeedback &&
      ((myFeedback.reviewer_rating !== null && myFeedback.reviewer_rating !== undefined) ||
        myFeedback.reviewer_comment)
  );

  return (
    <View style={styles.container}>
      <View style={[styles.header, { paddingTop: insets.top + 12 }]}>
        <View style={styles.headerRow}>
          <TouchableOpacity
            activeOpacity={0.75}
            style={styles.backBtn}
            onPress={() => navigation.goBack()}
          >
            <Text style={styles.backArrow}>←</Text>
          </TouchableOpacity>

          <Text style={styles.headerTitle}>
            {isAlumni ? 'Alumni Notice Board' : 'Notice Board'}
          </Text>

          <View style={styles.headerSpacer} />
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

      <View style={styles.filtersWrapper}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filters}>
          {FILTERS.map((f) => (
            <TouchableOpacity
              key={f}
              activeOpacity={0.75}
              style={[styles.chip, activeFilter === f && styles.chipActive]}
              onPress={() => setActiveFilter(f)}
            >
              <Text style={[styles.chipText, activeFilter === f && styles.chipTextActive]}>{f}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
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
        onRefresh={loadNotices}
        refreshing={loading}
        ListEmptyComponent={
          !loading && (
            <View style={styles.emptyBox}>
              <Text style={styles.emptyEmoji}>📭</Text>
              <Text style={styles.emptyText}>{error || 'No notices found'}</Text>
            </View>
          )
        }
        showsVerticalScrollIndicator={false}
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
          <View style={[styles.modalCard, { paddingBottom: Math.max(insets.bottom, 18) + 6 }]}>
            {selectedNotice && (
              <>
                <View style={styles.modalHandle} />

                <View style={styles.modalTopRow}>
                  <NoticeBadges notice={selectedNotice} />
                  <Text style={styles.modalDate}>{formatDate(selectedNotice.created_at)}</Text>
                </View>

                <Text style={styles.modalTitle}>{selectedNotice.title}</Text>

                {selectedNotice.notice_date ? (
                  <Text style={styles.modalEventDate}>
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

                <View style={styles.divider} />

                <ScrollView showsVerticalScrollIndicator={false} style={styles.modalScroll}>
                  <Text style={styles.modalBody}>{selectedNotice.description}</Text>

                  {selectedNotice.posted_by_name ? (
                    <Text style={styles.modalPostedBy}>Posted by {selectedNotice.posted_by_name}</Text>
                  ) : null}

                  {feedbackEnabled && (
                    <View style={styles.feedbackSection}>
                      <View style={styles.feedbackHeaderRow}>
                        <Text style={styles.feedbackTitle}>📝 Feedback & Response</Text>
                        {myFeedback ? (
                          <View style={styles.submittedBadge}>
                            <Text style={styles.submittedBadgeText}>
                              ✓ {myFeedback.button_label || feedbackButtonLabel}
                            </Text>
                          </View>
                        ) : null}
                      </View>

                      {feedbackLoading ? (
                        <Text style={styles.commentsEmpty}>Checking your feedback…</Text>
                      ) : myFeedback ? (
                        <View style={styles.feedbackCard}>
                          <Text style={styles.feedbackMeta}>
                            Your Rating: {'★'.repeat(Number(myFeedback.rating || 0))}
                            {'☆'.repeat(Math.max(0, 5 - Number(myFeedback.rating || 0)))} (
                            {myFeedback.rating}/5)
                          </Text>

                          {Array.isArray(myFeedback.answers) && myFeedback.answers.length > 0 && (
                            <View style={styles.answersList}>
                              {myFeedback.answers.map((item, i) => {
                                const qText =
                                  typeof item === 'object' ? item?.question : feedbackQuestions[i];
                                const aText =
                                  typeof item === 'object' ? item?.answer : String(item || '');
                                if (!qText && !aText) return null;
                                return (
                                  <View key={i} style={styles.answerItem}>
                                    {qText ? (
                                      <Text style={styles.answerQuestion}>{qText}</Text>
                                    ) : null}
                                    <Text style={styles.answerValue}>{aText || '—'}</Text>
                                  </View>
                                );
                              })}
                            </View>
                          )}

                          {hasPosterReview ? (
                            <View style={styles.reviewBox}>
                              <Text style={styles.reviewBoxTitle}>Review from Poster</Text>
                              {myFeedback.reviewer_rating !== null &&
                              myFeedback.reviewer_rating !== undefined ? (
                                <Text style={styles.reviewRating}>
                                  Rating: {myFeedback.reviewer_rating}/5
                                </Text>
                              ) : null}
                              {myFeedback.reviewer_comment ? (
                                <Text style={styles.reviewComment}>
                                  {myFeedback.reviewer_comment}
                                </Text>
                              ) : null}
                            </View>
                          ) : (
                            <Text style={styles.pendingReviewText}>
                              Awaiting review from poster.
                            </Text>
                          )}
                        </View>
                      ) : null}

                      <TouchableOpacity
                        activeOpacity={0.8}
                        style={styles.feedbackActionBtn}
                        onPress={openFeedbackModal}
                      >
                        <Text style={styles.feedbackActionBtnText}>
                          {myFeedback ? `Update ${feedbackButtonLabel}` : feedbackButtonLabel}
                        </Text>
                      </TouchableOpacity>

                      {isNoticeOwner && (
                        <View style={styles.inboxContainer}>
                          <Text style={styles.inboxTitle}>
                            📥 Received Feedback ({receivedFeedbacks.length})
                          </Text>

                          {receivedLoading ? (
                            <Text style={styles.commentsEmpty}>Loading received feedbacks…</Text>
                          ) : receivedFeedbacks.length === 0 ? (
                            <Text style={styles.commentsEmpty}>
                              No feedback received on your notice yet.
                            </Text>
                          ) : (
                            receivedFeedbacks.map((fb) => (
                              <View key={fb.id} style={styles.inboxCard}>
                                <View style={styles.inboxTopRow}>
                                  <Text style={styles.inboxAuthor}>
                                    {fb.student_name || fb.name || `User #${fb.student_id}`}
                                  </Text>
                                  <Text style={styles.inboxRating}>★ {fb.rating}/5</Text>
                                </View>

                                {Array.isArray(fb.answers) && fb.answers.length > 0 && (
                                  <View style={styles.answersList}>
                                    {fb.answers.map((ans, idx) => (
                                      <View key={idx} style={styles.answerItem}>
                                        {ans?.question ? (
                                          <Text style={styles.answerQuestion}>{ans.question}</Text>
                                        ) : null}
                                        <Text style={styles.answerValue}>
                                          {ans?.answer || String(ans || '—')}
                                        </Text>
                                      </View>
                                    ))}
                                  </View>
                                )}

                                {fb.reviewer_comment || fb.reviewer_rating ? (
                                  <Text style={styles.inboxReviewedTag}>
                                    Your Review: {fb.reviewer_rating ? `${fb.reviewer_rating}/5 · ` : ''}
                                    {fb.reviewer_comment || 'Rated'}
                                  </Text>
                                ) : null}

                                <TouchableOpacity
                                  activeOpacity={0.75}
                                  style={styles.reviewActionBtn}
                                  onPress={() => openReviewModal(fb)}
                                >
                                  <Text style={styles.reviewActionBtnText}>
                                    {fb.reviewer_comment || fb.reviewer_rating
                                      ? 'Edit Review / Reply'
                                      : 'Review / Reply'}
                                  </Text>
                                </TouchableOpacity>
                              </View>
                            ))
                          )}
                        </View>
                      )}
                    </View>
                  )}

                  <View style={styles.commentsDivider} />
                  <Text style={styles.commentsHeader}>
                    💬 Comments {comments.length > 0 ? `(${comments.length})` : ''}
                  </Text>

                  {commentsLoading ? (
                    <Text style={styles.commentsEmpty}>Loading comments…</Text>
                  ) : comments.length === 0 ? (
                    <Text style={styles.commentsEmpty}>
                      {commentsDisabled
                        ? 'No comments on this notice.'
                        : 'No comments yet. Be the first to comment.'}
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

                        {canDelete(c) && (
                          <TouchableOpacity
                            activeOpacity={0.7}
                            onPress={() => handleDeleteComment(c)}
                            style={styles.commentDeleteBtn}
                          >
                            <Text style={styles.commentDeleteIcon}>🗑</Text>
                          </TouchableOpacity>
                        )}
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

                <TouchableOpacity
                  activeOpacity={0.75}
                  style={styles.closeBtn}
                  onPress={() => setSelectedNotice(null)}
                >
                  <Text style={styles.closeBtnText}>Close</Text>
                </TouchableOpacity>
              </>
            )}
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Student Feedback Submission Modal */}
      <Modal
        visible={feedbackModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setFeedbackModalVisible(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.feedbackModalOverlay}
        >
          <View style={styles.feedbackModalCard}>
            <Text style={styles.feedbackModalTitle}>{feedbackButtonLabel}</Text>
            <Text style={styles.feedbackModalSub}>
              Rate this notice from 1 to 5 stars and answer any optional questions.
            </Text>

            <View style={styles.ratingRow}>
              {[1, 2, 3, 4, 5].map((star) => {
                const active = feedbackRating >= star;
                return (
                  <TouchableOpacity
                    key={star}
                    activeOpacity={0.75}
                    onPress={() => setFeedbackRating(star)}
                    style={[styles.ratingChip, active && styles.ratingChipActive]}
                  >
                    <Text style={[styles.ratingStar, active && styles.ratingStarActive]}>★</Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <ScrollView style={styles.feedbackQuestionsScroll} showsVerticalScrollIndicator={false}>
              {feedbackQuestions.map((question, idx) => (
                <View key={idx} style={styles.feedbackQuestionBlock}>
                  <Text style={styles.feedbackQuestionLabel}>{question}</Text>
                  <TextInput
                    style={styles.feedbackAnswerInput}
                    placeholder="Your answer..."
                    placeholderTextColor={COLORS.placeholder}
                    value={feedbackAnswers[idx] || ''}
                    onChangeText={(txt) =>
                      setFeedbackAnswers((prev) =>
                        prev.map((val, i) => (i === idx ? txt : val))
                      )
                    }
                    multiline
                  />
                </View>
              ))}
            </ScrollView>

            <View style={styles.feedbackModalActions}>
              <TouchableOpacity
                activeOpacity={0.75}
                style={styles.feedbackCancelBtn}
                onPress={() => setFeedbackModalVisible(false)}
                disabled={submittingFeedback}
              >
                <Text style={styles.feedbackCancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                activeOpacity={0.8}
                style={[
                  styles.feedbackSubmitBtn,
                  submittingFeedback && styles.commentSendBtnDisabled,
                ]}
                onPress={handleSubmitFeedback}
                disabled={submittingFeedback}
              >
                <Text style={styles.feedbackSubmitText}>
                  {submittingFeedback ? 'Submitting…' : 'Submit'}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Poster Review / Reply Modal */}
      <Modal
        visible={!!reviewTarget}
        transparent
        animationType="fade"
        onRequestClose={() => setReviewTarget(null)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.feedbackModalOverlay}
        >
          <View style={styles.feedbackModalCard}>
            <Text style={styles.feedbackModalTitle}>Review Feedback</Text>
            <Text style={styles.feedbackModalSub}>
              Reply to {reviewTarget?.student_name || reviewTarget?.name || 'respondent'}
            </Text>

            <View style={styles.ratingRow}>
              {[1, 2, 3, 4, 5].map((star) => {
                const active = reviewRating >= star;
                return (
                  <TouchableOpacity
                    key={star}
                    activeOpacity={0.75}
                    onPress={() => setReviewRating(star)}
                    style={[styles.ratingChip, active && styles.ratingChipActive]}
                  >
                    <Text style={[styles.ratingStar, active && styles.ratingStarActive]}>★</Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <TextInput
              style={styles.feedbackAnswerInput}
              placeholder="Write your review or reply..."
              placeholderTextColor={COLORS.placeholder}
              value={reviewComment}
              onChangeText={setReviewComment}
              multiline
            />

            <View style={styles.feedbackModalActions}>
              <TouchableOpacity
                activeOpacity={0.75}
                style={styles.feedbackCancelBtn}
                onPress={() => setReviewTarget(null)}
                disabled={submittingReview}
              >
                <Text style={styles.feedbackCancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                activeOpacity={0.8}
                style={[
                  styles.feedbackSubmitBtn,
                  submittingReview && styles.commentSendBtnDisabled,
                ]}
                onPress={handleSubmitReview}
                disabled={submittingReview}
              >
                <Text style={styles.feedbackSubmitText}>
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
  headerSpacer: { width: 34 },
  searchBar: { flexDirection: 'row', alignItems: 'center', backgroundColor: COLORS.white, borderRadius: 13, paddingHorizontal: 12, paddingVertical: 9, gap: 8 },
  searchIcon: { fontSize: 15 },
  searchInput: { flex: 1, fontSize: 14, color: COLORS.textPrimary, paddingVertical: 0 },
  clearBtn: { fontSize: 14, color: COLORS.textSubtitle, paddingHorizontal: 4, fontWeight: '700' },
  filtersWrapper: { backgroundColor: COLORS.white, borderBottomWidth: 1, borderBottomColor: COLORS.cardFill },
  filters: { paddingHorizontal: 16, paddingVertical: 10, gap: 8 },
  chip: { paddingHorizontal: 15, paddingVertical: 7, borderRadius: 50, backgroundColor: COLORS.cardFill },
  chipActive: { backgroundColor: COLORS.primaryGreen },
  chipText: { fontSize: 13, fontWeight: '600', color: COLORS.textSubtitle },
  chipTextActive: { color: COLORS.white },
  resultCount: { paddingHorizontal: 18, paddingTop: 12, paddingBottom: 4, fontSize: 11, color: COLORS.textSubtitle, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.5 },
  listContent: { paddingHorizontal: 16, paddingTop: 8 },
  listSeparator: { height: 12 },
  card: { backgroundColor: COLORS.white, borderRadius: 16, padding: 16, elevation: 2 },
  pinnedCard: { borderLeftWidth: 4, borderLeftColor: '#e65100' },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8, gap: 8 },
  badgeGroup: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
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
  pinnedBadge: { backgroundColor: '#fff3e0', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 20 },
  pinnedBadgeText: { fontSize: 10, fontWeight: '800', color: '#e65100', letterSpacing: 0.4 },
  alumniBadge: { backgroundColor: '#ede7f6', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 20 },
  alumniBadgeText: { fontSize: 10, fontWeight: '800', color: '#4527a0', letterSpacing: 0.4 },
  date: { fontSize: 12, color: COLORS.textSubtitle },
  title: { fontSize: 15, fontWeight: '700', color: COLORS.textPrimary, marginBottom: 6, lineHeight: 21 },
  eventDateText: { fontSize: 12, color: COLORS.textSubtitle, fontWeight: '600', marginBottom: 8 },
  detailsBtn: { fontSize: 13, fontWeight: '700', color: COLORS.accentGreen, alignSelf: 'flex-end', marginTop: 2 },
  emptyBox: { alignItems: 'center', paddingVertical: 56 },
  emptyEmoji: { fontSize: 38, marginBottom: 10 },
  emptyText: { fontSize: 14, color: COLORS.textSubtitle, fontWeight: '600' },
  modalOverlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.42)' },
  modalCard: { backgroundColor: COLORS.white, borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingHorizontal: 20, paddingTop: 14, maxHeight: '88%' },
  modalHandle: { width: 38, height: 4, backgroundColor: COLORS.cardFill, borderRadius: 2, alignSelf: 'center', marginBottom: 14 },
  modalTopRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10, gap: 8 },
  modalDate: { fontSize: 12, color: COLORS.textSubtitle },
  modalTitle: { fontSize: 18, fontWeight: '800', color: COLORS.textPrimary, lineHeight: 25, marginBottom: 6 },
  modalEventDate: { fontSize: 12, color: COLORS.textSubtitle, fontWeight: '600', marginBottom: 8 },
  modalImage: {
    width: '100%',
    height: 260,
    borderRadius: 12,
    marginVertical: 10,
    backgroundColor: COLORS.cardFill,
  },
  modalScroll: { maxHeight: 280 },
  divider: { height: 1, backgroundColor: COLORS.cardFill, marginVertical: 10 },
  modalBody: { fontSize: 14, color: COLORS.textSubtitle, lineHeight: 22, marginBottom: 8 },
  modalPostedBy: { fontSize: 12, color: COLORS.placeholder, marginBottom: 6, fontStyle: 'italic' },
  feedbackSection: {
    marginTop: 10,
    marginBottom: 6,
    padding: 12,
    borderRadius: 14,
    backgroundColor: COLORS.cardFill,
  },
  feedbackHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginBottom: 8,
  },
  feedbackTitle: { fontSize: 13, fontWeight: '800', color: COLORS.textPrimary },
  submittedBadge: {
    backgroundColor: COLORS.lightGreen,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 12,
  },
  submittedBadgeText: { fontSize: 11, fontWeight: '700', color: COLORS.accentGreen },
  feedbackCard: {
    backgroundColor: COLORS.white,
    borderRadius: 12,
    padding: 10,
    marginBottom: 10,
  },
  feedbackMeta: { fontSize: 12, fontWeight: '700', color: COLORS.textPrimary, marginBottom: 6 },
  answersList: { gap: 6, marginBottom: 6 },
  answerItem: { backgroundColor: COLORS.background, borderRadius: 8, padding: 8 },
  answerQuestion: { fontSize: 11, fontWeight: '700', color: COLORS.textSubtitle },
  answerValue: { fontSize: 12, color: COLORS.textPrimary, marginTop: 2 },
  reviewBox: {
    marginTop: 6,
    padding: 8,
    borderRadius: 8,
    backgroundColor: '#e8f5e9',
    borderLeftWidth: 3,
    borderLeftColor: COLORS.primaryGreen,
  },
  reviewBoxTitle: { fontSize: 11, fontWeight: '800', color: '#1d7837' },
  reviewRating: { fontSize: 12, fontWeight: '700', color: COLORS.textPrimary, marginTop: 2 },
  reviewComment: { fontSize: 12, color: COLORS.textPrimary, marginTop: 2 },
  pendingReviewText: { fontSize: 11, color: COLORS.textSubtitle, fontStyle: 'italic' },
  feedbackActionBtn: {
    backgroundColor: COLORS.primaryGreen,
    borderRadius: 12,
    paddingVertical: 10,
    alignItems: 'center',
  },
  feedbackActionBtnText: { color: COLORS.white, fontWeight: '700', fontSize: 13 },
  inboxContainer: { marginTop: 12, gap: 8 },
  inboxTitle: { fontSize: 12, fontWeight: '800', color: COLORS.textPrimary },
  inboxCard: {
    backgroundColor: COLORS.white,
    borderRadius: 12,
    padding: 10,
    borderWidth: 1,
    borderColor: '#e6e6e6',
  },
  inboxTopRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 },
  inboxAuthor: { fontSize: 12, fontWeight: '700', color: COLORS.textPrimary },
  inboxRating: { fontSize: 12, fontWeight: '700', color: '#e65100' },
  inboxReviewedTag: { fontSize: 11, color: '#1d7837', fontWeight: '600', marginTop: 4 },
  reviewActionBtn: {
    marginTop: 8,
    alignSelf: 'flex-start',
    backgroundColor: COLORS.lightGreen,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  reviewActionBtnText: { fontSize: 11, fontWeight: '700', color: COLORS.accentGreen },
  commentsDivider: { height: 1, backgroundColor: COLORS.cardFill, marginTop: 8, marginBottom: 12 },
  commentsHeader: { fontSize: 14, fontWeight: '800', color: COLORS.textPrimary, marginBottom: 10 },
  commentsEmpty: { fontSize: 13, color: COLORS.textSubtitle, fontStyle: 'italic', marginBottom: 10 },
  commentRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, marginBottom: 12 },
  commentAvatar: { width: 32, height: 32, borderRadius: 16, backgroundColor: COLORS.lightGreen, alignItems: 'center', justifyContent: 'center' },
  commentAvatarText: { fontSize: 11, fontWeight: '800', color: COLORS.accentGreen },
  commentBody: { flex: 1 },
  commentMetaRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 3, flexWrap: 'wrap' },
  commentName: { fontSize: 13, fontWeight: '700', color: COLORS.textPrimary },
  adminBadge: { backgroundColor: COLORS.lightGreen, paddingHorizontal: 6, paddingVertical: 1, borderRadius: 8 },
  adminBadgeText: { fontSize: 9, fontWeight: '800', color: COLORS.accentGreen },
  commentTime: { fontSize: 11, color: COLORS.placeholder },
  commentText: { fontSize: 13, color: COLORS.textPrimary, lineHeight: 19 },
  commentImage: { width: '100%', height: 160, borderRadius: 10, marginTop: 6, backgroundColor: COLORS.cardFill },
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
  commentInput: { flex: 1, backgroundColor: COLORS.cardFill, borderRadius: 13, paddingHorizontal: 13, paddingVertical: 9, fontSize: 13, color: COLORS.textPrimary, maxHeight: 86 },
  commentSendBtn: { backgroundColor: COLORS.accentGreen, borderRadius: 13, paddingHorizontal: 15, paddingVertical: 10 },
  commentSendBtnDisabled: { opacity: 0.45 },
  commentSendText: { color: COLORS.white, fontWeight: '700', fontSize: 13 },
  closeBtn: { backgroundColor: COLORS.cardFill, borderRadius: 50, paddingVertical: 11, alignItems: 'center', marginTop: 10 },
  closeBtnText: { color: COLORS.textSubtitle, fontWeight: '700', fontSize: 13 },
  feedbackModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.52)',
    justifyContent: 'center',
    paddingHorizontal: 20,
  },
  feedbackModalCard: {
    backgroundColor: COLORS.white,
    borderRadius: 20,
    padding: 18,
    maxHeight: '82%',
  },
  feedbackModalTitle: { fontSize: 17, fontWeight: '800', color: COLORS.textPrimary },
  feedbackModalSub: { fontSize: 12, color: COLORS.textSubtitle, marginTop: 4, marginBottom: 12 },
  ratingRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 8, marginBottom: 14 },
  ratingChip: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: COLORS.cardFill,
    alignItems: 'center',
  },
  ratingChipActive: { backgroundColor: '#fff3e0', borderWidth: 1.5, borderColor: '#e65100' },
  ratingStar: { fontSize: 20, color: COLORS.textSubtitle },
  ratingStarActive: { color: '#e65100' },
  feedbackQuestionsScroll: { maxHeight: 240 },
  feedbackQuestionBlock: { marginBottom: 12 },
  feedbackQuestionLabel: { fontSize: 12, fontWeight: '700', color: COLORS.textPrimary, marginBottom: 6 },
  feedbackAnswerInput: {
    backgroundColor: COLORS.cardFill,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
    color: COLORS.textPrimary,
    minHeight: 64,
    textAlignVertical: 'top',
  },
  feedbackModalActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 10, marginTop: 8 },
  feedbackCancelBtn: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: COLORS.cardFill,
  },
  feedbackCancelText: { fontSize: 13, fontWeight: '700', color: COLORS.textSubtitle },
  feedbackSubmitBtn: {
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: COLORS.primaryGreen,
  },
  feedbackSubmitText: { fontSize: 13, fontWeight: '700', color: COLORS.white },
});

export default StudentNoticeBoard;