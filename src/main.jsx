import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
// Inter, served from this site. The weight-only build is the same cut Google Fonts used to
// send; the `opsz` build would switch the big titles to the Display drawing.
import '@fontsource-variable/inter/wght.css';
import './styles/app.css';
import App from './App.jsx';

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>
);
