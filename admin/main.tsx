import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '../src/styles/tactical.css';
import AdminApp from '../src/admin/AdminApp.tsx';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AdminApp />
  </StrictMode>
);
