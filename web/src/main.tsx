import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles/fonts.css';
import './styles/remixicon.css';
import './styles/vdesign-tokens.css';
import './styles/feature.css';
import './styles/kit.css';
import './styles/app.css';
import App from './App';

addEventListener('contextmenu', e => { if (!(e.target as HTMLElement).closest('input')) e.preventDefault(); });

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
