import React from 'react';
import ReactDOM from 'react-dom/client';
import { App } from './App';
import { initBilibiliToySafeArea } from './utils/bilibiliToy';
import './styles/app.css';

initBilibiliToySafeArea();

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
