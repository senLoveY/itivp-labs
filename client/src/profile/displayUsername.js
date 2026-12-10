export default function displayUsername(username, t) {
  return username ? '@' + username : t('Пользователь не найден');
}
