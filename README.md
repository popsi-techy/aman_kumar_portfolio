# Portfolio

Working on this with an AI assistant, or new to it? Read `AGENTS.md` first: the decisions so far, the lessons, and what is still missing.

## Change the words, name or email
Everything written on the site is in `src/content.ts`. The browser tab title and search description update from it too.

## Replace a mockup with a real screenshot
The three images in `public/work` are illustrative mockups with made-up data, and each card says so.
1. Put the image in `public/work`, for example `public/work/iga.png`. Remove any customer data first.
2. In `src/content.ts`, replace that project's `preview` with this. Leaving out `note` removes the mockup label:
   ```ts
   preview: { src: '/work/iga.png', alt: 'What the screen shows, in a sentence' },
   ```
Frames are 16:10; 2000 x 1250 px is ideal. Other shapes are cropped from the top left.
Add `focus: 'center top'` to change which part is kept, or `fit: 'contain'` to show all of it (for phone screens).

## Experience and education
Both are sample text. Replace `experience` and `education` in `src/content.ts`, then delete their `note` lines, which show "Sample details" on the page.
Roles go newest first. Roles with the same company name hang as joined cells; a gap is a change of company. `shelf` picks the picture. Three fit side by side.

The shelves are pictures made with the light tracer in `tools/shelves`: `scenes.mjs` holds the objects. To make them again, about 12 minutes in all:
`python tools/shelves/pictures.py folder`, then `node tools/shelves/render.mjs name folder 760 100` for each of `education`, `intern`, `fulltime` and `now`, then `python tools/shelves/develop.py folder src/assets/shelves 760 education intern fulltime now`. The screens show the images in `public/work`, so do this after replacing those.

## The immersive experience

The card under the hero opens it, and `/#immersive` links straight to it. It takes its projects, roles and education from the same `src/content.ts`, so there is nothing to write twice; its own few words are under `immersive` in that file.

- `src/immersive/Entry.tsx`: the card. `Immersive.tsx`: the Back and Contact buttons, the words and the scrolling.
- It is one flight: projects above the clouds, a dive to the street, one office building per company, the university in its grounds beside the road, and a climb back up to the contact words. `src/immersive/sides.ts` works that out from the content: roles in a row with the same company share a building, the later one a floor higher (two floors at most, so a third role there starts a new building).
- `src/immersive/world/`: the towers and street (`city.ts`), the offices, university and rotors (`places.ts`), the parked cars (`automobile.ts`), the plates and frames of the screens (`machine.ts`), the light, air and clouds (`air.ts`), the visor (`lens.ts`), and the flight path (`index.ts`).
- To draw the helmet again: `node tools/shelves/render.mjs visor-wide <folder> 1600 49`, then `python tools/shelves/develop.py <folder> src/immersive/assets 1600 visor-wide`, then `python tools/shelves/entry.py` for the card. For phones use `visor-tall` and 720. Allow about 20 minutes.

Without 3D graphics it shows the same stops as plain pictures. With reduced motion it cuts between stops.

## Footer links
Add an `href` to each entry in `closing.links` in `src/content.ts`, or delete the ones you don't want.

## Run and publish
- `npm install`, then `npm run dev` to work on it.
- `npm run build` writes the finished site to `dist`. Any static host can serve that folder at the root of a domain.

## Where things are
- `src/site`: the page itself
- `src/honeycomb`: the wall (WebGL2). Cells lift under the pointer only. The lava's colours are `lava()` and its movement `molten()` in `shader.ts`; the black stone is under "Honed black stone" and the white material under "Porcelain". `trace` sets how visible the joints are, fainter behind text
- `src/site/arrival.ts`: the opening. The wall's part is `open()` in `surface.ts`, where `/ 1.3` is the filling time in seconds. To remove it, delete the `loading` lines in `index.html`
- `src/site/theme.ts`: dark and light. Follows the system until the visitor uses the switch, then remembers. Colours for both are at the top of `src/styles/tokens.css`
- `src/assets/waggle-desk.webp` and `waggle-desk-night.webp`: the day and evening pictures shown until Waggle loads. Replace both if the room changes
- `src/muse`: Waggle (three.js, loaded after the page). The desk, laptop and wall decorations are in `props.ts`, the 15-second story is in `routine.ts`
- `src/muse/fur.ts`, `face.ts`, `headphones.ts`, `wings.ts`: Waggle's coat, eyes, headphones and wings. `solids` in `characters/waggle.ts` are the shapes the arms go round, and `press` marks where the coat flattens under them
- `src/muse/shadows.ts`: the sunlight. It comes through a window on the left (`throughWindow` sets the panes) and shadows get softer the further they fall. The light's position, colour and strength by day and night are in `stage.ts`. It replaces part of three.js's own shadow code, so look at Waggle again after updating three
- `src/muse/baked.ts` and `src/muse/textures/light-*.webp`: the room's soft light, worked out ahead of time by following it as it bounces around. After moving or resizing anything on the wall, shelf or desk, or changing `ambience.ts`, run it again (below)
- `src/muse/ambience.ts`: the window and lamp behind the camera, which light the scene and show up in its reflections
- `tools/surfaces.py`: draws the oak and wall pictures
- `mockups`: the pages the three mockup images were captured from, not part of the build
- `.previous/before-flight`: the immersive experience as one ruined street, before the flight
- `.previous/phase-5`: the site as approved before the typeface, hero, mockup and footer changes
- `fonts.html`, `muse.html`, `honeycomb.html`, `directions.html`: review pages, not part of the build. `honeycomb.html` was made for the earlier blue wall and its raised clusters no longer appear

To redo the room's light: with the dev server running, call `exportScene` from `tools/export-scene.js` in the page and save the result as `scene.json`, then run `node tools/bake.mjs scene.json . 64` and `python tools/bake.py .` (needs Python with numpy and Pillow; takes a few minutes).

If Waggle's look changes, replace the two stills in `src/assets` as well: they show while the 3D loads.

If the opening view of the flight changes, retake `src/immersive/assets/entry-street.webp` too: it is that view, seen on the entry card.
