import {createRoot} from 'react-dom/client';
import StudioAccess from './StudioAccess';
import './index.css';
import { prefersDarkStudio, applyStudioTheme } from './utils/theme';

applyStudioTheme(prefersDarkStudio());

createRoot(document.getElementById('root')!).render(<StudioAccess />);
