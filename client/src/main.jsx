import React, { lazy, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import { createBrowserRouter, RouterProvider } from 'react-router-dom';
import './style.css';
import PublicApp from './public/PublicApp.jsx';

const AdminApp = lazy(() => import('./admin/AdminApp.jsx'));
const router = createBrowserRouter([
  { path: '/admin/*', element: <Suspense fallback={<div className="public-state">Loading…</div>}><AdminApp /></Suspense> },
  { path: '*', element: <PublicApp /> },
]);

const appRoot = document.getElementById('react-root') || document.getElementById('root');
createRoot(appRoot).render(<React.StrictMode><RouterProvider router={router} /></React.StrictMode>);
