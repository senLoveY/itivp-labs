import axios from 'axios';

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL,
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

let handleTokenExpired = () => {};

export function setOnTokenExpired(callback) {
  handleTokenExpired = callback;
}

export function tokenExpired() {
  handleTokenExpired();
}

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error.response?.status;
    const message = error.response?.data?.error;
    const token = localStorage.getItem('token');
    const authorization = error.config?.headers?.Authorization;
    if (token && authorization === `Bearer ${token}` &&
        (message === 'Invalid or expired token.' || (status === 401 && !error.config.url.startsWith('/auth/')))) {
      handleTokenExpired();
    }
    return Promise.reject(error);
  }
);

export function getCurrentUser() {
  const token = localStorage.getItem('token');
  if (!token) return null;
  try {
    const payload = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    const user = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(payload), char => char.charCodeAt(0))));
    return Number.isInteger(user?.id) && user.exp > Date.now() / 1000 ? user : null;
  } catch {
    return null;
  }
}

export const loginAPI = (email, password) => api.post('/auth/login', { email, password });
export const registerAPI = (email, username, password) => api.post('/auth/register', { email, username, password });

export const fetchTweetsAPI = (params, signal) => api.get('/tweets', { params, signal });
export const fetchTweetAPI = (id, signal) => api.get('/tweets/' + id, { signal });
export const tweetImageURL = (id, index, key) => api.getUri({ url: `/tweets/${id}/image`, params: { index, key } });
export const createTweetAPI = (data) => api.post('/tweets', data);
export const updateTweetAPI = (id, data) => api.put(`/tweets/${id}`, data);
export const deleteTweetAPI = (id) => api.delete(`/tweets/${id}`);
export const likeTweetAPI = (id) => api.post(`/tweets/${id}/like`);

export const fetchUsersAPI = () => api.get('/admin/users');
export const banUserAPI = (id, banReason) => api.post(`/admin/users/${id}/ban`, { banReason });
export const unbanUserAPI = (id) => api.post(`/admin/users/${id}/unban`);
export const changeRoleAPI = (id, role) => api.put(`/admin/users/${id}/role`, { role });
export const fetchLogsAPI = (page, search, signal) =>
  api.get('/admin/logs', { params: { page, limit: 10, search }, signal });

export const fetchMyStatsAPI = () => api.get('/stats/me');

export const fetchCommentCountsAPI = (tweetIds) => api.get('/comments/counts', { params: { tweetIds: tweetIds.join(',') } });
export const fetchCommentsAPI = (tweetId, limit, offset = 0) => api.get('/comments', { params: { tweetId, limit, offset } });
export const createCommentAPI = (tweetId, text) => api.post('/comments', { tweetId, text });
export const updateCommentAPI = (id, text) => api.put(`/comments/${id}`, { text });
export const deleteCommentAPI = (id) => api.delete(`/comments/${id}`);
export const likeCommentAPI = (id) => api.patch(`/comments/${id}/like`);
export const addReplyAPI = (id, text, replyTo) => api.post(`/comments/${id}/replies`, { text, replyTo });
export const updateReplyAPI = (id, replyId, text) => api.put(`/comments/${id}/replies/${replyId}`, { text });
export const likeReplyAPI = (id, replyId) => api.patch(`/comments/${id}/replies/${replyId}/like`);
export const deleteReplyAPI = (id, replyId) => api.delete(`/comments/${id}/replies/${replyId}`);

export const fetchNotificationsAPI = () => api.get('/notifications');
export const readNotificationsAPI = () => api.patch('/notifications/read');

export const fetchPreferencesKeyAPI = signal => api.get('/profile/preferences-key', { signal });
export const fetchMyProfileAPI = signal => api.get('/profile', { signal });
export const fetchPublicProfileAPI = (username, signal) => api.get('/users/profile', { params: { username }, signal });
export const followUserAPI = username => api.put('/users/' + encodeURIComponent(username) + '/follow');
export const unfollowUserAPI = username => api.delete('/users/' + encodeURIComponent(username) + '/follow');
export const pinTweetAPI = tweetId => api.put('/profile/pin', { tweetId });
export const saveProfileAPI = data => api.patch('/profile', data);
export const avatarURL = (username, version) => api.getUri({ url: '/users/avatar', params: { username, v: version } });


export const submitReportAPI = data => api.post('/reports', data);
export const fetchMyReportsAPI = (page, signal) => api.get('/reports/me', { params: { page }, signal });
export const fetchReportsAPI = (status, page, signal) => api.get('/admin/reports', { params: { status, page }, signal });
export const resolveReportAPI = (id, action) => api.patch('/admin/reports/' + id, { action });

export const fetchMutedUsersAPI = signal => api.get('/profile/muted', { signal });
export const muteUserAPI = id => api.put('/profile/muted/' + id);
export const unmuteUserAPI = id => api.delete('/profile/muted/' + id);
