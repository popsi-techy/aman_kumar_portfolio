import { createRoot } from 'react-dom/client';
import '@fontsource/michroma';
import '@fontsource-variable/manrope';
import './styles/tokens.css';
import { Site } from './site/Site';

createRoot(document.getElementById('root')!).render(<Site />);
