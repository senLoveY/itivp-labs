import { usePreferences } from '../preferences/context';
function Loader() {
  const { t } = usePreferences();
  return (
    <div className="loader">
      <span className="spinner"></span> {t('Загрузка...')}
    </div>
  );
}

export default Loader;
