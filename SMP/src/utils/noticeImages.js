import { API_BASE_URL } from '../api/client';

// Backend sends a path such as /uploads/notices/photo.jpg. Convert it to a full URL for React Native Image.
export const getNoticeImageUrl = (path) => {
  if (!path || typeof path !== 'string') return null;

  const normalized = path.trim().replace(/\\/g, '/');
  if (!normalized || normalized === 'null' || normalized === 'undefined') return null;

  if (
    normalized.startsWith('http://') ||
    normalized.startsWith('https://') ||
    normalized.startsWith('file://') ||
    normalized.startsWith('content://')
  ) {
    return normalized;
  }

  const serverUrl = String(API_BASE_URL || '')
    .trim()
    .replace(/\/+$/, '')
    .replace(/\/api$/, '')
    .replace(/\/+$/, '');

  const cleanPath = normalized.replace(/^\/+/, '');
  return serverUrl ? `${serverUrl}/${cleanPath}` : `/${cleanPath}`;
};

// Send the phone's selected image as multipart/form-data. The backend saves the file and returns its URL.
export const uploadNoticeImage = async (image) => {
  if (!image) return null;
  const form = new FormData();
  form.append('image', {
    uri: image.uri,
    name: image.fileName || `notice-${Date.now()}.jpg`,
    type: image.type || image.mimeType || 'image/jpeg',
  });

  const baseUrl = String(API_BASE_URL || '').replace(/\/+$/, '');
  const response = await fetch(`${baseUrl}/uploads/image`, {
    method: 'POST',
    body: form, // Do not set Content-Type manually; fetch adds the multipart boundary.
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.message || 'Image upload failed.');
  return data.image_url;
};