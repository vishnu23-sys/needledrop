// "Needledrop" in liquid gold chrome (liquid-logo reel). The word is drawn into a mask, softened into a
// height field, and lit by slow bands of light that bend around the letters and lean towards the
// cursor. Plain glowing type when WebGL isn't available.
import { useEffect, useRef, useState } from 'react';

const VERT = 'attribute vec2 p; varying vec2 vUv; void main(){ vUv = p * 0.5 + 0.5; gl_Position = vec4(p, 0.0, 1.0); }';
const FRAG = `precision highp float;
varying vec2 vUv; uniform float time; uniform vec2 res; uniform vec2 mouse; uniform sampler2D mask;
float hgt(vec2 uv) {
  vec2 px = 1.0 / res; float s = 0.0;
  for (int x = -2; x <= 2; x++) for (int y = -2; y <= 2; y++) s += texture2D(mask, uv + vec2(float(x), float(y)) * px * 2.2).a;
  return s / 25.0;
}
void main() {
  vec2 uv = vec2(vUv.x, 1.0 - vUv.y);
  uv += vec2(sin(uv.y * 18.0 + time * 1.3), cos(uv.x * 14.0 + time)) * 0.0016;          // liquid wobble
  float h = hgt(uv);
  float a = smoothstep(0.32, 0.62, h);
  if (a < 0.01) { gl_FragColor = vec4(0.0); return; }
  vec2 e = vec2(2.0 / res.x, 0.0);
  vec3 n = normalize(vec3(hgt(uv - e.xy) - hgt(uv + e.xy), hgt(uv - e.yx) - hgt(uv + e.yx), 0.12));
  float band = sin(n.y * 7.0 + n.x * 3.0 + uv.x * 4.0 - time * 0.8 + (mouse.x - 0.5) * 2.4);
  vec3 dark = vec3(0.10, 0.055, 0.03), light = vec3(1.0, 0.95, 0.84);
  vec3 chrome = mix(dark, light, smoothstep(-0.35, 0.65, band));
  vec3 warm = 0.5 + 0.5 * cos(6.2831 * (n.x * 0.6 + n.y * 0.4 + time * 0.05 + vec3(0.0, 0.1, 0.2)));
  vec3 col = chrome * 0.86
    + warm * vec3(1.0, 0.6, 0.3) * 0.24 * (1.0 - smoothstep(0.6, 0.9, h))                  // amber at the edges
    + pow(max(0.0, -band), 8.0) * vec3(1.0, 0.72, 0.42) * 0.35;                           // hot glints
  gl_FragColor = vec4(col * a, a);
}`;

/**
 * The word in white on a transparent canvas, as big as fits. Drawn small and scaled up: Fraunces
 * sharpens its hairlines at big sizes, and the chrome's softening would erase them. A stroke fattens
 * the thin parts a little more.
 */
function textMask(text, W, H) {
  const k = Math.min(1, 300 / W); // draw at most ~300px wide (about a 60px font)
  const s = document.createElement('canvas'); s.width = Math.ceil(W * k); s.height = Math.ceil(H * k);
  const g = s.getContext('2d');
  g.font = '600 100px Fraunces, Georgia, serif';
  const size = Math.min(s.height * 0.7, (s.width * 0.88 * 100) / g.measureText(text).width);
  g.font = `600 ${size}px Fraunces, Georgia, serif`;
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fff'; g.strokeStyle = '#fff';
  g.lineWidth = size * 0.035; g.lineJoin = 'round';
  g.fillText(text, s.width / 2, s.height * 0.54);
  g.strokeText(text, s.width / 2, s.height * 0.54);
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const big = c.getContext('2d');
  big.imageSmoothingQuality = 'high';
  big.drawImage(s, 0, 0, W, H);
  return c;
}

export default function ChromeTitle({ text, ref }) {
  const canvas = useRef();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const c = canvas.current;
    if (!c) return undefined;
    if (typeof ref === 'function') ref(c); else if (ref) ref.current = c;
    // preserveDrawingBuffer: the login button paints this canvas into its pixel dissolve.
    const gl = c.getContext('webgl', { alpha: true, premultipliedAlpha: true, preserveDrawingBuffer: true });
    const compile = (type, src) => {
      const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
      return s;
    };
    let prog;
    try {
      if (!gl) throw new Error('no WebGL');
      prog = gl.createProgram();
      gl.attachShader(prog, compile(gl.VERTEX_SHADER, VERT));
      gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, FRAG));
      gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
    } catch { setFailed(true); return undefined; }
    gl.useProgram(prog);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const at = gl.getAttribLocation(prog, 'p');
    gl.enableVertexAttribArray(at); gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.LINEAR);
    for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
    const u = (name) => gl.getUniformLocation(prog, name);
    const uTime = u('time'), uRes = u('res'), uMouse = u('mouse');
    gl.uniform1i(u('mask'), 0);

    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const mouse = [0.5, 0.5], t0 = performance.now();
    let ready = false, visible = true, raf = 0, live = true;
    const size = () => {
      const dpr = Math.min(2, devicePixelRatio || 1);
      const W = Math.max(2, Math.round(c.clientWidth * dpr)), H = Math.max(2, Math.round(c.clientHeight * dpr));
      c.width = W; c.height = H; gl.viewport(0, 0, W, H);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, textMask(text, W, H));
      gl.uniform2f(uRes, W, H);
      ready = true;
    };
    const draw = () => {
      if (!ready) return;
      gl.uniform1f(uTime, still ? 2 : (performance.now() - t0) / 1000);
      gl.uniform2f(uMouse, mouse[0], mouse[1]);
      gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    };
    const loop = () => { raf = 0; if (!visible) return; draw(); if (!still) raf = requestAnimationFrame(loop); };
    const kick = () => { if (!raf && live) raf = requestAnimationFrame(loop); };
    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) kick(); });
    const ro = new ResizeObserver(() => { size(); draw(); });
    const onMove = (e) => { mouse[0] = e.clientX / innerWidth; mouse[1] = e.clientY / innerHeight; };
    document.fonts.load('600 100px Fraunces').catch(() => {}).then(() => {
      if (!live) return;
      size(); ro.observe(c); io.observe(c); kick();
    });
    addEventListener('pointermove', onMove);
    return () => { live = false; cancelAnimationFrame(raf); io.disconnect(); ro.disconnect(); removeEventListener('pointermove', onMove); };
  }, [text, ref]);

  if (failed) return <span className="glow chrome-fallback" aria-hidden="true">{text}</span>;
  return <canvas ref={canvas} className="chrome-title" aria-hidden="true" />;
}
