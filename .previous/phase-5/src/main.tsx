import { createRoot } from 'react-dom/client';
import '@fontsource-variable/josefin-sans';
import '@fontsource-variable/manrope';
import './styles/tokens.css';
import { Site } from './site/Site';

createRoot(document.getElementById('root')!).render(<Site />);
