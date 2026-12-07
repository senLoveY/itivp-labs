import { usePreferences } from '../context/PreferencesContext';
import { useFavorites, useFavoritesDispatch } from '../context/FavoritesContext';
import { useAuth } from '../context/AuthContext';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { request } from '../api';
import PostForm from './PostForm';
import PostActionIcon from './PostActionIcon';

export default function TweetCard({ tweet, onChange, onDelete, details = false }) {
  const { t } = usePreferences();
  const { user } = useAuth();
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState('');
  const [deleting, setDeleting] = useState(false);
  const { favorites } = useFavorites();
  const dispatch = useFavoritesDispatch();
  const saved = favorites.includes(tweet.id);
  const canEdit = user && (user.role === 'admin' || user.email === tweet.author);
  const bookmarkTitle = t(saved ? 'Убрать из избранного' : 'Добавить в избранное');
  const editTitle = t(editing ? 'Отмена' : 'Изменить');
  const deleteTitle = t(deleting ? 'Удаление…' : 'Удалить');

  async function save(content, hashtags) {
    const updated = await request('/api/tweets/' + tweet.id, 'PATCH', { content, hashtags });
    onChange(updated);
    setEditing(false);
  }

  async function remove() {
    if (!confirm(t('Удалить пост и его комментарии?'))) return;
    setDeleting(true);
    setError('');
    try {
      await request('/api/tweets/' + tweet.id, 'DELETE');
      dispatch({ type: 'REMOVE_FAVORITE', id: tweet.id });
      onDelete(tweet.id);
    } catch (error) { setError(error.message); }
    finally { setDeleting(false); }
  }

  return (
    <article className="tweet-card">
      <strong>{tweet.author}</strong>
      <p>{tweet.content}</p>
      <small>{(tweet.hashtags || []).join(' ')}</small>
      <div className="actions">
        {user && <button type="button" className="post-action" aria-pressed={saved}
          aria-label={t('Избранное')} title={bookmarkTitle}
          onClick={() => dispatch({ type: saved ? 'REMOVE_FAVORITE' : 'ADD_FAVORITE', id: tweet.id })}>
          <PostActionIcon name="bookmark" filled={saved} />
        </button>}
        {!details && <Link className="post-action" to={'/tweets/' + tweet.id}
          aria-label={t('Комментарии')} title={t('Комментарии')}>
          <PostActionIcon name="comments" />
        </Link>}
        {canEdit && <>
          <button type="button" className="post-action" aria-expanded={editing}
            aria-label={editTitle} title={editTitle} disabled={deleting}
            onClick={() => setEditing(previous => !previous)}>
            <PostActionIcon name="edit" />
          </button>
          <button type="button" className="post-action post-action-delete" aria-label={deleteTitle}
            title={deleteTitle} aria-busy={deleting} disabled={deleting} onClick={remove}>
            <PostActionIcon name="delete" />
          </button>
        </>}
      </div>
      {error && <p className="api-message" role="alert">{t(error)}</p>}
      {editing && <PostForm initialText={tweet.content} initialTags={tweet.hashtags || []} label={t("Текст публикации")} onSave={save} onCancel={() => setEditing(false)} />}
    </article>
  );
}
