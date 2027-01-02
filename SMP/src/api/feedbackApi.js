import { get, post, patch } from './client';

export const submitFeedback = (noticeId, payload) =>
  post(`/notices/${noticeId}/feedback`, payload);

export const getMyFeedback = (noticeId, studentId) =>
  get(`/notices/${noticeId}/feedback/me?student_id=${studentId}`);

export const getNoticeFeedbackList = (noticeId, { userId, role } = {}) => {
  const params = new URLSearchParams();
  if (userId !== undefined && userId !== null && userId !== '') {
    params.set('user_id', String(userId));
  }
  if (role) {
    params.set('role', String(role));
  }
  const qs = params.toString();
  return get(`/notices/${noticeId}/feedback${qs ? `?${qs}` : ''}`);
};

export const submitReviewerReply = (noticeId, feedbackId, payload = {}) => {
  const body = {
    ...payload,
    user_id: payload.user_id ?? payload.reviewer_id,
    role: payload.role ?? payload.reviewer_role,
  };
  return patch(`/notices/${noticeId}/feedback/${feedbackId}/review`, body);
};