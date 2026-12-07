import { createContext, useContext, useEffect, useMemo, useReducer, useState } from 'react';
import { useAuth } from './AuthContext';
import { favoritesReducer } from '../state/favoritesReducer';
import { favoritesKey, readFavorites, writeStorage } from '../state/storage';

export const FavoritesStateContext = createContext(null);
export const FavoritesDispatchContext = createContext(null);
export const useFavorites = () => useContext(FavoritesStateContext);
export const useFavoritesDispatch = () => useContext(FavoritesDispatchContext);

function FavoritesStore({ userId, children }) {
  const [favorites, dispatch] = useReducer(favoritesReducer, userId, readFavorites);
  const [storageError, setStorageError] = useState(false);
  useEffect(() => {
    if (userId) setStorageError(!writeStorage(favoritesKey(userId), favorites));
  }, [favorites, userId]);
  const value = useMemo(() => ({ favorites, storageError }), [favorites, storageError]);
  return (
    <FavoritesDispatchContext.Provider value={dispatch}>
      <FavoritesStateContext.Provider value={value}>{children}</FavoritesStateContext.Provider>
    </FavoritesDispatchContext.Provider>
  );
}

export function FavoritesProvider({ children }) {
  const { user } = useAuth();
  // При смене аккаунта новый экземпляр читает только его список избранного.
  return <FavoritesStore key={user?.id ?? 'guest'} userId={user?.id}>{children}</FavoritesStore>;
}
