import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { fetchTweetAPI } from '../api';
import Loader from '../components/Loader';
import PostPage from '../post/PostPage';

function PostDetails({ id, onTagClick, onAuthorClick }) {
  const navigate = useNavigate();
  const location = useLocation();
  const [result, setResult] = useState(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    fetchTweetAPI(id, controller.signal)
      .then(({ data }) => { if (!controller.signal.aborted) setResult({ tweet: data }); })
      .catch(error => {
        if (!controller.signal.aborted) setResult({ missing: error.response?.status === 404 });
      });
    return () => controller.abort();
  }, [id, attempt]);

  if (!result) return <Loader />;
  if (!result.tweet) return (
    <div className="feed message">
      <p role="alert">{result.missing ? 'Пост не найден.' : 'Не удалось загрузить пост.'}</p>
      {!result.missing && <button onClick={() => { setResult(null); setAttempt(value => value + 1); }}>Повторить</button>}
      <Link to="/tweets">К ленте</Link>
    </div>
  );

  return (
    <PostPage
      tweet={result.tweet}
      onBack={() => location.state?.fromFeed ? navigate(-1) : navigate('/tweets', { replace: true })}
      onTagClick={onTagClick}
      onAuthorClick={onAuthorClick}
    />
  );
}

export default function PostRoute(props) {
  const { id } = useParams();
  if (!/^[1-9]\d{0,9}$/.test(id) || Number(id) > 2147483647) {
    return <p className="feed message">Пост не найден. <Link to="/tweets">К ленте</Link></p>;
  }
  return <PostDetails key={id} id={id} {...props} />;
}
