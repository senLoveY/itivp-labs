import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { request } from '../api';
import { usePreferences } from '../context/PreferencesContext';
import { useFavorites, useFavoritesDispatch } from '../context/FavoritesContext';
import TweetCard from '../components/TweetCard';
import PostActionIcon from '../components/PostActionIcon';

export default function FavoritesPage() {
  const { favorites, storageError } = useFavorites();
  const dispatch = useFavoritesDispatch();
  const { t } = usePreferences();
  const [tweets, setTweets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const hasFavorites = favorites.length > 0;

  useEffect(() => {
    if (!hasFavorites) return;
    let active = true;
    setLoading(true);
    setError('');
    request('/api/tweets')
      .then(data => { if (active) setTweets(data); })
      .catch(error => { if (active) setError(error.message); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [attempt, hasFavorites]);

  function clear() {
    if (confirm(t('Очистить избранное? Посты останутся в ленте.'))) dispatch({ type: 'CLEAR_FAVORITES' });
  }

  return (
    <>
      <div className="page-title"><h1>{t('Избранное')} · {favorites.length}</h1>{favorites.length > 0 && <button onClick={clear}>{t('Очистить')}</button>}</div>
      {storageError && <p className="api-message" role="alert">{t('Избранное работает, но браузер не разрешил сохранить его после перезагрузки.')}</p>}
      {!favorites.length ? <section className="panel"><p>{t('Здесь пока нет публикаций. Сохраняйте интересные посты с помощью закладки.')}</p><Link className="button" to="/tweets">{t('Перейти в ленту')}</Link></section>
        : loading ? <p role="status">{t('Загрузка публикаций…')}</p>
        : error ? <section className="panel"><p className="api-message" role="alert">{t(error)}</p><button onClick={() => setAttempt(previous => previous + 1)}>{t('Повторить')}</button></section>
        : favorites.map(id => {
          const tweet = tweets.find(item => item.id === id);
          return tweet ? <TweetCard key={id} tweet={tweet}
            onChange={updated => setTweets(previous => previous.map(item => item.id === updated.id ? updated : item))}
            onDelete={id => setTweets(previous => previous.filter(item => item.id !== id))} />
            : <section className="panel" key={id}>
              <p>{t('Публикация больше недоступна.')} №{id}</p>
              <button type="button" className="post-action" aria-label={t('Убрать из избранного')}
                title={t('Убрать из избранного')} onClick={() => dispatch({ type: 'REMOVE_FAVORITE', id })}>
                <PostActionIcon name="bookmark" filled />
              </button>
            </section>;
        })}
    </>
  );
}
