import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './components/App';
import './index.css';
import './stage.css';
import './instrument-ui.css';
import { installRangeInputBehavior } from './services/range-input-behavior';

installRangeInputBehavior();

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
