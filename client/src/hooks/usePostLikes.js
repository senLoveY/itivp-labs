import { useCallback, useRef } from 'react';
import { likeTweetAPI } from '../api';
import { clearCache } from '../cache';

export default function usePostLikes(apply, onError) {
  const pending = useRef(new Map());
  const isPending = useCallback(id => pending.current.has(id), []);

  async function toggle(post) {
    if (!post) return;
    const { id } = post;
    const current = pending.current.get(id);
    if (current) {
      current.target = !current.target;
      show();
      return;
    }

    const change = {
      confirmed: { liked: Boolean(post.liked), likesCount: post.likesCount },
      target: !post.liked
    };
    pending.current.set(id, change);
    show();

    function show() {
      const { confirmed, target } = pending.current.get(id);
      const delta = Number(target) - Number(confirmed.liked);
      apply(id, { liked: target, likesCount: Math.max(0, confirmed.likesCount + delta) });
    }

    try {
      // The endpoint toggles the reaction, so send only one request per post at a time.
      while (change.confirmed.liked !== change.target) {
        const { data } = await likeTweetAPI(id);
        change.confirmed = { liked: data.liked, likesCount: data.likesCount };
        clearCache();
        show();
      }
    } catch (error) {
      apply(id, change.confirmed);
      onError(error);
    } finally {
      pending.current.delete(id);
    }
  }

  return { toggle, isPending };
}
