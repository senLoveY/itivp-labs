import { usePreferences } from '../context/PreferencesContext';
import { useAuth } from '../context/AuthContext';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { request } from '../api';
import PostForm from '../components/PostForm';
import TweetCard from '../components/TweetCard';

export default function FeedPage() {
  const { t } = usePreferences();
  const { user } = useAuth();
  const [tweets, setTweets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    request('/api/tweets')
      .then(data => { if (active) setTweets(data); })
      .catch(error => { if (active) setError(error.message); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [attempt]);

  async function create(content, hashtags) {
    const tweet = await request('/api/tweets', 'POST', { content, hashtags, authorId: user.id });
    setTweets(previous => [tweet, ...previous]);
  }

  return (
    <>
      <div className="page-title"><h1>{t("Лента")}</h1><span className="api-hint">{t("Публикации и обсуждения")}</span></div>
      {user ? <section className="panel"><PostForm key={user.id} initialTags={[]} label={t("Что нового?")} onSave={create} /></section> : <p className="api-hint"><Link to="/login">{t("Войдите")}</Link>{t(", чтобы написать пост.")}</p>}
      {loading ? <p role="status">{t("Загрузка публикаций…")}</p> : error ? (
        <section className="panel"><p className="api-message" role="alert">{t(error)}</p><button onClick={() => setAttempt(attempt + 1)}>{t("Повторить")}</button></section>
      ) : tweets.length ? tweets.map(tweet => (
        <TweetCard key={tweet.id} tweet={tweet}
          onChange={updated => setTweets(previous => previous.map(item => item.id === updated.id ? updated : item))}
          onDelete={id => setTweets(previous => previous.filter(item => item.id !== id))} />
      )) : <p className="api-hint">{t("Публикаций пока нет.")}</p>}
    </>
  );
}
