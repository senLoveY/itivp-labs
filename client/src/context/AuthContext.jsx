import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { fetchCurrentUser, tokenKey } from '../api';

export const AuthContext = createContext(null);
export const useAuth = () => useContext(AuthContext);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [checking, setChecking] = useState(Boolean(sessionStorage.getItem(tokenKey)));
  const [authError, setAuthError] = useState('');
  const requestId = useRef(0);

  const restoreUser = useCallback(async () => {
    const current = ++requestId.current;
    const token = sessionStorage.getItem(tokenKey);
    if (!token) { setChecking(false); return; }
    setChecking(true);
    setAuthError('');
    try {
      const account = await fetchCurrentUser(token);
      if (current === requestId.current) setUser(account);
    } catch (error) {
      if (current !== requestId.current) return;
      if (!error.invalidResponse && [401, 403, 404].includes(error.status)) {
        sessionStorage.removeItem(tokenKey);
        setUser(null);
      } else setAuthError(error.message);
    } finally {
      if (current === requestId.current) setChecking(false);
    }
  }, []);

  useEffect(() => {
    restoreUser();
    return () => { requestId.current++; };
  }, [restoreUser]);

  const login = useCallback((account, token) => {
    requestId.current++;
    sessionStorage.setItem(tokenKey, token);
    setAuthError('');
    setChecking(false);
    setUser(account);
  }, []);

  const logout = useCallback(() => {
    requestId.current++;
    sessionStorage.removeItem(tokenKey);
    setAuthError('');
    setChecking(false);
    setUser(null);
  }, []);

  const value = useMemo(() => ({ user, checking, authError, restoreUser, login, logout, updateUser: setUser }),
    [user, checking, authError, restoreUser, login, logout]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
