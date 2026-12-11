import { usePreferences } from '../preferences/context';
import { useEffect, useState } from 'react';
import { updateTweetAPI, deleteTweetAPI, fetchCommentCountsAPI, getCurrentUser } from '../api';
import { clearCache } from '../cache';
import { socket } from '../socket';
import TweetItem from '../feed/TweetItem';
import usePostLikes from '../hooks/usePostLikes';

function errorText(err) {
  return err.response?.data?.error || 'сервер недоступен';
}

function PostPage({ tweet: initial, onBack, onTagClick, onAuthorClick, commentTarget }) {
  const { t } = usePreferences();
  const user = getCurrentUser();
  const [tweet, setTweet] = useState(initial);
  const [commentsCount, setCommentsCount] = useState(0);
  const [notice, setNotice] = useState('');
  const { toggle: toggleLike, isPending: isLikePending } = usePostLikes(
    (id, reaction) => setTweet(prev => prev.id === id ? { ...prev, ...reaction } : prev),
    err => setNotice(t('Не удалось поставить лайк:') + ' ' + t(errorText(err)))
  );

  useEffect(() => {
    fetchCommentCountsAPI([tweet.id])
      .then(res => setCommentsCount(res.data[tweet.id] || 0))
      .catch(() => {});
  }, [tweet.id]);

  useEffect(() => {
    function onUpdate(updated) {
      if (updated.id === tweet.id) setTweet(prev => ({ ...updated, liked: prev.liked }));
    }

    function onDelete({ id }) {
      if (id === tweet.id) onBack();
    }

    function onLike({ id, likesCount }) {
      if (id === tweet.id && !isLikePending(id)) setTweet(prev => ({ ...prev, likesCount }));
    }

    function onCount({ tweetId, count }) {
      if (tweetId === tweet.id) setCommentsCount(count);
    }

    socket.on('tweet:update', onUpdate);
    socket.on('tweet:delete', onDelete);
    socket.on('tweet:like', onLike);
    socket.on('comment:count', onCount);
    return () => {
      socket.off('tweet:update', onUpdate);
      socket.off('tweet:delete', onDelete);
      socket.off('tweet:like', onLike);
      socket.off('comment:count', onCount);
    };
  }, [tweet.id, onBack, isLikePending]);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(''), 3000);
    return () => clearTimeout(timer);
  }, [notice]);

  async function save(id, content, hashtags, images) {
    const old = tweet;
    setTweet(prev => ({ ...prev, content, hashtags, image: images ?? prev.image }));

    try {
      const res = await updateTweetAPI(id, { content, hashtags, imageKeys: images?.map(image => image.key) });
      clearCache();
      setTweet(prev => ({ ...res.data, liked: prev.liked }));
    } catch (err) {
      setTweet(old);
      throw new Error(t('Не удалось сохранить публикацию:') + ' ' + t(errorText(err)), { cause: err });
    }
  }

  async function remove(id) {
    try {
      await deleteTweetAPI(id);
      clearCache();
      onBack();
    } catch (err) {
      setNotice(t('Не удалось удалить твит:') + ' ' + t(errorText(err)));
    }
  }

  return (
    <div className="feed">
      <div className="post-head">
        <button onClick={onBack}>{t('← Назад')}</button>
        <b>{t('Пост')}</b>
      </div>

      {notice && <p className="error message">{notice}</p>}

      <TweetItem
        tweet={tweet}
        full
        commentTarget={commentTarget}
        canReport={Boolean(user?.id) && tweet.authorId !== user?.id}
        canChange={tweet.authorId === user?.id || user?.role === 'admin'}
        commentsCount={commentsCount}
        onLike={() => toggleLike(tweet)}
        onDelete={remove}
        onSave={save}
        onTagClick={onTagClick}
        onAuthorClick={onAuthorClick}
      />
    </div>
  );
}

export default PostPage;
