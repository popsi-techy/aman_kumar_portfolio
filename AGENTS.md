# Handover: read this before changing anything

This is a personal portfolio for a UI/UX designer, built with an AI assistant over several rounds of feedback. This file holds what the code cannot tell you: what was asked for, what was decided and why, and what went wrong on the way. `README.md` holds the practical side: how to edit the words, replace pictures and rebuild the assets. Keep both up to date.

Last updated: 29 December 2026.

## Where it stands

Everything below is built. The production build passes.

| Part | State |
|---|---|
| Page: header, hero, projects, footer | First version approved in five phases. Fonts, hero, mockups, footer and themes changed since |
| Waggle the bee at a desk (hero, 3D) | Realistic version built, not confirmed by the owner |
| Honeycomb wall with lava in the joints | Realistic tile version built, not confirmed |
| Experience and education shelves | Built after a first version was rejected, not confirmed |
| Immersive experience (`/#immersive`) | Rebuilt as one flight, not confirmed |

"Not confirmed" means the owner has seen or been told about it and has not said yes or no. Do not record it as approved.

### Still needed from the owner

- Real name and contact email (`person` in `src/content.ts`)
- LinkedIn and resume links (`closing.links`)
- Real product screenshots, with customer data removed. The three in `public/work` are mockups
- Real roles, companies, dates, degree and university. All of these are made up now

Never fill these in with invented content. Until they arrive, keep the labels "Illustrative mockup, sample data" and "Sample details, to be replaced".

### Not tested

Safari, Chrome for the newest flight, real phones, and screen readers. Checks so far ran in headless Firefox on Windows, at desktop and phone sizes.

## What the owner wants

- **Distinctive, professional, not "AI-looking".** No unnecessary gradients, glass effects, random decoration, excess gloss, chrome or neon. Every element needs a purpose.
- **Realism, built the way a professional would.** Real light, reflection, depth and shadow. The immersive world may be dramatic but must look like film, not a game or sci-fi interface.
- **Research when unsure** instead of guessing.
- **An idea, not a box.** Experience and education first appeared as raised text cards and were rejected as "pretty basic". New sections should come out of Waggle's world.
- **Plain explanations.** Say what changed, what the trade-off is, and what was not tested.

They work by looking at the result and asking for the next change, often with screenshots. If they ask for a stop between phases, stop.

### Decisions to keep

- The mascot is **Waggle**, a honeybee with blue headphones, chosen over Tuft, Miller and Soot. Waggle looks the same everywhere. The cream face is smooth, with no fur; the rest is furry.
- In the hero, text is on the left and Waggle on the right, behind a desk. The laptop is always in front and the legs are hidden. The chair must not touch the wings.
- **Michroma** for display text, **Manrope** for everything you read. An earlier custom lettering was rejected.
- Dark and light modes. Dark is black stone with lava in the joints: golden and molten, "not too much glare". Light is white porcelain with a little blue reflection and a small yellow glow. Buttons are yellow.
- Lava stays inside the joints. Neighbouring tiles get only a very light reflection.
- Tiles lift **on hover only**, never by themselves, and lift fully wherever there is no text.
- A metallic wall was tried and undone. Do not bring it back.
- Header and footer belong to the page and are separated by a line, not black bars. The header stays at the top while scrolling (`src/site/Topbar.tsx`): the wall shows through at first, then it turns to frosted glass. The owner asked for glass here, so the rule against glass effects does not cover the header. Keep its tint strong enough for 4.5:1 text. It goes solid by itself if scrolling drops below 24 frames a second, as it did in headless Firefox (14 with glass, about 44 without, whatever the blur size). The caption under Waggle was removed as unnecessary.
- The loader (cells fill with lava, then a shockwave reveals the page) plays on every open and reload.
- Immersive: keep the sun, dust, helmet, a Back button and an always-visible Contact button. The reference was a robot-film point of view, but the helmet and world are original on purpose. Use no film names, marks or characters.

## How it is built

Vite, React, TypeScript and three.js, with no backend. Every word on the site is in `src/content.ts`. `README.md` lists the folders. `muse` is the code name for the mascot.

### The page

- `src/honeycomb`: the wall, one WebGL2 shader written by hand, no three.js.
- `src/muse`: Waggle. The room's soft light is worked out ahead of time (`tools/bake.mjs`) and stored as pictures.
- `src/site/Past.tsx`: the shelves. They are pictures from a small light tracer in `tools/shelves`.
- 3D code loads after the page, and each 3D part has a still picture behind it.

### The immersive flight

One journey, always towards the sun along -z:

1. **Sky:** projects above a sea of cloud. Plates fly up and lock into a screen carried by four rotors.
2. **Dive** through the cloud to the street.
3. **Street:** one office building per company. A later role at the same company is one floor up, so the visitor rises with the promotion. Two floors at most.
4. **University:** six columns, a dome, and the school name from the content file. It stands in its own grounds on the left, square to the street, with railings, trees, a gate and a path. Behind it are college buildings only: a clock tower and gabled halls. The road carries on past it. It first stood across the end of the road, and the owner said it "appears out of nowhere". A diagonal view with glass towers behind was turned down next, so keep it straight on and keep towers out from behind it.
5. **Climb** back above the clouds to the contact words. The owner found this "too sudden": it is now a slow rise and turn together, with twice the scrolling (`.stop.far` in `immersive.css`).

How the parts fit:

- `CAMPUS` in `places.ts` sets where the university stands and how far it is turned; `onCampus()` gives points relative to its porch. The flight passes under the bridge, then makes a full left turn through the gate. The education words are always on the right.
- `sides.ts` turns the content into buildings, floors and left or right. The subject takes one side and the words the other.
- Scroll becomes one number, `u`: 0 is the arrival, stop `i` is at `i + 1`. Stops may differ in height, so work out `u` from each stop's `offsetTop`, never from one shared height. `pose()` in `world/index.ts` places the camera from it.
- Every world material goes through `air(material, key, edit)` in `air.ts`, which adds haze and cloud. `key` must be unique for each different shader edit, or three.js reuses the wrong program.
- Only the sky and the towers use the detailed cloud (`seaPart`). Everything else uses a flat, cheap one (`thinSea`).
- `facade()` in `city.ts` reads only the instance matrix, so its boxes need world coordinates. Do not put them in a rotated group. Office towers go in through `Plan.towers`.
- Rooms use lamp light computed in the material, not real lights, which would slow the whole street.
- `lens.ts` adds bloom, streaks, grain and the helmet, and darkens the side with the words. `edge` on each view sets where that darkening starts.

## Lessons learned

**Speed**
- On integrated graphics, **triangle count** costs more than resolution. The immersive renderer lowers its own sharpness when frames get slow.
- Preparing shaders is what makes the first visit slow. Each extra material variant costs roughly a quarter of a second in Firefox. Reuse materials, and prefer `MeshStandardMaterial` over `MeshPhysicalMaterial` unless you need clearcoat or a special reflection strength.
- Measure loading cold and warm. A warm shader cache hides the problem.
- Film-style volumetric clouds were judged too heavy, so the cloud is a cheap surface the shader steps towards. A shortcut without the stepping smeared the clouds and left seams, and saved nothing.

**Shaders and geometry**
- Custom GLSL that calls the noise functions must be inserted at `void main() {`, not at `#include <common>`, or it lands before they are defined.
- Do not mirror geometry with a negative scale: it flips the lighting. Rotate it.
- `fwidth` spikes at jumps and draws glowing outlines. Take the derivative of a continuous coordinate.
- Fine relief sparkles in the distance. Fade it out.
- For small lettering use real transparency. `alphaTest` leaves jagged edges.
- `src/muse/shadows.ts` replaces part of three.js's own shadow code. Check Waggle after every three.js update.

**Design**
- A place needs an approach. Let people glimpse it, then pass its edge, gate and path before they arrive.
- A surface you fly through needs something on the far side of it. The cloud used to go from full fog to clear in one frame; `veil` in `air.ts` now thins it with height. Check frames very close together at any crossing.
- Never aim the camera at a fixed point it is about to pass: it swings round backwards. On the street the flight is steered by direction (`facing()` in `world/index.ts`). After changing the path, print the heading along it; stills can miss this.
- Keep bright things (lamps, frames, sun) out from behind the words. Moving the object works better than a darker overlay.
- A dark patch behind text looks like a hole unless its edge is very soft.
- Real proportions make buildings believable: here the columns are about nine diameters tall.

## How to check a change

There are no automated tests in the repository. These checks were done with temporary scripts driving headless Firefox:

1. `npm run build`, which also checks types.
2. Look at stills of every stop **and between stops**. Most faults were in the movement.
3. Text contrast: hide the words, measure the brightest pixels behind them, and aim for at least 4.5:1 on normal text.
4. Frames per second while scrolling, with nothing else running.
5. Reduced motion, keyboard only, Back and forward, the direct link `/#immersive`, and WebGL switched off.
6. 1440 × 900 and 390 × 844, in both themes.

Last results for the flight, in Firefox on a laptop with integrated graphics:

| | Desktop size | Phone size |
|---|---|---|
| Frames a second | 42 to 65 | 70 to 86 |
| Lowest contrast, normal text | 5.1:1 | 7.4:1 |
| Lowest contrast, large heading | 4.6:1 | 8.7:1 |

After the cloud was softened, a later run gave 58 to 76 once sharpness had dropped to 70%, but 29 to 36 on whichever stretch was scrolled first, before it dropped. That slow start is not solved.

Opening the flight took about 13 seconds on a cold first visit and 4 to 5 after that. The long first visit is the main known weakness.

## Earlier versions

`.previous` holds copies made before each large change, from before the project used git. They are not part of the build. From now on, git history does that job.

| Folder | What it is |
|---|---|
| `phase-5` | The approved site before fonts, hero, mockups and footer changed |
| `blue-wall-src` | The blue honeycomb wall |
| `lantern-src` | The lantern glow before the lava |
| `before-room`, `before-studio` | Waggle's earlier rooms |
| `before-experience` | Before experience and education |
| `before-immersive` | Before the immersive experience |
| `before-real-waggle` | Before the realistic bee, cars and buildings |
| `before-real-wall` | Before the realistic tiles |
| `before-flight` | The immersive experience as one street |

`muse.html`, `honeycomb.html`, `fonts.html` and `directions.html` are review pages from earlier rounds, also not part of the build.

## Rules for whoever works on this next

- This repository is public. Before committing, check for private details: emails, customer data in screenshots, names, keys.
- Commit and push only when the owner asks.
- Never publish invented personal details as real.
- Update this file when a decision is made, confirmed or reversed.
