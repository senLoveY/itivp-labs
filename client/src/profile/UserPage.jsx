import displayUsername from './displayUsername';
import { usePreferences } from '../preferences/context';
import { useEffect, useState } from 'react';
import UserAvatar from '../components/UserAvatar';
import { fetchPublicProfileAPI, followUserAPI, getCurrentUser, muteUserAPI, unfollowUserAPI, unmuteUserAPI } from '../api';
import { clearCache } from '../cache';
import TweetList from '../feed/TweetList';

function UserPage({ username, viewerUsername, search, onSearchChange, onBack, onAuthorClick, onOpenPost }) {
  const { t } = usePreferences();
  const [profile, setProfile] = useState(null);
  const [error, setError] = useState('');
  const [followError, setFollowError] = useState('');
  const [savingFollow, setSavingFollow] = useState(false);
  const [savingMute, setSavingMute] = useState(false);
  const [muteError, setMuteError] = useState('');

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

  async function toggleFollow() {
    setSavingFollow(true);
    setFollowError('');
    try {
      const change = profile.isFollowing ? unfollowUserAPI : followUserAPI;
      const { data } = await change(profile.username);
      setProfile(previous => ({ ...previous, ...data }));
      clearCache();
    } catch {
      setFollowError('Не удалось изменить подписку.');
    } finally {
      setSavingFollow(false);
    }
  }

  async function toggleMute() {
    setSavingMute(true);
    setMuteError('');
    try {
      const change = profile.isMuted ? unmuteUserAPI : muteUserAPI;
      const { data } = await change(profile.id);
      setProfile(previous => ({ ...previous, isMuted: data.isMuted }));
      clearCache();
    } catch {
      setMuteError('Не удалось изменить видимость публикаций.');
    } finally {
      setSavingMute(false);
    }
  }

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
      {profile && (
        <div className="profile-connections">
          <span className="hint">{t('Подписчики')} {profile.followersCount} · {t('Подписки')} {profile.followingCount}</span>
          {profile.id !== getCurrentUser()?.id && (
            <button type="button" className={profile.isFollowing ? 'btn-outline' : 'btn-main'}
              onClick={toggleFollow} disabled={savingFollow}>
              {t(profile.isFollowing ? 'Отписаться' : 'Подписаться')}
            </button>
          )}
          {profile.id !== getCurrentUser()?.id && (
            <button type="button" className="btn-outline" onClick={toggleMute} disabled={savingMute}>
              {t(profile.isMuted ? 'Показывать публикации' : 'Скрыть публикации')}
            </button>
          )}
          {followError && <p className="error" role="alert">{t(followError)}</p>}
          {muteError && <p className="error" role="alert">{t(muteError)}</p>}
        </div>
      )}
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
