import { API_BASE_URL } from '../api/client';

// Backend sends a path such as /uploads/notices/photo.jpg. Convert it to a full URL for React Native Image.
export const getNoticeImageUrl = (path) => {
  if (!path) return null;
  if (path.startsWith('http://') || path.startsWith('https://')) return path;
  const serverUrl = API_BASE_URL.replace(/\/api\/?$/, '');
  return `${serverUrl}${path.startsWith('/') ? '' : '/'}${path}`;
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

  const response = await fetch(`${API_BASE_URL}/uploads/image`, {
    method: 'POST',
    body: form, // Do not set Content-Type manually; fetch adds the multipart boundary.
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.message || 'Image upload failed.');
  return data.image_url;
};
