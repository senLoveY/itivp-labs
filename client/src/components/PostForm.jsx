import { useState } from 'react';

export default function PostForm({ initialText = '', initialTags, label, onSave, onCancel }) {
  const [text, setText] = useState(initialText);
  const [tags, setTags] = useState(initialTags?.join(' ') || '');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(event) {
    event.preventDefault();
    if (!text.trim()) { setError('Введите текст.'); return; }
    setBusy(true);
    setError('');
    try {
      await onSave(text.trim(), tags.split(/\s+/).filter(Boolean));
      if (!onCancel) { setText(''); setTags(''); }
    } catch (error) { setError(error.message); }
    finally { setBusy(false); }
  }

  return (
    <form className="post-form" onSubmit={submit}>
      <label>{label}<textarea value={text} onChange={event => setText(event.target.value)} rows={3} maxLength={280} required /></label>
      {initialTags !== undefined && <label>Теги<input value={tags} onChange={event => setTags(event.target.value)} maxLength={300} placeholder="#учёба #разработка" /></label>}
      {error && <p className="api-message" role="alert">{error}</p>}
      <div className="actions">
        {onCancel && <button type="button" onClick={onCancel} disabled={busy}>Отмена</button>}
        <button className="primary" disabled={busy}>{busy ? 'Сохранение…' : onCancel ? 'Сохранить' : 'Отправить'}</button>
      </div>
    </form>
  );
}
