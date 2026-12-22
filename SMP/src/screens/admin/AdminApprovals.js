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
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { COLORS } from '../../theme';
import * as noticeRequestApi from '../../api/noticeRequestApi';
import { getNoticeImageUrl } from '../../utils/noticeImages';

// Request status badges ke color aur label configurations
const STATUS_CONFIG = {
  pending: { bg: '#fff8e1', text: '#e65100', dot: '#e65100', label: 'PENDING' },
  approved: { bg: '#e8f5e9', text: '#1d7837', dot: '#28a745', label: 'APPROVED' },
  rejected: { bg: '#fff0f0', text: '#c62828', dot: '#dc3545', label: 'REJECTED' },
};

// Notice category chips ke badge colors
const CATEGORY_COLORS = {
  Academic: { bg: '#e8f5e9', text: '#1d7837' },
  Update: { bg: '#fff3e0', text: '#e65100' },
  Event: { bg: '#e3f2fd', text: '#1565c0' },
  Facility: { bg: '#fce4ec', text: '#880e4f' },
};

// Filter tabs ki list
const FILTERS = ['All', 'Pending', 'Approved', 'Rejected'];

// ISO date string ko readable date format mein convert karne ka helper
const formatDate = (iso) => {
  if (!iso) return '';
  return new Date(iso).toLocaleDateString('en-US', {
    month: 'short',
    day: '2-digit',
    year: 'numeric',
  });
};

// Student ke naam se initials nikalne ka helper (avatar ke liye)
const getInitials = (name = '') =>
  name.split(' ').map((n) => n[0]).join('').substring(0, 2).toUpperCase() || '?';

// Request cards ke darmiyan vertical gap component
const RequestSeparator = () => <View style={styles.listSeparator} />;

// AdminApprovals: Admin ko student notice requests review, search, filter, approve ya rejection reason ke saath reject karne ki screen
const AdminApprovals = ({ navigation }) => {
  // Safe area insets le rahe hain
  const insets = useSafeAreaInsets();

  // Requests list, search, filter, selection aur loading states
  const [requests, setRequests] = useState([]);
  const [search, setSearch] = useState('');
  const [activeFilter, setActiveFilter] = useState('All');
  const [selectedRequest, setSelectedRequest] = useState(null);
  const [loading, setLoading] = useState(true);
  const [actioning, setActioning] = useState(false);

  // Rejection reason pop-up modal ki states
  const [rejectModalVisible, setRejectModalVisible] = useState(false);
  const [requestToReject, setRequestToReject] = useState(null);
  const [rejectionReason, setRejectionReason] = useState('');
  const [reasonError, setReasonError] = useState('');

  // Selected status filter ke mutabik notice requests backend se load karta hai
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

  // Filter change hone par requests reload karta hai
  useEffect(() => {
    loadRequests();
  }, [loadRequests]);

  // Search query ke mutabik student name ya request title se filter kar rahe hain
  const filtered = requests.filter((r) => {
    const s = search.toLowerCase();
    return (
      (r.student_name || '').toLowerCase().includes(s) ||
      (r.title || '').toLowerCase().includes(s)
    );
  });

  // Pending requests ki total count
  const pendingCount = requests.filter((r) => r.status === 'pending').length;

  // Rejection reason modal open karne ka helper
  const openRejectModal = (requestItem) => {
    setRequestToReject(requestItem);
    setRejectionReason('');
    setReasonError('');
    setRejectModalVisible(true);
  };

  // Rejection reason modal close karne ka helper
  const closeRejectModal = () => {
    if (actioning) return;
    setRejectModalVisible(false);
    setRequestToReject(null);
    setRejectionReason('');
    setReasonError('');
  };

  // Request ko approve ya reject (with rejection_reason) karne ka API handler
  const updateStatus = async (id, status, reason = null) => {
    setActioning(true);
    try {
      await noticeRequestApi.updateRequestStatus(id, status, reason);

      // Modals aur form states reset kar rahe hain
      setRejectModalVisible(false);
      setRequestToReject(null);
      setRejectionReason('');
      setReasonError('');
      setSelectedRequest(null);

      // Fresh list load kar rahe hain
      loadRequests();

      Alert.alert(
        status === 'approved' ? '✅ Request Approved' : '❌ Request Rejected',
        status === 'approved'
          ? 'It has been published to the Notice Board.'
          : 'The request has been rejected with your reason.',
        [{ text: 'OK' }]
      );
    } catch (err) {
      Alert.alert('Error', err.message || 'Could not update the request.');
    } finally {
      setActioning(false);
    }
  };

  // Approve karne se pehle confirmation alert dikhata hai
  const handleApprove = (id) => {
    Alert.alert('Approve Request', 'This will publish it to the Notice Board. Continue?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Approve', onPress: () => updateStatus(id, 'approved') },
    ]);
  };

  // Rejection reason validate karke reject request submit karta hai
  const handleSubmitRejection = () => {
    const trimmedReason = rejectionReason.trim();
    if (!trimmedReason) {
      setReasonError('Please enter a rejection reason.');
      return;
    }
    if (!requestToReject?.id) return;
    updateStatus(requestToReject.id, 'rejected', trimmedReason);
  };

  // Har request ka clean card render karta hai
  const renderItem = ({ item }) => {
    const status = STATUS_CONFIG[item.status] || STATUS_CONFIG.pending;
    const cat = CATEGORY_COLORS[item.category] || { bg: COLORS.lightGreen, text: COLORS.accentGreen };

    return (
      <TouchableOpacity
        activeOpacity={0.8}
        style={styles.card}
        onPress={() => setSelectedRequest(item)}
      >
        {/* Card top row: student avatar, naam, program aur status pill */}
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

        {/* Optional request image thumbnail */}
        {item.image_url ? (
          <Image
            source={{ uri: getNoticeImageUrl(item.image_url) }}
            style={styles.cardImage}
            resizeMode="cover"
          />
        ) : null}

        {/* Request subject / title */}
        <Text style={styles.requestSubject}>{item.title}</Text>

        {/* Category badge aur submitted date */}
        <View style={styles.cardMeta}>
          <View style={[styles.categoryTag, { backgroundColor: cat.bg }]}>
            <Text style={[styles.categoryTagText, { color: cat.text }]}>{item.category}</Text>
          </View>
          <Text style={styles.submittedDate}>📅 {formatDate(item.created_at)}</Text>
        </View>

        {/* Description ka short preview */}
        <Text style={styles.previewText} numberOfLines={2}>
          {item.description}
        </Text>

        {/* Rejected request ka rejection reason preview */}
        {item.status === 'rejected' && item.rejection_reason ? (
          <View style={styles.cardReasonBox}>
            <Text style={styles.cardReasonLabel}>Rejection Reason: </Text>
            <Text style={styles.cardReasonText} numberOfLines={2}>
              {item.rejection_reason}
            </Text>
          </View>
        ) : null}

        {/* Pending requests ke liye Approve aur Reject buttons */}
        {item.status === 'pending' && (
          <View style={styles.actionRow}>
            <TouchableOpacity
              activeOpacity={0.8}
              style={styles.approveBtn}
              onPress={() => handleApprove(item.id)}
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

  return (
    <View style={styles.container}>
      {/* Top Green Header aur Search Bar */}
      <View style={[styles.header, { paddingTop: insets.top + 12 }]}>
        <View style={styles.headerRow}>
          {/* Pichli screen par wapas jane ka back button */}
          <TouchableOpacity
            activeOpacity={0.75}
            style={styles.backBtn}
            onPress={() => navigation.goBack()}
          >
            <Text style={styles.backArrow}>←</Text>
          </TouchableOpacity>

          {/* Screen title aur pending count badge */}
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

        {/* Search input by student name ya subject */}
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

      {/* Horizontal Status Filter Chips (All, Pending, Approved, Rejected) */}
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

      {/* Filtered requests count label */}
      <Text style={styles.resultCount}>
        {loading ? 'Loading…' : `${filtered.length} request${filtered.length !== 1 ? 's' : ''}`}
      </Text>

      {/* Requests FlatList */}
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

      {/* Request Detail Bottom Sheet Modal */}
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
                {/* Modal top handle */}
                <View style={styles.modalHandle} />

                {/* Student details row */}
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

                {/* Request subject aur optional event/deadline date */}
                <Text style={styles.modalSubject}>{selectedRequest.title}</Text>
                {selectedRequest.notice_date ? (
                  <Text style={styles.modalEventDate}>
                    📅 Event / deadline: {formatDate(selectedRequest.notice_date)}
                  </Text>
                ) : null}

                {/* Optional attached image */}
                {selectedRequest.image_url ? (
                  <Image
                    source={{ uri: getNoticeImageUrl(selectedRequest.image_url) }}
                    style={styles.modalImage}
                    resizeMode="contain"
                  />
                ) : null}

                {/* Category badge aur created date */}
                <View style={styles.modalMeta}>
                  <View
                    style={[
                      styles.categoryTag,
                      {
                        backgroundColor:
                          (CATEGORY_COLORS[selectedRequest.category] || {}).bg || COLORS.lightGreen,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.categoryTagText,
                        {
                          color:
                            (CATEGORY_COLORS[selectedRequest.category] || {}).text ||
                            COLORS.accentGreen,
                        },
                      ]}
                    >
                      {selectedRequest.category}
                    </Text>
                  </View>
                  <Text style={styles.modalDate}>📅 {formatDate(selectedRequest.created_at)}</Text>
                </View>

                {/* Full request description */}
                <Text style={styles.modalSectionLabel}>Description</Text>
                <ScrollView style={styles.modalDescScroll} showsVerticalScrollIndicator={false}>
                  <Text style={styles.modalDescription}>{selectedRequest.description}</Text>
                </ScrollView>

                {/* Rejected request ki rejection reason */}
                {selectedRequest.status === 'rejected' && selectedRequest.rejection_reason ? (
                  <View style={styles.modalReasonBox}>
                    <Text style={styles.modalReasonLabel}>Rejection Reason</Text>
                    <Text style={styles.modalReasonText}>{selectedRequest.rejection_reason}</Text>
                  </View>
                ) : null}

                {/* Pending request ke action buttons ya Close button */}
                {selectedRequest.status === 'pending' ? (
                  <View style={styles.modalActions}>
                    <TouchableOpacity
                      activeOpacity={0.8}
                      style={styles.modalApproveBtn}
                      disabled={actioning}
                      onPress={() => updateStatus(selectedRequest.id, 'approved')}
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

      {/* Rejection Reason Pop-up Modal */}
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
            {/* Modal title */}
            <Text style={styles.rejectPopupHeader}>Rejection Reason</Text>
            <View style={styles.modalDivider} />

            {/* Rejection reason text input */}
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

            {/* Cancel aur Submit buttons */}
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
  // Full screen background
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  // Top green header block
  header: {
    backgroundColor: COLORS.primaryGreen,
    paddingHorizontal: 18,
    paddingBottom: 16,
  },
  // Header top row alignment
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  // Back button touch area
  backBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // Back arrow icon
  backArrow: {
    fontSize: 22,
    color: COLORS.white,
    fontWeight: '600',
  },
  // Center title aur pending counter wrapper
  headerCenter: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  // Header screen title
  headerTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: COLORS.white,
  },
  // Pending count badge in header
  pendingBadge: {
    backgroundColor: '#e65100',
    minWidth: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  // Pending badge text
  pendingBadgeText: {
    fontSize: 11,
    fontWeight: '800',
    color: COLORS.white,
  },
  // Right balance spacer
  headerSpacer: {
    width: 34,
  },
  // Search input container
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.white,
    borderRadius: 13,
    paddingHorizontal: 12,
    paddingVertical: 9,
    gap: 8,
  },
  // Search icon size
  searchIcon: {
    fontSize: 15,
  },
  // Search text input
  searchInput: {
    flex: 1,
    fontSize: 14,
    color: COLORS.textPrimary,
    paddingVertical: 0,
  },
  // Clear search icon button
  clearBtn: {
    fontSize: 14,
    color: COLORS.textSubtitle,
    paddingHorizontal: 4,
    fontWeight: '700',
  },
  // Filter chips strip wrapper
  filtersWrapper: {
    backgroundColor: COLORS.white,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.cardFill,
  },
  // Horizontal chips scroll padding
  filters: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    gap: 8,
  },
  // Default status chip
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 50,
    backgroundColor: COLORS.cardFill,
    gap: 6,
  },
  // Active status chip highlight
  chipActive: {
    backgroundColor: COLORS.primaryGreen,
  },
  // Chip label text
  chipText: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.textSubtitle,
  },
  // Active chip label text
  chipTextActive: {
    color: COLORS.white,
  },
  // Count pill inside filter chip
  chipBadge: {
    backgroundColor: '#e65100',
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  // Active chip count pill tint
  chipBadgeActive: {
    backgroundColor: 'rgba(255,255,255,0.28)',
  },
  // Chip count label
  chipBadgeText: {
    fontSize: 10,
    fontWeight: '800',
    color: COLORS.white,
  },
  // Active chip count label
  chipBadgeTextActive: {
    color: COLORS.white,
  },
  // Total filtered count label
  resultCount: {
    paddingHorizontal: 18,
    paddingTop: 12,
    paddingBottom: 4,
    fontSize: 11,
    color: COLORS.textSubtitle,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  // FlatList content padding
  listContent: {
    paddingHorizontal: 16,
    paddingTop: 8,
  },
  // Gap between request cards
  listSeparator: {
    height: 12,
  },
  // Request card container
  card: {
    backgroundColor: COLORS.white,
    borderRadius: 16,
    padding: 16,
    elevation: 2,
  },
  // Card top student aur status row
  cardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 10,
    gap: 10,
  },
  // Student initials avatar circle
  initials: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: COLORS.lightGreen,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // Avatar initials text
  initialsText: {
    fontSize: 14,
    fontWeight: '800',
    color: COLORS.accentGreen,
  },
  // Student name aur program column
  studentInfo: {
    flex: 1,
  },
  // Student name text
  studentName: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  // Student program meta text
  studentMeta: {
    fontSize: 12,
    color: COLORS.textSubtitle,
    marginTop: 1,
  },
  // Status pill container
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 20,
    gap: 3,
  },
  // Status dot indicator
  statusDot: {
    fontSize: 8,
  },
  // Status label text
  statusText: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.3,
  },
  // Request attached thumbnail image
  cardImage: {
    width: '100%',
    height: 140,
    borderRadius: 12,
    marginTop: 2,
    marginBottom: 10,
    backgroundColor: COLORS.cardFill,
  },
  // Request title text
  requestSubject: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.textPrimary,
    marginBottom: 7,
  },
  // Category badge aur date row
  cardMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 8,
  },
  // Category pill badge
  categoryTag: {
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 20,
  },
  // Category pill text
  categoryTagText: {
    fontSize: 11,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.3,
  },
  // Submitted date text
  submittedDate: {
    fontSize: 12,
    color: COLORS.textSubtitle,
  },
  // Description preview text
  previewText: {
    fontSize: 13,
    color: COLORS.textSubtitle,
    lineHeight: 19,
    marginBottom: 10,
  },
  // Rejected card reason box
  cardReasonBox: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    backgroundColor: '#fff5f5',
    borderLeftWidth: 3,
    borderLeftColor: COLORS.errorRed,
    borderRadius: 10,
    padding: 10,
    marginBottom: 10,
  },
  // Card reason bold label
  cardReasonLabel: {
    fontSize: 12,
    fontWeight: '800',
    color: COLORS.errorRed,
  },
  // Card reason text
  cardReasonText: {
    flex: 1,
    fontSize: 12,
    color: COLORS.textPrimary,
    fontWeight: '500',
  },
  // Detail modal rejection reason box
  modalReasonBox: {
    backgroundColor: '#fff5f5',
    borderLeftWidth: 3,
    borderLeftColor: COLORS.errorRed,
    borderRadius: 12,
    padding: 12,
    marginBottom: 14,
  },
  // Modal reason label
  modalReasonLabel: {
    fontSize: 11,
    fontWeight: '800',
    color: COLORS.errorRed,
    textTransform: 'uppercase',
    marginBottom: 4,
  },
  // Modal reason text
  modalReasonText: {
    fontSize: 13,
    color: COLORS.textPrimary,
    lineHeight: 19,
  },
  // Approve aur Reject buttons row
  actionRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 2,
  },
  // Approve button styling
  approveBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#e8f5e9',
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: COLORS.successGreen,
  },
  // Approve icon text
  approveBtnIcon: {
    fontSize: 13,
    color: COLORS.successGreen,
    fontWeight: '800',
  },
  // Approve button label
  approveBtnText: {
    fontSize: 12,
    fontWeight: '800',
    color: COLORS.successGreen,
    letterSpacing: 0.3,
  },
  // Reject button styling
  rejectBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#fff0f0',
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: COLORS.errorRed,
  },
  // Reject icon text
  rejectBtnIcon: {
    fontSize: 13,
    color: COLORS.errorRed,
    fontWeight: '800',
  },
  // Reject button label
  rejectBtnText: {
    fontSize: 12,
    fontWeight: '800',
    color: COLORS.errorRed,
    letterSpacing: 0.3,
  },
  // Empty list container
  emptyBox: {
    alignItems: 'center',
    paddingVertical: 56,
  },
  // Empty state emoji
  emptyEmoji: {
    fontSize: 38,
    marginBottom: 10,
  },
  // Empty state text
  emptyText: {
    fontSize: 14,
    color: COLORS.textSubtitle,
    fontWeight: '600',
  },
  // Detail modal dark backdrop
  modalOverlay: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(0,0,0,0.45)',
  },
  // Bottom sheet detail modal card
  modalCard: {
    backgroundColor: COLORS.white,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 22,
    paddingTop: 14,
    maxHeight: '88%',
  },
  // Modal drag handle
  modalHandle: {
    width: 38,
    height: 4,
    backgroundColor: COLORS.cardFill,
    borderRadius: 2,
    alignSelf: 'center',
    marginBottom: 16,
  },
  // Modal student row
  modalStudentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 10,
  },
  // Large avatar in detail modal
  modalInitials: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: COLORS.lightGreen,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // Large initials text
  modalInitialsText: {
    fontSize: 17,
    fontWeight: '900',
    color: COLORS.accentGreen,
  },
  // Modal student info column
  modalStudentInfo: {
    flex: 1,
  },
  // Modal student name
  modalStudentName: {
    fontSize: 16,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  // Modal student meta
  modalStudentMeta: {
    fontSize: 12,
    color: COLORS.textSubtitle,
    marginTop: 2,
  },
  // Subtle divider line
  modalDivider: {
    height: 1,
    backgroundColor: COLORS.cardFill,
    marginVertical: 12,
  },
  // Modal request title
  modalSubject: {
    fontSize: 17,
    fontWeight: '800',
    color: COLORS.textPrimary,
    marginBottom: 6,
  },
  // Modal event date text
  modalEventDate: {
    fontSize: 12,
    color: COLORS.textSubtitle,
    fontWeight: '600',
    marginBottom: 8,
  },
  // Modal full image preview
  modalImage: {
    width: '100%',
    height: 200,
    borderRadius: 12,
    marginVertical: 10,
    backgroundColor: COLORS.cardFill,
  },
  // Modal category aur created date row
  modalMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 14,
  },
  // Modal created date text
  modalDate: {
    fontSize: 12,
    color: COLORS.textSubtitle,
  },
  // Description section label
  modalSectionLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.textSubtitle,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: 6,
  },
  // Scrollable description container
  modalDescScroll: {
    maxHeight: 150,
    marginBottom: 12,
  },
  // Modal description body text
  modalDescription: {
    fontSize: 14,
    color: COLORS.textPrimary,
    lineHeight: 21,
  },
  // Modal action buttons row
  modalActions: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 8,
  },
  // Modal solid approve button
  modalApproveBtn: {
    flex: 1,
    backgroundColor: COLORS.successGreen,
    borderRadius: 50,
    paddingVertical: 13,
    alignItems: 'center',
  },
  // Modal approve button label
  modalApproveBtnText: {
    color: COLORS.white,
    fontWeight: '800',
    fontSize: 13,
    letterSpacing: 0.4,
  },
  // Modal solid reject button
  modalRejectBtn: {
    flex: 1,
    backgroundColor: COLORS.errorRed,
    borderRadius: 50,
    paddingVertical: 13,
    alignItems: 'center',
  },
  // Modal reject button label
  modalRejectBtnText: {
    color: COLORS.white,
    fontWeight: '800',
    fontSize: 13,
    letterSpacing: 0.4,
  },
  // Modal close button
  closeBtn: {
    backgroundColor: COLORS.accentGreen,
    borderRadius: 50,
    paddingVertical: 13,
    alignItems: 'center',
  },
  // Close button label
  closeBtnText: {
    color: COLORS.white,
    fontWeight: '700',
    fontSize: 14,
  },
  // Rejection reason pop-up backdrop
  rejectPopupOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 20,
  },
  // Rejection reason pop-up card
  rejectPopupCard: {
    width: '100%',
    backgroundColor: COLORS.white,
    borderRadius: 20,
    padding: 20,
    elevation: 8,
  },
  // Rejection pop-up title
  rejectPopupHeader: {
    fontSize: 17,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  // Rejection reason text input
  rejectInput: {
    backgroundColor: COLORS.cardFill,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 14,
    color: COLORS.textPrimary,
    minHeight: 96,
    marginTop: 4,
  },
  // Error border on rejection input
  rejectInputError: {
    borderWidth: 1.5,
    borderColor: COLORS.errorRed,
  },
  // Rejection validation error text
  rejectErrorText: {
    fontSize: 12,
    color: COLORS.errorRed,
    fontWeight: '600',
    marginTop: 6,
  },
  // Pop-up Cancel aur Submit buttons row
  rejectPopupActions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 14,
  },
  // Pop-up Cancel button
  rejectCancelBtn: {
    flex: 1,
    backgroundColor: COLORS.cardFill,
    borderRadius: 50,
    paddingVertical: 12,
    alignItems: 'center',
  },
  // Pop-up Cancel button text
  rejectCancelBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.textSubtitle,
  },
  // Pop-up Submit button
  rejectSubmitBtn: {
    flex: 1,
    backgroundColor: COLORS.primaryGreen,
    borderRadius: 50,
    paddingVertical: 12,
    alignItems: 'center',
  },
  // Pop-up Submit button text
  rejectSubmitBtnText: {
    fontSize: 13,
    fontWeight: '800',
    color: COLORS.white,
  },
});

export default AdminApprovals;