import { usePreferences } from '../preferences/context';
import { useState, useEffect, useCallback } from 'react';
import { Chart as ChartJS, CategoryScale, LinearScale, BarElement, Tooltip } from 'chart.js';
import { Bar } from 'react-chartjs-2';
import { fetchMyStatsAPI } from '../api';
import Loader from '../components/Loader';

ChartJS.register(CategoryScale, LinearScale, BarElement, Tooltip);

const chartColors = {
  light: { bar: '#333', x: '#777', y: '#555', grid: '#eee' },
  dark: { bar: '#aeb7c5', x: '#a1a1aa', y: '#d4d4d8', grid: '#333338' }
};

function shorten(text, length = 30) {
  return text.length > length ? text.slice(0, length) + '…' : text;
}

function barOptions(fullLabels, valueLabel, colors) {
  return {
    indexAxis: 'y',
    maintainAspectRatio: false,
    plugins: {
      legend: { display: false },
      tooltip: {
        displayColors: false,
        callbacks: {
          title: items => fullLabels[items[0].dataIndex],
          label: item => `${valueLabel}: ${item.raw}`
        }
      }
    },
    scales: {
      x: {
        beginAtZero: true,
        ticks: { precision: 0, color: colors.x },
        grid: { color: colors.grid },
        border: { display: false }
      },
      y: {
        ticks: { color: colors.y },
        grid: { display: false },
        border: { display: false }
      }
    }
  };
}

function barData(labels, values, colors) {
  return {
    labels,
    datasets: [{
      data: values,
      backgroundColor: colors.bar,
      borderRadius: 4,
      borderSkipped: 'start',
      barThickness: 18
    }]
  };
}

function StatsPage() {
  const { t, theme } = usePreferences();
  const colors = chartColors[theme];
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadStats = useCallback(() => {
    fetchMyStatsAPI()
      .then(res => {
        setStats(res.data);
        setError('');
        setLoading(false);
      })
      .catch(err => {
        setError(err.response?.data?.error || 'сервер недоступен');
        setLoading(false);
      });
  }, []);

  useEffect(() => {
    loadStats();
  }, [loadStats]);

  function retry() {
    setLoading(true);
    setError('');
    loadStats();
  }

  if (loading) {
    return <div className="feed stats"><Loader /></div>;
  }

  if (error) {
    return (
      <div className="feed stats">
        <div className="message">
          <p className="error">{t('Не удалось загрузить статистику:')} {t(error)}</p>
          <button className="btn-main" onClick={retry}>{t('Повторить')}</button>
        </div>
      </div>
    );
  }

  const { totals, tweets, tags, discussed } = stats;

  if (totals.posts === 0) {
    return (
      <div className="feed stats">
        <p className="hint message">{t('У вас пока нет постов. Напишите первый твит в ленте – и здесь появится статистика.')}</p>
      </div>
    );
  }

  const topTweets = tweets.slice(0, 10);

  return (
    <div className="feed stats">
      <div className="stat-cards">
        <div className="stat-card">
          <div className="hint">{t('Постов')}</div>
          <div className="stat-value">{totals.posts}</div>
        </div>
        <div className="stat-card">
          <div className="hint">{t('Лайков')}</div>
          <div className="stat-value">{totals.likes}</div>
        </div>
        <div className="stat-card">
          <div className="hint">{t('В среднем на пост')}</div>
          <div className="stat-value">{totals.average}</div>
        </div>
        <div className="stat-card">
          <div className="hint">{t('Лучший пост')}</div>
          <div className="stat-value">♥ {totals.best.likesCount}</div>
          <div className="hint">{shorten(totals.best.content, 40)}</div>
        </div>
      </div>

      <div className="stat-block">
        <h3>{t('Лайки по постам')}</h3>
        <p className="hint">{t('Топ-')}{topTweets.length} {t('ваших постов по количеству лайков')}</p>
        <div className="chart" style={{ height: topTweets.length * 32 + 40 }}>
          <Bar
            data={barData(topTweets.map(t => shorten(t.content)), topTweets.map(t => t.likesCount), colors)}
            options={barOptions(topTweets.map(t => t.content), t('Лайков'), colors)}
          />
        </div>
      </div>

      <div className="stat-block">
        <h3>{t('Самые обсуждаемые посты')}</h3>
        <p className="hint">{t('Топ-5 ваших постов по количеству комментариев и ответов')}</p>
        {discussed === null && <p className="error">{t('Не удалось загрузить комментарии.')}</p>}
        {discussed?.length === 0 && <p className="hint">{t('К вашим постам пока нет комментариев.')}</p>}
        {discussed?.length > 0 && (
          <div className="chart" style={{ height: discussed.length * 32 + 40 }}>
            <Bar
              data={barData(discussed.map(t => shorten(t.content)), discussed.map(t => t.total), colors)}
              options={barOptions(discussed.map(t => t.content), t('Комментариев и ответов'), colors)}
            />
          </div>
        )}
      </div>

      <div className="stat-block">
        <h3>{t('Лайки по тегам')}</h3>
        <p className="hint">{t('Сумма лайков постов с каждым тегом')}</p>
        {tags.length === 0 ? (
          <p className="hint">{t('В ваших постах нет тегов.')}</p>
        ) : (
          <>
            <div className="chart" style={{ height: tags.length * 32 + 40 }}>
              <Bar
                data={barData(tags.map(t => t.tag), tags.map(t => t.likes), colors)}
                options={barOptions(tags.map(t => t.tag), t('Лайков'), colors)}
              />
            </div>

            <table className="admin-table stat-table">
              <thead>
                <tr>
                  <th>{t('Тег')}</th>
                  <th className="right">{t('Постов')}</th>
                  <th className="right">{t('Лайков')}</th>
                  <th className="right">{t('В среднем на пост')}</th>
                </tr>
              </thead>
              <tbody>
                {tags.map(t => (
                  <tr key={t.tag}>
                    <td><span className="tag">{t.tag}</span></td>
                    <td className="right">{t.posts}</td>
                    <td className="right">{t.likes}</td>
                    <td className="right">{t.average}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        )}
      </div>
    </div>
  );
}

export default StatsPage;
