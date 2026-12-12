import { usePreferences } from '../preferences/context';
import { useEffect, useState } from 'react';
import { avatarURL, fetchMyProfileAPI, saveProfileAPI } from '../api';
import useObjectURLs from '../hooks/useObjectURLs';
import UserAvatar from '../components/UserAvatar';
import AvatarEditor, { CameraIcon } from './AvatarEditor';

export default function MyProfilePage({ version, onLoaded, onSaved }) {
  const { t } = usePreferences();
  const [profile, setProfile] = useState(null);
  const [status, setStatus] = useState('');
  const [username, setUsername] = useState('');
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState('');
  const { createURL, releaseURL } = useObjectURLs();
  const [remove, setRemove] = useState(false);
  const [photoEditor, setPhotoEditor] = useState(false);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    fetchMyProfileAPI(controller.signal).then(({ data }) => {
      if (controller.signal.aborted) return;
      setProfile(data.user);
      setStatus(data.user.status);
      setUsername(data.user.username);
      onLoaded(data.user.username);
    }).catch(() => {
      if (!controller.signal.aborted) setError('Не удалось загрузить профиль.');
    });
    return () => controller.abort();
  }, [attempt, onLoaded]);

  function clearPhotoDraft() {
    releaseURL(preview);
    setFile(null);
    setPreview('');
  }

  function reset() {
    setStatus(profile.status);
    setUsername(profile.username);
    clearPhotoDraft();
    setRemove(false);
    setError('');
    setEditing(false);
  }

  async function save(e) {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    setError('');
    const data = new FormData();
    data.set('status', status);
    data.set('username', username);
    if (file) data.set('avatar', file);
    else if (remove) data.set('removeAvatar', 'true');
    try {
      const result = await saveProfileAPI(data);
      setProfile(result.data);
      setStatus(result.data.status);
      setUsername(result.data.username);
      clearPhotoDraft();
      setRemove(false);
      setEditing(false);
      onSaved(result.data);
    } catch (err) {
      setError(err.response?.data?.error || t('Не удалось сохранить профиль.'));
    } finally {
      setSaving(false);
    }
  }

  if (!profile) {
    return <section className="profile-settings">
      {error ? <><p role="alert">{t(error)}</p><button type="button" onClick={() => {
        setError('');
        setAttempt(value => value + 1);
      }}>{t('Повторить')}</button></> : <p>{t('Загрузка профиля…')}</p>}
    </section>;
  }

  const avatarButton = (
    <button type="button" className="profile-avatar-button" aria-label={t('Изменить фото профиля')}
      title={t('Изменить фото профиля')} disabled={saving} onClick={() => setPhotoEditor(true)}>
      {file && preview ? <span className="avatar avatar-big"><img src={preview} alt="" /></span>
        : remove ? <span className="avatar avatar-big">{profile.username[0]?.toUpperCase()}</span>
        : <UserAvatar username={profile.username} version={version} className="avatar-big" as="span" />}
      <span className="profile-avatar-overlay"><CameraIcon /></span>
    </button>
  );

  return (
    <section className="profile-settings">
      <h2>{t('Профиль')}</h2>
      {editing ? (
        <form className="form" onSubmit={save}>
          <div className="profile-avatar-editor">
            {avatarButton}
            <button type="button" className="btn-outline" disabled={saving} onClick={() => setPhotoEditor(true)}>
              {t('Выбрать фото')}
            </button>
            {(file || (profile.hasAvatar && !remove)) && <button type="button" disabled={saving} onClick={() => {
              setRemove(!file || !profile.hasAvatar);
              clearPhotoDraft();
              setError('');
            }}>{file ? t('Убрать выбранное фото') : t('Удалить аватарку')}</button>}
          </div>
          <label>
            {t('Ник')}
            <input name="username" value={username} minLength={3} maxLength={24}
              pattern="[A-Za-z0-9_]{3,24}" required disabled={saving}
              onChange={event => setUsername(event.target.value)} />
          </label>
          <label>
            {t('Статус')}
            <input value={status} maxLength={120} disabled={saving} onChange={e => setStatus(e.target.value)} />
            <span className="hint profile-status-count">{status.length}/120</span>
          </label>
          {error && <p className="error" role="alert">{t(error)}</p>}
          <div>
            <button type="submit" className="btn-main" disabled={saving}>{saving ? t('Сохранение…') : t('Сохранить')}</button>
            <button type="button" disabled={saving} onClick={reset}>{t('Отмена')}</button>
          </div>
        </form>
      ) : (
        <>
          <div className="profile-info">
            {avatarButton}
            <div>
              <b className="profile-name">@{profile.username}</b>
              <p className="profile-status">{profile.status || t('Статус не указан')}</p>
            </div>
          </div>
          <button type="button" className="btn-outline" onClick={() => setEditing(true)}>{t('Редактировать профиль')}</button>
        </>
      )}
      {photoEditor && <AvatarEditor
        initialURL={file ? preview : profile.hasAvatar && !remove ? avatarURL(profile.username, version) : ''}
        onClose={() => setPhotoEditor(false)}
        onApply={image => {
          setPhotoEditor(false);
          setRemove(false);
          releaseURL(preview);
          setFile(image);
          setPreview(createURL(image));
          setEditing(true);
          setError('');
        }} />}
    </section>
  );
}
