import { Link, useHref } from 'react-router-dom';
import displayUsername from '../profile/displayUsername';
import { usePreferences } from '../preferences/context';
import { useContext, useRef, useState } from 'react';
import UserAvatar from '../components/UserAvatar';
import CloseIcon from '../components/CloseIcon';
import MentionText from '../components/MentionText';
import ReportButton from '../reports/ReportButton';
import EditPostDialog from './EditPostDialog';
import PostTime from './PostTime';
import CommentSection from './CommentSection';
import { HeartIcon, CommentIcon, LinkIcon, PinIcon } from '../components/Icons';
import { tweetImageURL } from '../api';
import { OnlineContext } from '../online';

function TweetItem({ tweet, full = false, canChange, canReport, commentsCount, onLike, onDelete, onSave, onTogglePin, pinning, onTagClick, onAuthorClick, onOpenPost }) {
  const { t } = usePreferences();
  const authorPath = tweet.author ? '/users/' + encodeURIComponent(tweet.author) : null;
  const postHref = useHref('/tweets/' + tweet.id);
  const [linkCopied, setLinkCopied] = useState(false);
  const [editing, setEditing] = useState(false);
  const [showComments, setShowComments] = useState(false);
  const online = useContext(OnlineContext);
  const imageDialog = useRef(null);
  const galleryDrag = useRef(null);
  const [draggingGallery, setDraggingGallery] = useState(false);
  const [selectedImage, setSelectedImage] = useState(0);
  const images = Array.isArray(tweet.image) ? tweet.image : tweet.image ? [tweet.image] : [];

  const visibleImage = Math.min(selectedImage, images.length - 1);

  async function copyPostLink() {
    const url = new URL(postHref, window.location.origin).href;
    try {
      await navigator.clipboard.writeText(url);
      setLinkCopied(true);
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
      <UserAvatar username={tweet.author} as={authorPath ? Link : 'div'}
        className={authorPath ? 'author-link' : ''} {...(authorPath ? { to: authorPath } : {})}>
        {online.has(tweet.authorId) && <span className="online-dot" title={t('В сети')} />}
      </UserAvatar>

      <div className="tweet-body">
        {tweet.pinned && <p className="pinned-label hint"><PinIcon aria-hidden="true" /> {t('Закреплено')}</p>}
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
          <MentionText text={tweet.content} />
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

        <div className="tweet-buttons">
          <button
            className={tweet.liked ? 'like-btn liked' : 'like-btn'}
            onClick={() => onLike(tweet.id)}
            disabled={tweet.pending}
          >
            <HeartIcon />
            {tweet.likesCount}
          </button>
          <button
            className={showComments || full ? 'comments-btn open' : 'comments-btn'}
            onClick={() => !full && setShowComments(!showComments)}
            disabled={tweet.pending}
            title={t('Комментарии')}
          >
            <CommentIcon />
            {commentsCount > 0 && commentsCount}
          </button>
          <button type="button" className="copy-link-btn" disabled={tweet.pending}
            title={t('Скопировать ссылку')} aria-label={t('Скопировать ссылку')} onClick={copyPostLink}>
            <LinkIcon aria-hidden="true" />
          </button>
          {linkCopied && <span className="hint" role="status">{t('Ссылка скопирована')}</span>}
          {onTogglePin && (
            <button type="button" className="copy-link-btn" disabled={tweet.pending || pinning}
              title={t(tweet.pinned ? 'Открепить публикацию' : 'Закрепить публикацию')}
              aria-label={t(tweet.pinned ? 'Открепить публикацию' : 'Закрепить публикацию')}
              onClick={onTogglePin}>
              <PinIcon aria-hidden="true" />
            </button>
          )}
          {canReport && !tweet.pending && <ReportButton targetType="post" targetId={tweet.id} />}
          {canChange && (
            <>
              <button onClick={() => setEditing(true)} disabled={tweet.pending}>{t('Изменить')}</button>
              <button onClick={() => onDelete(tweet.id)} disabled={tweet.pending}>{t('Удалить')}</button>
            </>
          )}
        </div>

        {(showComments || full) && (
          <CommentSection
            tweetId={tweet.id}
            full={full}
            commentsCount={commentsCount}
            onShowAll={() => onOpenPost?.(tweet)}
            onAuthorClick={onAuthorClick}
          />
        )}
      </div>
    </div>
  );
}

export default TweetItem;
