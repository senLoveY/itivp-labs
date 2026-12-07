import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { PreferencesProvider } from './context/PreferencesContext';
import { FavoritesProvider } from './context/FavoritesContext';
import App from './App';
import './style.css';

createRoot(document.getElementById('root')).render(
  <BrowserRouter>
    <PreferencesProvider>
      <AuthProvider>
        <FavoritesProvider><App /></FavoritesProvider>
      </AuthProvider>
    </PreferencesProvider>
  </BrowserRouter>
);
