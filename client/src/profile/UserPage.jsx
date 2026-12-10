import displayUsername from './displayUsername';
import { usePreferences } from '../preferences/context';
import { useEffect, useState } from 'react';
import UserAvatar from '../components/UserAvatar';
import { fetchPublicProfileAPI } from '../api';
import TweetList from '../feed/TweetList';

function UserPage({ username, viewerUsername, search, onSearchChange, onBack, onAuthorClick, onOpenPost }) {
  const { t } = usePreferences();
  const [profile, setProfile] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    fetchPublicProfileAPI(username, controller.signal)
      .then(({ data }) => { if (!controller.signal.aborted) setProfile(data); })
      .catch(error => {
        if (!controller.signal.aborted) {
          setError(error.response?.status === 404 ? 'Пользователь не найден' : 'Не удалось загрузить профиль.');
        }
      });
    return () => controller.abort();
  }, [username]);

  const header = (
    <div className="profile">
      <button onClick={onBack}>{t('← Назад')}</button>
      <div className="profile-info">
        <UserAvatar username={username} className="avatar-big" />
        <div>
          <h2 className="profile-name">{displayUsername(username, t)}</h2>
          <p className="profile-status">{profile?.status || t('Посты пользователя')}</p>
        </div>
      </div>
    </div>
  );

  if (error) return <div className="feed message"><p role="alert">{t(error)}</p><button onClick={onBack}>{t('К ленте')}</button></div>;

  return (
    <TweetList
      key={username}
      author={username}
      username={viewerUsername}
      enabled={Boolean(profile)}
      header={header}
      showForm={false}
      showSort
      search={search}
      onSearchChange={onSearchChange}
      onAuthorClick={onAuthorClick}
      onOpenPost={onOpenPost}
    />
  );
}

export default UserPage;
