import { Link, useHref } from 'react-router-dom';
import displayUsername from '../profile/displayUsername';
import { usePreferences } from '../preferences/context';
import { useEffect, useId, useRef, useState } from 'react';
import UserAvatar from '../components/UserAvatar';
import LikeButton from '../components/LikeButton';
import RollingCount from '../components/RollingCount';
import CloseIcon from '../components/CloseIcon';
import MentionText from '../components/MentionText';
import ReportButton from '../reports/ReportButton';
import EditPostDialog from './EditPostDialog';
import PostTime from './PostTime';
import CommentSection from './CommentSection';
import { CommentIcon, LinkIcon, PinIcon, EditIcon, TrashIcon, CheckIcon } from '../components/Icons';
import { tweetImageURL } from '../api';
import { useOnlinePresence } from '../online';

function TweetItem({ tweet, full = false, canChange, canReport, commentsCount, onLike, onDelete, onSave, onTogglePin, pinning, onTagClick, onAuthorClick, onOpenPost, searchPattern, commentTarget }) {
  const { t } = usePreferences();
  const authorPath = tweet.author ? '/users/' + encodeURIComponent(tweet.author) : null;
  const postHref = useHref('/tweets/' + tweet.id);
  const [copyConfirmation, setCopyConfirmation] = useState(0);
  const [editing, setEditing] = useState(false);
  const [comments, setComments] = useState('closed');
  const commentsId = useId();
  const pinned = Boolean(tweet.pinned);
  const [pinMotion, setPinMotion] = useState({ pinned, changed: false });
  const avatar = useRef(null);
  const isOnline = useOnlinePresence(tweet.authorId, avatar);
  const imageDialog = useRef(null);
  const galleryDrag = useRef(null);
  const [draggingGallery, setDraggingGallery] = useState(false);
  const [selectedImage, setSelectedImage] = useState(0);
  const images = Array.isArray(tweet.image) ? tweet.image : tweet.image ? [tweet.image] : [];

  const visibleImage = Math.min(selectedImage, images.length - 1);
  const commentsOpen = full || comments === 'open';
  const commentsMounted = full || comments !== 'closed';
  const counterWidth = Math.max(3, String(tweet.likesCount ?? 0).length, String(commentsCount ?? 0).length);
  if (pinMotion.pinned !== pinned) setPinMotion({ pinned, changed: true });

  useEffect(() => {
    if (!copyConfirmation) return;
    const timeout = setTimeout(() => setCopyConfirmation(0), 2200);
    return () => clearTimeout(timeout);
  }, [copyConfirmation]);

  useEffect(() => {
    if (comments !== 'closing') return;
    const timeout = setTimeout(() => setComments('closed'), 240);
    return () => clearTimeout(timeout);
  }, [comments]);

  function toggleComments() {
    if (full) return;
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    setComments(state => state === 'open' ? (reducedMotion ? 'closed' : 'closing') : 'open');
  }

  async function copyPostLink() {
    const url = new URL(postHref, window.location.origin).href;
    try {
      await navigator.clipboard.writeText(url);
      setCopyConfirmation(value => value + 1);
    } catch {
      window.prompt(t('Ссылка на публикацию'), url);
    }
  }

  function stepImage(direction) {
    setSelectedImage(index => (index + direction + images.length) % images.length);
  }

  function startGalleryDrag(e) {
    const row = e.currentTarget;
    galleryDrag.current = null;
    if (e.pointerType !== 'mouse' || e.button !== 0 || row.scrollWidth <= row.clientWidth) return;
    galleryDrag.current = { id: e.pointerId, startX: e.clientX, left: row.scrollLeft, moved: false };
  }

  function moveGallery(e) {
    const drag = galleryDrag.current;
    if (drag?.id !== e.pointerId || !(e.buttons & 1)) return;
    const distance = e.clientX - drag.startX;
    if (!drag.moved && Math.abs(distance) < 5) return;
    const row = e.currentTarget;
    if (!drag.moved) {
      drag.moved = true;
      row.setPointerCapture(e.pointerId);
      setDraggingGallery(true);
    }
    row.scrollLeft = drag.left - distance;
  }

  function stopGalleryDrag(e) {
    if (galleryDrag.current?.id !== e.pointerId) return;
    setDraggingGallery(false);
  }

  return (
    <div className="tweet">
      <UserAvatar ref={avatar} username={tweet.author} as={authorPath ? Link : 'div'}
        className={authorPath ? 'author-link' : ''} {...(authorPath ? { to: authorPath } : {})}>
        {isOnline && <span className="online-dot" title={t('В сети')} />}
      </UserAvatar>

      <div className="tweet-body">
        {pinned && (
          <p className={pinMotion.changed ? 'pinned-label hint pinned-label-enter' : 'pinned-label hint'}>
            <PinIcon aria-hidden="true" /> {t('Закреплено')}
          </p>
        )}
        <div className="tweet-top">
          <b>{authorPath
            ? <Link className="author-link" to={authorPath}>{displayUsername(tweet.author, t)}</Link>
            : displayUsername(tweet.author, t)}</b>
          <PostTime value={tweet.createdAt} pending={tweet.pending} />
        </div>

        <p
          className={full ? 'tweet-text' : 'tweet-text clickable'}
          onClick={() => !full && !tweet.pending && onOpenPost?.(tweet)}
        >
          <MentionText text={tweet.content} searchPattern={searchPattern} />
        </p>
        {editing && <EditPostDialog tweet={tweet} images={images} onSave={onSave}
          onClose={() => setEditing(false)} />}

        {images.length > 0 && (
          <>
            <div className="feed-media">
              <div className={`feed-media-layout${images.length === 1 ? ' feed-media-1' : ''}${draggingGallery ? ' is-dragging' : ''}`}
                onPointerDown={startGalleryDrag} onPointerMove={moveGallery}
                onPointerUp={stopGalleryDrag} onPointerCancel={stopGalleryDrag}
                onLostPointerCapture={stopGalleryDrag}
                onClickCapture={e => {
                  if (e.detail > 0 && galleryDrag.current?.moved) {
                    e.stopPropagation();
                    galleryDrag.current = null;
                  }
                }}>
                {images.map((image, index) => (
                  <button key={image.key} type="button" className="post-image-trigger"
                    style={{ '--media-ratio': image.width / image.height || 1 }}
                    aria-label={`${t('Увеличить изображение')} ${index + 1}`} onClick={() => {
                      setSelectedImage(index);
                      imageDialog.current.showModal();
                    }}>
                    <img className="post-image" src={tweetImageURL(tweet.id, index, image.key)} alt={`${t('Изображение')} ${index + 1} ${t('к публикации')}`}
                      draggable={false} loading="lazy" width={image.width} height={image.height} />
                  </button>
                ))}
              </div>
            </div>
            <dialog ref={imageDialog} className="image-dialog" aria-label={t('Изображения к публикации')}
              onClick={e => {
                if (e.target === e.currentTarget) e.currentTarget.close();
              }}
              onKeyDown={e => {
                if (images.length < 2 || !['ArrowLeft', 'ArrowRight'].includes(e.key)) return;
                e.preventDefault();
                stepImage(e.key === 'ArrowLeft' ? -1 : 1);
              }}>
              <button type="button" className="image-dialog-close centered-close" autoFocus aria-label={t('Закрыть')}
                onClick={() => imageDialog.current.close()}>
                <CloseIcon />
              </button>
              <img src={tweetImageURL(tweet.id, visibleImage, images[visibleImage].key)} alt={`${t('Изображение')} ${visibleImage + 1} ${t('к публикации')}`} loading="lazy" />
              {images.length > 1 && (
                <div className="image-gallery-nav">
                  <button type="button" aria-label={t('Предыдущее изображение')} onClick={() => stepImage(-1)}>‹</button>
                  <span aria-live="polite">{visibleImage + 1} / {images.length}</span>
                  <button type="button" aria-label={t('Следующее изображение')} onClick={() => stepImage(1)}>›</button>
                </div>
              )}
            </dialog>
          </>
        )}

        {tweet.hashtags?.length > 0 && (
          <div className="tags">
            {tweet.hashtags.map(tag => (
              <button type="button" key={tag} className="tag" onClick={() => onTagClick(tag)}>
                {tag}
              </button>
            ))}
          </div>
        )}

        <div className="tweet-buttons" style={{ '--post-counter-width': counterWidth + 'ch' }}>
          <LikeButton count={tweet.likesCount} liked={Boolean(tweet.liked)}
            onClick={() => onLike(tweet.id)} disabled={tweet.pending} />
          <button
            type="button"
            className={commentsOpen ? 'icon-action comments-btn open' : 'icon-action comments-btn'}
            aria-label={t('Комментарии')} aria-description={commentsCount > 0 ? String(commentsCount) : undefined}
            aria-expanded={commentsOpen} aria-controls={commentsMounted ? commentsId : undefined}
            onClick={toggleComments}
            disabled={tweet.pending}
            title={t('Комментарии')}
          >
            <span className="post-action-icon comment-action-icon"><CommentIcon aria-hidden="true" /></span>
            <RollingCount count={commentsCount ?? 0} hideZero />
          </button>
          <button type="button" className="icon-action" disabled={tweet.pending}
            title={t(copyConfirmation ? 'Ссылка скопирована' : 'Скопировать ссылку')}
            aria-label={t('Скопировать ссылку')} onClick={copyPostLink}>
            {copyConfirmation ? (
              <span key={copyConfirmation} className="post-action-icon copy-confirmed"><CheckIcon aria-hidden="true" /></span>
            ) : <LinkIcon aria-hidden="true" />}
          </button>
          <span className="visually-hidden" role="status">{copyConfirmation ? t('Ссылка скопирована') : ''}</span>
          {onTogglePin && (
            <button type="button" className={pinned ? 'icon-action is-pinned' : 'icon-action'} disabled={tweet.pending || pinning}
              title={t(pinned ? 'Открепить публикацию' : 'Закрепить публикацию')}
              aria-label={t(pinned ? 'Открепить публикацию' : 'Закрепить публикацию')}
              onClick={onTogglePin}>
              <span key={String(pinned)} className={pinMotion.changed ? 'post-action-icon pin-action-moving' : 'post-action-icon'}>
                <PinIcon aria-hidden="true" />
              </span>
            </button>
          )}
          {canReport && !tweet.pending && <ReportButton targetType="post" targetId={tweet.id} />}
          {canChange && (
            <>
              <button type="button" className="icon-action" onClick={() => setEditing(true)} disabled={tweet.pending}
                title={t('Изменить')} aria-label={t('Изменить')}><EditIcon aria-hidden="true" /></button>
              <button type="button" className="icon-action delete-action" onClick={() => onDelete(tweet.id)} disabled={tweet.pending}
                title={t('Удалить')} aria-label={t('Удалить')}><TrashIcon aria-hidden="true" /></button>
            </>
          )}
        </div>

        {commentsMounted && (
          <div id={commentsId} className={full ? undefined : 'comments-panel'} data-state={full ? undefined : comments}
            inert={comments === 'closing'}
            onAnimationEnd={event => {
              if (event.target === event.currentTarget && comments === 'closing') setComments('closed');
            }}>
            <div className={full ? undefined : 'comments-panel-content'}>
              <CommentSection
                target={commentTarget}
                tweetId={tweet.id}
                full={full}
                commentsCount={commentsCount}
                onShowAll={() => onOpenPost?.(tweet)}
                onAuthorClick={onAuthorClick}
              />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default TweetItem;
