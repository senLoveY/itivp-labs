import { usePreferences } from '../context/PreferencesContext';
import { useAuth } from '../context/AuthContext';
import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { request } from '../api';
import TweetCard from '../components/TweetCard';
import CommentCard from '../components/CommentCard';
import PostForm from '../components/PostForm';
import NotFoundPage from './NotFoundPage';

export default function TweetPage() {
  const { t } = usePreferences();
  const { user } = useAuth();
  // Динамическая часть адреса /tweets/:id.
  const { id } = useParams();
  const navigate = useNavigate();
  const [tweet, setTweet] = useState(null);
  const [comments, setComments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notFound, setNotFound] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    setNotFound(false);
    if (!/^[1-9]\d*$/.test(id) || Number(id) > 2147483647) {
      setNotFound(true);
      setLoading(false);
      return;
    }
    Promise.all([request('/api/tweets/' + id), request('/api/comments?tweetId=' + id)])
      .then(([post, replies]) => { if (active) { setTweet(post); setComments(replies); } })
      .catch(error => {
        if (!active) return;
        if (error.status === 404) setNotFound(true);
        else setError(error.message);
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [id, attempt]);

  async function createComment(text) {
    const comment = await request('/api/comments', 'POST', { text, authorId: user.id, tweetId: Number(id) });
    setComments(previous => [...previous, comment]);
  }

  if (loading) return <p role="status">{t("Загрузка публикации…")}</p>;
  if (notFound) return <NotFoundPage missingTweet />;
  if (error) return <section className="panel"><p className="api-message" role="alert">{t(error)}</p><button onClick={() => setAttempt(attempt + 1)}>{t("Повторить")}</button></section>;
  return (
    <>
      <Link className="back-link" to="/tweets">{t("← В ленту")}</Link>
      <div className="page-title"><h1>{t("Публикация №")}{id}</h1></div>
      <TweetCard key={id} tweet={tweet} details onChange={setTweet} onDelete={() => navigate('/tweets', { replace: true })} />
      <section className="panel">
        <h2>{t("Комментарии · ")}{comments.length}</h2>
        {user ? <PostForm key={id + ':' + user.id} label={t("Ваш комментарий")} onSave={createComment} /> : <p className="api-hint"><Link to="/login">{t("Войдите")}</Link>{t(", чтобы оставить комментарий.")}</p>}
        {comments.map(comment => <CommentCard key={comment.id} comment={comment}
          onChange={updated => setComments(previous => previous.map(item => item.id === updated.id ? updated : item))}
          onDelete={id => setComments(previous => previous.filter(item => item.id !== id))} />)}
        {!comments.length && <p className="api-hint">{t("Комментариев пока нет.")}</p>}
      </section>
    </>
  );
}
