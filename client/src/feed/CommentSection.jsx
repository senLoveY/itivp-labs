import { usePreferences } from '../preferences/context';
import { useState, useEffect, useRef } from 'react';
import { fetchCommentAPI, fetchCommentsAPI, createCommentAPI, getCurrentUser } from '../api';
import { socket } from '../socket';
import Loader from '../components/Loader';
import CommentItem from './CommentItem';

function errorText(err) {
  return err.response?.data?.error || 'сервер недоступен';
}

function typingText(users, t) {
  if (users.length === 1) return `@${users[0].username} ${t('печатает…')}`;
  return `${users.length} ${t(users.length < 5 ? 'человека' : 'человек')} ${t('печатают…')}`;
}

function upsert(list, comment) {
  if (list.some(c => c._id === comment._id)) {
    return list.map(c => (c._id === comment._id ? comment : c));
  }
  return [comment, ...list];
}

const PREVIEW = 3;
const PREVIEW_REPLIES = 2;
const PAGE = 20;

function CommentSection({ tweetId, full = false, commentsCount = 0, onShowAll, onAuthorClick, target }) {
  const { t } = usePreferences();
  const [comments, setComments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [typers, setTypers] = useState([]);
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const typing = useRef({ active: false, timer: null });
  const sentinel = useRef(null);
  const [linked, setLinked] = useState(null);
  const commentId = target?.comment;
  const replyId = target?.reply;
  const targetKey = target?.key;
  const linkedComment = linked?.key === targetKey ? linked?.comment : null;
  const targetComment = comments.find(comment => comment._id === commentId) ?? linkedComment;
  const targetFound = Boolean(targetComment);
  const replyFound = replyId && targetComment?.replies.some(reply => reply._id === replyId);

  useEffect(() => {
    if (!commentId) return;
    const controller = new AbortController();
    fetchCommentAPI(commentId, tweetId, controller.signal)
      .then(({ data }) => {
        if (!controller.signal.aborted) setLinked({ key: targetKey, comment: data });
      })
      .catch(() => {
        if (!controller.signal.aborted) setLinked({ key: targetKey, comment: null });
      });
    return () => controller.abort();
  }, [commentId, targetKey, tweetId]);

  useEffect(() => {
    if (loading || !targetFound) return;
    const entry = document.getElementById('comment-' + (replyFound ? replyId : commentId));
    if (!entry) return;
    entry.focus({ preventScroll: true });
    const behavior = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth';
    entry.scrollIntoView({ behavior, block: 'center' });
    entry.classList.add('comment-highlight');
    const timer = setTimeout(() => entry.classList.remove('comment-highlight'), 2200);
    return () => {
      clearTimeout(timer);
      entry.classList.remove('comment-highlight');
    };
  }, [commentId, loading, replyFound, replyId, targetFound, targetKey]);

  useEffect(() => {
    fetchCommentsAPI(tweetId, full ? PAGE : PREVIEW)
      .then(res => {
        setComments(res.data.comments);
        setHasMore(res.data.comments.length < res.data.total);
      })
      .catch(err => setError({ title: 'Не удалось загрузить комментарии:', detail: errorText(err) }))
      .finally(() => setLoading(false));
  }, [tweetId, full]);

  function loadMore() {
    if (loadingMore || !hasMore) return;
    setLoadingMore(true);
    fetchCommentsAPI(tweetId, PAGE, comments.length)
      .then(res => {
        setComments(prev => [...prev, ...res.data.comments.filter(c => !prev.some(p => p._id === c._id))]);
        setHasMore(res.data.comments.length === PAGE);
      })
      .catch(err => setError({ title: 'Не удалось загрузить комментарии:', detail: errorText(err) }))
      .finally(() => setLoadingMore(false));
  }

  useEffect(() => {
    if (!full || !hasMore || !sentinel.current) return;
    const observer = new IntersectionObserver(
      entries => { if (entries[0].isIntersecting) loadMore(); },
      { rootMargin: '200px' }
    );
    observer.observe(sentinel.current);
    return () => observer.disconnect();
  });

  useEffect(() => {
    const me = getCurrentUser()?.id;

    function join() {
      socket.emit('tweet:join', tweetId, (res) => {
        if (!res?.ok) console.warn('tweet:join failed', res?.error);
      });
    }

    function onUpsert(comment) {
      if (comment.tweetId !== tweetId) return;
      setComments(prev => upsert(prev, comment));
      setLinked(prev => prev?.comment?._id === comment._id ? { ...prev, comment } : prev);
    }

    function onDelete({ id, tweetId: from }) {
      if (from !== tweetId) return;
      setComments(prev => prev.filter(c => c._id !== id));
      setLinked(prev => prev?.comment?._id === id ? { ...prev, comment: null } : prev);
    }

    function onTyping({ tweetId: from, user, typing: isTyping }) {
      if (from !== tweetId || user.id === me) return;
      setTypers(prev => {
        const rest = prev.filter(activeUser => activeUser.id !== user.id);
        return isTyping ? [...rest, user] : rest;
      });
    }

    join();
    socket.on('connect', join);
    socket.on('comment:upsert', onUpsert);
    socket.on('comment:delete', onDelete);
    socket.on('comment:typing', onTyping);

    const state = typing.current;
    return () => {
      if (state.active) socket.emit('comment:typing', { tweetId, typing: false });
      clearTimeout(state.timer);
      state.active = false;

      socket.off('connect', join);
      socket.off('comment:upsert', onUpsert);
      socket.off('comment:delete', onDelete);
      socket.off('comment:typing', onTyping);
      socket.emit('tweet:leave', tweetId);
    };
  }, [tweetId]);

  function stopTyping() {
    const state = typing.current;
    clearTimeout(state.timer);
    if (state.active) {
      state.active = false;
      socket.emit('comment:typing', { tweetId, typing: false });
    }
  }

  function changeText(value) {
    setText(value);
    const state = typing.current;
    if (!state.active && value.trim()) {
      state.active = true;
      socket.emit('comment:typing', { tweetId, typing: true });
    }
    clearTimeout(state.timer);
    state.timer = setTimeout(stopTyping, 2000);
  }

  async function send(e) {
    e.preventDefault();
    if (!text.trim() || sending) return;

    stopTyping();
    setSending(true);
    setError('');
    try {
      const res = await createCommentAPI(tweetId, text.trim());
      setComments(prev => upsert(prev, res.data));
      setText('');
    } catch (err) {
      setError({ title: 'Не удалось отправить комментарий:', detail: errorText(err) });
    } finally {
      setSending(false);
    }
  }

  function replaceComment(updated) {
    setComments(prev => prev.map(c => (c._id === updated._id ? updated : c)));
    setLinked(prev => prev?.comment?._id === updated._id ? { ...prev, comment: updated } : prev);
  }

  function removeComment(id) {
    setComments(prev => prev.filter(c => c._id !== id));
    setLinked(prev => prev?.comment?._id === id ? { ...prev, comment: null } : prev);
  }

  const visible = full
    ? linkedComment && !comments.some(c => c._id === commentId) ? [linkedComment, ...comments] : comments
    : comments.slice(0, PREVIEW);
  const shown = visible.reduce((n, c) => n + 1 + Math.min(c.replies.length, PREVIEW_REPLIES), 0);

  return (
    <div className="comments">
      <form className="comment-form" onSubmit={send}>
        <input
          type="text"
          placeholder={t('Написать комментарий...')}
          value={text}
          onChange={e => changeText(e.target.value)}
          maxLength={280}
        />
        <button className="btn-main" disabled={sending || !text.trim()}>{t('Отправить')}</button>
        {typers.length > 0 && <span className="hint typing">{typingText(typers, t)}</span>}
      </form>

      {error && <p className="error comment-error">{t(error.title)} {t(error.detail)}</p>}
      {loading && <Loader />}
      {!loading && !error && comments.length === 0 && <p className="hint">{t('Комментариев пока нет')}</p>}

      {commentId && linked?.key === targetKey && (!targetFound || (replyId && !replyFound)) &&
        <p className="hint" role="status">{t('Комментарий или ответ недоступен.')}</p>}

      {visible.map(comment => (
        <CommentItem
          key={comment._id === commentId ? comment._id + targetKey : comment._id}
          expandReplies={comment._id === commentId && Boolean(replyId)}
          comment={comment}
          repliesLimit={full ? undefined : PREVIEW_REPLIES}
          onChange={replaceComment}
          onDelete={removeComment}
          onAuthorClick={onAuthorClick}
        />
      ))}

      {full && hasMore && <div ref={sentinel}>{loadingMore && <Loader />}</div>}
      {!full && !loading && commentsCount > shown && (
        <button className="show-all" onClick={onShowAll}>
          {t('Все комментарии (')}{commentsCount})
        </button>
      )}
    </div>
  );
}

export default CommentSection;
