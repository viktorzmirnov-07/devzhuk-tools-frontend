import React from 'react';
import ReactDOM from 'react-dom/client';
import './app/styles/index.css';
import App from './app/App';

if (location.pathname === '/planning-poker' || (!location.hash && new URLSearchParams(location.search).has('room'))) {
  history.replaceState(null, '', '/' + location.search + '#poker');
}

const root = ReactDOM.createRoot(
  document.getElementById('root') as HTMLElement
);
root.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
