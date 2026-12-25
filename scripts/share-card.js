/*
 * Draws the link-preview card and the tab icons from the site's own content and shader, so
 * they cannot drift from the site:
 *   public/og.png                1200x630, the picture LinkedIn / Slack / iMessage show for a shared link
 *   public/favicon.svg           the tab icon
 *   public/favicon.png           32x32, for browsers that do not take SVG icons
 *   public/apple-touch-icon.png  180x180, for iOS home screens
 *
 * The card is the dark theme's frame with the name and label set large, the site's address,
 * and one still of the glitch orb drawn by the real fragment shader at a pinned time and seed
 * (so the picture is the same on every run). The address comes from the canonical link in
 * index.html. Re-run after changing site.name or site.label, the address, or the shader:
 *   node scripts/share-card.js
 * Needs Playwright, like scripts/screenshots.js (see that file for the one-time install).
 */
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import GlitchBackground from '../src/components/background/GlitchBackground.js';

let chromium;
try {
  ({ chromium } = await import('playwright'));
} catch {
  console.error('playwright is not installed. Run: npm install --no-save playwright && npx playwright install chromium');
  process.exit(2);
}

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PUBLIC = path.join(REPO, 'public');
const { site } = JSON.parse(fs.readFileSync(path.join(REPO, 'src/content/content.json'), 'utf8'));
const canonical = /<link rel="canonical" href="([^"]+)"/.exec(fs.readFileSync(path.join(REPO, 'index.html'), 'utf8'));
if (!canonical) {
  console.error('index.html has no <link rel="canonical">; the card prints that address.');
  process.exit(1);
}
const address = canonical[1].replace(/^https?:\/\//, '').replace(/\/$/, '');
const font = fs.readFileSync(path.join(REPO, 'node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2')).toString('base64');
const esc = (text) => String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

// The dark theme's colours (app.css: surface 5%, ink 95%) and the frame line, which the site
// draws as 50% white under a difference blend and therefore always lands on mid grey.
const SURFACE = '#0d0d0d';
const INK = '#f2f2f2';
const LINE = '#808080';

// ---------- the tab icon: the orb as seven scanlines on the dark surface ----------
// Drawn on a 32-unit grid with 2-unit bars and 2-unit gaps, every edge on an even unit, so
// each bar is a whole row of pixels at 32px and still at the 16px a browser tab uses (on odd
// units the bars would straddle two pixel rows there and blur into a grey disc).
const ICON_ROWS = [12, 20, 24, 28, 24, 20, 12];
const iconSvg = (size) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"${size ? ` width="${size}" height="${size}"` : ''}>
  <rect width="32" height="32" fill="${SURFACE}"/>
  <g fill="${INK}">
${ICON_ROWS.map((width, row) => `    <rect x="${16 - width / 2}" y="${2 + row * 4}" width="${width}" height="2"/>`).join('\n')}
  </g>
</svg>
`;

// ---------- the card ----------
const CARD = { width: 1200, height: 630, inset: 28 };
const FRAME = { width: CARD.width - CARD.inset * 2, height: CARD.height - CARD.inset * 2 };
// The shader keeps the orb left of centre, where the card has its text. A canvas twice as wide
// as the frame, cropped by the frame, moves the orb to the right without touching the shader.
const CANVAS_WIDTH = FRAME.width * 2;
const STILL = { time: 30, seed: 42 };

const cardHtml = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><style>
@font-face { font-family: "Inter Variable"; font-weight: 100 900; src: url(data:font/woff2;base64,${font}) format("woff2"); }
html, body { margin: 0; }
body { width: ${CARD.width}px; height: ${CARD.height}px; position: relative; overflow: hidden; background: ${SURFACE}; color: ${INK};
  font-family: "Inter Variable", sans-serif; font-feature-settings: "palt"; -webkit-font-smoothing: antialiased; line-height: 1; white-space: nowrap; }
.frame { position: absolute; inset: ${CARD.inset}px; overflow: hidden; }
.line { position: absolute; inset: ${CARD.inset}px; border: 1px solid ${LINE}; }
canvas { display: block; width: ${CANVAS_WIDTH}px; height: ${FRAME.height}px; }
h1, p { position: absolute; left: 72px; margin: 0; }
h1 { top: 64px; margin-left: -5px; font-size: 120px; font-weight: 200; }
.label { top: 196px; font-size: 26px; font-weight: 300; }
.address { bottom: 68px; font-size: 20px; font-weight: 600; }
</style></head><body>
<div class="frame"><canvas width="${CANVAS_WIDTH}" height="${FRAME.height}"></canvas></div>
<div class="line"></div>
<h1>${esc(site.name)}</h1>
<p class="label">${esc(site.label)}</p>
<p class="address">${esc(address)}</p>
<script>
  // The same few WebGL calls NoiseBackground.js makes, for one frame.
  const canvas = document.querySelector('canvas');
  const gl = canvas.getContext('webgl', { alpha: true, antialias: false, preserveDrawingBuffer: true });
  const compile = (type, source) => {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
    return shader;
  };
  const program = gl.createProgram();
  gl.attachShader(program, compile(gl.VERTEX_SHADER, 'attribute vec2 position; void main() { gl_Position = vec4(position, 0.0, 1.0); }'));
  gl.attachShader(program, compile(gl.FRAGMENT_SHADER, 'precision highp float;\\n' + ${JSON.stringify(GlitchBackground.prototype.fragmentShader.call(null))}));
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const position = gl.getAttribLocation(program, 'position');
  gl.enableVertexAttribArray(position);
  gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
  gl.enable(gl.BLEND);
  gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  gl.clearColor(0, 0, 0, 0);
  gl.clear(gl.COLOR_BUFFER_BIT);
  const uniform = (name) => gl.getUniformLocation(program, name);
  gl.uniform1f(uniform('uTime'), ${STILL.time});
  gl.uniform2f(uniform('uResolution'), canvas.width, canvas.height);
  gl.uniform1f(uniform('uDark'), 1);
  gl.uniform1f(uniform('uStyle'), 0);
  gl.uniform1f(uniform('uSeed'), ${STILL.seed});
  gl.uniform1f(uniform('uGrain'), 1);
  gl.uniform1f(uniform('uTear'), 0);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  document.fonts.ready.then(() => { window.cardReady = true; });
</script>
</body></html>`;

// ---------- write the files ----------
fs.mkdirSync(PUBLIC, { recursive: true });
fs.writeFileSync(path.join(PUBLIC, 'favicon.svg'), iconSvg());

const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: CARD.width, height: CARD.height }, deviceScaleFactor: 1 });
  page.on('pageerror', (error) => { throw error; });

  await page.setContent(cardHtml);
  await page.waitForFunction(() => window.cardReady === true);
  await page.screenshot({ path: path.join(PUBLIC, 'og.png') });

  for (const [file, size] of [['favicon.png', 32], ['apple-touch-icon.png', 180]]) {
    await page.setContent(`<body style="margin: 0">${iconSvg(size)}</body>`);
    await page.screenshot({ path: path.join(PUBLIC, file), clip: { x: 0, y: 0, width: size, height: size } });
  }
} finally {
  await browser.close();
}

for (const file of ['og.png', 'favicon.svg', 'favicon.png', 'apple-touch-icon.png']) {
  console.log(`${file}  ${fs.statSync(path.join(PUBLIC, file)).size} bytes`);
}
