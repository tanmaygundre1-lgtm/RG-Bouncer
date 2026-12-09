import React from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import './style.css';
function App() { return <BrowserRouter><main aria-busy="true" /></BrowserRouter>; }
createRoot(document.getElementById('root')).render(<React.StrictMode><App /></React.StrictMode>);
