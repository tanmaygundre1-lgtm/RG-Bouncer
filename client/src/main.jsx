import React from 'react';
import { createRoot } from 'react-dom/client';
import { createBrowserRouter, RouterProvider } from 'react-router-dom';
import './style.css';

const router = createBrowserRouter([
  { path: '/admin/*', lazy: async () => ({ Component: (await import('./admin/AdminApp.jsx')).default }) },
  { path: '*', element: <main className="public-root" aria-label="Public website" /> },
]);

createRoot(document.getElementById('root')).render(<React.StrictMode><RouterProvider router={router} /></React.StrictMode>);
