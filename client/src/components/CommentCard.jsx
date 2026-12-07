import { usePreferences } from '../context/PreferencesContext';
import { useAuth } from '../context/AuthContext';
import { useState } from 'react';
import { request } from '../api';
import PostForm from './PostForm';

export default function CommentCard({ comment, onChange, onDelete }) {
  const { t } = usePreferences();
  const { user } = useAuth();
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState('');
  const [deleting, setDeleting] = useState(false);
  const canEdit = user && (user.role === 'admin' || user.id === comment.authorId);

  async function save(text) {
    const updated = await request('/api/comments/' + comment.id, 'PATCH', { text });
    onChange(updated);
    setEditing(false);
  }

  async function remove() {
    if (!confirm(t('Удалить комментарий?'))) return;
    setDeleting(true);
    setError('');
    try {
      await request('/api/comments/' + comment.id, 'DELETE');
      onDelete(comment.id);
    } catch (error) { setError(error.message); }
    finally { setDeleting(false); }
  }

  return (
    <article className="comment-card">
      <strong>{t("Пользователь №")}{comment.authorId}</strong>
      <p>{comment.text}</p>
      <small className="api-hint">{new Date(comment.createdAt).toLocaleString(t('ru-RU'))}</small>
      {canEdit && <div className="actions"><button disabled={deleting} onClick={() => setEditing(!editing)}>{t("Изменить")}</button><button disabled={deleting} onClick={remove}>{deleting ? t('Удаление…') : t('Удалить')}</button></div>}
      {error && <p className="api-message" role="alert">{t(error)}</p>}
      {editing && <PostForm initialText={comment.text} label={t("Текст комментария")} onSave={save} onCancel={() => setEditing(false)} />}
    </article>
  );
}
