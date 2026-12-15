export const notificationTitles = {
  like: 'Новый лайк',
  comment: 'Новый комментарий',
  reply: 'Новый ответ',
  mention: 'Новое упоминание',
  follow: 'Новый подписчик'
};

export const defaultNotificationToasts = Object.fromEntries(
  Object.keys(notificationTitles).map(type => [type, true])
);

export function normalizeNotificationToasts(value) {
  return Object.fromEntries(
    Object.keys(notificationTitles).map(type => [type, value?.[type] !== false])
  );
}
