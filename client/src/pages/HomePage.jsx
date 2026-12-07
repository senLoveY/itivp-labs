import { usePreferences } from '../context/PreferencesContext';
import { Link } from 'react-router-dom';

export default function HomePage() {
  const { t } = usePreferences();
  return (
    <section className="panel">
      <h1>{t("Место для ваших мыслей")}</h1>
      <p>{t("Делитесь короткими историями, читайте публикации и присоединяйтесь к обсуждениям.")}</p>
      <p className="api-hint">{t("Лента открыта для всех. Войдите, чтобы написать пост или оставить комментарий.")}</p>
      <div className="actions"><Link className="button primary" to="/tweets">{t("Перейти в ленту")}</Link><Link className="button" to="/about">{t("О проекте")}</Link></div>
    </section>
  );
}
