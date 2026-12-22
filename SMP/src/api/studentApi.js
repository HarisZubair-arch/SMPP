// src/api/studentApi.js
import { get, put } from './client';

// GET /api/students?program=&search=&gender=&section=  — Directory list (courses ke saath)
export const getAllStudents = (program, search, { gender, section } = {}) => {
  const params = new URLSearchParams();
  if (program && program !== 'All Programs') params.append('program', program);
  if (search) params.append('search', search);
  if (gender && gender !== 'All') params.append('gender', gender);
  if (section) params.append('section', section);
  const qs = params.toString();
  return get(`/students${qs ? `?${qs}` : ''}`);
};

// GET /api/students/:id — Directory VIEW button (courses ke saath)
export const getStudentById = (id) => get(`/students/${id}`);

// GET /api/students/profile/:user_id — Profile screen (courses ke saath)
export const getStudentByUserId = (userId) => get(`/students/profile/${userId}`);

// PUT /api/students/:id — Edit Profile Save button
export const updateStudent = (id, payload) => put(`/students/${id}`, payload);