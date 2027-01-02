// src/api/advisorApi.js
import { get, put } from './client';

export const getAdvisors = () => get('/advisors');

export const getTeachers = () => get('/advisors/teachers');

export const assignAdvisor = ({ department, semester, section, teacher_id }) =>
  put('/advisors', { department, semester, section, teacher_id });

export const getMyAdvisorSection = (teacherId) =>
  get(`/advisors/my-section/${teacherId}`);

const advisorApi = {
  getAdvisors,
  getTeachers,
  assignAdvisor,
  getMyAdvisorSection,
};

export default advisorApi;