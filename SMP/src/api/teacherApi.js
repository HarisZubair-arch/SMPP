// src/api/teacherApi.js

// get() comes from client.js (same folder)
import { get } from './client';

// Called by: TeacherProfile screen (we make it in step 2)
// Goes to:   GET /api/teachers/profile/:user_id on the backend
// Returns:   { name, email, teacher_code, designation, phone }
export const getTeacherProfile = (userId) => get(`/teachers/profile/${userId}`);