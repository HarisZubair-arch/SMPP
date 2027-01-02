// src/api/noticeApi.js
import { get, post, put, patch, del } from './client';

// Helper to build query params for notice list and alert endpoints
const buildNoticeQueryParams = ({
  limit,
  category,
  search,
  department,
  semester,
  gender,
  section,
  audience,
  status,
  employment_status,
  technology_track,
  arid_number,
  batch,
  course_ids,
  cgpa,
  user_id,
} = {}) => {
  const params = new URLSearchParams();

  if (limit) params.append('limit', limit);
  if (category && category !== 'All') params.append('category', category);
  if (search) params.append('search', search);
  if (department) params.append('department', department);
  if (semester) params.append('semester', semester);
  if (gender && gender !== 'All') params.append('gender', gender);
  if (section) params.append('section', section);
  if (audience) params.append('audience', audience);
  if (user_id) params.append('user_id', user_id);

  // Batch filtering params (backend arid_number se batch prefix nikal sakta hai e.g. 23-ARID-0232 -> 23)
  if (arid_number) params.append('arid_number', String(arid_number).trim());
  if (batch) params.append('batch', String(batch).trim());

  // CGPA filtering param (use explicit check so 0 or 0.00 is not skipped)
  if (cgpa !== null && cgpa !== undefined && String(cgpa).trim() !== '') {
    params.append('cgpa', String(cgpa));
  }

  // Optional enrolled course IDs for course-targeted notices
  if (course_ids) {
    const coursesParam = Array.isArray(course_ids)
      ? JSON.stringify(course_ids)
      : String(course_ids);
    params.append('course_ids', coursesParam);
  }

  // Alumni & current-student (7th/8th sem) filtering params: status ('alumni'), employment_status aur technology_track
  if (status) params.append('status', status);
  if (employment_status && employment_status !== 'All') {
    params.append('employment_status', employment_status);
  }
  if (technology_track) {
    const techParam = Array.isArray(technology_track)
      ? JSON.stringify(technology_track)
      : String(technology_track);
    params.append('technology_track', techParam);
  }

  return params.toString();
};

// getAllNotices: Backend se notices fetch karne ke liye function.
// Student/user ki profile ke mutabik department, semester, gender, section,
// arid_number/batch, cgpa, courses aur alumni filters bhejta hai.
export const getAllNotices = (filters = {}) => {
  const qs = buildNoticeQueryParams(filters);
  return get(`/notices${qs ? `?${qs}` : ''}`);
};

// getPendingAlerts: Logged-in student/alumni ke due alerts fetch karne ke liye
// (alert_at <= now, not expired, aur NOTICE_ALERTS_SEEN mein na hon)
export const getPendingAlerts = (filters = {}) => {
  const qs = buildNoticeQueryParams(filters);
  return get(`/notices/alerts${qs ? `?${qs}` : ''}`);
};

// dismissAlert: User ke alert dismiss ya open karne par seen mark karne ke liye
export const dismissAlert = (noticeId, userId) =>
  post(`/notices/${noticeId}/dismiss-alert`, { user_id: userId });

// getNoticeById: Kisi aik notice ki mukammal tafseel lene ke liye
export const getNoticeById = (id) => get(`/notices/${id}`);

// createNotice: Admin naya notice post karne ke liye yeh API call karta hai
// (payload mein alert_before, alert_at, expires_at, batch_targets, student_technologies,
// exclude_current_student, cgpa bounds, target_audience groups, comments_disabled aur is_pinned jaate hain)
export const createNotice = (payload) => post('/notices', payload);

// updateNotice: Admin existing active notice ko edit karne ke liye yeh API call karta hai
export const updateNotice = (id, payload) => put(`/notices/${id}`, payload);

// togglePin: Admin kisi notice ko pin ya unpin karne ke liye yeh API call karta hai
// (Backend par max 4 pinned notices ki limit check hoti hai)
export const togglePin = (id, is_pinned) => patch(`/notices/${id}/pin`, { is_pinned });

// toggleComments: Admin kisi notice ke comments on/off karne ke liye yeh API call karta hai
export const toggleComments = (id, comments_disabled) =>
  patch(`/notices/${id}/comments`, { comments_disabled });

// deleteNotice: Admin kisi notice ko archive/delete karne ke liye yeh use karta hai
export const deleteNotice = (id) => del(`/notices/${id}`);