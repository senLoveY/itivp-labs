import { useEffect, useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import { fetchMyStatsAPI } from '../api';
import { CommentIcon, HeartIcon } from '../components/Icons';
import Loader from '../components/Loader';
import RollingCount from '../components/RollingCount';
import { usePreferences } from '../preferences/context';
import { searchURL } from '../search/query';
import './stats.css';

const RANKING_STEP = 5;
const MAX_RANKING = 50;
const PERIODS = [
  { days: '7', label: '7 дней' },
  { days: '30', label: '30 дней' },
  { days: '', label: 'За всё время' }
];
const RETURN_SCROLL_KEY = 'stats:return-scroll';

function StatsNumber({ value, format }) {
  return (
    <>
      <span className="visually-hidden">{format(value)}</span>
      <RollingCount count={value} format={format} />
    </>
  );
}

function StatsPage() {
  const { t, language, rememberSearch } = usePreferences();
  const { key: locationKey } = useLocation();
  const [params, setParams] = useSearchParams();
  const [view, setView] = useState(null);
  const [outcome, setOutcome] = useState(null);
  const [attempt, setAttempt] = useState(0);
  const days = params.get('days') === '7' || params.get('days') === '30' ? params.get('days') : '';
  const shown = Number(params.get('shown'));
  const visibleCount = Number.isInteger(shown) && shown >= RANKING_STEP
    ? Math.min(MAX_RANKING, shown)
    : RANKING_STEP;
  const byLikes = params.get('metric') !== 'comments';
  const requestId = days + ':' + attempt;
  const loading = outcome?.id !== requestId;
  const error = loading ? null : outcome.error;
  const stats = view?.data;
  const displayedDays = view?.days ?? days;

  useEffect(() => {
    const controller = new AbortController();
    fetchMyStatsAPI({ days: days || undefined, discussionLimit: MAX_RANKING }, controller.signal)
      .then(({ data }) => {
        if (controller.signal.aborted) return;
        setView({ data, days });
        setOutcome({ id: requestId });
      })
      .catch(err => {
        if (!controller.signal.aborted) {
          setOutcome({ id: requestId, error: err.response?.data?.error || 'сервер недоступен' });
        }
      });
    return () => controller.abort();
  }, [days, requestId]);

  useEffect(() => {
    if (!stats) return;
    let saved;
    try {
      saved = JSON.parse(sessionStorage.getItem(RETURN_SCROLL_KEY));
    } catch {
      return;
    }
    if (saved?.key !== locationKey || !Number.isFinite(saved.top)) return;
    const frame = requestAnimationFrame(() => {
      window.scrollTo({ top: saved.top, behavior: 'instant' });
      try {
        sessionStorage.removeItem(RETURN_SCROLL_KEY);
      } catch {
        // The scroll position has already been restored.
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [stats, locationKey]);

  function updateView(name, value) {
    setParams(previous => {
      const next = new URLSearchParams(previous);
      if (value) next.set(name, value);
      else next.delete(name);
      return next;
    }, { replace: true });
  }

  function rememberPosition(event) {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    try {
      sessionStorage.setItem(RETURN_SCROLL_KEY, JSON.stringify({ key: locationKey, top: window.scrollY }));
    } catch {
      // Navigation remains available when session storage is disabled.
    }
  }

  const number = new Intl.NumberFormat(language === 'en' ? 'en' : 'ru');
  const posts = stats && (byLikes ? stats.tweets : stats.discussed);
  const ranking = posts?.slice(0, visibleCount);
  const maxRankingLength = Math.max(stats?.tweets.length ?? 0, stats?.discussed?.length ?? 0);
  const reservedRows = Math.min(RANKING_STEP, maxRankingLength);
  const canShowMore = Math.min(posts?.length ?? 0, MAX_RANKING) > visibleCount;
  const canCollapse = visibleCount > RANKING_STEP && posts?.length > RANKING_STEP;
  const metricLabel = t(byLikes ? 'Лайков' : 'Комментариев и ответов');
  const count = post => (byLikes ? post.likesCount : post.total) ?? 0;
  const maxCount = ranking?.length ? count(ranking[0]) : 0;

  return (
    <section className="stats-page" aria-labelledby="stats-title" aria-busy={loading}>
      <header className="stats-header">
        <h1 id="stats-title">{t('Статистика')}</h1>
        <div className="stats-switch stats-periods" role="group" aria-label={t('Период')}>
          {PERIODS.map(period => (
            <button type="button" key={period.days} aria-pressed={displayedDays === period.days}
              onClick={() => { if (days !== period.days) updateView('days', period.days); }}>
              {t(period.label)}
            </button>
          ))}
        </div>
      </header>
      <p className="stats-period-note hint">{t('Учитываются посты, опубликованные за выбранный период.')}</p>

      {!stats && !error && <div className="stats-section"><Loader /></div>}
      {error && (
        <div className="stats-section stats-note">
          <p className="error">{t('Не удалось загрузить статистику:')} {t(error)}</p>
          <button type="button" className="btn-main" onClick={() => setAttempt(previous => previous + 1)}>
            {t('Повторить')}
          </button>
        </div>
      )}
      {stats?.totals.posts === 0 && (
        <div className="stats-section stats-note">
          <h2>{t(displayedDays ? 'За этот период нет публикаций' : 'У вас пока нет публикаций')}</h2>
          {displayedDays ? (
            <button type="button" onClick={() => updateView('days', '')}>{t('Показать статистику за всё время')}</button>
          ) : (
            <>
              <p className="hint">{t('Опубликуйте первый пост, и здесь появится статистика.')}</p>
              <Link className="stats-text-link" to="/tweets">{t('Перейти в ленту')}</Link>
            </>
          )}
        </div>
      )}
      {stats?.totals.posts > 0 && (
        <>
          <dl className="stats-summary">
            <div className="stats-summary-card">
              <dt>{t('Постов')}</dt>
              <dd><StatsNumber key={language} value={stats.totals.posts} format={number.format} /></dd>
            </div>
            <div className="stats-summary-card">
              <dt>{t('Получено лайков')}</dt>
              <dd><StatsNumber key={language} value={stats.totals.likes} format={number.format} /></dd>
            </div>
            <div className="stats-summary-card">
              <dt>{t('Лайков на пост')}</dt>
              <dd><StatsNumber key={language} value={stats.totals.average} format={number.format} /></dd>
            </div>
          </dl>

          <section className="stats-section" aria-labelledby="stats-ranking">
            <div className="stats-section-header">
              <h2 id="stats-ranking">{t('Популярные публикации')}</h2>
              <div className="stats-switch" role="group" aria-labelledby="stats-ranking">
                <button type="button" aria-pressed={byLikes} onClick={() => { if (!byLikes) updateView('metric', ''); }}>
                  {t('По лайкам')}
                </button>
                <button type="button" aria-pressed={!byLikes} onClick={() => { if (byLikes) updateView('metric', 'comments'); }}>
                  {t('По комментариям')}
                </button>
              </div>
            </div>
            <div className="stats-ranking-body" style={{ '--stats-ranking-rows': reservedRows }} aria-live="polite">
              {!ranking && <p className="stats-note error">{t('Не удалось загрузить комментарии.')}</p>}
              {ranking?.length === 0 && <p className="stats-note hint">{t('К вашим постам пока нет комментариев.')}</p>}
              {ranking?.length > 0 && (
                <ol className="stats-ranking">
                  {ranking.map(post => (
                    <li key={post.id}>
                      <Link className="stats-post" to={'/tweets/' + post.id} state={{ fromStats: true }} onClick={rememberPosition}>
                        <span className="stats-post-text">{post.content?.trim() || t('Публикация с вложением')}</span>
                        <span className="stats-post-count">
                          {byLikes ? <HeartIcon aria-hidden="true" /> : <CommentIcon aria-hidden="true" />}
                          <span className="visually-hidden">{metricLabel}: </span>
                          <StatsNumber key={language} value={count(post)} format={number.format} />
                        </span>
                        <span className="stats-bar" aria-hidden="true">
                          <span style={{ '--stats-bar-ratio': maxCount ? count(post) / maxCount : 0 }} />
                        </span>
                      </Link>
                    </li>
                  ))}
                </ol>
              )}
            </div>
            {maxRankingLength > RANKING_STEP && (
              <div className="stats-ranking-controls">
                {canShowMore && (
                  <button type="button" onClick={() => updateView('shown', visibleCount + RANKING_STEP)}>
                    {t('Показать ещё')}
                  </button>
                )}
                {canCollapse && (
                  <button type="button" onClick={() => updateView('shown', '')}>{t('Свернуть рейтинг')}</button>
                )}
              </div>
            )}
          </section>

          <section className="stats-section" aria-labelledby="stats-tags">
            <div className="stats-section-header">
              <h2 id="stats-tags">{t('Статистика по тегам')}</h2>
            </div>
            {stats.tags.length === 0 ? <p className="stats-note hint">{t('В ваших постах нет тегов.')}</p> : (
              <table className="stats-tags" aria-labelledby="stats-tags">
                <thead>
                  <tr><th scope="col">{t('Тег')}</th><th scope="col">{t('Постов')}</th><th scope="col">{t('Лайков')}</th></tr>
                </thead>
                <tbody>
                  {stats.tags.map(({ tag, posts, likes }) => (
                    <tr key={tag}>
                      <th scope="row">
                        <Link className="stats-text-link" to={searchURL(tag, 'posts')} onClick={() => rememberSearch(tag, 'posts')}>{tag}</Link>
                      </th>
                      <td>{number.format(posts)}</td>
                      <td>{number.format(likes)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>
        </>
      )}
    </section>
  );
}

export default StatsPage;
