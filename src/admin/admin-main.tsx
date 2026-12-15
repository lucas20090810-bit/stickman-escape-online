import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '../styles/tactical.css';
import AdminApp from './AdminApp.tsx';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AdminApp />
  </StrictMode>
);
