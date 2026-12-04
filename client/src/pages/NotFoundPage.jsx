import { Link } from 'react-router-dom';

export default function NotFoundPage({ missingTweet = false }) {
  return (
    <section className="panel">
      <p className="api-hint">404</p>
      <h1>{missingTweet ? 'Публикация не найдена' : 'Страница не найдена'}</h1>
      <p>{missingTweet ? 'Возможно, пост удалён или в адресе указан неверный идентификатор.' : 'Проверьте адрес или вернитесь на главную страницу.'}</p>
      <Link className="button" to={missingTweet ? '/tweets' : '/'}>{missingTweet ? 'Вернуться в ленту' : 'На главную'}</Link>
    </section>
  );
}
