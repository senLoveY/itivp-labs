import { usePreferences } from '../preferences/context';
import { useState, useEffect, useRef, useCallback } from 'react';
import { fetchTweetsAPI, createTweetAPI, updateTweetAPI, deleteTweetAPI, likeTweetAPI, fetchCommentCountsAPI, getCurrentUser, pinTweetAPI } from '../api';
import { getCache, setCache, clearCache } from '../cache';
import Loader from '../components/Loader';
import TweetForm from './TweetForm';
import TweetItem from './TweetItem';
import { socket } from '../socket';

const PAGE_SIZE = 10;

function makeTempId() {
  return Date.now();
}

function TweetList({
  author = '',
  username = '',
  enabled = true,
  following = false,
  mutedIds,
  embedded = false,
  title = '',
  header = null,
  showForm = true,
  showSort = false,
  search = '',
  onSearchChange,
  onAuthorClick,
  onOpenPost
}) {
  const { t } = usePreferences();
  const user = getCurrentUser();
  const userId = user?.id;
  const [tweets, setTweets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [hasMore, setHasMore] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);

  const [sending, setSending] = useState(false);
  const [notice, setNotice] = useState('');
  const [sort, setSort] = useState('new');
  const [pinning, setPinning] = useState(false);
  const [revision, setRevision] = useState(0);

  const [fresh, setFresh] = useState([]);

  const [commentCounts, setCommentCounts] = useState({});
  const requestedCounts = useRef(new Set());
  const liking = useRef(new Set());

  const loadTweets = useCallback((searchText, signal) => {
    const hiddenKey = mutedIds ? [...mutedIds].sort((a, b) => a - b).join(',') : '';
    const cacheKey = `${userId}|${following}|${author}|${sort}|${searchText}|${hiddenKey}`;
    const cached = mutedIds === null ? null : getCache(cacheKey);
    if (cached) {
      setTweets(cached);
      setHasMore(cached.length === PAGE_SIZE);
      setLoading(false);
      return;
    }

    fetchTweetsAPI({ search: searchText, author, sort, following: following || undefined, limit: PAGE_SIZE, offset: 0 }, signal)
      .then(res => {
        if (mutedIds !== null) setCache(cacheKey, res.data);
        setTweets(res.data);
        setHasMore(res.data.length === PAGE_SIZE);
        setLoading(false);
      })
      .catch(err => {
        if (err.name === 'CanceledError') return;
        setError(err.response?.data?.error || 'Не удалось загрузить твиты. Сервер недоступен.');
        setLoading(false);
      });
  }, [author, sort, following, userId, mutedIds]);

  function loadMore() {
    if (loading || loadingMore || pinning || !hasMore) return;
    setLoadingMore(true);

    fetchTweetsAPI({ search, author, sort, following: following || undefined, limit: PAGE_SIZE, offset: tweets.length })
      .then(res => {
        setTweets(prev => [...prev, ...res.data.filter(t => !prev.some(p => p.id === t.id))]);
        setHasMore(res.data.length === PAGE_SIZE);
        setLoadingMore(false);
      })
      .catch(err => {
        setNotice(t('Не удалось загрузить твиты:') + ' ' + errorText(err));
        setLoadingMore(false);
      });
  }

  useEffect(() => {
    function handleScroll() {
      if (window.innerHeight + window.scrollY >= document.body.offsetHeight - 100) {
        loadMore();
      }
    }

    window.addEventListener('scroll', handleScroll);
    return () => window.removeEventListener('scroll', handleScroll);
  });

  function retry() {
    setLoading(true);
    setError('');
    loadTweets(search);
  }

  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();

    const timer = setTimeout(() => {
      setLoading(true);
      setError('');
      loadTweets(search, controller.signal);
    }, search ? 500 : 0);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [search, loadTweets, enabled, revision]);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(''), 3000);
    return () => clearTimeout(timer);
  }, [notice]);

  useEffect(() => {
    document.title = `${t('Твиты (')}${tweets.length})`;
  }, [tweets.length, t]);

  // счётчики комментариев запрашиваются одним запросом для новых твитов в ленте
  useEffect(() => {
    const ids = tweets
      .filter(t => !t.pending && !requestedCounts.current.has(t.id))
      .map(t => t.id);
    if (ids.length === 0) return;

    ids.forEach(id => requestedCounts.current.add(id));
    fetchCommentCountsAPI(ids)
      .then(res => setCommentCounts(prev => ({ ...prev, ...res.data })))
      .catch(() => ids.forEach(id => requestedCounts.current.delete(id)));
  }, [tweets]);

  useEffect(() => {
    function onNew(tweet) {
      clearCache();
      if (tweet.authorId === userId || following || author || search || mutedIds === null || mutedIds?.has(tweet.authorId)) return;
      setFresh(prev => [{ ...tweet, liked: false }, ...prev]);
    }

    function onUpdate(tweet) {
      clearCache();
      setTweets(prev => prev.map(t => (t.id === tweet.id ? { ...tweet, liked: t.liked, pinned: t.pinned } : t)));
    }

    function onDelete({ id }) {
      clearCache();
      setTweets(prev => prev.filter(t => t.id !== id));
      setFresh(prev => prev.filter(t => t.id !== id));
    }

    function onLike({ id, likesCount }) {
      clearCache();
      setTweets(prev => prev.map(t => (t.id === id ? { ...t, likesCount } : t)));
    }

    function onCommentsCount({ tweetId, count }) {
      setCommentCounts(prev => ({ ...prev, [tweetId]: count }));
    }

    socket.on('tweet:new', onNew);
    socket.on('tweet:update', onUpdate);
    socket.on('tweet:delete', onDelete);
    socket.on('tweet:like', onLike);
    socket.on('comment:count', onCommentsCount);

    return () => {
      socket.off('tweet:new', onNew);
      socket.off('tweet:update', onUpdate);
      socket.off('tweet:delete', onDelete);
      socket.off('tweet:like', onLike);
      socket.off('comment:count', onCommentsCount);
    };
  }, [author, search, following, userId, mutedIds]);

  function showFresh() {
    setTweets(prev => [...fresh.filter(f => !prev.some(p => p.id === f.id)), ...prev]);
    setFresh([]);
    window.scrollTo(0, 0);
  }

  async function addTweet(content, hashtags, imageFiles) {
    const data = { content, hashtags };
    const tempId = makeTempId();
    const tempTweet = {
      ...data,
      id: tempId,
      author: username,
      authorId: user?.id,
      likesCount: 0,
      createdAt: new Date().toISOString(),
      liked: false,
      pending: true
    };

    setTweets(prev => [tempTweet, ...prev]);
    setSending(true);

    try {
      let payload = data;
      if (imageFiles.length) {
        payload = new FormData();
        payload.append('content', content);
        payload.append('hashtags', JSON.stringify(hashtags));
        imageFiles.forEach(file => payload.append('image', file));
      }
      const res = await createTweetAPI(payload);
      clearCache();
      setTweets(prev => prev.map(t => (t.id === tempId ? { ...res.data, liked: false } : t)));
      return true;
    } catch (err) {
      setTweets(prev => prev.filter(t => t.id !== tempId));
      setNotice(t('Не удалось добавить твит:') + ' ' + errorText(err));
      return false;
    } finally {
      setSending(false);
    }
  }

  function errorText(err) {
    return err.response?.data?.error || t('сервер недоступен');
  }

  async function deleteTweet(id) {
    const index = tweets.findIndex(t => t.id === id);
    const removed = tweets[index];

    setTweets(prev => prev.filter(t => t.id !== id));

    try {
      await deleteTweetAPI(id);
      clearCache();
    } catch (err) {
      setTweets(prev => [...prev.slice(0, index), removed, ...prev.slice(index)]);
      setNotice(t('Не удалось удалить твит:') + ' ' + errorText(err));
    }
  }

  async function likeTweet(id) {
    if (liking.current.has(id)) return;
    liking.current.add(id);

    const old = tweets.find(t => t.id === id);
    const liked = !old.liked;

    setTweets(prev => prev.map(t => (t.id === id ? { ...t, liked, likesCount: t.likesCount + (liked ? 1 : -1) } : t)));

    try {
      const res = await likeTweetAPI(id);
      clearCache();
      setTweets(prev => prev.map(t => (t.id === id ? { ...t, liked: res.data.liked, likesCount: res.data.likesCount } : t)));
    } catch (err) {
      setTweets(prev => prev.map(t => (t.id === id ? { ...t, liked: old.liked, likesCount: old.likesCount } : t)));
      setNotice(t('Не удалось поставить лайк:') + ' ' + errorText(err));
    } finally {
      liking.current.delete(id);
    }
  }

  function canChange(tweet) {
    return tweet.authorId === user?.id || user?.role === 'admin';
  }

  async function togglePin(tweet) {
    setPinning(true);
    setNotice('');
    try {
      await pinTweetAPI(tweet.pinned ? null : tweet.id);
      clearCache();
      setRevision(value => value + 1);
    } catch (error) {
      setNotice(t(error.response?.data?.error || 'Не удалось изменить закрепление.'));
    } finally {
      setPinning(false);
    }
  }

  async function saveEdit(id, newContent, hashtags, images) {
    const old = tweets.find(t => t.id === id);

    setTweets(prev => prev.map(t => (t.id === id ? { ...t, content: newContent, hashtags, image: images ?? t.image } : t)));

    try {
      const res = await updateTweetAPI(id, { content: newContent, hashtags, imageKeys: images?.map(image => image.key) });
      clearCache();
      setTweets(prev => prev.map(t => (t.id === id ? { ...res.data, liked: t.liked, pinned: t.pinned } : t)));
    } catch (err) {
      setTweets(prev => prev.map(t => (t.id === id ? old : t)));
      throw new Error(t('Не удалось сохранить публикацию:') + ' ' + errorText(err), { cause: err });
    }
  }

  return (
    <div className={embedded ? undefined : 'feed'}>
      {header}

      {(title || showSort) && (
        <div className="list-toolbar">
          {title && <h2 className="toolbar-title">{title}</h2>}
          {showSort && (
            <select value={sort} onChange={e => setSort(e.target.value)}>
              <option value="new">{t('Сначала новые')}</option>
              <option value="old">{t('Сначала старые')}</option>
              <option value="likes">{t('По лайкам')}</option>
            </select>
          )}
        </div>
      )}

      {showForm && <TweetForm username={username} sending={sending} onAdd={addTweet} />}

      {fresh.length > 0 && (
        <button className="fresh-btn" onClick={showFresh}>
          {t('Новые посты (')}{fresh.length})
        </button>
      )}

      {search && (
        <p className="hint search-info">
          {t('Результаты по запросу «')}{search}»
        </p>
      )}

      {notice && <p className="error message">{notice}</p>}

      {loading && <Loader />}

      {error && (
        <div className="message">
          <p className="error">{t(error)}</p>
          <button className="btn-main" onClick={retry}>{t('Повторить')}</button>
        </div>
      )}

      {!loading && !error && tweets.length === 0 && <p className="hint message">{t(following && !search ? 'Здесь появятся посты пользователей, на которых вы подписаны.' : 'Ничего не найдено')}</p>}

      {tweets.map(tweet => (
        <TweetItem
          key={tweet.id}
          tweet={tweet}
          canReport={Boolean(userId) && tweet.authorId !== userId}
          canChange={canChange(tweet)}
          commentsCount={commentCounts[tweet.id]}
          onLike={likeTweet}
          onTogglePin={author && tweet.authorId === userId ? () => togglePin(tweet) : undefined}
          pinning={pinning || loading || loadingMore}
          onDelete={deleteTweet}
          onSave={saveEdit}
          onTagClick={onSearchChange}
          onAuthorClick={onAuthorClick}
          onOpenPost={onOpenPost}
        />
      ))}

      {loadingMore && <Loader />}
      {!loading && !error && !hasMore && tweets.length > 0 && <p className="hint message">{t('Больше твитов нет')}</p>}
    </div>
  );
}

export default TweetList;
