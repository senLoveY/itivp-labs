export function readStorage(key, fallback) {
  try {
    const value = localStorage.getItem(key);
    return value === null ? fallback : JSON.parse(value);
  } catch { return fallback; }
}

export function writeStorage(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch { return false; }
}

export const preferencesKey = 'pz24Preferences';
export const favoritesKey = userId => 'pz24Favorites:' + userId;

export function readPreferences() {
  const saved = readStorage(preferencesKey, null);
  return {
    theme: saved?.theme === 'dark' ? 'dark' : 'light',
    language: saved?.language === 'en' ? 'en' : 'ru'
  };
}

export function readFavorites(userId) {
  if (!userId) return [];
  const saved = readStorage(favoritesKey(userId), []);
  return Array.isArray(saved)
    ? [...new Set(saved.filter(id => Number.isInteger(id) && id > 0 && id <= 2147483647))]
    : [];
}
