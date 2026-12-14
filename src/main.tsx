import {createRoot} from 'react-dom/client';
import StudioAccess from './StudioAccess';
import './index.css';
import { prefersDarkStudio, updateStudioFavicon } from './utils/theme';

function syncFavicon() {
  updateStudioFavicon(prefersDarkStudio());
}

syncFavicon();
window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', syncFavicon);

createRoot(document.getElementById('root')!).render(<StudioAccess />);
