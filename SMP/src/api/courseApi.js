import { get, post } from './client';

// getAllCourses: Population modal ke liye DB se saare courses laane ke liye
export const getAllCourses = () => get('/courses');

// getStudentCourses: Student directory profile ke enrolled courses laane ke liye
export const getStudentCourses = (studentId) => get(`/courses/student/${studentId}`);

// enrollStudentCourses: Student ko multiple courses mein enroll karne ke liye
export const enrollStudentCourses = (studentId, courseIds) =>
  post(`/courses/student/${studentId}`, { course_ids: courseIds });