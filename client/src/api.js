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

export const loginByEmailCodeAPI = (challenge, code) => api.post('/auth/login/code', { ...challenge, code });
export const emailSecurityAPI = signal => api.get('/auth/email-security', { signal });
export const startEmailSecurityAPI = (intent, password) => api.post('/auth/email-security', { intent, password });
export const confirmEmailSecurityAPI = (challengeId, code) => api.post('/auth/email-security/confirm', { challengeId, code });
export const forgotPasswordAPI = email => api.post('/auth/forgot-password', { email });
export const resetPasswordAPI = (token, password) => api.post('/auth/reset-password', { token, password });

export const loginAPI = (email, password) => api.post('/auth/login', { email, password });
export const registerAPI = (email, username, password) => api.post('/auth/register', { email, username, password });

export const fetchTweetsAPI = (params, signal) => api.get('/tweets', { params, signal });
export const fetchSearchSuggestionsAPI = (q, signal) => api.get('/search/suggestions', { params: { q }, signal });
export const searchPeopleAPI = (q, offset, signal) => api.get('/search/people', { params: { q, offset }, signal });
export const fetchTweetAPI = (id, signal) => api.get('/tweets/' + id, { signal });
export const tweetImageURL = (id, index, key) => api.getUri({ url: `/tweets/${id}/image`, params: { index, key } });
export const createTweetAPI = (data) => api.post('/tweets', data);
export const assistPostAPI = (action, text, signal) => api.post('/ai/post-assist', { action, text }, { signal });
export const updateTweetAPI = (id, data) => api.put(`/tweets/${id}`, data);
export const deleteTweetAPI = (id) => api.delete(`/tweets/${id}`);
export const likeTweetAPI = (id) => api.post(`/tweets/${id}/like`);

export const fetchUsersAPI = (params, signal) => api.get('/admin/users', { params, signal });
export const banUserAPI = (id, banReason) => api.post(`/admin/users/${id}/ban`, { banReason });
export const unbanUserAPI = (id, reason) => api.post(`/admin/users/${id}/unban`, { reason });
export const changeRoleAPI = (id, role, reason) => api.put(`/admin/users/${id}/role`, { role, reason });
export const fetchLogsAPI = (params, signal) => api.get('/admin/logs', { params, signal });
export const fetchAdminStatsAPI = (days, signal) => api.get('/admin/stats', { params: { days }, signal });
export const fetchAdminOnlineAPI = signal => api.get('/admin/stats/online', { signal });
export const fetchAdminAuditAPI = (params, signal) => api.get('/admin/audit', { params, signal });

export const fetchMyStatsAPI = (params, signal) => api.get('/stats/me', { params, signal });

export const fetchCommentCountsAPI = (tweetIds) => api.get('/comments/counts', { params: { tweetIds: tweetIds.join(',') } });
export const fetchCommentAPI = (id, tweetId, signal) => api.get(`/comments/${id}`, { params: { tweetId }, signal });
export const fetchCommentsAPI = (tweetId, limit, offset = 0) => api.get('/comments', { params: { tweetId, limit, offset } });
export const createCommentAPI = (tweetId, text) => api.post('/comments', { tweetId, text });
export const updateCommentAPI = (id, text) => api.put(`/comments/${id}`, { text });
export const deleteCommentAPI = (id) => api.delete(`/comments/${id}`);
export const likeCommentAPI = (id) => api.patch(`/comments/${id}/like`);
export const addReplyAPI = (id, text, replyTo) => api.post(`/comments/${id}/replies`, { text, replyTo });
export const updateReplyAPI = (id, replyId, text) => api.put(`/comments/${id}/replies/${replyId}`, { text });
export const likeReplyAPI = (id, replyId) => api.patch(`/comments/${id}/replies/${replyId}/like`);
export const deleteReplyAPI = (id, replyId) => api.delete(`/comments/${id}/replies/${replyId}`);

export const fetchNotificationsAPI = signal => api.get('/notifications', { signal });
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
export const resolveReportAPI = (id, action, resolutionNote) => api.patch('/admin/reports/' + id, { action, resolutionNote });

export const fetchMutedUsersAPI = signal => api.get('/profile/muted', { signal });
export const muteUserAPI = id => api.put('/profile/muted/' + id);
export const unmuteUserAPI = id => api.delete('/profile/muted/' + id);

export const fetchChatsAPI = (before, signal) => api.get('/messages', { params: { before }, signal });
export const fetchUnreadChatsAPI = signal => api.get('/messages/unread', { signal });
const chatMessagePath = (peerId, messageId = '') => '/messages/with/' + peerId + '/messages' + (messageId ? '/' + messageId : '');
export const fetchChatMessagesAPI = (peerId, ids, signal) =>
  api.get(chatMessagePath(peerId), { params: { ids: ids.join(',') }, signal });
export const editChatMessageAPI = (peerId, messageId, text) => api.patch(chatMessagePath(peerId, messageId), { text });
export const deleteChatMessageAPI = (peerId, messageId, scope) => api.delete(chatMessagePath(peerId, messageId), { params: { scope } });
export const searchChatAPI = (peerId, q, before, signal) =>
  api.get('/messages/with/' + peerId + '/search', { params: { q, before }, signal });
export const fetchChatAPI = (peerId, params, signal) => api.get('/messages/with/' + peerId, { params, signal });
export const sendMessageAPI = (peerId, data, image) => {
  if (!image) return api.post('/messages/with/' + peerId, data);
  const form = new FormData();
  form.append('clientId', data.clientId);
  form.append('text', data.text);
  if (data.replyToId) form.append('replyToId', String(data.replyToId));
  form.append('image', image);
  return api.post('/messages/with/' + peerId, form);
};
export const fetchChatGalleryAPI = (peerId, before, signal) =>
  api.get('/messages/with/' + peerId + '/images', { params: { before }, signal });
export const fetchChatImageAPI = (peerId, messageId, signal) =>
  api.get('/messages/with/' + peerId + '/images/' + messageId, { responseType: 'blob', signal });
export const reactToMessageAPI = (peerId, messageId, emoji) =>
  api.patch('/messages/with/' + peerId + '/reactions/' + messageId, { emoji });
export const markChatReadAPI = (peerId, messageId) => api.patch('/messages/with/' + peerId + '/read', { messageId });
export const fetchMessageSettingsAPI = signal => api.get('/messages/settings', { signal });
export const saveMessageSettingsAPI = allowMessagesFromAll => api.patch('/messages/settings', { allowMessagesFromAll });
export const fetchMessageBlocksAPI = signal => api.get('/messages/blocks', { signal });
export const blockMessagesAPI = peerId => api.put('/messages/blocks/' + peerId);
export const unblockMessagesAPI = peerId => api.delete('/messages/blocks/' + peerId);
