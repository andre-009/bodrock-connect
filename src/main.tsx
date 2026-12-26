import { StrictMode, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import App from './Profile';
import './styles.css';

createRoot(document.getElementById('root')!).render(<StrictMode><Suspense fallback={<main className="layout loading">Loading Bodrock Connect…</main>}><App /></Suspense></StrictMode>);
