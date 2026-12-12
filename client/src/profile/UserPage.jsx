import displayUsername from './displayUsername';
import { usePreferences } from '../preferences/context';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import UserAvatar from '../components/UserAvatar';
import { fetchPublicProfileAPI, followUserAPI, getCurrentUser, muteUserAPI, unfollowUserAPI, unmuteUserAPI } from '../api';
import { clearCache } from '../cache';
import TweetList from '../feed/TweetList';
import RouteStatus from '../routing/RouteStatus';

function UserPage({ username, viewerUsername, onSearchChange, onBack, onAuthorClick, onOpenPost }) {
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
        <div className="profile-summary">
          <h2 className="profile-name">{displayUsername(username, t)}</h2>
          {profile?.status && <p className="profile-status">{profile.status}</p>}
          {profile && (
            <p className="profile-counts hint">
              <span><b>{profile.followersCount}</b> {t('Подписчики')}</span>
              <span><b>{profile.followingCount}</b> {t('Подписки')}</span>
            </p>
          )}
        </div>
      </div>
      {profile && profile.id !== getCurrentUser()?.id && (
        <div className="profile-connections">
          <button type="button" className={profile.isFollowing ? 'btn-outline' : 'btn-main btn-pill'}
            onClick={toggleFollow} disabled={savingFollow}>
            {t(profile.isFollowing ? 'Отписаться' : 'Подписаться')}
          </button>
          <Link className="btn-outline profile-message-link" to={'/messages/' + profile.id}>{t('Написать')}</Link>
          <button type="button" className="profile-mute" onClick={toggleMute} disabled={savingMute}>
            {t(profile.isMuted ? 'Показывать публикации' : 'Скрыть публикации')}
          </button>
        </div>
      )}
      {(followError || muteError) && <p className="error" role="alert">{t(followError || muteError)}</p>}
    </div>
  );

  if (error) return <RouteStatus message={error} />;

  return (
    <TweetList
      key={username}
      author={username}
      username={viewerUsername}
      enabled={Boolean(profile)}
      header={header}
      showForm={false}
      showSort
      onSearchChange={onSearchChange}
      onAuthorClick={onAuthorClick}
      onOpenPost={onOpenPost}
    />
  );
}

export default UserPage;
