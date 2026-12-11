import { useEffect } from 'react';
import { matchPath, useLocation } from 'react-router-dom';
import { usePreferences } from '../preferences/context';

const pageTitles = [
  ['/', 'Лента'],
  ['/tweets', 'Лента'],
  ['/tweets/:id', 'Пост'],
  ['/messages/:peerId?', 'Сообщения'],
  ['/search', 'Поиск'],
  ['/profile', 'Профиль'],
  ['/users/:username', 'Профиль'],
  ['/stats', 'Статистика'],
  ['/settings', 'Настройки'],
  ['/my-reports', 'Мои жалобы'],
  ['/admin/:section?', 'Админка']
];

export default function TabTitle({ signedIn, unread }) {
  const { t } = usePreferences();
  const { pathname } = useLocation();
  const page = signedIn
    ? pageTitles.find(([path]) => matchPath(path, pathname))?.[1]
    : 'Вход';
  const site = t('Микроблог');
  const label = page ? t(page) + ' · ' + site : site;
  const title = signedIn && unread > 0 ? '(' + unread + ') ' + label : label;

  useEffect(() => {
    document.title = title;
  }, [title]);

  return null;
}
