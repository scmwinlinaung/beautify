import { createRoot } from 'react-dom/client';
import App from './App';
import './styles/global.css';

// No StrictMode: double-mounting effects would create/destroy a second WebGL
// context on every dev render.
createRoot(document.getElementById('root')!).render(<App />);
