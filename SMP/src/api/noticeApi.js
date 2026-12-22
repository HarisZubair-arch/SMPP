import { get, post, del } from './client';

// getAllNotices: Backend se notices fetch karne ke liye function.
// Student/user ki profile ke mutabik department, semester, gender, section,
// aur alumni filters bhejta hai.
export const getAllNotices = ({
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

  // Alumni filtering params: status ('alumni'), employment_status aur technology_track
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

  const qs = params.toString();
  return get(`/notices${qs ? `?${qs}` : ''}`);
};

// getNoticeById: Kisi aik notice ki mukammal tafseel lene ke liye
export const getNoticeById = (id) => get(`/notices/${id}`);

// createNotice: Admin naya notice post karne ke liye yeh API call karta hai
// (payload mein exclude_current_student aur alumni fields bhi jaate hain)
export const createNotice = (payload) => post('/notices', payload);

// deleteNotice: Admin kisi notice ko archive/delete karne ke liye yeh use karta hai
export const deleteNotice = (id) => del(`/notices/${id}`);