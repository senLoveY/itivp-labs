import { useState } from 'react';
import { usePreferences } from '../preferences/context';
import { HeartIcon } from './Icons';
import RollingCount from './RollingCount';

export default function LikeButton({ count = 0, liked = false, onClick, disabled }) {
  const { t } = usePreferences();
  const [heart, setHeart] = useState({ liked, changed: false });
  if (heart.liked !== liked) setHeart({ liked, changed: true });

  return (
    <button type="button" className={liked ? 'icon-action like-btn liked' : 'icon-action like-btn'}
      aria-label={t('Лайк')} aria-description={t('Лайков') + ': ' + count} aria-pressed={liked}
      onClick={onClick} disabled={disabled}>
      <span key={String(liked)} aria-hidden="true"
        className={heart.changed ? 'like-heart like-heart-moving' : 'like-heart'}>
        <HeartIcon />
      </span>
      <RollingCount count={count} />
    </button>
  );
}
