import { usePreferences } from '../context/PreferencesContext';
export default function AboutPage() {
  const { t } = usePreferences();
  return (
    <section className="panel">
      <h1>{t("О проекте")}</h1>
      <p>{t("Микроблог — приложение для коротких публикаций и обсуждений. Пост может содержать до 280 символов и теги.")}</p>
      <p>{t("В ленте собраны публикации пользователей. У каждого поста есть отдельная страница с комментариями. Автор может изменить или удалить свою запись.")}</p>
      <p>{t("Клиент написан на React. React Router переключает страницы без перезагрузки. Данные хранятся в PostgreSQL и доступны через REST API на Express.")}</p>
    </section>
  );
}
