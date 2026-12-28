import { createRoot } from 'react-dom/client';
import '@fontsource-variable/manrope';
import '../styles/tokens.css';
import './prototype.css';
import { MusePrototype } from './MusePrototype';

createRoot(document.getElementById('root')!).render(<MusePrototype />);
