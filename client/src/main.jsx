import React from 'react';
import { createRoot } from 'react-dom/client';
import { createBrowserRouter, RouterProvider } from 'react-router-dom';
import './style.css';
import PublicApp from './public/PublicApp.jsx';

const router = createBrowserRouter([
  { path: '/admin/*', lazy: async () => ({ Component: (await import('./admin/AdminApp.jsx')).default }) },
  { path: '*', element: <PublicApp /> },
]);

createRoot(document.getElementById('root')).render(<React.StrictMode><RouterProvider router={router} /></React.StrictMode>);
