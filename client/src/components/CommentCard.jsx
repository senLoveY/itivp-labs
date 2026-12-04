import { useState } from 'react';
import { request } from '../api';
import PostForm from './PostForm';

export default function CommentCard({ comment, user, onChange, onDelete }) {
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
    if (!confirm('Удалить комментарий?')) return;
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
      <strong>Пользователь №{comment.authorId}</strong>
      <p>{comment.text}</p>
      <small className="api-hint">{new Date(comment.createdAt).toLocaleString('ru-RU')}</small>
      {canEdit && <div className="actions"><button disabled={deleting} onClick={() => setEditing(!editing)}>Изменить</button><button disabled={deleting} onClick={remove}>{deleting ? 'Удаление…' : 'Удалить'}</button></div>}
      {error && <p className="api-message" role="alert">{error}</p>}
      {editing && <PostForm initialText={comment.text} label="Текст комментария" onSave={save} onCancel={() => setEditing(false)} />}
    </article>
  );
}
