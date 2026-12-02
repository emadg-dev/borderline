import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import {FpsReadout} from './components/FpsReadout';
import './index.css';

createRoot(document.getElementById('root')!).render(
  <>
    <App />
    <FpsReadout />
  </>
);
