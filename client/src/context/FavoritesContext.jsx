import { createContext, useContext, useEffect, useMemo, useReducer, useState } from 'react';
import { favoritesReducer } from '../state/favoritesReducer';

export const FavoritesStateContext = createContext(null);
export const FavoritesDispatchContext = createContext(null);
export const useFavorites = () => useContext(FavoritesStateContext);
export const useFavoritesDispatch = () => useContext(FavoritesDispatchContext);

export function FavoritesProvider({ storage, children }) {
  const [favorites, dispatch] = useReducer(favoritesReducer, storage?.initial ?? []);
  const [storageError, setStorageError] = useState(false);
  useEffect(() => {
    if (!storage || favorites === storage.initial) return;
    let active = true;
    storage.save(favorites)
      .then(() => { if (active) setStorageError(false); })
      .catch(() => { if (active) setStorageError(true); });
    return () => { active = false; };
  }, [favorites, storage]);
  const value = useMemo(() => ({ favorites, storageError }), [favorites, storageError]);
  return (
    <FavoritesDispatchContext.Provider value={dispatch}>
      <FavoritesStateContext.Provider value={value}>{children}</FavoritesStateContext.Provider>
    </FavoritesDispatchContext.Provider>
  );
}
