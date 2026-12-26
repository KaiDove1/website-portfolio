# Architecture

> **Living document.** This is the source of truth for how the site is built. Read it before changing
> structure, and update it in the same commit as any structural change (new page, new dependency,
> new convention). `CLAUDE.md` tells Claude Code to load this file at the start of every session.
>
> Last updated: 2026-12-25 (project write-ups and summaries rewritten in plain words). Before that, 2026-12-24
> (upgrade round: plain-WebGL background with a cursor tear, self-hosted font, share card and tab icon, top fade and
> scroll thumb, number keys, status line, project write-ups, role notes, row entrance).

## 1. What this is

A personal portfolio for Kai Dove, built as **one fixed, framed viewport**: the browser window is the outer
square, a 1px line inset from every edge is the inner square, a WebGL background fills it (currently the glitch
scanline orb, see §8), and the five
"pages" (Home, Projects, Experience, Info, Contact) swap *inside* the square. Nothing scrolls except page
content inside the frame. The layout is modelled on p5aholic.me (Keita Yamada); the code is original.

Fully static: no backend, no database, no router library. Deployed to GitHub Pages at
<https://kaidove1.github.io/website-portfolio/>. Because it lives in a subdirectory, every asset URL carries
the `/website-portfolio/` base path (see §9).

## 2. Branches

| Branch | State |
|---|---|
| `main` | The legacy Create React App site. Frozen. No longer deployed since 2026-10-16; waiting for the merge from `redesign`. |
| `redesign` | The v3 rebuild described here. Live on GitHub Pages since 2026-10-16; merges into `main` next. |
| `gh-pages` | Build artifact pushed by `npm run deploy`. Never edit by hand. |
| `master`, `old-version`, `WIP` | Historical. Ignore. |

Old components are still useful as content references: `git show main:src/components/<name>/<File>.jsx`.

## 3. Stack and why

| Piece | Choice | Why |
|---|---|---|
| Build / dev server | Vite 8 | Create React App is retired; Vite starts instantly and needs one config line. |
| UI | React 19, function components + hooks | Known already; a one-screen site needs nothing heavier (Next/Astro were considered and rejected). |
| Styling | Tailwind CSS v4 (utility classes in JSX) with tokens in `@theme` | Markup and styling in one file, no jumping between JSX and CSS. Tokens stay in one place. |
| Background | Plain WebGL, one full-screen fragment shader | Original GLSL: the glitch scanline orb (`GlitchBackground.js`, current) or the stippled-grain field (`NoiseBackground.js`). No library in between: the WebGL calls in `NoiseBackground.js` are the whole renderer. The old wireframe is kept as an alternative and is the only thing that still needs Three.js 0.186, which is loaded on demand (§8). |
| Type | Inter (variable; weights 200, 300, 400 and 600 are used), self-hosted with `@fontsource-variable/inter` | Free; Inter is the closest free geometric sans to the reference. Bundled so the font comes from the site's own address: no request to a third party, and the Latin file is preloaded. |
| Deploy | `gh-pages` package to GitHub Pages | Same as before; free, no server. |
| Visual checks | Playwright script in `scripts/` (not a dependency) | Screenshots every page/mode and runs behaviour checks; see §11. |
| Share card, tab icons | `scripts/share-card.js` (Playwright) writes them into `public/` | Drawn from the real shader and content.json, so the link preview and the icon match the site; see §11. |

Design reference notes and measurements: `inspiration.md`, section 3.

## 4. Repository layout

```
index.html                     Vite entry: meta (description, canonical, theme-color, Open Graph / Twitter card),
                               tab icons, pre-paint script that applies the saved theme, font preload,
                               <div id="root">, loads src/main.jsx
vite.config.js                 React plugin + Tailwind plugin + base: '/website-portfolio/'
package.json                   scripts: dev, build, preview, deploy
public/                        Copied verbatim into dist/: resume.pdf, images/ (project preview screenshots, WebP),
                               og.png (share card), favicon.svg, favicon.png, apple-touch-icon.png (tab icons).
                               Those four are written by scripts/share-card.js; never edit them by hand
scripts/screenshots.js         Playwright visual + behaviour harness (see §11)
scripts/share-card.js          Draws the share card and tab icons from the real shader and content.json (see §11)
src/
  main.jsx                     createRoot + StrictMode. Imports the Inter font CSS, styles/app.css and App
  App.jsx                      <ThemeProvider><Shell /></ThemeProvider>
  config.js                    BACKGROUND = 'glitch' | 'noise' | 'icosahedron' | 'none' (currently 'glitch')
  hooks/usePage.js             PAGES, usePage() (page id from the URL hash), pageHref(id)
  hooks/usePageKeys.js         Number keys 1 to 5 open the pages in nav order
  context/ThemeContext.jsx     theme (light|dark) state → <html data-theme> and the theme-color meta tags
  context/PreviewContext.jsx   hands Shell's preview setter to pages (useSetPreview)
  styles/app.css               THE ONLY stylesheet: Tailwind import, color tokens, dark: variant,
                               @theme block, base rules, the fade-top, rise and scrollbar-none utilities
  content/content.json         All copy and data (§6). Components never hardcode text
  components/
    shell/Shell.jsx            The fixed framed viewport: layers, background mounting, focus handling
    shell/SiteHeader.jsx       Name, label, vertical nav with the active-page dot and the number-key hints (top-left)
    shell/ThemeSwitch.jsx      LIGHT / DARK, rotated to read upward in the left gutter
    shell/QuickLinks.jsx       Icon links top-right inside the frame (site.quickLinks), inline SVG icons
    shell/EnterOverlay.jsx     First-load curtain ("Kai Dove  Portfolio") that fades out; plays once per visit
    shell/PageOutlet.jsx       Maps page id → page component, cross-fades on change, cues the row entrance,
                               resets scroll
    shell/PreviewLayer.jsx     Hovered project's screenshot, bottom-left in the frame, outside the blend
    shell/ScrollThumb.jsx      Scroll position marker on the frame's right-hand line
    pages/HomePage.jsx         Bio lines pinned bottom-right
    pages/ProjectsPage.jsx     Big-title list; a title unfolds the project's write-up (also exports TitleList,
                               shared with Experience)
    pages/ExperiencePage.jsx   Same list for work + education, with an optional one-line note per entry
    pages/InfoPage.jsx         Links, skills, achievements (three pinned blocks at xl, one column below)
    pages/ContactPage.jsx      Arrow links pinned bottom-right
    ui/ArrowLink.jsx           "{label} ↗" link + linkProps() (external / file / mailto rules)
    background/GlitchBackground.js       Scanline orb that tears and RGB-splits in bursts and next to the cursor
                                         (current); extends NoiseBackground
    background/NoiseBackground.js        Grain-field shader; also the shared plain-WebGL renderer, lifecycle and
                                         NOISE_GLSL helpers
    background/IcosahedronBackground.js  Rotating wireframe (alternative); the only file that imports three
  assets/                      Leftover images from the old site; nothing imports them (safe to delete)
ARCHITECTURE.md, CLAUDE.md     This file and the short rules for Claude Code
.env, .env.example             Leftover EmailJS keys from the old contact form; unused now
```

## 5. Runtime flow

**Boot.** `index.html` runs a tiny inline script that sets `data-theme` on `<html>` from
localStorage (falling back to the OS color scheme) *before* anything paints, then loads `src/main.jsx` →
`App.jsx` → `Shell`. StrictMode is on, so effects run twice in dev; anything that creates a resource must
clean it up (the background classes do).

**Page state.** There is no router library. `usePage()` reads the URL hash: `#/` is home, `#/projects`,
`#/experience`, `#/info`, `#/contact` are the others; anything else falls back to home. Nav links are plain
anchors to those hashes, so they work as links, in history, and when shared. A `hashchange` event re-renders.

**Theme.** `ThemeContext` holds `theme`, mirrors it to `<html data-theme>`, and exposes
`useTheme()` → `{ theme, isDark, setTheme, toggleTheme }`. Nothing is written
to localStorage until the visitor clicks a switch; until then the theme follows the OS setting live. CSS reacts
through the `dark:` variant and the `--surface` / `--ink` tokens; the shader is told separately via
`setTheme(isDark)` because WebGL cannot read CSS variables. The same effect copies `--surface` into the
`theme-color` meta tags, so a phone browser's toolbar follows the theme the visitor picked.

**Shell lifecycle.** Shell creates the background class named by `config.BACKGROUND` once (the wireframe class is
fetched first, see §8), calls `init()`, pauses it with `stop()` while the tab is hidden, and `dispose()`s on unmount.
After the enter overlay lifts, and on every page change, the in-frame scroller receives keyboard focus so arrow keys
and space scroll it. The overlay plays once per visit: its first showing sets `portfolio-entered` in sessionStorage,
and until the tab is closed a reload goes straight to the page. Under reduced motion it never shows.

**Page change.** `PageOutlet` keeps two slots: the current page in flow and the outgoing page lifted out of flow
with `absolute`, fading down and out over 400 ms. The new page does not fade in as one block: its rows fade up one
after another (600 ms each, 60 ms apart; the `rise` utility, §9), cued by `data-entered="true"` on the page's slot
two frames after it mounts. On first load the cue waits until the curtain starts to lift, so the same cascade plays
as the page is revealed. The scroller resets to the top on each change. The nav dot moves to the new page.

**Keyboard.** Number keys 1 to 5 open the pages in `nav` order (`usePageKeys`, called by `SiteHeader`, which prints
the same numbers beside the nav). The hook only sets the hash, so everything above applies unchanged. A key is
ignored while Ctrl, Alt or the Command/Windows key is held, while it auto-repeats, and while focus is in a text
field. On the Projects page, Enter or Space on a title unfolds its write-up and Escape folds it away.

## 6. The frame: layers and the blend trick

```
┌──────────────────── viewport = Shell root (fixed inset-0) ──────────────────────┐
│ ← --pad →                                                                       │
│   ┌──────────── frame: 1px line (inner square) ────────────────────────────┐    │
│   │   canvas host (same inset) → the config.js background draws here      │    │
│   │                                                                        │    │
│   │   Kai Dove / label / nav   at 2 × --pad     quick-link icons, top-right│    │
│   │                                                 page content           │    │
│   │                                             (right-aligned lists,      │    │
│   │                                              bio or links bottom-right)│    │
│   └────────────────────────────────────────────────────────────────────────┘    │
│ LIGHT DARK reads upward in the left gutter;  © bottom-left, status bottom-right │
└─────────────────────────────────────────────────────────────────────────────────┘
```

| z | Element | Classes that matter |
|---|---|---|
| 0 | canvas host | `absolute inset-(--pad) *:size-full` |
| 10 | page layer (`<main>`) | `absolute inset-0 mix-blend-difference text-white`; inside it the scroller `overflow-y-auto overflow-x-hidden scrollbar-none fade-top` (plus the fade stops and scroll padding described below) with a `relative min-h-full grid` inner box |
| 15 | preview layer | `absolute left/bottom-[calc(var(--pad)*2)] w-[min(30vw,520px)] hidden xl:block pointer-coarse:hidden`, no blend so photos keep their colors |
| 20 | gutter masks | two opaque `h-(--pad) bg-surface` strips, top and bottom, so scrolled content never shows in the gutters |
| 30 | frame | `absolute inset-(--pad) border border-white/50 mix-blend-difference pointer-events-none` |
| 30 | scroll thumb | a wrapper with the frame's inset; the bar is `absolute -right-px w-[3px] bg-ink`, **not** blended (see below) |
| 40 | header, switch, quick links, copyright, status line | all `mix-blend-difference text-white`; the copyright and the status text at 65 % opacity |
| 50 | enter overlay | `fixed inset-0 bg-surface text-ink` |

Rules, and why they exist:

- `[--pad:max(20px,4vmin)]` on the Shell root defines the inset once; children use `inset-(--pad)` and
  `calc(var(--pad)*2)` for text blocks.
- The root has `isolate` **and** an opaque `bg-surface`. The difference blend subtracts the element from its
  backdrop: white text reads near-black on the light surface (|255 − 230|) and near-white on the dark one
  (|255 − 13|), and a 50 % white line reads the same mid-grey in both. Remove either class and light-mode text
  turns white. Every page component therefore uses *no* color classes at all.
- Page roots are `relative min-h-full w-full` inside a one-cell grid, so blocks pinned with `absolute bottom-…`
  measure against the full frame, not a collapsed box.
- Below `xl`, page content stays right-aligned and every row keeps `max-w-[calc(100%-120px)]` so the rows that
  share height with the nav column on phones never run into it (the reference makes the same compromise).
- The top of the scroller is masked (`fade-top`, `app.css`): nothing shows above `--fade-from`
  (`2 × --pad + 28px`, the lower edge of the corner icon) and everything shows below `--fade-to`
  (`2 × --pad + 90px`, or `+ 118px` at `xl`; just above the line where page content starts, `+ 96px` / `+ 125px`).
  A scrolled row dissolves before it reaches the name or the icon, and a page at rest is not faded at all. The mask
  belongs to the scroller's box, so it stays put while the content moves under it. The scroller's `scroll-pt` (the
  content start line) and `scroll-pb` (`2 × --pad`) keep a row that is tabbed to, or scrolled into view, out of the
  fade and out of the bottom gutter.
- The scroll thumb is the one piece of chrome that is not blended. The frame line is 50 % white under `difference`,
  which always comes out the same mid grey; a blended white bar on top of it would come out that grey too and
  vanish. `bg-ink` gives it the text color in both themes. Its length is the share of the page in view (never under
  24px), it fades out on pages that fit, and it takes no pointer events: it shows position, it is not a control.
- Gutter text (copyright, status) is white at 65 % opacity: about 5 : 1 against the light surface under the blend.
  The 50 % it used to have measured about 3.2 : 1, below the 4.5 : 1 minimum for small text.

## 7. content.json schema

```
site:        { name, label, copyright, status?,               // status = line in the bottom-right gutter
               enter: { name, word }, theme: { light, dark },
               labels: { github, demo, close, quickLinks },     // github, demo = project link labels; close = the
                                                                // write-up's Close control; quickLinks = aria-label
               quickLinks: [{ label, href | file, icon }] }     // top-right icons, in display order
nav:         [{ id: 'home'|'projects'|'experience'|'info'|'contact', label }]   // order = number keys 1 to 5
home:        { bio: string[] }                               // one short line per entry
projects:    [{ id, name, year: string|null, stack, summary, preview?, details[], demoUrl, githubUrl }]
                                                             // preview = image path in public/
experience:  [{ title, org, period, kind: 'work'|'education', note? }]   // newest first; note = one sentence
info:        { headings: { links, skills, achievements },    // aria-labels only, never shown
               links: [{ label, href } | { label, file, download }],
               achievements: [{ title, detail }],
               skills: [{ label, items: string[] }] }
contact:     { links: [{ label, href }] }
```

Rendering rules: a project title is a button that unfolds `details` (one paragraph per entry) under its row and
folds it away again; Escape and the Close control under the write-up (`site.labels.close`) fold it too. One project
is open at a time, and while one is open the other rows dim to 25 % until hovered or focused. A project with no
`details` gets a plain-text title. The info line is `year / stack` (year omitted when null) followed by an arrow
link for each of `demoUrl` (labelled `site.labels.demo`) and `githubUrl` (`site.labels.github`). A project's
`summary` is passed to `TitleList` as `note` and opens under the info line on hover or keyboard focus (always open
on touch screens, via `pointer-coarse:`); it stays open while the write-up is. On the same hover/focus a `preview`
image is shown by `PreviewLayer` (xl and fine pointers only), cleared on leave, blur and page change; the Projects
page fetches those images as it mounts, so the first hover already has them. An experience entry's optional `note`
is passed as `caption`: one lighter line that always shows under the info line. `site.status`, when not empty, is
printed in the bottom-right gutter after a square marker; leave it empty or remove it to show nothing.
`ArrowLink.linkProps()` decides link attributes: `http(s)` → new tab with
`rel="noopener noreferrer"`, `file` → `import.meta.env.BASE_URL + file` with `download`, `mailto:` → neither.
Quick links render icon-only: `icon` picks an SVG from `ICONS` in `QuickLinks.jsx`, `label` becomes the link's
`aria-label`, and an `icon` with no entry falls back to the label as text so a link is never invisible.

## 8. Background classes

`BACKGROUND` in `src/config.js` picks the class; `'glitch'` is the current setting. `'none'` mounts nothing (the
canvas host stays empty and the frame shows the plain surface).

The two shader backgrounds are plain WebGL: `NoiseBackground.js` holds the whole renderer (one shader program, one
triangle that covers the canvas, one draw call per frame) and no library sits in between. Only
`IcosahedronBackground` uses Three.js. Shell loads that class with a dynamic `import()`, so `three` builds into a
chunk of its own that is downloaded only while `BACKGROUND = 'icosahedron'`. Delete that file and the `three`
dependency if the wireframe is dropped for good.

`GlitchBackground` extends `NoiseBackground` and overrides only `fragmentShader()` and `usesPointer()`, so the
lifecycle, resizing, uniforms (`uTime`, `uResolution`, `uDark`, `uStyle`, `uSeed`, `uGrain`, `uPointer`, `uTear`) and
disposal live in one place. A shader declares the uniforms it wants; one it leaves out is simply never set. The hash,
value-noise and fbm GLSL is exported from `NoiseBackground.js` as `NOISE_GLSL` and spliced into both shaders.

All classes expose the same lifecycle so `Shell` can mount any of them:

| Method | Does |
|---|---|
| `new X(containerEl)` | Binds handlers once so `dispose` removes the same references. |
| `init()` | Creates the canvas and what draws on it (a WebGL program for the shaders, a Three.js renderer for the wireframe) inside the container, observes the container with `ResizeObserver`, draws one frame, starts the loop. Guards double init and missing WebGL (frame stays empty). The shader classes rebuild their program if the browser drops and restores the WebGL context. |
| `setTheme(isDark)` | Recolors. Glitch: theme ink over surface per channel. Noise: dark-grey dots on light, light-grey on dark. Wireframe: `0x666666`/`0xcccccc`. |
| `setStyle(isMono)` | Nothing calls it since Monospaced mode was removed; kept for a future toggle. Glitch: bar ends snap to a column grid, no colour split. Noise: samples the field on a 50×50 grid. Wireframe: no-op. |
| `start()` / `stop()` | rAF loop control; `start` is idempotent; never runs under `prefers-reduced-motion` (one static frame instead). The shader classes draw at most 30 frames a second. |
| `dispose()` | Cancels rAF, disconnects observers and listeners, disposes GPU objects, forces context loss, removes the canvas. |

**What it costs.** The shader classes skip any animation frame that arrives less than 1/30 s after the last one
they drew: the art changes 10 to 12 times a second, so drawing at 60 or 120 fps only spent GPU time and battery.
The drawing buffer is capped at 1.5× the device pixel ratio, which is read again on every resize so a window
dragged to another screen stays right.

**How the glitch orb works** (plain-language notes at the top of `GlitchBackground.js`): the frame is cut into
6px rows, each half bar and half gap; bar lengths follow a round envelope (centre about 40 % across, 52 % down,
radius 0.36 of the shorter side) stretched and swayed by slow value noise and broken into segments, so the rows
read as an orb made of scanlines. Time is cut into 0.1 s slots and about 14 % of slots are bursts: bands of rows
tear sideways, red and blue are sampled further apart (chromatic split), and a few square cells (10 per short side)
flash as scanlined slabs. A soft tracking band rolls down every 9 s and a sparse speckle reseeds 12×/s. Coverage
is capped at 30 % ink so the difference-blended text stays legible; the surface/ink greys are mirrored from
`app.css` because WebGL cannot read CSS variables.

**The cursor tears it too.** While the pointer moves, `uTear` rises (full strength after about 140px of travel);
once it rests the value fades, to about a third in 0.35 s. `uPointer` carries the position. Inside a soft ellipse
around the cursor (0.30 of the frame's shorter side to the left and right, 0.085 above and below) the shader shifts
row pairs sideways and widens the colour split, with new random jumps 12 times a second. A finger on a touch screen
is ignored (it is scrolling, not pointing), and nothing reacts under reduced motion or while the tab is hidden.
`usesPointer()` decides whether a class listens for the pointer at all; the grain field does not.

**How the noise field works** (explained in plain language at the top of `NoiseBackground.js`): one full-screen
triangle; for every pixel the shader computes a *density* from a large feathered disc (centre near 75 % across and
30 % down, radius ≈ 0.62 of the shorter side) with a gentle rim band, multiplied by hand-written value-noise
fbm and drifted over a 75 s loop; then each pixel rolls a hash and is painted only when the roll falls under
the density, which produces stippled grain instead of a smooth gradient. The seed steps 12 times per second
so the grain shimmers subtly. Pixel ratio is capped at 1.5, there are no render targets and one draw call.

## 9. Conventions

**Styling (Tailwind v4)**
- Utility classes in JSX only. No per-component CSS files. Comments at the top of each component explain what it
  renders, what data it reads and anything non-obvious. No per-component Markdown.
- Colors live only in `styles/app.css`: `--surface` and `--ink` per theme, exposed as `bg-surface` / `text-ink`.
  Page components set no colors at all (they inherit white under the blend). Pure white/black utilities are
  allowed only under blend modes (`text-white`, `border-white/50`).
- `dark:` keys off the `<html>` attribute, not the OS, via `@custom-variant` in `app.css`.
- Arbitrary values are fine (`inset-(--pad)`, `top-[calc(var(--pad)*2)]`, `duration-[900ms]`,
  `[text-box:trim-both_cap_alphabetic]`). Promote a combination to `@utility` in `app.css` after its third use.
- The custom utilities in `app.css` are `fade-top` (the scroller's top mask, §6), `rise` (row entrance, next point)
  and `scrollbar-none`.
- Row entrance: every row a page shows carries `rise` plus its place in the queue as an inline custom property,
  `style={{ '--i': index }}`. A row starts transparent and 10px low and fades up once an ancestor has
  `data-entered="true"` (PageOutlet sets it, §5), `--i × 60 ms` after the first row. This is the one place an inline
  style is used: a per-row number cannot be a static class. `rise` owns the element's `opacity`, `translate` and
  `transition`, so any other opacity effect goes on a wrapper inside the row (TitleList's dimming does this). A new
  page must mark its rows, or they appear without the cascade.
- Blocks that open and close (a project's note and write-up) animate `grid-template-rows` between `0fr` and `1fr`
  around a clipped child. A closed block that contains links or buttons is also `inert`.
- Tailwind scans `src/` only (`source("../")` in `app.css`), so class-like strings in Markdown or comments at the
  root never leak into the CSS. Keep class strings whole (no runtime concatenation of fragments).
- Class order: layout → box → typography → color → effects → transitions → responsive and state variants.
- Mobile-first breakpoints: base = phones, `sm:` 640, `md:` 768, `xl:` 1280. Hover styles use `hover:` (already
  pointer-only in v4). Everything that moves also gets `motion-reduce:transition-none` or a reduced-motion check.
- The "Tailwind CSS IntelliSense" VS Code extension shows the CSS for every class on hover; use it.

**Content**
- All copy and data in `src/content/content.json` (§7). Adding a page means adding its data first.
- A project's `summary` is one plain sentence saying what the thing is or does, in words a visitor outside the
  field can follow; it is the first thing read on hover and is always shown on touch screens. Technical names
  belong in the stack line and the write-up.
- Project write-ups (`projects[].details`) are plain sentences in the first person ("we" where the work was a
  team's), one short paragraph per entry. They open under the summary, so they add to it rather than repeat it.
  They state only what Kai has confirmed: reword freely, but add no claim, number or outcome.
- Files in `public/` are referenced through `import.meta.env.BASE_URL`, never as a bare `/` path.

**Components**
- Function components, default export, folder per role (`shell/`, `pages/`, `ui/`, `background/`), PascalCase `.jsx`.
- Every page component returns `<div className="relative min-h-full w-full">…</div>` and reads content.json itself.
- Icons are inline SVG components (`fill="currentColor"`, `aria-hidden`) picked by an `icon` key from content.json
  through an `ICONS` map; no icon library. They live in `QuickLinks.jsx` until a second component needs them, then
  move to `ui/`. Brand paths come from Simple Icons (CC0). currentColor is what lets them blend like the text.
- Accessibility: `aria-current="page"` on the active nav link (which also leaves the tab order while invisible),
  `aria-pressed` on the switch buttons, `aria-label` on lists, `aria-expanded` and `aria-controls` on project titles,
  `aria-keyshortcuts` on the nav links, a visible `focus-visible` ring on every control.
- The page shortcuts are single number keys with no way to switch them off, which WCAG 2.1.4 (Character Key
  Shortcuts) asks for. Accepted for now: the site has no text input, a stray key only changes page, and
  `usePageKeys` already ignores keys typed into a field. Add an off switch before adding a form, a search box or
  more shortcuts.

## 10. Recipe: adding a page

1. Add its data under a new key in `src/content/content.json` and an entry in `nav` (`{ id, label }`). Its place
   in `nav` is also its number key (§5).
2. Add the id to `PAGES` in `src/hooks/usePage.js`.
3. Create `src/components/pages/<Name>Page.jsx` returning the standard page root; use `TitleList` from
   `ProjectsPage.jsx` for list pages or pin blocks with `absolute` + `calc(var(--pad)*2)` like Home/Contact.
   Give each row `rise` and its `--i` (§9); `TitleList` already does.
4. Register it in `COMPONENTS` in `src/components/shell/PageOutlet.jsx`.
5. Update §4 and §7 of this file, then run the screenshot script.

## 11. Build, verify, deploy

| Command | Effect |
|---|---|
| `npm run dev` | Dev server at <http://localhost:5173/website-portfolio/> |
| `npm run build` | Production bundle in `dist/` (gitignored) |
| `npm run preview` | Serves `dist/` locally |
| `node scripts/screenshots.js [name]` | Builds, serves, screenshots every page in light/dark and phone/tablet sizes into `screenshots/<name>/`, clicks through the nav and switches, and prints a JSON summary. One-time setup: `npm install --no-save playwright && npx playwright install chromium` (Playwright is not in package.json, so any later `npm install` removes it; run the first half again). It is an ES module (`import`, not `require`) because package.json sets `"type": "module"`. |
| `node scripts/share-card.js` | Redraws `public/og.png` (the 1200×630 share card) and the tab icons (`favicon.svg`, `favicon.png`, `apple-touch-icon.png`) from the glitch shader, `site.name`, `site.label` and the canonical address in `index.html`. Same Playwright setup as above. Run it after changing any of those and commit the four files. |
| `npm run deploy` | Build, then push `dist/` to the `gh-pages` branch. Only when explicitly asked. |

Expected harness checks: one canvas (zero while `BACKGROUND = 'none'`; WebGL "GPU stall due to ReadPixels" console
warnings come from the screenshots themselves and are harmless), overlay gone, active nav item invisible (dot shown), `#/projects` after
clicking Projects, dark applied and persisted after clicking, focus reaches the nav after a few Tabs, the
body never scrolls while the frame does, stored preferences apply on load, one canvas under reduced motion (zero
while `'none'`), the quick link opens in a new tab, and `quickLinksOverlap` reads `clear` for every page at
1440×900, 1280×720 and 390×844. Since 2026-12-24 also: `hashAfterKey3` is `#/experience` and `hashAfterCtrl1` is
still `#/experience`; `statusLine` is `shown` (`not set` while `site.status` is empty); `scrollThumb` reads
`scrolling page: shown=true moves=true; fitting page: shown=false`; `topFade` is true; `projectOpened` reads
`expanded=true inert=false open=true` and `projectClosed` reads `expanded=false inert=true open=false`; `curtain`
reads `first load: true; reload: false`; and `rowsEntered` shows every row arrived on every page (`6/6` for
Projects, and so on).

`base: '/website-portfolio/'` in `vite.config.js` is what makes the subdirectory work. The main chunk is about
267 KB minified (85 KB gzipped) now that the shader backgrounds need no library; it was about 784 KB (212 KB) while
Three.js was part of it. `three` sits in a separate chunk of about 527 KB (131 KB gzipped) that is fetched only for
the wireframe option, and it is what Vite's "chunk larger than 500 kB" build warning now refers to.

## 12. Roadmap

| Item | Status |
|---|---|
| Vite scaffold, tokens, theme context | Done 2026-10-14 |
| Framed shell: frame, masks, header with dot nav, rotated switch, copyright, enter overlay, page transitions | Done 2026-10-15 |
| Five pages from content.json | Done 2026-10-15 |
| Original grain-field shader, light/dark/mono | Done 2026-10-15 (mono removed 2026-11-11) |
| Screenshot harness and behaviour checks | Done 2026-10-15 |
| Top-right quick links (GitHub icon) | Done 2026-10-15 |
| More socials / cool things in `site.quickLinks` (each needs an SVG in `ICONS`) | Owner |
| Fill in `year` for MedQuery and Beli in content.json | Owner |
| Decide whether `inspiration.md` is committed or ignored | Committed 2026-10-18 |
| Delete unused `src/assets/*` and the leftover `.env` files | Owner |
| First `npm run deploy` from `redesign` | Done 2026-10-16 |
| Merge `redesign` into `main` | When Kai says so |
| Shader backgrounds on plain WebGL (Three.js on demand only), 30 fps cap, cursor tear | Done 2026-12-24 |
| Self-hosted Inter, tab icon, share card and Open Graph tags | Done 2026-12-24 |
| Top fade and scroll thumb, number keys, status line, project write-ups, role notes, row entrance, curtain once per visit | Done 2026-12-24 |
| Project write-ups and summaries rewritten in plain words | Done 2026-12-25 |
| Confirm the wording of `site.status`; write `experience[].note` for the roles that have none | Owner |

## 13. Decision log

- **2026-10-14. Rebuild from scratch rather than restyle.** CRA is retired, the old code was a YouTube template whose
  global CSS fought the new design, and nearly all content was already in JSON.
- **2026-10-14. Vite + React, not Next.js or Astro.** A one-screen static site needs no server rendering or routing.
- **2026-10-15. Tailwind v4 instead of plain CSS files.** Kai found switching between JSX and CSS files hard to follow.
- **2026-10-15. Pages inside the frame, hash-based page state, no router library.** The reference keeps everything
  inside the square; hashes work on GitHub Pages without a 404 fallback and keep links shareable.
- **2026-10-15. Original noise-field shader as the default background**, with the old icosahedron kept behind the
  `config.js` switch. The reference's code is private; this is an independent implementation of the same idea.
- **2026-10-15. Contact is links only.** The EmailJS form was dropped to match the reference's minimal contact page.
- **2026-10-15. Monospaced mode** switches the whole site to JetBrains Mono and tells the shader to quantize its field.
  **Removed 2026-11-11** at Kai's request: the switch is Light / Dark only and JetBrains Mono is no longer loaded.
- **2026-10-15. Theme follows the OS until the visitor chooses.** Nothing is persisted on first visit.
- **2026-10-15. Background switched off for now** (`BACKGROUND = 'none'`). Kai wanted a plain frame; the shader
  classes stay in the repo so switching back is one line.
- **2026-10-15. Quick links: icons only, top-right inside the frame, GitHub first.** Kai chose this over text in the
  top gutter. The Info page's skills block moved down to nav level at xl (+125px, the TitleList offset) to clear the
  corner. Scrolled titles may pass under the icon, the same way they pass under the name.
- **2026-10-18. Project summaries open on hover, inline under the info line.** Kai wanted a short preview of what a
  project is without leaving the site. Inline (grid rows 0fr → 1fr) was chosen over a floating tooltip because it
  needs no positioning and works with keyboard focus; touch screens show every summary since they cannot hover.
- **2026-10-18. Screenshot previews in their own unblended layer.** Inside the `difference`-blended page layer a photo
  renders as a negative, so the image sits at z 15 in the Shell, fed through `PreviewContext`, pinned in the empty
  bottom-left of the frame. A static screenshot (Kai supplied nok108.com's front page) rather than a live iframe:
  light, fast, and immune to sites that refuse framing. Retake it when that site's front page changes.
- **2026-10-18. Gutter masks fully opaque** (were 90 %). Kai did not want scrolled titles faintly visible in the
  gutters; content now disappears cleanly at the frame line.
- **2026-10-19. Background back on, as an original glitch shader.** Kai asked for "some cool abstract glitchy thing in
  the back". A scanline orb with burst tearing, RGB split and block corruption, capped at 30 % ink for legibility.
  It subclasses `NoiseBackground` instead of copying its lifecycle; the grain field stays one config switch away.
- **2026-12-24. Upgrade round.** Kai was shown a board of drawn options (coded 1A to 9C) and said to build what
  seemed best; the entries below are those picks, each with the reason it won.
- **2026-12-24. Scrolled rows fade out at the top (9B)** instead of passing under the name and the icon. Replaces the
  2026-10-15 note that scrolled titles may pass under the icon: a title ran straight through the GitHub icon and
  made it hard to read and to hit. A mask on the scroller was chosen over moving the icon or adding an opaque bar,
  because it changes nothing while a page is at rest.
- **2026-12-24. Scroll thumb on the frame line (3A).** The native scrollbar is hidden, so nothing said a list went on
  below the frame. The line that is already there carries the marker; no new element enters the layout. It is an
  indicator only. Why it is `bg-ink` and not blended: §6.
- **2026-12-24. Shader backgrounds drawn with plain WebGL; Three.js only on demand.** The library was 520 KB of the
  784 KB bundle and the shaders used one triangle of it. Checked by pinning the clock and the random seed and
  comparing old against new at 20 moments in both themes: no pixel differed. Frames are capped at 30 a second
  because the art steps 10 to 12 times a second.
- **2026-12-24. The orb tears next to the cursor (6B).** A local version of the burst tear that is already there,
  chosen over a whole-orb reaction so text over the orb stays readable. Off for touch and reduced motion.
- **2026-12-24. Inter is self-hosted** (`@fontsource-variable/inter`, the weight-axis build). No request to Google
  when the page loads, and one preloaded file instead of a stylesheet and then a font. The build with the optical
  size axis was left out on purpose: it would swap the big titles to the Display cut and change their look. Every
  text box was measured before and after; none moved.
- **2026-12-24. Share card and tab icon are generated (8).** `scripts/share-card.js` renders the real shader, the name
  and the label into `public/og.png`, and draws the icon (seven scanline bars in an orb outline) on a grid that
  stays crisp at 16px. Generated rather than drawn by hand so neither can drift from the site; the card uses the
  dark theme, as on the board.
- **2026-12-24. A project title unfolds its write-up (1A)** instead of opening the app. `details` had been in
  content.json unused; the row is where a visitor is already looking, so no detail page or overlay was added. The
  link to the running app moved to the info line.
- **2026-12-24. A line under each role (2B)**, always shown, from `experience[].note`. Only entries whose line
  could be taken from Kai's own copy have one (co-founder, research assistant, degree); nothing was invented for
  the others.
- **2026-12-24. Number keys switch pages, numbers printed beside the nav (5A).** The hint text from the drawing was
  dropped: the numbers say it, and the gutter spot went to the status line. The WCAG 2.1.4 caveat is in §9.
- **2026-12-24. Status line in the bottom-right gutter (4B)**, from `site.status`, mirroring the copyright. The
  wording was a first guess and is Kai's to confirm (§12).
- **2026-12-24. Rows enter one after another (7B)** instead of the page fading up as a block, and the curtain plays
  once per visit instead of on every load, which had added about 1.5 s to each reload.
- **2026-12-25. Project write-ups rewritten as plain sentences.** They were résumé bullets ("Engineered…",
  "Architected…") that nobody saw until 1A put them on the page, and Kai asked for plainer words. Each one was
  rewritten from the facts already in it. No claim was added, only short definitions of terms (NDVI, the Dice
  coefficient, embeddings), and filler with nothing behind it ("scalable", "actionable", "enabling data-driven …
  planning") was dropped. A second reader then checked every sentence against the original, and wording that went
  past it was pulled back (MedQuery is described as searching, not as writing answers). The rule for future edits
  is in §9.
- **2026-12-25. Three project summaries rewritten in plain words** (MedQuery, Crop Yield, Brain Tumor). They were
  labels ("RAG-based semantic search…", "CNN pipeline…", "U-Net segmentation…") and are the first thing a visitor
  reads. Each now says what the thing does; the terms they dropped stay in the stack line and the write-up. Two
  write-up openings that the new summaries would have repeated were cut. The other three summaries were already
  plain and were left alone.

## 14. Known gaps

- Project `year` is null for two projects (MedQuery, Beli), so their info line shows only the stack.
- `src/assets/*` (four files) and `.env` / `.env.example` are unused leftovers awaiting deletion.
- GitHub and LeetCode live stats from the old site are not part of v3; the numbers live as text in `info.achievements`.
- No automated unit tests; verification is the screenshot harness plus manual checks in the browser.
- `experience[].note` is filled for three entries only; the other five show no line until Kai writes one.
- `site.status` holds a first-guess wording that Kai has not confirmed.
- The number-key shortcuts cannot be switched off (§9), and the scroll thumb cannot be dragged.
- A browser may break a line after any hyphen, so a short name such as U-Net can split across two lines at some
  widths (the Brain Tumor stack line does on phones).
