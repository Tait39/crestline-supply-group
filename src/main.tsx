import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import StaffPortal from './StaffPortal';
import './styles.css';
import './staff-portal.css';

const isStaffRoute = window.location.pathname.startsWith('/staff');
createRoot(document.getElementById('root')!).render(
  <React.StrictMode>{isStaffRoute ? <StaffPortal /> : <App />}</React.StrictMode>
);