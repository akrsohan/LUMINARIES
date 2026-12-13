import React from 'react';
import { env as transformersEnv } from '@xenova/transformers';

// SD-Turbo's CLIP tokenizer must be fetched from Hugging Face in production;
// otherwise Transformers.js may request a non-existent local /models path.
transformersEnv.allowLocalModels = false;
transformersEnv.allowRemoteModels = true;
transformersEnv.remoteHost = 'https://huggingface.co/';
transformersEnv.remotePathTemplate = '{model}/resolve/{revision}/';
transformersEnv.useBrowserCache = true;
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App';
import { ThemeProvider } from './contexts/ThemeContext';
import { AuthProvider } from './contexts/AuthContext';
import './styles/source.css';
import './styles/app.css';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <BrowserRouter>
      <AuthProvider><ThemeProvider><App /></ThemeProvider></AuthProvider>
    </BrowserRouter>
  </React.StrictMode>,
);
