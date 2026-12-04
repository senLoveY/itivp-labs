import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { request } from '../api';
import PostForm from '../components/PostForm';
import TweetCard from '../components/TweetCard';

export default function FeedPage({ user }) {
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
      <div className="page-title"><h1>Лента</h1><span className="api-hint">Публикации и обсуждения</span></div>
      {user ? <section className="panel"><PostForm key={user.id} initialTags={[]} label="Что нового?" onSave={create} /></section> : <p className="api-hint"><Link to="/login">Войдите</Link>, чтобы написать пост.</p>}
      {loading ? <p role="status">Загрузка публикаций…</p> : error ? (
        <section className="panel"><p className="api-message" role="alert">{error}</p><button onClick={() => setAttempt(attempt + 1)}>Повторить</button></section>
      ) : tweets.length ? tweets.map(tweet => (
        <TweetCard key={tweet.id} tweet={tweet} user={user}
          onChange={updated => setTweets(previous => previous.map(item => item.id === updated.id ? updated : item))}
          onDelete={id => setTweets(previous => previous.filter(item => item.id !== id))} />
      )) : <p className="api-hint">Публикаций пока нет.</p>}
    </>
  );
}
