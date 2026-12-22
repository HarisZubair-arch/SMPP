// src/api/authApi.js
import { post } from './client';

// authApi: Yeh file backend ke authentication endpoints ke sath communicate karti hai.
// Yahan hum base HTTP client ka 'post' function use kar rahe hain.

// POST /api/auth/login — User (Student ya Admin) ko login karne ke liye API call
export const login = (email, password, role) =>
  post('/auth/login', { email, password, role });