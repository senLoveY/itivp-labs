import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { usePreferences } from '../preferences/context';
import { fetchMutedUsersAPI } from '../api';
import { clearCache } from '../cache';
import { socket } from '../socket';
import Loader from '../components/Loader';
import TweetList from './TweetList';

export default function FeedPage(props) {
  const { t } = usePreferences();
  const [params, setParams] = useSearchParams();
  const following = params.get('following') === '1';
  const [hidden, setHidden] = useState(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    function refresh() {
      clearCache();
      setHidden(null);
      setAttempt(value => value + 1);
    }
    socket.on('mute:changed', refresh);
    return () => { socket.off('mute:changed', refresh); };
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    fetchMutedUsersAPI(controller.signal)
      .then(({ data }) => {
        if (!controller.signal.aborted) setHidden({ ids: new Set(data.users.map(user => user.id)) });
      })
      .catch(() => { if (!controller.signal.aborted) setHidden({ ids: null }); });
    return () => controller.abort();
  }, [attempt]);

  const hiddenKey = hidden?.ids ? [...hidden.ids].sort((a, b) => a - b).join(',') : '';


  function changeFeed(onlyFollowing) {
    setParams(previous => {
      const next = new URLSearchParams(previous);
      if (onlyFollowing) next.set('following', '1');
      else next.delete('following');
      return next;
    });
  }

  return (
    <div className="feed">
      <div className="list-toolbar feed-switch" role="group" aria-label={t('Тип ленты')}>
        <button type="button" className={!following ? 'btn-main' : ''} aria-pressed={!following}
          onClick={() => { if (following) changeFeed(false); }}>{t('Все')}</button>
        <button type="button" className={following ? 'btn-main' : ''} aria-pressed={following}
          onClick={() => { if (!following) changeFeed(true); }}>{t('Подписки')}</button>
      </div>
      {hidden ? (
        <TweetList
          {...props}
          key={`${following}|${hiddenKey}`}
          following={following}
          mutedIds={hidden.ids}
          showForm={!following}
          embedded
        />
      ) : <Loader />}
    </div>
  );
}
