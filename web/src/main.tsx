import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles/fonts.css';
import './styles/remixicon.css';
import './styles/vdesign-tokens.css';
import './styles/feature.css';
import './styles/kit.css';
import './styles/app.css';
import App from './App';

// The Android app opens this page with #app; remember it so Setup can offer "Change server address".
if (location.hash === '#app') { try { localStorage.setItem('hb-native', '1'); } catch { /* ignore */ } history.replaceState(null, '', location.pathname + location.search); }

addEventListener('contextmenu', e => { if (!(e.target as HTMLElement).closest('input')) e.preventDefault(); });

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
