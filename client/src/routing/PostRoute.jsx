import { useEffect, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { fetchTweetAPI } from '../api';
import Loader from '../components/Loader';
import PostPage from '../post/PostPage';
import RouteStatus from './RouteStatus';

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
    <RouteStatus
      message={result.missing ? 'Пост не найден.' : 'Не удалось загрузить пост.'}
      onRetry={result.missing ? undefined : () => { setResult(null); setAttempt(value => value + 1); }}
    />
  );

  const params = new URLSearchParams(location.search);
  const objectId = /^[a-f\d]{24}$/i;
  const comment = params.get('comment');
  const reply = params.get('reply');
  const target = objectId.test(comment) ? {
    comment: comment.toLowerCase(), reply: objectId.test(reply) ? reply.toLowerCase() : null, key: location.key
  } : undefined;
  const canGoBack = location.state?.fromFeed || location.state?.fromStats;

  return (
    <PostPage
      tweet={result.tweet}
      commentTarget={target}
      onBack={() => canGoBack ? navigate(-1) : navigate('/tweets', { replace: true })}
      onTagClick={onTagClick}
      onAuthorClick={onAuthorClick}
    />
  );
}

export default function PostRoute(props) {
  const { id } = useParams();
  if (!/^[1-9]\d{0,9}$/.test(id) || Number(id) > 2147483647) {
    return <RouteStatus message="Пост не найден." />;
  }
  return <PostDetails key={id} id={id} {...props} />;
}
