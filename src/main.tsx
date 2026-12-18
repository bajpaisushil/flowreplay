import { createRoot } from 'react-dom/client';
import '@fontsource-variable/inter';
import '@fontsource-variable/jetbrains-mono';
import './index.css';
import App from './App';
import { boot, initAutosave } from '@/persist/documents';
import { useStore } from '@/store';

if (import.meta.env.DEV) (window as unknown as { __fr: typeof useStore }).__fr = useStore;

// Load the last document (or create one) before first paint so the workspace opens straight into it.
boot()
  .catch(() => undefined)
  .then(() => {
    initAutosave();
    createRoot(document.getElementById('root')!).render(
      <App />,
    );
  });
