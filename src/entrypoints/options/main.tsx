import { createRoot } from 'react-dom/client';
import '@cloudflare/kumo/styles/standalone';
import { syncKumoColorMode } from '../../utils/theme';
import { App } from './App';
import './style.css';

syncKumoColorMode();

const root = document.getElementById('app');
if (root) createRoot(root).render(<App />);
