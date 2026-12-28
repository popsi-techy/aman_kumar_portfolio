/** Everything 3D, loaded after the page itself. Import this file only dynamically. */
import { loadTextures } from './baked';

await loadTextures();
export { createMuse } from './Muse';
export { MuseView } from './MuseView';
export { invalidate } from './stage';
