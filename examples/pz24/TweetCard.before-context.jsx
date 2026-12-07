import { useState } from 'react';
import { Link } from 'react-router-dom';
import { request } from '../api';
import PostForm from './PostForm';

export default function TweetCard({ tweet, user, onChange, onDelete, details = false }) {
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState('');
  const [deleting, setDeleting] = useState(false);
  const canEdit = user && (user.role === 'admin' || user.email === tweet.author);

  async function save(content, hashtags) {
    const updated = await request('/api/tweets/' + tweet.id, 'PATCH', { content, hashtags });
    onChange(updated);
    setEditing(false);
  }

  async function remove() {
    if (!confirm('Удалить пост и его комментарии?')) return;
    setDeleting(true);
    setError('');
    try {
      await request('/api/tweets/' + tweet.id, 'DELETE');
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
        {!details && <Link to={'/tweets/' + tweet.id}>Комментарии</Link>}
        {canEdit && <><button disabled={deleting} onClick={() => setEditing(!editing)}>Изменить</button><button disabled={deleting} onClick={remove}>{deleting ? 'Удаление…' : 'Удалить'}</button></>}
      </div>
      {error && <p className="api-message" role="alert">{error}</p>}
      {editing && <PostForm initialText={tweet.content} initialTags={tweet.hashtags || []} label="Текст публикации" onSave={save} onCancel={() => setEditing(false)} />}
    </article>
  );
}
