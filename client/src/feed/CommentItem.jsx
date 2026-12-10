import MentionText from '../components/MentionText';
import ReportButton from '../reports/ReportButton';
import displayUsername from '../profile/displayUsername';
import { usePreferences } from '../preferences/context';
import { useId, useState } from 'react';
import {
  updateCommentAPI,
  deleteCommentAPI,
  likeCommentAPI,
  addReplyAPI,
  updateReplyAPI,
  likeReplyAPI,
  deleteReplyAPI,
  getCurrentUser
} from '../api';
import UserAvatar from '../components/UserAvatar';
import PostTime from './PostTime';
import { HeartIcon } from '../components/Icons';

function repliesWord(n) {
  if (n % 10 === 1 && n % 100 !== 11) return 'ответ';
  if ([2, 3, 4].includes(n % 10) && ![12, 13, 14].includes(n % 100)) return 'ответа';
  return 'ответов';
}

const INITIAL_REPLIES = 2;

function CommentHeader({ author, createdAt, edited, onAuthorClick }) {
  const { t } = usePreferences();
  return (
    <>
      <button type="button" className="thread-avatar" onClick={() => onAuthorClick(author)} aria-label={`${t('Профиль:')} ${displayUsername(author, t)}`}>
        <UserAvatar username={author} as="span" />
      </button>
      <div className="comment-top">
        <button type="button" className="thread-author" onClick={() => onAuthorClick(author)}>{displayUsername(author, t)}</button>
        <PostTime value={createdAt} />
        {edited && <span className="hint">{t('· изменено')}</span>}
      </div>
    </>
  );
}

function CommentItem({ comment, repliesLimit, onChange, onDelete, onAuthorClick }) {
  const { t, language } = usePreferences();
  const user = getCurrentUser();
  const [expanded, setExpanded] = useState(false);
  const threadId = useId();
  const [editing, setEditing] = useState(false);
  const [editText, setEditText] = useState('');
  const [replying, setReplying] = useState(false);
  const [replyTo, setReplyTo] = useState('');
  const [replyText, setReplyText] = useState('');
  const [editingReplyId, setEditingReplyId] = useState(null);
  const [editReplyText, setEditReplyText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const canChange = comment.authorId === user?.id || user?.role === 'admin';
  const limit = repliesLimit ?? INITIAL_REPLIES;
  const replies = expanded ? comment.replies : comment.replies.slice(0, limit);
  const canToggle = comment.replies.length > limit;
  const hiddenReplies = comment.replies.length - replies.length;
  const liked = comment.likedBy?.includes(user?.id);

  async function run(request, onSuccess, failText) {
    setBusy(true);
    setError('');
    try {
      const res = await request();
      onSuccess(res.data);
    } catch (err) {
      setError(failText + ': ' + (err.response?.data?.error || t('сервер недоступен')));
    } finally {
      setBusy(false);
    }
  }

  function startEdit() {
    setEditText(comment.text);
    setEditing(true);
  }

  function saveEdit() {
    if (!editText.trim()) return;
    run(
      () => updateCommentAPI(comment._id, editText.trim()),
      data => {
        onChange(data);
        setEditing(false);
      },
      t('Не удалось изменить комментарий')
    );
  }

  function remove() {
    run(
      () => deleteCommentAPI(comment._id),
      () => onDelete(comment._id),
      t('Не удалось удалить комментарий')
    );
  }

  function like() {
    run(() => likeCommentAPI(comment._id), onChange, t('Не удалось поставить лайк'));
  }

  function toggleReply(target = '') {
    if (replying && replyTo === target) {
      setReplying(false);
      return;
    }
    setReplyTo(target);
    setReplying(true);
  }

  function sendReply(e) {
    e.preventDefault();
    if (!replyText.trim() || busy) return;
    run(
      () => addReplyAPI(comment._id, replyText.trim(), replyTo || undefined),
      data => {
        onChange(data);
        setReplyText('');
        setReplying(false);
        setExpanded(true);
      },
      t('Не удалось отправить ответ')
    );
  }

  function startEditReply(reply) {
    setEditReplyText(reply.text);
    setEditingReplyId(reply._id);
  }

  function saveEditReply() {
    if (!editReplyText.trim()) return;
    run(
      () => updateReplyAPI(comment._id, editingReplyId, editReplyText.trim()),
      data => {
        onChange(data);
        setEditingReplyId(null);
      },
      t('Не удалось изменить ответ')
    );
  }

  function likeReply(replyId) {
    run(() => likeReplyAPI(comment._id, replyId), onChange, t('Не удалось поставить лайк'));
  }

  function removeReply(replyId) {
    run(
      () => deleteReplyAPI(comment._id, replyId),
      data => onChange(data),
      t('Не удалось удалить ответ')
    );
  }

  return (
    <div className="comment">
      <div className={replies.length ? 'thread-entry thread-root has-replies' : 'thread-entry thread-root'}>
        <CommentHeader author={comment.author} createdAt={comment.createdAt}
          edited={comment.editHistory.length > 0} onAuthorClick={onAuthorClick} />

        {editing ? (
          <div>
            <textarea
              value={editText}
              onChange={e => setEditText(e.target.value)}
              rows={2}
              maxLength={280}
              autoFocus
            />
            <button className="btn-main" onClick={saveEdit} disabled={busy}>{t('Сохранить')}</button>
            <button onClick={() => setEditing(false)}>{t('Отмена')}</button>
          </div>
        ) : (
          <p className="comment-text"><MentionText text={comment.text} /></p>
        )}

        {!editing && (
          <div className="comment-buttons">
            <button className={liked ? 'like-btn liked' : 'like-btn'} onClick={like} disabled={busy}>
              <HeartIcon />
              {comment.likes}
            </button>
            <button onClick={() => toggleReply()} disabled={busy}>{t('Ответить')}</button>
            {user && comment.authorId !== user.id && <ReportButton targetType="comment" targetId={comment._id} disabled={busy} />}
            {canChange && (
              <>
                <button onClick={startEdit} disabled={busy}>{t('Изменить')}</button>
                <button onClick={remove} disabled={busy}>{t('Удалить')}</button>
              </>
            )}
          </div>
        )}

        {error && <p className="error comment-error">{error}</p>}

      </div>

      {replies.length > 0 && (
        <div className="replies" id={threadId}>
          {replies.map(reply => {
            const liked = reply.likedBy?.includes(user?.id);
            const canEditReply = reply.authorId === user?.id || user?.role === 'admin';
            const canDelete = reply.authorId === user?.id || canChange;

            if (reply._id === editingReplyId) {
              return (
                <div key={reply._id} className="reply thread-entry">
                  <CommentHeader author={reply.author} createdAt={reply.createdAt}
                    edited={Boolean(reply.editedAt)} onAuthorClick={onAuthorClick} />
                  <textarea
                    value={editReplyText}
                    onChange={e => setEditReplyText(e.target.value)}
                    rows={2}
                    maxLength={280}
                    autoFocus
                  />
                  <button className="btn-main" onClick={saveEditReply} disabled={busy}>{t('Сохранить')}</button>
                  <button onClick={() => setEditingReplyId(null)}>{t('Отмена')}</button>
                </div>
              );
            }

            return (
              <div key={reply._id} className="reply thread-entry">
                <CommentHeader author={reply.author} createdAt={reply.createdAt}
                  edited={Boolean(reply.editedAt)} onAuthorClick={onAuthorClick} />
                <p className="comment-text">
                  {reply.replyTo && (
                    <span className="mention author-link" onClick={() => onAuthorClick(reply.replyTo)}>
                      {displayUsername(reply.replyTo, t)}
                    </span>
                  )}
                  <MentionText text={reply.text} />
                </p>
                <div className="comment-buttons">
                  <button
                    className={liked ? 'like-btn liked' : 'like-btn'}
                    onClick={() => likeReply(reply._id)}
                    disabled={busy}
                  >
                    <HeartIcon />
                    {reply.likes}
                  </button>
                  <button onClick={() => toggleReply(reply.author)} disabled={busy}>{t('Ответить')}</button>
                  {user && reply.authorId !== user.id && (
                    <ReportButton targetType="reply" targetId={reply._id} commentId={comment._id} disabled={busy} />
                  )}
                  {canEditReply && (
                    <button onClick={() => startEditReply(reply)} disabled={busy}>{t('Изменить')}</button>
                  )}
                  {canDelete && (
                    <button onClick={() => removeReply(reply._id)} disabled={busy}>{t('Удалить')}</button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {canToggle && (
        <button type="button" className="thread-toggle"
          aria-expanded={expanded} aria-controls={threadId}
          onClick={() => setExpanded(value => !value)}>
          {expanded ? t('Свернуть ответы') : `${t('Показать ещё')} ${hiddenReplies} ${language === 'en' ? (hiddenReplies === 1 ? 'reply' : 'replies') : repliesWord(hiddenReplies)}`}
        </button>
      )}

      {replying && (
        <form key={replyTo} className="comment-form reply-form" onSubmit={sendReply}>
          <input
            type="text"
            placeholder={`${t('Ответ для')} ${displayUsername(replyTo || comment.author, t)}`}
            value={replyText}
            onChange={e => setReplyText(e.target.value)}
            maxLength={280}
            autoFocus
          />
          <button className="btn-main" disabled={busy || !replyText.trim()}>{t('Ответить')}</button>
        </form>
      )}
    </div>
  );
}

export default CommentItem;
