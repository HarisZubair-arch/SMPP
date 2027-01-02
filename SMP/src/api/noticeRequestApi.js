// src/api/noticeRequestApi.js
import { get, post, put } from './client';

// POST /notice-requests — PostRequest screen se nayi notice request bhejta hai
// (is mein exclude_current_student, include_alumni, employment, technologies,
// comments_disabled aur is_priority bhi jaate hain)
export const createRequest = (payload) => post('/notice-requests', payload);

// GET /notice-requests — Requests laata hai (status aur/ya student_id query params ke saath)
// params object { status, student_id } ya seedha status string dono ko handle karta hai
export const getAllRequests = (paramsOrStatus) => {
  const queryParams = new URLSearchParams();

  // Agar caller ne object bheja hai (e.g. { status: 'rejected', student_id: 1 })
  if (paramsOrStatus && typeof paramsOrStatus === 'object') {
    if (paramsOrStatus.status) {
      queryParams.append('status', paramsOrStatus.status);
    }
    if (paramsOrStatus.student_id) {
      queryParams.append('student_id', paramsOrStatus.student_id);
    }
  } else if (typeof paramsOrStatus === 'string' && paramsOrStatus.trim()) {
    // Agar purane style mein sirf status string aayi ho (e.g. 'pending')
    queryParams.append('status', paramsOrStatus.trim());
  }

  const queryString = queryParams.toString();
  return get(`/notice-requests${queryString ? `?${queryString}` : ''}`);
};

// PUT /notice-requests/:id — Admin Approve ya Reject karne par status, rejection_reason,
// optional comments_disabled override, aur optional is_pinned override update karta hai
export const updateRequestStatus = (
  id,
  status,
  rejection_reason = null,
  comments_disabled = undefined,
  is_pinned = undefined
) => {
  const payload = { status, rejection_reason };
  if (comments_disabled !== undefined) {
    payload.comments_disabled = comments_disabled;
  }
  if (is_pinned !== undefined) {
    payload.is_pinned = is_pinned;
  }
  return put(`/notice-requests/${id}`, payload);
};