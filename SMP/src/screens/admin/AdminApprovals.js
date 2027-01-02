import React, { useState, useEffect, useCallback } from 'react';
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
  Switch,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { COLORS } from '../../theme';
import * as noticeRequestApi from '../../api/noticeRequestApi';
import { getNoticeImageUrl } from '../../utils/noticeImages';

const STATUS_CONFIG = {
  pending: { bg: '#fff8e1', text: '#e65100', dot: '#e65100', label: 'PENDING' },
  approved: { bg: '#e8f5e9', text: '#1d7837', dot: '#28a745', label: 'APPROVED' },
  rejected: { bg: '#fff0f0', text: '#c62828', dot: '#dc3545', label: 'REJECTED' },
};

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

const FILTERS = ['All', 'Pending', 'Approved', 'Rejected'];

const formatDate = (iso) => {
  if (!iso) return '';
  return new Date(iso).toLocaleDateString('en-US', {
    month: 'short',
    day: '2-digit',
    year: 'numeric',
  });
};

const getInitials = (name = '') =>
  name.split(' ').map((n) => n[0]).join('').substring(0, 2).toUpperCase() || '?';

const isCommentsDisabled = (request) => {
  const val = request?.comments_disabled;
  return val === true || val === 1 || val === '1';
};

const isPriorityRequest = (request) => {
  const val = request?.is_priority;
  return val === true || val === 1 || val === '1';
};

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
        if (g.employment_status && g.employment_status.length > 0) {
          parts.push(g.employment_status.join(', '));
        }
        if (g.technologies && g.technologies.length > 0) {
          parts.push('Tech: ' + g.technologies.join(', '));
        }

        const gMinCgpa = g.min_cgpa !== null && g.min_cgpa !== undefined && g.min_cgpa !== '';
        const gMaxCgpa = g.max_cgpa !== null && g.max_cgpa !== undefined && g.max_cgpa !== '';
        if (gMinCgpa || gMaxCgpa) {
          const minLabel = gMinCgpa ? Number(g.min_cgpa).toFixed(2) : '0.00';
          const maxLabel = gMaxCgpa ? Number(g.max_cgpa).toFixed(2) : '4.00';
          parts.push(`CGPA ${minLabel}–${maxLabel}`);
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

  if (item.section) {
    base += ` · Sec ${item.section}`;
  }

  const hasMinCgpa = item.min_cgpa !== null && item.min_cgpa !== undefined && item.min_cgpa !== '';
  const hasMaxCgpa = item.max_cgpa !== null && item.max_cgpa !== undefined && item.max_cgpa !== '';
  if (hasMinCgpa || hasMaxCgpa) {
    const minLabel = hasMinCgpa ? Number(item.min_cgpa).toFixed(2) : '0.00';
    const maxLabel = hasMaxCgpa ? Number(item.max_cgpa).toFixed(2) : '4.00';
    base += ` · CGPA ${minLabel}–${maxLabel}`;
  }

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

const RequestSeparator = () => <View style={styles.listSeparator} />;

const CategoryTag = ({ category }) => {
  const cat = CATEGORY_COLORS[category] || { bg: COLORS.lightGreen, text: COLORS.accentGreen };
  return (
    <View style={[styles.categoryTag, { backgroundColor: cat.bg }]}>
      <Text style={[styles.categoryTagText, { color: cat.text }]}>{category}</Text>
    </View>
  );
};

const ReasonBox = ({ reason, isModal = false }) => {
  if (!reason) return null;
  if (isModal) {
    return (
      <View style={styles.modalReasonBox}>
        <Text style={styles.modalReasonLabel}>Rejection Reason</Text>
        <Text style={styles.modalReasonText}>{reason}</Text>
      </View>
    );
  }
  return (
    <View style={styles.cardReasonBox}>
      <Text style={styles.cardReasonLabel}>Rejection Reason: </Text>
      <Text style={styles.cardReasonText} numberOfLines={2}>
        {reason}
      </Text>
    </View>
  );
};

const AdminApprovals = ({ navigation }) => {
  const insets = useSafeAreaInsets();

  const [requests, setRequests] = useState([]);
  const [search, setSearch] = useState('');
  const [activeFilter, setActiveFilter] = useState('All');
  const [selectedRequest, setSelectedRequest] = useState(null);
  const [commentsOverride, setCommentsOverride] = useState(false);
  const [pinOverride, setPinOverride] = useState(false);
  const [loading, setLoading] = useState(true);
  const [actioning, setActioning] = useState(false);

  const [rejectModalVisible, setRejectModalVisible] = useState(false);
  const [requestToReject, setRequestToReject] = useState(null);
  const [rejectionReason, setRejectionReason] = useState('');
  const [reasonError, setReasonError] = useState('');

  const openDetailModal = (requestItem) => {
    setSelectedRequest(requestItem);
    setCommentsOverride(isCommentsDisabled(requestItem));
    setPinOverride(isPriorityRequest(requestItem));
  };

  const loadRequests = useCallback(async () => {
    setLoading(true);
    try {
      const params = activeFilter === 'All' ? {} : { status: activeFilter.toLowerCase() };
      const data = await noticeRequestApi.getAllRequests(params);
      setRequests(Array.isArray(data) ? data : []);
    } catch (err) {
      Alert.alert('Error', err.message || 'Could not load requests.');
    } finally {
      setLoading(false);
    }
  }, [activeFilter]);

  useEffect(() => {
    loadRequests();
  }, [loadRequests]);

  const filtered = requests.filter((r) => {
    const s = search.toLowerCase();
    return (
      (r.student_name || '').toLowerCase().includes(s) ||
      (r.title || '').toLowerCase().includes(s)
    );
  });

  const pendingCount = requests.filter((r) => r.status === 'pending').length;

  const openRejectModal = (requestItem) => {
    setRequestToReject(requestItem);
    setRejectionReason('');
    setReasonError('');
    setRejectModalVisible(true);
  };

  const closeRejectModal = () => {
    if (actioning) return;
    setRejectModalVisible(false);
    setRequestToReject(null);
    setRejectionReason('');
    setReasonError('');
  };

  const updateStatus = async (
    id,
    status,
    reason = null,
    commentsDisabled = undefined,
    isPinned = undefined
  ) => {
    setActioning(true);
    try {
      await noticeRequestApi.updateRequestStatus(id, status, reason, commentsDisabled, isPinned);

      setRejectModalVisible(false);
      setRequestToReject(null);
      setRejectionReason('');
      setReasonError('');
      setSelectedRequest(null);

      loadRequests();

      Alert.alert(
        status === 'approved' ? '✅ Request Approved' : '❌ Request Rejected',
        status === 'approved'
          ? isPinned === true
            ? 'Published and pinned to the Notice Board.'
            : 'It has been published to the Notice Board.'
          : 'The request has been rejected with your reason.',
        [{ text: 'OK' }]
      );
    } catch (err) {
      const isPinLimitError =
        status === 'approved' &&
        (err?.status === 409 || err?.code === 'PIN_LIMIT_REACHED');

      if (isPinLimitError) {
        Alert.alert(
          'Pin Limit Reached (4/4)',
          err.message ||
            'Maximum of 4 pinned notices reached. Unpin one first or publish without pinning.',
          [
            { text: 'Cancel', style: 'cancel' },
            {
              text: 'Publish Without Pinning',
              onPress: () => updateStatus(id, status, reason, commentsDisabled, false),
            },
          ]
        );
        return;
      }

      Alert.alert('Error', err.message || 'Could not update the request.');
    } finally {
      setActioning(false);
    }
  };

  const handleApprove = (requestItem, commentsDisabled = undefined, isPinned = undefined) => {
    const effectivePin =
      isPinned !== undefined ? isPinned : isPriorityRequest(requestItem);
    const bodyText = effectivePin
      ? 'This will publish and pin it (Priority Notice) to the Notice Board. Continue?'
      : 'This will publish it to the Notice Board. Continue?';

    Alert.alert('Approve Request', bodyText, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Approve',
        onPress: () =>
          updateStatus(requestItem.id, 'approved', null, commentsDisabled, effectivePin),
      },
    ]);
  };

  const handleSubmitRejection = () => {
    const trimmedReason = rejectionReason.trim();
    if (!trimmedReason) {
      setReasonError('Please enter a rejection reason.');
      return;
    }
    if (!requestToReject?.id) return;
    updateStatus(requestToReject.id, 'rejected', trimmedReason);
  };

  const renderItem = ({ item }) => {
    const status = STATUS_CONFIG[item.status] || STATUS_CONFIG.pending;
    const commentsOff = isCommentsDisabled(item);
    const priority = isPriorityRequest(item);
    const cardImgUri = getNoticeImageUrl(item.image_url);

    return (
      <TouchableOpacity
        activeOpacity={0.8}
        style={styles.card}
        onPress={() => openDetailModal(item)}
      >
        <View style={styles.cardTop}>
          <View style={styles.initials}>
            <Text style={styles.initialsText}>{getInitials(item.student_name)}</Text>
          </View>

          <View style={styles.studentInfo}>
            <Text style={styles.studentName} numberOfLines={1}>
              {item.student_name}
            </Text>
            <Text style={styles.studentMeta} numberOfLines={1}>
              {item.program}
            </Text>
          </View>

          <View style={[styles.statusBadge, { backgroundColor: status.bg }]}>
            <Text style={[styles.statusDot, { color: status.dot }]}>●</Text>
            <Text style={[styles.statusText, { color: status.text }]}>{status.label}</Text>
          </View>
        </View>

        {cardImgUri ? (
          <Image
            source={{ uri: cardImgUri }}
            style={styles.cardImage}
            resizeMode="contain"
            onError={(e) =>
              console.log('Approvals IMG ERR:', item.id, cardImgUri, e.nativeEvent.error)
            }
          />
        ) : null}

        <Text style={styles.requestSubject}>{item.title}</Text>

        <View style={styles.cardMeta}>
          <CategoryTag category={item.category} />
          {priority ? (
            <View style={styles.priorityBadge}>
              <Text style={styles.priorityBadgeText}>📌 PRIORITY</Text>
            </View>
          ) : null}
          {commentsOff ? (
            <View style={styles.commentsOffBadge}>
              <Text style={styles.commentsOffBadgeText}>🔒 COMMENTS OFF</Text>
            </View>
          ) : null}
          <Text style={styles.submittedDate}>📅 {formatDate(item.created_at)}</Text>
        </View>

        <Text style={styles.audienceText}>👥 {audienceOf(item)}</Text>

        <Text style={styles.previewText} numberOfLines={2}>
          {item.description}
        </Text>

        {item.status === 'rejected' && <ReasonBox reason={item.rejection_reason} />}

        {item.status === 'pending' && (
          <View style={styles.actionRow}>
            <TouchableOpacity
              activeOpacity={0.8}
              style={styles.approveBtn}
              onPress={() => handleApprove(item)}
            >
              <Text style={styles.approveBtnIcon}>✓</Text>
              <Text style={styles.approveBtnText}>APPROVE</Text>
            </TouchableOpacity>

            <TouchableOpacity
              activeOpacity={0.8}
              style={styles.rejectBtn}
              onPress={() => openRejectModal(item)}
            >
              <Text style={styles.rejectBtnIcon}>✕</Text>
              <Text style={styles.rejectBtnText}>REJECT</Text>
            </TouchableOpacity>
          </View>
        )}
      </TouchableOpacity>
    );
  };

  const modalImgUri = selectedRequest ? getNoticeImageUrl(selectedRequest.image_url) : null;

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

          <View style={styles.headerCenter}>
            <Text style={styles.headerTitle}>Approvals</Text>
            {pendingCount > 0 && (
              <View style={styles.pendingBadge}>
                <Text style={styles.pendingBadgeText}>{pendingCount}</Text>
              </View>
            )}
          </View>

          <View style={styles.headerSpacer} />
        </View>

        <View style={styles.searchBar}>
          <Text style={styles.searchIcon}>🔍</Text>
          <TextInput
            style={styles.searchInput}
            placeholder="Search by name or subject..."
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
          {FILTERS.map((f) => {
            const count =
              f === 'All'
                ? requests.length
                : requests.filter((r) => r.status === f.toLowerCase()).length;
            return (
              <TouchableOpacity
                key={f}
                activeOpacity={0.75}
                style={[styles.chip, activeFilter === f && styles.chipActive]}
                onPress={() => setActiveFilter(f)}
              >
                <Text style={[styles.chipText, activeFilter === f && styles.chipTextActive]}>
                  {f}
                </Text>
                <View style={[styles.chipBadge, activeFilter === f && styles.chipBadgeActive]}>
                  <Text style={[styles.chipBadgeText, activeFilter === f && styles.chipBadgeTextActive]}>
                    {count}
                  </Text>
                </View>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>

      <Text style={styles.resultCount}>
        {loading ? 'Loading…' : `${filtered.length} request${filtered.length !== 1 ? 's' : ''}`}
      </Text>

      <FlatList
        data={filtered}
        keyExtractor={(item) => String(item.id)}
        renderItem={renderItem}
        contentContainerStyle={[styles.listContent, { paddingBottom: Math.max(insets.bottom, 20) + 24 }]}
        ItemSeparatorComponent={RequestSeparator}
        showsVerticalScrollIndicator={false}
        onRefresh={loadRequests}
        refreshing={loading}
        ListEmptyComponent={
          !loading && (
            <View style={styles.emptyBox}>
              <Text style={styles.emptyEmoji}>📭</Text>
              <Text style={styles.emptyText}>No requests found</Text>
            </View>
          )
        }
      />

      <Modal
        visible={!!selectedRequest}
        transparent
        animationType="slide"
        onRequestClose={() => setSelectedRequest(null)}
      >
        <TouchableOpacity
          style={styles.modalOverlay}
          activeOpacity={1}
          onPress={() => setSelectedRequest(null)}
        >
          <TouchableOpacity
            activeOpacity={1}
            style={[styles.modalCard, { paddingBottom: Math.max(insets.bottom, 22) + 10 }]}
            onPress={() => {}}
          >
            {selectedRequest && (
              <>
                <View style={styles.modalHandle} />

                <View style={styles.modalStudentRow}>
                  <View style={styles.modalInitials}>
                    <Text style={styles.modalInitialsText}>
                      {getInitials(selectedRequest.student_name)}
                    </Text>
                  </View>
                  <View style={styles.modalStudentInfo}>
                    <Text style={styles.modalStudentName}>{selectedRequest.student_name}</Text>
                    <Text style={styles.modalStudentMeta}>{selectedRequest.program}</Text>
                  </View>
                </View>

                <View style={styles.modalDivider} />

                <Text style={styles.modalSubject}>{selectedRequest.title}</Text>
                {selectedRequest.notice_date ? (
                  <Text style={styles.modalEventDate}>
                    📅 Event / deadline: {formatDate(selectedRequest.notice_date)}
                  </Text>
                ) : null}

                {modalImgUri ? (
                  <Image
                    source={{ uri: modalImgUri }}
                    style={styles.modalImage}
                    resizeMode="contain"
                    onError={(e) =>
                      console.log('ApprovalsModal IMG ERR:', selectedRequest.id, modalImgUri, e.nativeEvent.error)
                    }
                  />
                ) : null}

                <View style={styles.modalMeta}>
                  <CategoryTag category={selectedRequest.category} />
                  {(selectedRequest.status === 'pending' ? pinOverride : isPriorityRequest(selectedRequest)) ? (
                    <View style={styles.priorityBadge}>
                      <Text style={styles.priorityBadgeText}>📌 PRIORITY</Text>
                    </View>
                  ) : null}
                  {(selectedRequest.status === 'pending' ? commentsOverride : isCommentsDisabled(selectedRequest)) ? (
                    <View style={styles.commentsOffBadge}>
                      <Text style={styles.commentsOffBadgeText}>🔒 COMMENTS OFF</Text>
                    </View>
                  ) : null}
                  <Text style={styles.modalDate}>📅 {formatDate(selectedRequest.created_at)}</Text>
                </View>

                <Text style={styles.modalAudience}>👥 Target: {audienceOf(selectedRequest)}</Text>

                <Text style={styles.modalSectionLabel}>Description</Text>
                <ScrollView style={styles.modalDescScroll} showsVerticalScrollIndicator={false}>
                  <Text style={styles.modalDescription}>{selectedRequest.description}</Text>
                </ScrollView>

                {selectedRequest.status === 'pending' && (
                  <>
                    <View style={styles.overrideRow}>
                      <View style={styles.overrideTextWrap}>
                        <Text style={styles.overrideTitle}>Pin on notice board (Priority)</Text>
                        <Text style={styles.overrideHint}>
                          {isPriorityRequest(selectedRequest)
                            ? 'Student requested priority notice (max 4 pinned)'
                            : 'Student requested standard notice'}
                        </Text>
                      </View>
                      <Switch
                        value={pinOverride}
                        onValueChange={setPinOverride}
                        disabled={actioning}
                        trackColor={{ false: COLORS.cardFill, true: COLORS.primaryGreen }}
                        thumbColor={COLORS.white}
                      />
                    </View>

                    <View style={styles.overrideRow}>
                      <View style={styles.overrideTextWrap}>
                        <Text style={styles.overrideTitle}>Disable comments on publish</Text>
                        <Text style={styles.overrideHint}>
                          {isCommentsDisabled(selectedRequest)
                            ? 'Student requested comments off'
                            : 'Student requested comments on'}
                        </Text>
                      </View>
                      <Switch
                        value={commentsOverride}
                        onValueChange={setCommentsOverride}
                        disabled={actioning}
                        trackColor={{ false: COLORS.cardFill, true: COLORS.primaryGreen }}
                        thumbColor={COLORS.white}
                      />
                    </View>
                  </>
                )}

                {selectedRequest.status === 'rejected' && (
                  <ReasonBox reason={selectedRequest.rejection_reason} isModal />
                )}

                {selectedRequest.status === 'pending' ? (
                  <View style={styles.modalActions}>
                    <TouchableOpacity
                      activeOpacity={0.8}
                      style={styles.modalApproveBtn}
                      disabled={actioning}
                      onPress={() =>
                        updateStatus(
                          selectedRequest.id,
                          'approved',
                          null,
                          commentsOverride,
                          pinOverride
                        )
                      }
                    >
                      <Text style={styles.modalApproveBtnText}>
                        {actioning ? '...' : '✓ APPROVE'}
                      </Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      activeOpacity={0.8}
                      style={styles.modalRejectBtn}
                      disabled={actioning}
                      onPress={() => openRejectModal(selectedRequest)}
                    >
                      <Text style={styles.modalRejectBtnText}>
                        {actioning ? '...' : '✕ REJECT'}
                      </Text>
                    </TouchableOpacity>
                  </View>
                ) : (
                  <TouchableOpacity
                    activeOpacity={0.8}
                    style={styles.closeBtn}
                    onPress={() => setSelectedRequest(null)}
                  >
                    <Text style={styles.closeBtnText}>Close</Text>
                  </TouchableOpacity>
                )}
              </>
            )}
          </TouchableOpacity>
        </TouchableOpacity>
      </Modal>

      <Modal
        visible={rejectModalVisible}
        transparent
        animationType="fade"
        onRequestClose={closeRejectModal}
      >
        <TouchableOpacity
          style={styles.rejectPopupOverlay}
          activeOpacity={1}
          onPress={closeRejectModal}
        >
          <TouchableOpacity
            activeOpacity={1}
            style={styles.rejectPopupCard}
            onPress={() => {}}
          >
            <Text style={styles.rejectPopupHeader}>Rejection Reason</Text>
            <View style={styles.modalDivider} />

            <TextInput
              style={[styles.rejectInput, reasonError ? styles.rejectInputError : null]}
              placeholder="Write reason for rejecting this request..."
              placeholderTextColor={COLORS.placeholder}
              value={rejectionReason}
              onChangeText={(text) => {
                setRejectionReason(text);
                if (reasonError) setReasonError('');
              }}
              multiline
              numberOfLines={4}
              textAlignVertical="top"
            />
            {reasonError ? <Text style={styles.rejectErrorText}>{reasonError}</Text> : null}

            <View style={styles.rejectPopupActions}>
              <TouchableOpacity
                activeOpacity={0.75}
                style={styles.rejectCancelBtn}
                disabled={actioning}
                onPress={closeRejectModal}
              >
                <Text style={styles.rejectCancelBtnText}>Cancel</Text>
              </TouchableOpacity>

              <TouchableOpacity
                activeOpacity={0.8}
                style={styles.rejectSubmitBtn}
                disabled={actioning}
                onPress={handleSubmitRejection}
              >
                <Text style={styles.rejectSubmitBtnText}>
                  {actioning ? 'Submitting...' : 'Submit'}
                </Text>
              </TouchableOpacity>
            </View>
          </TouchableOpacity>
        </TouchableOpacity>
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
  headerCenter: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  headerTitle: { fontSize: 18, fontWeight: '800', color: COLORS.white },
  pendingBadge: { backgroundColor: '#e65100', minWidth: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 },
  pendingBadgeText: { fontSize: 11, fontWeight: '800', color: COLORS.white },
  headerSpacer: { width: 34 },
  searchBar: { flexDirection: 'row', alignItems: 'center', backgroundColor: COLORS.white, borderRadius: 13, paddingHorizontal: 12, paddingVertical: 9, gap: 8 },
  searchIcon: { fontSize: 15 },
  searchInput: { flex: 1, fontSize: 14, color: COLORS.textPrimary, paddingVertical: 0 },
  clearBtn: { fontSize: 14, color: COLORS.textSubtitle, paddingHorizontal: 4, fontWeight: '700' },
  filtersWrapper: { backgroundColor: COLORS.white, borderBottomWidth: 1, borderBottomColor: COLORS.cardFill },
  filters: { paddingHorizontal: 16, paddingVertical: 10, gap: 8 },
  chip: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, paddingVertical: 7, borderRadius: 50, backgroundColor: COLORS.cardFill, gap: 6 },
  chipActive: { backgroundColor: COLORS.primaryGreen },
  chipText: { fontSize: 13, fontWeight: '600', color: COLORS.textSubtitle },
  chipTextActive: { color: COLORS.white },
  chipBadge: { backgroundColor: '#e65100', minWidth: 18, height: 18, borderRadius: 9, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
  chipBadgeActive: { backgroundColor: 'rgba(255,255,255,0.28)' },
  chipBadgeText: { fontSize: 10, fontWeight: '800', color: COLORS.white },
  chipBadgeTextActive: { color: COLORS.white },
  resultCount: { paddingHorizontal: 18, paddingTop: 12, paddingBottom: 4, fontSize: 11, color: COLORS.textSubtitle, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.5 },
  listContent: { paddingHorizontal: 16, paddingTop: 8 },
  listSeparator: { height: 12 },
  card: { backgroundColor: COLORS.white, borderRadius: 16, padding: 16, elevation: 2 },
  cardTop: { flexDirection: 'row', alignItems: 'center', marginBottom: 10, gap: 10 },
  initials: { width: 42, height: 42, borderRadius: 21, backgroundColor: COLORS.lightGreen, alignItems: 'center', justifyContent: 'center' },
  initialsText: { fontSize: 14, fontWeight: '800', color: COLORS.accentGreen },
  studentInfo: { flex: 1 },
  studentName: { fontSize: 14, fontWeight: '700', color: COLORS.textPrimary },
  studentMeta: { fontSize: 12, color: COLORS.textSubtitle, marginTop: 1 },
  statusBadge: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 20, gap: 3 },
  statusDot: { fontSize: 8 },
  statusText: { fontSize: 10, fontWeight: '800', letterSpacing: 0.3 },
  cardImage: {
    width: '100%',
    height: 190,
    borderRadius: 12,
    marginTop: 2,
    marginBottom: 10,
    backgroundColor: COLORS.cardFill,
  },
  requestSubject: { fontSize: 15, fontWeight: '700', color: COLORS.textPrimary, marginBottom: 7 },
  cardMeta: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 8, flexWrap: 'wrap' },
  audienceText: { fontSize: 12, color: COLORS.textSubtitle, marginBottom: 8, lineHeight: 17 },
  categoryTag: { paddingHorizontal: 10, paddingVertical: 3, borderRadius: 20 },
  categoryTagText: { fontSize: 11, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.3 },
  priorityBadge: { backgroundColor: '#fff3e0', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 20 },
  priorityBadgeText: { fontSize: 10, fontWeight: '800', color: '#e65100', letterSpacing: 0.3 },
  commentsOffBadge: { backgroundColor: COLORS.cardFill, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 20 },
  commentsOffBadgeText: { fontSize: 10, fontWeight: '800', color: COLORS.textSubtitle, letterSpacing: 0.3 },
  submittedDate: { fontSize: 12, color: COLORS.textSubtitle },
  previewText: { fontSize: 13, color: COLORS.textSubtitle, lineHeight: 19, marginBottom: 10 },
  cardReasonBox: { flexDirection: 'row', flexWrap: 'wrap', backgroundColor: '#fff5f5', borderLeftWidth: 3, borderLeftColor: COLORS.errorRed, borderRadius: 10, padding: 10, marginBottom: 10 },
  cardReasonLabel: { fontSize: 12, fontWeight: '800', color: COLORS.errorRed },
  cardReasonText: { flex: 1, fontSize: 12, color: COLORS.textPrimary, fontWeight: '500' },
  modalReasonBox: { backgroundColor: '#fff5f5', borderLeftWidth: 3, borderLeftColor: COLORS.errorRed, borderRadius: 12, padding: 12, marginBottom: 14 },
  modalReasonLabel: { fontSize: 11, fontWeight: '800', color: COLORS.errorRed, textTransform: 'uppercase', marginBottom: 4 },
  modalReasonText: { fontSize: 13, color: COLORS.textPrimary, lineHeight: 19 },
  actionRow: { flexDirection: 'row', gap: 10, marginTop: 2 },
  approveBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, backgroundColor: '#e8f5e9', paddingVertical: 10, borderRadius: 12, borderWidth: 1.5, borderColor: COLORS.successGreen },
  approveBtnIcon: { fontSize: 13, color: COLORS.successGreen, fontWeight: '800' },
  approveBtnText: { fontSize: 12, fontWeight: '800', color: COLORS.successGreen, letterSpacing: 0.3 },
  rejectBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, backgroundColor: '#fff0f0', paddingVertical: 10, borderRadius: 12, borderWidth: 1.5, borderColor: COLORS.errorRed },
  rejectBtnIcon: { fontSize: 13, color: COLORS.errorRed, fontWeight: '800' },
  rejectBtnText: { fontSize: 12, fontWeight: '800', color: COLORS.errorRed, letterSpacing: 0.3 },
  emptyBox: { alignItems: 'center', paddingVertical: 56 },
  emptyEmoji: { fontSize: 38, marginBottom: 10 },
  emptyText: { fontSize: 14, color: COLORS.textSubtitle, fontWeight: '600' },
  modalOverlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.45)' },
  modalCard: { backgroundColor: COLORS.white, borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingHorizontal: 22, paddingTop: 14, maxHeight: '88%' },
  modalHandle: { width: 38, height: 4, backgroundColor: COLORS.cardFill, borderRadius: 2, alignSelf: 'center', marginBottom: 16 },
  modalStudentRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 10 },
  modalInitials: { width: 48, height: 48, borderRadius: 24, backgroundColor: COLORS.lightGreen, alignItems: 'center', justifyContent: 'center' },
  modalInitialsText: { fontSize: 17, fontWeight: '900', color: COLORS.accentGreen },
  modalStudentInfo: { flex: 1 },
  modalStudentName: { fontSize: 16, fontWeight: '800', color: COLORS.textPrimary },
  modalStudentMeta: { fontSize: 12, color: COLORS.textSubtitle, marginTop: 2 },
  modalDivider: { height: 1, backgroundColor: COLORS.cardFill, marginVertical: 12 },
  modalSubject: { fontSize: 17, fontWeight: '800', color: COLORS.textPrimary, marginBottom: 6 },
  modalEventDate: { fontSize: 12, color: COLORS.textSubtitle, fontWeight: '600', marginBottom: 8 },
  modalImage: {
    width: '100%',
    height: 240,
    borderRadius: 12,
    marginVertical: 10,
    backgroundColor: COLORS.cardFill,
  },
  modalMeta: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 8, flexWrap: 'wrap' },
  modalAudience: { fontSize: 12, color: COLORS.textSubtitle, marginBottom: 12, lineHeight: 18 },
  modalDate: { fontSize: 12, color: COLORS.textSubtitle },
  modalSectionLabel: { fontSize: 11, fontWeight: '700', color: COLORS.textSubtitle, textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 6 },
  modalDescScroll: { maxHeight: 150, marginBottom: 12 },
  modalDescription: { fontSize: 14, color: COLORS.textPrimary, lineHeight: 21 },
  overrideRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.cardFill,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 10,
    marginBottom: 12,
    gap: 12,
  },
  overrideTextWrap: { flex: 1 },
  overrideTitle: { fontSize: 13, fontWeight: '700', color: COLORS.textPrimary },
  overrideHint: { fontSize: 11, color: COLORS.textSubtitle, marginTop: 2 },
  modalActions: { flexDirection: 'row', gap: 10, marginBottom: 8 },
  modalApproveBtn: { flex: 1, backgroundColor: COLORS.successGreen, borderRadius: 50, paddingVertical: 13, alignItems: 'center' },
  modalApproveBtnText: { color: COLORS.white, fontWeight: '800', fontSize: 13, letterSpacing: 0.4 },
  modalRejectBtn: { flex: 1, backgroundColor: COLORS.errorRed, borderRadius: 50, paddingVertical: 13, alignItems: 'center' },
  modalRejectBtnText: { color: COLORS.white, fontWeight: '800', fontSize: 13, letterSpacing: 0.4 },
  closeBtn: { backgroundColor: COLORS.accentGreen, borderRadius: 50, paddingVertical: 13, alignItems: 'center' },
  closeBtnText: { color: COLORS.white, fontWeight: '700', fontSize: 14 },
  rejectPopupOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'center', alignItems: 'center', paddingHorizontal: 20 },
  rejectPopupCard: { width: '100%', backgroundColor: COLORS.white, borderRadius: 20, padding: 20, elevation: 8 },
  rejectPopupHeader: { fontSize: 17, fontWeight: '800', color: COLORS.textPrimary },
  rejectInput: { backgroundColor: COLORS.cardFill, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12, fontSize: 14, color: COLORS.textPrimary, minHeight: 96, marginTop: 4 },
  rejectInputError: { borderWidth: 1.5, borderColor: COLORS.errorRed },
  rejectErrorText: { fontSize: 12, color: COLORS.errorRed, fontWeight: '600', marginTop: 6 },
  rejectPopupActions: { flexDirection: 'row', gap: 10, marginTop: 14 },
  rejectCancelBtn: { flex: 1, backgroundColor: COLORS.cardFill, borderRadius: 50, paddingVertical: 12, alignItems: 'center' },
  rejectCancelBtnText: { fontSize: 13, fontWeight: '700', color: COLORS.textSubtitle },
  rejectSubmitBtn: { flex: 1, backgroundColor: COLORS.primaryGreen, borderRadius: 50, paddingVertical: 12, alignItems: 'center' },
  rejectSubmitBtnText: { fontSize: 13, fontWeight: '800', color: COLORS.white },
});

export default AdminApprovals;