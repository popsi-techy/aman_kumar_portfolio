// Archive of the Phase 1 options. Not part of the production build.
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/manrope';
import '../styles/tokens.css';
import './study.css';
import { AvatarStudy } from './AvatarStudy';

createRoot(document.getElementById('root')!).render(<AvatarStudy />);
