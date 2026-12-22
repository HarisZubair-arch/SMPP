// src/api/commentApi.js
import { get, post, del } from './client';

// getComments: Kisi notice ke neechay jitne comments hain unhein fetch karta hai
export const getComments = (noticeId) => get(`/notices/${noticeId}/comments`);

// addComment: Notice par naya comment (text aur/ya image) post karne ke liye
export const addComment = (noticeId, userId, commentText, imageUrl = null) =>
  post(`/notices/${noticeId}/comments`, {
    user_id: userId,
    comment_text: commentText || '',
    image_url: imageUrl || null,
  });

// deleteComment: Kisi comment ko delete karne ke liye (user apna ya admin sab ka delete kar sakta hai)
export const deleteComment = (commentId, requestingUserId, requestingRole) =>
  del(`/comments/${commentId}`, { requesting_user_id: requestingUserId, requesting_role: requestingRole });