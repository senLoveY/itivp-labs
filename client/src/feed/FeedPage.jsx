import { useSearchParams } from 'react-router-dom';
import { usePreferences } from '../preferences/context';
import TweetList from './TweetList';

export default function FeedPage(props) {
  const { t } = usePreferences();
  const [params, setParams] = useSearchParams();
  const following = params.get('following') === '1';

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
      <TweetList
        {...props}
        key={following ? 'following' : 'all'}
        following={following}
        showForm={!following}
        embedded
      />
    </div>
  );
}
