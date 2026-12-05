import { createRoot } from 'react-dom/client';
import { ErrorBoundary } from './4_firebase_persistence/ErrorBoundary.tsx';
import App from './App.tsx';
import './index.css';

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    <App />
  </ErrorBoundary>
);
