/**
 * NoiseBackground: a grainy, slowly drifting blob drawn with one full-screen shader.
 *
 * How it works, in plain language
 * --------------------------------
 * 1. WebGL draws a single triangle big enough to cover the whole canvas. Nothing is "3D": the
 *    triangle exists only so the GPU hands our fragment shader every pixel. There is no library
 *    in between; the WebGL calls in this file are the whole renderer.
 * 2. For each pixel the fragment shader computes a DENSITY between 0 and 1: how likely a dot
 *    should land there. The density is a big soft disc (its edge feathered, with a denser band
 *    just inside the rim so an arc reads across the frame), multiplied by low-frequency noise
 *    so it looks cloudy instead of flat. The disc's centre and edge drift very slowly over time
 *    (one lap takes about 75 s), so the picture breathes without ever looking like it "plays".
 * 3. Instead of painting the density as a smooth grey, each pixel rolls a random number and a
 *    dot is painted only when the roll is below the density. Thousands of tiny yes/no decisions
 *    produce stippled grain, like film or a risograph print. The random seed changes about 12
 *    times a second, so the grain shimmers subtly rather than crawling every frame.
 * 4. The dot colour is dark grey in light mode and light grey in dark mode; everything else
 *    stays transparent so the CSS `bg-surface` shows through and the theme fade still works.
 * 5. The "mono" style snaps the sampling coordinates to a 50x50 grid before the density is
 *    computed, which turns the soft shape into blocky tiles. The grain itself stays per-pixel.
 *
 * All noise and hash functions below are written by hand; nothing is imported.
 * The class exposes the same lifecycle as IcosahedronBackground:
 * init / setTheme / setStyle / start / stop / dispose.
 * Subclasses (GlitchBackground) reuse all of it and only override fragmentShader(), plus
 * usesPointer() when their shader reacts to the cursor. A shader may declare any of the
 * uniforms listed in UNIFORMS.
 */

// Everything a shader may declare. A shader that leaves one out simply never receives it.
const UNIFORMS = [
  'uTime',       // float  seconds since init
  'uResolution', // vec2   drawing-buffer size in device pixels
  'uDark',       // float  0 = light theme, 1 = dark theme
  'uStyle',      // float  0 = normal, 1 = mono
  'uSeed',       // float  per-instance offset so reloads differ
  'uGrain',      // float  device pixels per CSS pixel (1.0 to 1.5)
  'uPointer',    // vec2   cursor in device pixels, y counted from the bottom like gl_FragCoord
  'uTear',       // float  0..1, rises while the cursor moves and fades when it rests
];

const MAX_PIXEL_RATIO = 1.5;  // sharper than this costs GPU time nobody can see in grain
const FRAME_MS = 1000 / 30;   // draw at most 30 frames a second: nothing here changes faster
const FRAME_SLACK_MS = 4;     // frame timestamps jitter; without slack some due frames would be skipped
const TEAR_TRAVEL_PX = 140;   // CSS px the cursor must travel to bring uTear from 0 to 1
const TEAR_FADE_S = 0.35;     // seconds for uTear to fall to about a third once the cursor rests

// One triangle that overhangs the canvas on two sides; clip space (-1..1) is fully covered.
const TRIANGLE = new Float32Array([-1, -1, 3, -1, -1, 3]);

const VERTEX_SHADER = /* glsl */ `
  attribute vec2 position;
  void main() {
    // The corners are already in clip space, so no camera math is needed.
    gl_Position = vec4(position, 0.0, 1.0);
  }
`;

// Hand-written hash, value-noise and fbm helpers, shared with GlitchBackground.
export const NOISE_GLSL = /* glsl */ `
  // Hash: scramble a 2D coordinate into a pseudo-random number in [0, 1).
  // Inputs are first scaled down so large pixel coordinates keep their float precision.
  float hash21(vec2 p) {
    vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
    q += dot(q, q.yzx + 33.33);
    return fract((q.x + q.y) * q.z);
  }

  // Same idea for a 3D coordinate (pixel cell + frame seed).
  float hash31(vec3 p) {
    p = fract(p * vec3(0.1031, 0.1030, 0.0973));
    p += dot(p, p.zyx + 31.32);
    return fract((p.x + p.y) * p.z);
  }

  // Value noise: random values at integer corners, smoothly blended in between.
  float vnoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f); // smooth curve so the blend has no visible seams
    float a = hash21(i);
    float b = hash21(i + vec2(1.0, 0.0));
    float c = hash21(i + vec2(0.0, 1.0));
    float d = hash21(i + vec2(1.0, 1.0));
    return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
  }

  // Fractal Brownian motion: three layers of value noise, each finer and fainter.
  float fbm(vec2 p) {
    float sum = 0.0;
    float amp = 0.5;
    for (int i = 0; i < 3; i++) {
      sum += amp * vnoise(p);
      p = p * 2.03 + vec2(17.0, 9.0);
      amp *= 0.5;
    }
    return sum / 0.875; // normalise to roughly [0, 1]
  }
`;

const FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;        // seconds since init
  uniform vec2  uResolution;  // drawing-buffer size in device pixels
  uniform float uDark;        // 0 = light theme, 1 = dark theme
  uniform float uStyle;       // 0 = smooth field, 1 = quantized (mono) field
  uniform float uSeed;        // per-instance offset so reloads differ
  uniform float uGrain;       // grain cell size in device pixels (1.0 to 1.5)

  // Density tuning. The reference reads as a sparse grey stipple that text stays legible
  // over; at 0.55 coverage with near-opaque dots the band turned solid at 1x pixel ratio.
  const float MAX_COVERAGE = 0.32;  // share of pixels painted at the densest spot (the rim)
  const float ALPHA_MIN = 0.35;     // dot opacity where the field is thinnest...
  const float ALPHA_MAX = 0.60;     // ...and at the densest spot (grey, never solid)
  const float DRIFT_PERIOD = 75.0;  // seconds for one full drift cycle
  const float SHIMMER_RATE = 12.0;  // grain reseeds per second

${NOISE_GLSL}
  void main() {
    vec2 res = uResolution;
    float shortSide = min(res.x, res.y);

    // Normalised position in the frame, 0..1 on both axes (y = 0 at the bottom).
    vec2 uv = gl_FragCoord.xy / res;
    if (uStyle > 0.5) {
      uv = floor(uv * 50.0) / 50.0; // mono style: sample the field on a 50x50 grid
    }

    // Aspect-correct position: origin at the frame centre, shorter side spans -0.5..0.5.
    // Working in these units keeps the disc round at any window size.
    vec2 p = (uv - 0.5) * res / shortSide;

    // Blob centre as frame fractions (x from the left, y from the top), nudged in a slow loop.
    float w = 6.28318 / DRIFT_PERIOD;
    vec2 centreFrac = vec2(0.75, 0.30) + 0.06 * vec2(cos(uTime * w), sin(uTime * w * 0.7));
    vec2 centre = (vec2(centreFrac.x, 1.0 - centreFrac.y) - 0.5) * res / shortSide;

    // Radius relative to the shorter side. Portrait screens get a larger disc so an arc
    // still sweeps across the narrow frame instead of sitting as a small circle.
    float portrait = smoothstep(1.0, 0.5, res.x / res.y);
    float radius = 0.62 * mix(1.0, 1.45, portrait);

    // Distance from the centre, with the edge pushed in and out by slow-moving noise.
    vec2 drift = vec2(uTime * 0.012, -uTime * 0.009);
    float edgeWarp = fbm(p * 1.6 + drift + uSeed) - 0.5;
    float r = (length(p - centre) + edgeWarp * 0.18 * radius) / radius;

    // Shape: a filled disc, feathered to nothing over the outer 28% of the radius...
    float body = 1.0 - smoothstep(0.72, 1.0, r);
    // ...with a gentle band near the rim so the edge reads as an arc. (Squared by hand:
    // GLSL's pow() is undefined for a negative base, and r - 0.84 is negative inside.)
    float rimT = (r - 0.84) / 0.18;
    float rimBand = exp(-rimT * rimT);
    // Cloudy variation across the disc.
    float mottle = fbm(p * 3.0 + vec2(-uTime * 0.008, uTime * 0.011) + uSeed * 1.7);

    // Interior stays light (about 0.45 of the rim) so text over the mist remains readable.
    float density = body * (0.55 + 0.45 * rimBand) * mix(0.55, 1.0, mottle);
    density = clamp(density, 0.0, 1.0);

    // Stipple: one random roll per grain cell; the seed steps a few times a second.
    vec2 cell = floor(gl_FragCoord.xy / uGrain);
    float frameSeed = mod(floor(uTime * SHIMMER_RATE), 4096.0) + uSeed;
    float roll = hash31(vec3(cell, frameSeed));
    float painted = step(roll, density * MAX_COVERAGE);

    // Dots fade with density so sparse areas feel soft rather than speckled.
    float alpha = painted * mix(ALPHA_MIN, ALPHA_MAX, density);
    vec3 rgb = mix(vec3(0.15), vec3(0.85), uDark); // dark grey dots on light, light grey on dark
    gl_FragColor = vec4(rgb, alpha);
  }
`;

// Compile one shader; null (and a console message) if the GLSL does not compile.
function compileShader(gl, type, source) {
  const shader = gl.createShader(type);
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (gl.getShaderParameter(shader, gl.COMPILE_STATUS)) return shader;
  if (!gl.isContextLost()) console.error(gl.getShaderInfoLog(shader));
  gl.deleteShader(shader);
  return null;
}

class NoiseBackground {
  constructor(container) {
    this.container = container;
    this.canvas = null;
    this.gl = null;
    this.program = null; // null whenever there is nothing to draw with (no WebGL, context lost)
    this.buffer = null;
    this.uniforms = {};
    this.resizeObserver = null;
    this.rafId = 0;
    this.lastFrameAt = 0;
    this.lastRenderAt = 0;
    this.initialized = false;
    this.disposed = false;
    this.startTime = 0;
    this.pixelRatio = 1;
    this.isDark = false;
    this.isMono = false;
    this.seed = Math.random() * 100;
    this.pointerX = 0;
    this.pointerY = 0;
    this.lastClientX = null;
    this.lastClientY = null;
    this.tear = 0;
    this.motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');

    // Bind once so dispose() can remove the exact same listener references.
    this.handleResize = this.handleResize.bind(this);
    this.handleMotionChange = this.handleMotionChange.bind(this);
    this.handlePointerMove = this.handlePointerMove.bind(this);
    this.handleContextLost = this.handleContextLost.bind(this);
    this.handleContextRestored = this.handleContextRestored.bind(this);
    this.animate = this.animate.bind(this);
  }

  init() {
    if (this.initialized || !this.container) return;
    this.initialized = true;
    this.disposed = false;

    const canvas = document.createElement('canvas');
    // No antialiasing or depth buffer: one flat triangle has no edges to smooth and nothing
    // behind it, and the grain is meant to be crisp.
    const gl = canvas.getContext('webgl', {
      alpha: true,
      antialias: false,
      depth: false,
      stencil: false,
      powerPreference: 'low-power',
    });
    if (!gl) return; // No WebGL: the frame still renders, just without the grain.
    this.canvas = canvas;
    this.gl = gl;
    if (!this.build()) return; // The shader did not compile: same plain frame.

    canvas.addEventListener('webglcontextlost', this.handleContextLost);
    canvas.addEventListener('webglcontextrestored', this.handleContextRestored);
    this.container.appendChild(canvas);

    this.startTime = performance.now();
    this.handleResize(); // sizes the drawing buffer and draws the first frame
    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(this.handleResize);
      this.resizeObserver.observe(this.container);
    } else {
      window.addEventListener('resize', this.handleResize);
    }
    this.motionQuery.addEventListener('change', this.handleMotionChange);
    if (this.usesPointer()) window.addEventListener('pointermove', this.handlePointerMove, { passive: true });

    this.start();
  }

  // The GLSL source for the full-screen pass; subclasses return their own.
  fragmentShader() {
    return FRAGMENT_SHADER;
  }

  // Whether to follow the cursor and feed uPointer / uTear. This field ignores the cursor.
  usesPointer() {
    return false;
  }

  // Compile and link the shaders and set the few bits of GL state the draw call needs.
  // Runs at init, and again if the browser takes the context away and later hands it back.
  build() {
    const gl = this.gl;
    // Some phone GPUs lack high precision in fragment shaders; fall back if so.
    const high = gl.getShaderPrecisionFormat(gl.FRAGMENT_SHADER, gl.HIGH_FLOAT);
    const precision = high && high.precision > 0 ? 'highp' : 'mediump';

    const vertex = compileShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER);
    const fragment = compileShader(gl, gl.FRAGMENT_SHADER, `precision ${precision} float;\n${this.fragmentShader()}`);
    if (!vertex || !fragment) return false;

    const program = gl.createProgram();
    gl.attachShader(program, vertex);
    gl.attachShader(program, fragment);
    gl.linkProgram(program);
    gl.deleteShader(vertex); // the linked program keeps the compiled code
    gl.deleteShader(fragment);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      if (!gl.isContextLost()) console.error(gl.getProgramInfoLog(program));
      gl.deleteProgram(program);
      return false;
    }
    gl.useProgram(program);

    this.buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer);
    gl.bufferData(gl.ARRAY_BUFFER, TRIANGLE, gl.STATIC_DRAW);
    const position = gl.getAttribLocation(program, 'position');
    gl.enableVertexAttribArray(position);
    gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);

    // The shader writes plain (not premultiplied) colour plus alpha; this blend turns it into
    // the premultiplied pixels the browser expects when it lays the canvas over the page.
    gl.enable(gl.BLEND);
    gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.clearColor(0, 0, 0, 0);

    this.uniforms = Object.fromEntries(UNIFORMS.map((name) => [name, gl.getUniformLocation(program, name)]));
    this.program = program;
    return true;
  }

  setTheme(isDark) {
    this.isDark = Boolean(isDark);
    if (!this.rafId) this.renderFrame();
  }

  setStyle(isMono) {
    this.isMono = Boolean(isMono);
    if (!this.rafId) this.renderFrame();
  }

  handleResize() {
    if (!this.program) return;
    const width = this.container.clientWidth;
    const height = this.container.clientHeight;
    if (!width || !height) return;
    // CSS owns the canvas box; only the drawing buffer is sized here. The pixel ratio is read
    // every time because browser zoom and moving to another monitor change it.
    this.pixelRatio = Math.min(window.devicePixelRatio || 1, MAX_PIXEL_RATIO);
    const bufferWidth = Math.floor(width * this.pixelRatio);
    const bufferHeight = Math.floor(height * this.pixelRatio);
    if (this.canvas.width !== bufferWidth || this.canvas.height !== bufferHeight) {
      this.canvas.width = bufferWidth;
      this.canvas.height = bufferHeight;
      this.gl.viewport(0, 0, this.gl.drawingBufferWidth, this.gl.drawingBufferHeight);
    }
    // Resizing wipes the buffer, so redraw now rather than show a blank frame until the next tick.
    this.renderFrame();
  }

  handleMotionChange() {
    if (this.motionQuery.matches) this.stop();
    else this.start();
  }

  // Cursor position for the shader, and how far it just moved. Touches are ignored (a finger
  // scrolls, it does not hover), and so is everything while the picture stands still.
  handlePointerMove(event) {
    if (!this.rafId || event.pointerType === 'touch') return;
    const box = this.canvas.getBoundingClientRect();
    if (!box.width || !box.height) return;
    this.pointerX = ((event.clientX - box.left) / box.width) * this.canvas.width;
    this.pointerY = ((box.bottom - event.clientY) / box.height) * this.canvas.height;
    if (this.lastClientX !== null) {
      const travelled = Math.hypot(event.clientX - this.lastClientX, event.clientY - this.lastClientY);
      this.tear = Math.min(1, this.tear + travelled / TEAR_TRAVEL_PX);
    }
    this.lastClientX = event.clientX;
    this.lastClientY = event.clientY;
  }

  handleContextLost(event) {
    event.preventDefault(); // tells the browser we want the context back when it can give one
    this.stop();
    this.program = null;
    this.buffer = null;
  }

  handleContextRestored() {
    if (this.disposed || !this.build()) return;
    this.handleResize();
    this.start();
  }

  renderFrame() {
    if (!this.program) return;
    const gl = this.gl;
    const now = performance.now();

    // The tear fades by the same share every second, however often frames are drawn.
    const elapsed = Math.min((now - this.lastRenderAt) / 1000, 0.25);
    this.lastRenderAt = now;
    this.tear *= Math.exp(-elapsed / TEAR_FADE_S);
    if (this.tear < 0.002) this.tear = 0;

    const u = this.uniforms;
    gl.uniform1f(u.uTime, (now - this.startTime) / 1000);
    gl.uniform2f(u.uResolution, gl.drawingBufferWidth, gl.drawingBufferHeight);
    gl.uniform1f(u.uDark, this.isDark ? 1 : 0);
    gl.uniform1f(u.uStyle, this.isMono ? 1 : 0);
    gl.uniform1f(u.uSeed, this.seed);
    gl.uniform1f(u.uGrain, this.pixelRatio);
    gl.uniform2f(u.uPointer, this.pointerX, this.pointerY);
    gl.uniform1f(u.uTear, this.tear);

    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  start() {
    if (this.rafId || this.disposed || !this.program || this.motionQuery.matches) return;
    this.rafId = requestAnimationFrame(this.animate);
  }

  stop() {
    if (this.rafId) cancelAnimationFrame(this.rafId);
    this.rafId = 0;
    this.tear = 0;
    this.lastClientX = null;
    this.lastClientY = null;
  }

  // Runs on every display refresh but only draws when a 30 fps frame is due.
  animate(now) {
    this.rafId = requestAnimationFrame(this.animate);
    if (now - this.lastFrameAt < FRAME_MS - FRAME_SLACK_MS) return;
    this.lastFrameAt = now;
    this.renderFrame();
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.initialized = false;
    this.stop();

    if (this.resizeObserver) this.resizeObserver.disconnect();
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('pointermove', this.handlePointerMove);
    this.motionQuery.removeEventListener('change', this.handleMotionChange);

    if (this.canvas) {
      this.canvas.removeEventListener('webglcontextlost', this.handleContextLost);
      this.canvas.removeEventListener('webglcontextrestored', this.handleContextRestored);
      this.canvas.remove();
    }
    if (this.gl) {
      if (this.program) this.gl.deleteProgram(this.program);
      if (this.buffer) this.gl.deleteBuffer(this.buffer);
      // Browsers cap how many WebGL contexts a page may hold; hand this one back right away
      // instead of waiting for garbage collection (matters under React StrictMode and HMR).
      this.gl.getExtension('WEBGL_lose_context')?.loseContext();
    }

    this.canvas = null;
    this.gl = null;
    this.program = null;
    this.buffer = null;
    this.uniforms = {};
    this.resizeObserver = null;
  }
}

export default NoiseBackground;
