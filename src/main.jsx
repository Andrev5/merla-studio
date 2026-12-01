import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App.jsx';
import { StoreProvider } from './data/store.jsx';
import { UIProvider } from './components/ui.jsx';
import { elegirAdaptador } from './data/adapters/index.js';

const adaptador = await elegirAdaptador();
createRoot(document.getElementById('root')).render(
  <StrictMode>
    <UIProvider>
      <App adaptador={adaptador} StoreProvider={StoreProvider} />
    </UIProvider>
  </StrictMode>,
);
