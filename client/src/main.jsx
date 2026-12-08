import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import AccountStorage from './context/AccountStorage';
import App from './App';
import './style.css';

createRoot(document.getElementById('root')).render(
  <BrowserRouter>
    <AuthProvider>
      <AccountStorage><App /></AccountStorage>
    </AuthProvider>
  </BrowserRouter>
);
