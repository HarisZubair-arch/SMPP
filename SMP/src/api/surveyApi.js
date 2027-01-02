// get and post come from client.js (the same file noticeApi.js uses)
import { get, post } from './client';

// GET /api/surveys?...
// Sends audience filters (including student cgpa) so the backend can return eligible surveys (or all for admin/teacher)
export const getSurveys = ({
  department,
  semester,
  section,
  gender,
  cgpa,
  status,
  isAlumni,
  employment_status,
  employmentStatus,
  technology_track,
  technology,
  role,
} = {}) => {
  const params = new URLSearchParams();
  if (department) params.append('department', department);
  if (semester) params.append('semester', semester);
  if (section) params.append('section', section);
  if (gender) params.append('gender', gender);
  // Explicit check so 0 or 0.00 CGPA is not skipped
  if (cgpa !== null && cgpa !== undefined && String(cgpa).trim() !== '') {
    params.append('cgpa', String(cgpa));
  }
  if (status) params.append('status', status);
  if (isAlumni !== undefined) params.append('is_alumni', String(isAlumni));
  if (employment_status || employmentStatus) {
    params.append('employment_status', employment_status || employmentStatus);
  }
  if (technology_track || technology) {
    const techParam = Array.isArray(technology_track || technology)
      ? JSON.stringify(technology_track || technology)
      : String(technology_track || technology);
    params.append('technology_track', techParam);
  }
  if (role) params.append('role', role);

  const query = params.toString();
  return get(`/surveys${query ? `?${query}` : ''}`);
};

// POST /api/surveys (admin or teacher creates a survey)
// payload = { title, description, image_url, closes_at, created_by, options, min_cgpa, max_cgpa, target_audience, ... }
export const createSurvey = (payload) => post('/surveys', payload);

// POST /api/surveys/:id/vote (user picks one option before deadline)
// The backend expects option_id and user_id in the body
export const voteSurvey = (surveyId, { optionId, userId }) =>
  post(`/surveys/${surveyId}/vote`, { option_id: optionId, user_id: userId });

// GET /api/surveys/:id/results (read-only counts & percentages)
export const getSurveyResults = (surveyId) => get(`/surveys/${surveyId}/results`);