// get and post come from client.js (the same file noticeApi.js uses)
import { get, post } from './client';

// GET /api/surveys?...
// Sends audience filters so the backend can return eligible surveys (or all for admin)
export const getSurveys = ({
  department,
  semester,
  section,
  gender,
  isAlumni,
  employmentStatus,
  technology,
  role,
} = {}) => {
  // URLSearchParams builds the "?a=1&b=2" part of the URL
  const params = new URLSearchParams();
  if (department) params.append('department', department);
  if (semester) params.append('semester', semester);
  if (section) params.append('section', section);
  if (gender) params.append('gender', gender);
  if (isAlumni !== undefined) params.append('is_alumni', String(isAlumni));
  if (employmentStatus) params.append('employment_status', employmentStatus);
  if (technology) params.append('technology', technology);
  if (role) params.append('role', role);

  const query = params.toString();
  // Add the "?" part only when there is something to send
  return get(`/surveys${query ? `?${query}` : ''}`);
};

// POST /api/surveys (admin creates a survey)
// payload = { title, description, image_url, closes_at, created_by, options, targeting... }
export const createSurvey = (payload) => post('/surveys', payload);

// POST /api/surveys/:id/vote (user picks one option before deadline)
// The backend expects option_id and user_id in the body
export const voteSurvey = (surveyId, { optionId, userId }) =>
  post(`/surveys/${surveyId}/vote`, { option_id: optionId, user_id: userId });

// GET /api/surveys/:id/results (read-only counts & percentages)
export const getSurveyResults = (surveyId) => get(`/surveys/${surveyId}/results`);