import { usePreferences } from '../context/PreferencesContext';
import { Link } from 'react-router-dom';

export default function NotFoundPage({ missingTweet = false }) {
  const { t } = usePreferences();
  return (
    <section className="panel">
      <p className="api-hint">404</p>
      <h1>{missingTweet ? t('Публикация не найдена') : t('Страница не найдена')}</h1>
      <p>{missingTweet ? t('Возможно, пост удалён или в адресе указан неверный идентификатор.') : t('Проверьте адрес или вернитесь на главную страницу.')}</p>
      <Link className="button" to={missingTweet ? '/tweets' : '/'}>{missingTweet ? t('Вернуться в ленту') : t('На главную')}</Link>
    </section>
  );
}
