// MTRX Horizyn's signature objects in 3D (1.43.0): the horizon with the
// products orbiting it, and each product's own object (Genesis, Orbyt,
// AppVault, CyberLogix AI, OmniArmor.ai, RankUp). Hand-written WebGL: no
// library, no downloaded models, nothing from another site. Every shape is
// made here from numbers.
//
// Only static/js/gx.js loads this, after the page has drawn, when the
// picture at the top is near the screen, and never where the visitor asked
// for less motion, saves data or has a small device: there the poster (a
// still of this very scene, made by tools/gx_posters.py) stays.
//
// Every colour leaves the canvas premultiplied with its own alpha, so the
// canvas is see-through and lies on the page's own sky like the poster does.
//
// A plain script (no module syntax, so every Node can check it): in a page it
// sets window.GX3D, in Node (tests/js/gx.test.js) it is require()d.

(function (root) {
  "use strict";

  const TAU = Math.PI * 2;
  const clamp01 = (t) => (t < 0 ? 0 : t > 1 ? 1 : t);
  // The UI easing, cubic-bezier(.2,.8,.2,1), is close to an ease-out cubic.
  const ease = (t) => 1 - Math.pow(1 - clamp01(t), 3);
  // The hero moment's swell: 0, up to 1, back to 0, so it starts and ends on
  // the poster's own picture.
  const burst = (k) => Math.sin(Math.PI * clamp01(k));
  const mix = (a, b, k) => a + (b - a) * k;
  const mix3 = (a, b, k) => [mix(a[0], b[0], k), mix(a[1], b[1], k), mix(a[2], b[2], k)];
  const scale3 = (a, k) => [a[0] * k, a[1] * k, a[2] * k];

  // A small seeded random, so the poster and the live scene are the same.
  function rng(seed) {
    let s = seed >>> 0 || 1;
    return () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return ((s >>> 0) % 100000) / 100000; };
  }

  // ---------- matrices (column-major, as WebGL reads them) ----------
  const I = () => { const o = new Float32Array(16); o[0] = o[5] = o[10] = o[15] = 1; return o; };
  function mul(a, b) {
    const o = new Float32Array(16);
    for (let c = 0; c < 4; c++) {
      for (let r = 0; r < 4; r++) {
        o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
      }
    }
    return o;
  }
  const T = (x, y, z) => { const o = I(); o[12] = x; o[13] = y; o[14] = z; return o; };
  const S = (x, y = x, z = x) => { const o = I(); o[0] = x; o[5] = y; o[10] = z; return o; };
  const RX = (a) => { const o = I(), c = Math.cos(a), s = Math.sin(a); o[5] = c; o[6] = s; o[9] = -s; o[10] = c; return o; };
  const RY = (a) => { const o = I(), c = Math.cos(a), s = Math.sin(a); o[0] = c; o[2] = -s; o[8] = s; o[10] = c; return o; };
  const RZ = (a) => { const o = I(), c = Math.cos(a), s = Math.sin(a); o[0] = c; o[1] = s; o[4] = -s; o[5] = c; return o; };
  function M(...ms) { let o = ms[0]; for (let i = 1; i < ms.length; i++) o = mul(o, ms[i]); return o; }
  function apply(m, p) {
    return [m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12], m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13],
      m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14]];
  }
  function perspective(fovy, aspect, near, far) {
    const f = 1 / Math.tan(fovy / 2), o = new Float32Array(16);
    o[0] = f / aspect; o[5] = f; o[10] = (far + near) / (near - far); o[11] = -1; o[14] = (2 * far * near) / (near - far);
    return o;
  }
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const norm = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
  function lookAt(eye, target) {
    const z = norm(sub(eye, target)), x = norm(cross([0, 1, 0], z)), y = cross(z, x);
    return new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0,
      -dot(x, eye), -dot(y, eye), -dot(z, eye), 1]);
  }
  // The normal matrix: the inverse transpose of the model's 3x3.
  function normalMatrix(m) {
    const c0 = [m[0], m[1], m[2]], c1 = [m[4], m[5], m[6]], c2 = [m[8], m[9], m[10]];
    const n0 = cross(c1, c2), n1 = cross(c2, c0), n2 = cross(c0, c1), det = dot(c0, n0) || 1;
    return new Float32Array([n0[0] / det, n0[1] / det, n0[2] / det, n1[0] / det, n1[1] / det, n1[2] / det,
      n2[0] / det, n2[1] / det, n2[2] / det]);
  }

  // The camera distance that fits a half-width w and half-height h in view.
  function fitDistance(w, h, aspect, fovy) {
    const t = Math.tan(fovy / 2);
    return Math.max(h / t, w / (t * aspect));
  }

  // ---------- shapes ----------
  // Triangles as position + normal. Each triangle is turned to face outward
  // by its own normals, so glass can draw its back faces first.
  class Geo {
    constructor() { this.d = []; }
    put(p, n) { this.d.push(p[0], p[1], p[2], n[0], n[1], n[2]); }
    tri(a, b, c, na, nb, nc) {
      const f = cross(sub(b, a), sub(c, a));
      if (dot(f, [na[0] + nb[0] + nc[0], na[1] + nb[1] + nc[1], na[2] + nb[2] + nc[2]]) < 0) {
        this.put(a, na); this.put(c, nc); this.put(b, nb);
      } else { this.put(a, na); this.put(b, nb); this.put(c, nc); }
    }
    // A flat facet, its normal pointing away from `inside`.
    flat(a, b, c, inside) {
      let n = norm(cross(sub(b, a), sub(c, a)));
      if (inside && dot(n, sub(a, inside)) < 0) n = [-n[0], -n[1], -n[2]];
      this.tri(a, b, c, n, n, n);
    }
    quad(a, b, c, d, inside) { this.flat(a, b, c, inside); this.flat(a, c, d, inside); }
    get count() { return this.d.length / 6; }
  }

  function sphere(n = 24) {
    const g = new Geo(), m = n * 2;
    const p = (i, j) => { const th = (i / n) * Math.PI, ph = (j / m) * TAU; return [Math.sin(th) * Math.cos(ph), Math.cos(th), Math.sin(th) * Math.sin(ph)]; };
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < m; j++) {
        const a = p(i, j), b = p(i + 1, j), c = p(i + 1, j + 1), d = p(i, j + 1);
        if (i > 0) g.tri(a, b, d, a, b, d);
        if (i < n - 1) g.tri(b, c, d, b, c, d);
      }
    }
    return g;
  }

  function torus(R, r, seg = 64, side = 8, arc = TAU) {
    const g = new Geo();
    const p = (u, v) => [(R + r * Math.cos(v)) * Math.cos(u), r * Math.sin(v), (R + r * Math.cos(v)) * Math.sin(u)];
    const n = (u, v) => [Math.cos(v) * Math.cos(u), Math.sin(v), Math.cos(v) * Math.sin(u)];
    for (let i = 0; i < seg; i++) {
      const u0 = (i / seg) * arc, u1 = ((i + 1) / seg) * arc;
      for (let j = 0; j < side; j++) {
        const v0 = (j / side) * TAU, v1 = ((j + 1) / side) * TAU;
        g.tri(p(u0, v0), p(u1, v0), p(u1, v1), n(u0, v0), n(u1, v0), n(u1, v1));
        g.tri(p(u0, v0), p(u1, v1), p(u0, v1), n(u0, v0), n(u1, v1), n(u0, v1));
      }
    }
    return g;
  }

  // A box with rounded edges: a finely cut cube, each point pulled onto the
  // rounded shell around a smaller inner box.
  function roundedBox(w, h, d, r, n = 6) {
    const g = new Geo(), hw = w / 2, hh = h / 2, hd = d / 2;
    r = Math.min(r, hw, hh, hd) * 0.999;
    const lim = [hw - r, hh - r, hd - r];
    const point = (q) => {
      const s = [q[0] * hw, q[1] * hh, q[2] * hd];
      const inner = s.map((v, k) => Math.max(-lim[k], Math.min(lim[k], v)));
      const dir = norm(sub(s, inner));
      return [[inner[0] + dir[0] * r, inner[1] + dir[1] * r, inner[2] + dir[2] * r], dir];
    };
    // Points bunched toward the edges, where the rounding is.
    const cut = (i) => { const t = (i / n) * 2 - 1; return Math.sign(t) * Math.pow(Math.abs(t), 0.6); };
    for (let axis = 0; axis < 3; axis++) {
      for (const sign of [-1, 1]) {
        for (let i = 0; i < n; i++) {
          for (let j = 0; j < n; j++) {
            const q = (a, b) => { const o = [0, 0, 0]; o[axis] = sign; o[(axis + 1) % 3] = cut(a); o[(axis + 2) % 3] = cut(b); return o; };
            const A = point(q(i, j)), B = point(q(i + 1, j)), C = point(q(i + 1, j + 1)), D = point(q(i, j + 1));
            g.tri(A[0], B[0], C[0], A[1], B[1], C[1]);
            g.tri(A[0], C[0], D[0], A[1], C[1], D[1]);
          }
        }
      }
    }
    return g;
  }

  // A crystal: a prism with a pointed top and bottom, faceted.
  function crystal(sides, rad, h, tip, tip2, seed = 1) {
    const g = new Geo(), rand = rng(seed), ring = [];
    for (let i = 0; i < sides; i++) {
      const a = (i / sides) * TAU, k = 0.85 + rand() * 0.3;
      ring.push([Math.cos(a) * rad * k, Math.sin(a) * rad * k]);
    }
    const top = h / 2, bot = -h / 2, c = [0, 0, 0];
    for (let i = 0; i < sides; i++) {
      const a = ring[i], b = ring[(i + 1) % sides];
      g.quad([a[0], bot, a[1]], [b[0], bot, b[1]], [b[0], top, b[1]], [a[0], top, a[1]], c);
      g.flat([a[0], top, a[1]], [b[0], top, b[1]], [0, top + tip, 0], c);
      g.flat([a[0], bot, a[1]], [b[0], bot, b[1]], [0, bot - tip2, 0], c);
    }
    return g;
  }

  // Ear clipping: a flat outline (counter-clockwise or not) into triangles.
  function earcut(pts) {
    const n = pts.length;
    let area = 0;
    for (let i = 0; i < n; i++) { const a = pts[i], b = pts[(i + 1) % n]; area += a[0] * b[1] - b[0] * a[1]; }
    const idx = pts.map((_, i) => i);
    if (area < 0) idx.reverse();
    const tris = [];
    const inside = (p, a, b, c) => {
      const s = (u, v, w) => (v[0] - u[0]) * (w[1] - u[1]) - (v[1] - u[1]) * (w[0] - u[0]);
      return s(a, b, p) >= 0 && s(b, c, p) >= 0 && s(c, a, p) >= 0;
    };
    let guard = 0;
    while (idx.length > 3 && guard++ < 5000) {
      let cut = false;
      for (let i = 0; i < idx.length; i++) {
        const ia = idx[(i + idx.length - 1) % idx.length], ib = idx[i], ic = idx[(i + 1) % idx.length];
        const a = pts[ia], b = pts[ib], c = pts[ic];
        if ((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]) <= 0) continue;
        if (idx.some((j) => j !== ia && j !== ib && j !== ic && inside(pts[j], a, b, c))) continue;
        tris.push([ia, ib, ic]); idx.splice(i, 1); cut = true; break;
      }
      if (!cut) break;
    }
    if (idx.length === 3) tris.push([idx[0], idx[1], idx[2]]);
    return tris;
  }

  // A flat outline pushed into depth. With `bulge`, the front rises to a
  // point in the middle, cut in facets (the shield).
  function extrude(pts, depth, bulge = 0) {
    const g = new Geo(), f = depth / 2, b = -depth / 2;
    const cx = pts.reduce((s, p) => s + p[0], 0) / pts.length, cy = pts.reduce((s, p) => s + p[1], 0) / pts.length;
    const n = pts.length;
    let area = 0;
    for (let i = 0; i < n; i++) { const p = pts[i], q = pts[(i + 1) % n]; area += p[0] * q[1] - q[0] * p[1]; }
    for (let i = 0; i < n; i++) {
      const p = pts[i], q = pts[(i + 1) % n], side = area > 0 ? 1 : -1;
      // Side wall: its normal is the outline's outward normal.
      const nn = norm([(q[1] - p[1]) * side, -(q[0] - p[0]) * side, 0]);
      g.tri([p[0], p[1], f], [q[0], q[1], f], [q[0], q[1], b], nn, nn, nn);
      g.tri([p[0], p[1], f], [q[0], q[1], b], [p[0], p[1], b], nn, nn, nn);
    }
    const back = [0, 0, -1], front = [0, 0, 1];
    for (const [i, j, k] of earcut(pts)) {
      g.tri([pts[i][0], pts[i][1], b], [pts[j][0], pts[j][1], b], [pts[k][0], pts[k][1], b], back, back, back);
      if (!bulge) g.tri([pts[i][0], pts[i][1], f], [pts[j][0], pts[j][1], f], [pts[k][0], pts[k][1], f], front, front, front);
    }
    if (bulge) {
      const top = [cx, cy, f + bulge], below = [cx, cy, b];
      for (let i = 0; i < n; i++) {
        const p = pts[i], q = pts[(i + 1) % n];
        g.flat([p[0], p[1], f], [q[0], q[1], f], top, below);
      }
    }
    return g;
  }

  function cylinder(r, h, seg = 48) {
    const g = new Geo(), t = h / 2;
    for (let i = 0; i < seg; i++) {
      const a = (i / seg) * TAU, b = ((i + 1) / seg) * TAU;
      const pa = [Math.cos(a) * r, Math.sin(a) * r], pb = [Math.cos(b) * r, Math.sin(b) * r];
      const na = [Math.cos(a), Math.sin(a), 0], nb = [Math.cos(b), Math.sin(b), 0];
      g.tri([pa[0], pa[1], t], [pb[0], pb[1], t], [pb[0], pb[1], -t], na, nb, nb);
      g.tri([pa[0], pa[1], t], [pb[0], pb[1], -t], [pa[0], pa[1], -t], na, nb, na);
      g.tri([0, 0, t], [pa[0], pa[1], t], [pb[0], pb[1], t], [0, 0, 1], [0, 0, 1], [0, 0, 1]);
      g.tri([0, 0, -t], [pb[0], pb[1], -t], [pa[0], pa[1], -t], [0, 0, -1], [0, 0, -1], [0, 0, -1]);
    }
    return g;
  }

  function star(points, outer, inner) {
    const out = [];
    for (let i = 0; i < points * 2; i++) {
      const a = Math.PI / 2 + (i / (points * 2)) * TAU, r = i % 2 ? inner : outer;
      out.push([Math.cos(a) * r, Math.sin(a) * r]);
    }
    return out;
  }
  const SHIELD = [[-0.46, 0.5], [-0.24, 0.54], [0, 0.47], [0.24, 0.54], [0.46, 0.5], [0.47, 0.16], [0.41, -0.14],
    [0.27, -0.38], [0, -0.6], [-0.27, -0.38], [-0.41, -0.14], [-0.47, 0.16]];
  const CHECK = [[-0.62, 0.04], [-0.22, -0.4], [0.62, 0.44], [0.44, 0.6], [-0.22, -0.06], [-0.44, 0.22]];
  const CHEVRON = [[0, 0.5], [0.56, -0.06], [0.34, -0.06], [0, 0.28], [-0.34, -0.06], [-0.56, -0.06]];
  const HEX = Array.from({ length: 6 }, (_, i) => [Math.cos(Math.PI / 6 + (i / 6) * TAU) * 0.5, Math.sin(Math.PI / 6 + (i / 6) * TAU) * 0.5]);

  // ---------- shaders ----------
  const MESH_VS = `
  attribute vec3 aP; attribute vec3 aN;
  uniform mat4 uM; uniform mat4 uVP; uniform mat3 uNM;
  varying vec3 vP; varying vec3 vN;
  void main() { vec4 w = uM * vec4(aP, 1.0); vP = w.xyz; vN = uNM * aN; gl_Position = uVP * w; }`;
  // Glass and metal: a key light, a soft fill from below, a rim of brand
  // light at grazing angles, and a reflection of a sky with a bright band.
  const LIT_FS = `
  precision mediump float;
  varying vec3 vP; varying vec3 vN;
  uniform vec3 uCam; uniform vec3 uL; uniform vec3 uFill;
  uniform vec3 uCol; uniform vec3 uEmi; uniform vec3 uRim; uniform vec3 uEnvLo; uniform vec3 uEnvHi; uniform vec3 uBand;
  uniform float uA; uniform float uRimP; uniform float uSpec; uniform float uEnv; uniform float uFogN; uniform float uFogF; uniform float uFade;
  void main() {
    vec3 N = normalize(vN); if (!gl_FrontFacing) N = -N;
    vec3 V = normalize(uCam - vP);
    float nv = max(dot(N, V), 0.0);
    float fr = pow(1.0 - nv, uRimP);
    float dl = max(dot(N, uL), 0.0);
    vec3 H = normalize(uL + V);
    float sp = pow(max(dot(N, H), 0.0), 72.0) * uSpec;
    vec3 R = reflect(-V, N);
    vec3 env = mix(uEnvLo, uEnvHi, smoothstep(-0.4, 0.9, R.y)) + uBand * exp(-pow((R.y - 0.08) * 6.0, 2.0));
    vec3 c = uCol * (0.22 + 0.78 * dl) + uFill * uCol * max(-N.y, 0.0) * 0.6;
    c += env * uEnv * (0.3 + 0.7 * fr) + uRim * fr + vec3(sp) + uEmi;
    float a = clamp(uA + fr * (1.0 - uA) * 0.75 + sp * 0.6, 0.0, 1.0);
    float d = distance(uCam, vP);
    float k = (1.0 - 0.9 * clamp((d - uFogN) / (uFogF - uFogN), 0.0, 1.0)) * uFade;
    vec3 o = min(c * a, vec3(1.0)) * k;
    gl_FragColor = vec4(o, max(a * k, max(o.r, max(o.g, o.b))));
  }`;
  // The air over the planet: brightest just outside its edge.
  const ATMO_FS = `
  precision mediump float;
  varying vec3 vP; varying vec3 vN;
  uniform vec3 uCam; uniform vec3 uC1; uniform vec3 uC2; uniform float uK; uniform float uI; uniform float uSweep;
  void main() {
    vec3 N = normalize(vN); vec3 V = normalize(uCam - vP);
    float nv = dot(N, V);
    float i = gl_FrontFacing ? pow(1.0 - max(nv, 0.0), 5.0) * 0.9 : pow(clamp(-nv / uK, 0.0, 1.0), 2.2) * 1.15;
    i *= uI * smoothstep(uSweep, uSweep - 3.0, abs(vP.x));
    vec3 c = mix(uC1, uC2, smoothstep(-7.0, 7.0, vP.x)) * i;
    gl_FragColor = vec4(c, max(c.r, max(c.g, c.b)));
  }`;
  const GLOW_VS = `
  attribute vec2 aC;
  uniform vec3 uCtr; uniform vec2 uSz; uniform mat4 uV; uniform mat4 uP;
  varying vec2 vC;
  void main() { vec4 c = uV * vec4(uCtr, 1.0); c.xy += aC * uSz; vC = aC; gl_Position = uP * c; }`;
  const GLOW_FS = `
  precision mediump float;
  varying vec2 vC; uniform vec3 uCol; uniform float uI; uniform float uSharp;
  void main() {
    float d = dot(vC, vC);
    float i = (exp(-d * uSharp) - exp(-uSharp)) * uI;
    vec3 c = uCol * max(i, 0.0);
    gl_FragColor = vec4(c, max(c.r, max(c.g, c.b)));
  }`;
  const PTS_VS = `
  attribute vec3 aP; attribute vec4 aC; attribute float aPh;
  uniform mat4 uM; uniform mat4 uV; uniform mat4 uP; uniform float uT; uniform float uPx; uniform float uTw;
  uniform vec3 uDir; uniform float uSpd; uniform float uMax;
  varying vec3 vCol; varying float vA;
  void main() {
    float life = fract(uT * uSpd + aPh);
    vec3 p = aP + uDir * life;
    vec4 v = uV * uM * vec4(p, 1.0);
    gl_Position = uP * v;
    float tw = mix(1.0, 0.35 + 0.65 * (0.5 + 0.5 * sin(uT * 2.3 + aPh * 37.0)), uTw);
    float fade = uSpd > 0.0 ? sin(life * 3.14159) : 1.0;
    vA = tw * fade; vCol = aC.rgb;
    gl_PointSize = clamp(aC.a * uPx / max(-v.z, 0.1), 1.0, uMax);
  }`;
  const PTS_FS = `
  precision mediump float;
  varying vec3 vCol; varying float vA;
  void main() {
    vec2 q = gl_PointCoord * 2.0 - 1.0; float d = dot(q, q);
    float i = (exp(-d * 4.0) - 0.0183) * vA + max(0.0, 1.0 - d * 9.0) * 0.6 * vA;
    vec3 c = vCol * max(i, 0.0);
    gl_FragColor = vec4(c, max(c.r, max(c.g, c.b)));
  }`;

  function program(gl, vs, fs) {
    const make = (type, src) => {
      const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error("shader: " + gl.getShaderInfoLog(s));
      return s;
    };
    const p = gl.createProgram();
    gl.attachShader(p, make(gl.VERTEX_SHADER, vs)); gl.attachShader(p, make(gl.FRAGMENT_SHADER, fs));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error("program: " + gl.getProgramInfoLog(p));
    const u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) { const info = gl.getActiveUniform(p, i); u[info.name] = gl.getUniformLocation(p, info.name); }
    const a = {}, na = gl.getProgramParameter(p, gl.ACTIVE_ATTRIBUTES);
    for (let i = 0; i < na; i++) { const info = gl.getActiveAttrib(p, i); a[info.name] = gl.getAttribLocation(p, info.name); }
    return { p, u, a };
  }

  // ---------- materials ----------
  // col: body colour; a: how solid (1 = opaque); rim: light at the edges;
  // emi: its own light; env: how much it reflects; add: light only (adds up).
  function mat(o) {
    return { col: [0, 0, 0], a: 1, rim: [0, 0, 0], rimP: 3, emi: [0, 0, 0], spec: 0.6, env: 0.3, add: false, ...o };
  }
  function glass(c, o = {}) {
    return mat({ col: scale3(c, 0.55), a: 0.32, rim: scale3(c, 1.25), rimP: 2.2, emi: scale3(c, 0.1), spec: 1.3, env: 0.7, ...o });
  }
  const GOLD = [1, 0.76, 0.28];
  const gold = (o = {}) => mat({ col: [0.95, 0.68, 0.22], a: 1, rim: [1, 0.86, 0.45], rimP: 2.5, emi: [0.1, 0.06, 0.0], spec: 1.8, env: 1.1, ...o });

  // ---------- the renderer ----------
  class Renderer {
    constructor(gl) {
      this.gl = gl;
      this.lit = program(gl, MESH_VS, LIT_FS);
      this.atmo = program(gl, MESH_VS, ATMO_FS);
      this.glowP = program(gl, GLOW_VS, GLOW_FS);
      this.ptsP = program(gl, PTS_VS, PTS_FS);
      this.quad = this.buffer(new Float32Array([-1, -1, 1, -1, 1, 1, -1, -1, 1, 1, -1, 1]));
      this.cache = new Map();
      const range = gl.getParameter(gl.ALIASED_POINT_SIZE_RANGE);
      this.maxPoint = range ? range[1] : 64;
      this.list = [];
      // Glows and points inside an object drawn smaller are made smaller too.
      this.unit = 1;
    }
    buffer(data) { const gl = this.gl, b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW); return b; }
    // A shape is made once, the first time it is asked for.
    geo(key, make) {
      let g = this.cache.get(key);
      if (!g) { const raw = make(); g = { buf: this.buffer(new Float32Array(raw.d)), count: raw.count }; this.cache.set(key, g); }
      return g;
    }
    cloud(key, make) {
      let c = this.cache.get(key);
      if (!c) { const d = make(); c = { buf: this.buffer(new Float32Array(d)), count: d.length / 8 }; this.cache.set(key, c); }
      return c;
    }
    mesh(g, m, model, fade = 1) { this.list.push({ kind: m.atmo ? "atmo" : m.add ? "add" : m.a < 1 ? "glass" : "solid", g, m, model, fade }); }
    glow(pos, sx, sy, col, i = 1, sharp = 3.2) { this.list.push({ kind: "glow", pos, sx: sx * this.unit, sy: sy * this.unit, col, i, sharp }); }
    points(c, model, o = {}) { this.list.push({ kind: "pts", c, model, o: { ...o, size: (o.size || 1) * this.unit } }); }

    draw(cam, env, w, h) {
      const gl = this.gl, list = this.list;
      this.list = [];
      gl.viewport(0, 0, w, h);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      const vp = mul(cam.proj, cam.view);
      const depth = (m) => { const v = apply(cam.view, [m[12], m[13], m[14]]); return v[2]; };
      gl.enable(gl.DEPTH_TEST);
      gl.depthFunc(gl.LEQUAL);
      // Behind everything: soft glows that are part of the sky.
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.depthMask(false);
      for (const it of list) if (it.kind === "glow" && it.back) this.drawGlow(it, cam);
      // Solid things, then glass from far to near, then light.
      gl.disable(gl.BLEND); gl.depthMask(true); gl.disable(gl.CULL_FACE);
      for (const it of list) if (it.kind === "solid") this.drawMesh(this.lit, it, cam, vp, env);
      const glassy = list.filter((it) => it.kind === "glass").sort((a, b) => depth(a.model) - depth(b.model));
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false); gl.enable(gl.CULL_FACE);
      for (const it of glassy) {
        gl.cullFace(gl.FRONT); this.drawMesh(this.lit, it, cam, vp, env);
        gl.cullFace(gl.BACK); this.drawMesh(this.lit, it, cam, vp, env);
      }
      gl.disable(gl.CULL_FACE);
      gl.blendFunc(gl.ONE, gl.ONE);
      for (const it of list) {
        if (it.kind === "atmo") this.drawMesh(this.atmo, it, cam, vp, env);
        else if (it.kind === "add") this.drawMesh(this.lit, it, cam, vp, env);
      }
      for (const it of list) if (it.kind === "pts") this.drawPoints(it, cam);
      for (const it of list) if (it.kind === "glow" && !it.back) this.drawGlow(it, cam);
      gl.depthMask(true);
    }
    drawMesh(P, it, cam, vp, env) {
      const gl = this.gl, u = P.u, m = it.m;
      gl.useProgram(P.p);
      gl.bindBuffer(gl.ARRAY_BUFFER, it.g.buf);
      gl.enableVertexAttribArray(P.a.aP); gl.vertexAttribPointer(P.a.aP, 3, gl.FLOAT, false, 24, 0);
      gl.enableVertexAttribArray(P.a.aN); gl.vertexAttribPointer(P.a.aN, 3, gl.FLOAT, false, 24, 12);
      gl.uniformMatrix4fv(u.uM, false, it.model);
      gl.uniformMatrix4fv(u.uVP, false, vp);
      gl.uniformMatrix3fv(u.uNM, false, normalMatrix(it.model));
      gl.uniform3fv(u.uCam, cam.eye);
      if (P === this.atmo) {
        gl.uniform3fv(u.uC1, m.c1); gl.uniform3fv(u.uC2, m.c2);
        gl.uniform1f(u.uK, m.k); gl.uniform1f(u.uI, m.i * it.fade); gl.uniform1f(u.uSweep, m.sweep);
      } else {
        gl.uniform3fv(u.uL, env.light); gl.uniform3fv(u.uFill, env.fill);
        gl.uniform3fv(u.uEnvLo, env.lo); gl.uniform3fv(u.uEnvHi, env.hi); gl.uniform3fv(u.uBand, env.band);
        gl.uniform1f(u.uFogN, env.fog[0]); gl.uniform1f(u.uFogF, env.fog[1]);
        gl.uniform3fv(u.uCol, m.col); gl.uniform3fv(u.uEmi, m.emi); gl.uniform3fv(u.uRim, m.rim);
        gl.uniform1f(u.uA, m.add ? 0 : m.a); gl.uniform1f(u.uRimP, m.rimP); gl.uniform1f(u.uSpec, m.spec);
        gl.uniform1f(u.uEnv, m.env); gl.uniform1f(u.uFade, it.fade);
      }
      gl.drawArrays(gl.TRIANGLES, 0, it.g.count);
    }
    drawGlow(it, cam) {
      const gl = this.gl, P = this.glowP, u = P.u;
      gl.useProgram(P.p);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.quad);
      gl.enableVertexAttribArray(P.a.aC); gl.vertexAttribPointer(P.a.aC, 2, gl.FLOAT, false, 8, 0);
      gl.uniform3fv(u.uCtr, it.pos); gl.uniform2f(u.uSz, it.sx, it.sy);
      gl.uniformMatrix4fv(u.uV, false, cam.view); gl.uniformMatrix4fv(u.uP, false, cam.proj);
      gl.uniform3fv(u.uCol, it.col); gl.uniform1f(u.uI, it.i); gl.uniform1f(u.uSharp, it.sharp);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
    }
    drawPoints(it, cam) {
      const gl = this.gl, P = this.ptsP, u = P.u, o = it.o;
      gl.useProgram(P.p);
      gl.bindBuffer(gl.ARRAY_BUFFER, it.c.buf);
      gl.enableVertexAttribArray(P.a.aP); gl.vertexAttribPointer(P.a.aP, 3, gl.FLOAT, false, 32, 0);
      gl.enableVertexAttribArray(P.a.aC); gl.vertexAttribPointer(P.a.aC, 4, gl.FLOAT, false, 32, 12);
      gl.enableVertexAttribArray(P.a.aPh); gl.vertexAttribPointer(P.a.aPh, 1, gl.FLOAT, false, 32, 28);
      gl.uniformMatrix4fv(u.uM, false, it.model);
      gl.uniformMatrix4fv(u.uV, false, cam.view); gl.uniformMatrix4fv(u.uP, false, cam.proj);
      gl.uniform1f(u.uT, cam.t); gl.uniform1f(u.uPx, cam.px * (o.size || 1));
      gl.uniform1f(u.uTw, o.twinkle ?? 0.6); gl.uniform3fv(u.uDir, o.dir || [0, 0, 0]);
      gl.uniform1f(u.uSpd, o.speed || 0); gl.uniform1f(u.uMax, Math.min(this.maxPoint, 64 * cam.dpr));
      gl.drawArrays(gl.POINTS, 0, it.c.count);
    }
  }

  // A cloud of points: [x, y, z, r, g, b, size, phase] for each.
  function cloudOf(n, seed, place) {
    const rand = rng(seed), out = [];
    for (let i = 0; i < n; i++) { const p = place(rand, i); out.push(p[0], p[1], p[2], p[3], p[4], p[5], p[6], rand()); }
    return out;
  }
  const STARS = (R) => R.cloud("stars", () => cloudOf(260, 7, (r) => {
    const tint = r() < 0.3 ? [0.6, 0.75, 1] : r() < 0.5 ? [0.85, 0.7, 1] : [1, 1, 1];
    return [(r() - 0.5) * 34, (r() - 0.35) * 16, -6 - r() * 10, ...scale3(tint, 0.5 + r() * 0.5), 0.02 + r() * 0.035];
  }));

  // ---------- the products' objects ----------
  // Each is about one unit across, at the origin, and draws itself at `root`.
  // `k` is the hero moment, 0 to 1 over the first 1.4 seconds; `t` is time.

  const GENESIS = { amber: [1, 0.74, 0.18], pink: [0.96, 0.42, 0.68] };
  function genesisObject(R, detail) {
    const pieces = [{ p: [0, 0.05, 0], r: [0, 0, 0], s: [1, 1.45, 1] }];
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU + 0.35, tilt = 0.5 + (i % 2) * 0.16;
      pieces.push({ p: [Math.cos(a) * 0.2, -0.16, Math.sin(a) * 0.2], r: [Math.sin(a) * tilt, 0, -Math.cos(a) * tilt], s: [0.62 + (i % 3) * 0.1, 0.8 + (i % 2) * 0.25, 0.62 + (i % 3) * 0.1], a });
    }
    const rand = rng(11);
    for (const p of pieces) {
      const th = rand() * TAU, ph = (rand() - 0.5) * 2.2, d = 1.5 + rand() * 0.9;
      p.from = [Math.cos(th) * Math.cos(ph) * d, Math.sin(ph) * d * 0.7, Math.sin(th) * Math.cos(ph) * d];
      p.spin = [(rand() - 0.5) * 6, (rand() - 0.5) * 6, (rand() - 0.5) * 6];
    }
    const geos = [0, 1, 2].map((s) => R.geo("crystal" + s, () => crystal(6, 0.16, 0.42, 0.2, 0.1, 3 + s)));
    const cube = R.geo("gcube", () => roundedBox(0.11, 0.11, 0.11, 0.02, 3));
    const mats = pieces.map((_, i) => glass(mix3(GENESIS.amber, GENESIS.pink, i / 6)));
    return (t, root, k) => {
      // Every ten seconds the idea loosens a little and comes back together.
      const loop = (t % 10) / 10, loose = detail ? Math.pow(Math.sin(Math.max(0, loop - 0.7) / 0.3 * Math.PI), 2) * 0.25 : 0;
      const spin = M(root, RY(t * TAU / 12));
      pieces.forEach((p, i) => {
        const back = 0.55 * Math.pow(burst((k * 1.4 - i * 0.04) / 1.15), 2) + loose;
        const pos = [mix(p.p[0], p.from[0], back), mix(p.p[1], p.from[1], back) + Math.sin(t * 0.9 + i) * 0.012, mix(p.p[2], p.from[2], back)];
        const m = M(spin, T(...pos), RX(p.r[0] + p.spin[0] * back), RY(p.spin[1] * back + i), RZ(p.r[2] + p.spin[2] * back), S(...p.s));
        R.mesh(geos[i % 3], mats[i], m);
      });
      if (detail) {
        for (let i = 0; i < 5; i++) {
          const a = t * 0.35 + (i / 5) * TAU, rr = 0.62 + (i % 2) * 0.12;
          const m = M(root, RY(a), T(rr, Math.sin(t * 0.7 + i * 2) * 0.18 + 0.05, 0), RX(t + i), RZ(t * 0.6));
          R.mesh(cube, glass(i % 2 ? GENESIS.pink : GENESIS.amber, { a: 0.4 }), m);
        }
      }
      R.glow(apply(root, [0, 0.02, 0]), 0.55, 0.55, [1, 0.62, 0.3], 0.55 + 0.6 * burst(k), 3);
    };
  }

  const ORBYT = { pink: [0.95, 0.3, 0.62], gold: [0.98, 0.8, 0.26], teal: [0.18, 0.84, 0.76] };
  function orbytObject(R, detail) {
    const core = R.geo("sph24", () => sphere(20)), small = R.geo("sph12", () => sphere(12));
    const rings = [[0.56, 1.22, 0.22, ORBYT.pink, 7], [0.8, 1.36, -0.38, ORBYT.gold, 10], [1.04, 1.1, 0.52, ORBYT.teal, 12]];
    const ringGeo = rings.map((r, i) => R.geo("oring" + i, () => torus(r[0], 0.0055, 96, 4)));
    const mini = R.geo("omini", () => torus(0.11, 0.006, 40, 4));
    const coreMat = mat({ col: [1, 0.82, 0.62], emi: [0.42, 0.24, 0.16], rim: [1, 0.4, 0.62], rimP: 1.8, spec: 0.9, env: 0.3 });
    return (t, root, k) => {
      const flare = burst(k), extra = ease(k) * TAU;
      const body = M(root, RY(t * TAU / 40));
      R.mesh(core, coreMat, M(body, S(0.2 + 0.03 * Math.sin(t * 2))));
      R.glow(apply(root, [0, 0, 0]), 0.42 + flare * 0.8, 0.42 + flare * 0.8, [1, 0.55, 0.45], 0.55 + flare, 3.2);
      R.glow(apply(root, [0, 0, 0]), 1.5, 1.5, [0.9, 0.3, 0.6], 0.32, 3.5);
      rings.forEach((r, i) => {
        const plane = M(body, RZ(r[2]), RX(r[1] - Math.PI / 2), S(1 - 0.2 * flare));
        R.mesh(ringGeo[i], mat({ add: true, emi: scale3(r[3], 0.55), col: [0, 0, 0], rim: [0, 0, 0], spec: 0, env: 0 }), M(plane, RX(Math.PI / 2)));
        const a = (t / r[4]) * TAU + i * 2.1 + extra;
        const pos = M(plane, RZ(a), T(r[0], 0, 0));
        const size = [0.07, 0.085, 0.06][i];
        R.mesh(small, glass(r[3], { a: 0.9, col: scale3(r[3], 0.8), emi: scale3(r[3], 0.18) }), M(pos, S(size)));
        if (i === 1) R.mesh(mini, mat({ add: true, emi: scale3(r[3], 0.7) }), M(pos, RX(0.5)));
        R.glow(apply(pos, [0, 0, 0]), size * 3.2, size * 3.2, r[3], 0.6, 3);
      });
      if (detail) R.points(R.cloud("odust", () => cloudOf(70, 21, (r) => { const a = r() * TAU, d = 0.4 + r() * 1.0; return [Math.cos(a) * d, (r() - 0.5) * 0.5, Math.sin(a) * d, 1, 0.75, 0.85, 0.012 + r() * 0.012]; })), M(body, RX(0.25)), { twinkle: 0.9 });
    };
  }

  const VAULT = [[0.98, 0.76, 0.2], [0.18, 0.82, 0.74], [0.95, 0.36, 0.62], [0.55, 0.45, 0.98], [0.3, 0.6, 1]];
  function appvaultObject(R, detail) {
    const slab = R.geo("vslab", () => roundedBox(0.86, 0.15, 0.86, 0.04, 5));
    const icon = R.geo("vicon", () => roundedBox(0.2, 0.05, 0.2, 0.05, 4));
    const edge = R.geo("vedge", () => roundedBox(0.94, 0.96, 0.94, 0.08, 5));
    return (t, root, k) => {
      const open = 0.5 * burst(k);
      const body = M(root, RY(-0.6 + t * TAU / 16 + open * 1.2), RX(0.28));
      for (let i = 0; i < 5; i++) {
        // In turn, one tile slides out of the stack and back.
        const phase = ((t / 2.2) % 5), turn = Math.floor(phase), f = phase - turn;
        const out = detail && turn === i ? Math.sin(f * Math.PI) * 0.42 : 0;
        const y = (i - 2) * 0.172 * (1 + open * 2.2);
        const m = M(body, T(0, y, out), RY(open * (i - 2) * 0.5));
        const c = VAULT[i];
        R.mesh(slab, glass(c, { col: scale3(c, 0.35), a: 0.42, rim: scale3(c, 1.1) }), m);
        for (let j = 0; j < (detail ? 3 : 1); j++) {
          R.mesh(icon, mat({ col: scale3(c, 0.9), emi: scale3(c, 0.45), rim: scale3(c, 0.8), a: 1, spec: 1.2 }), M(m, T(-0.26 + j * 0.26 + (detail ? 0 : 0.26), 0.07, 0.24)));
        }
      }
      R.mesh(edge, glass([0.9, 0.85, 0.6], { a: 0.06, col: [0.1, 0.1, 0.12], rim: [0.95, 0.85, 0.5], rimP: 3.5, emi: [0, 0, 0] }), body, 1 - open * 1.6);
      R.glow(apply(root, [0, -0.1, 0]), 0.9, 0.9, [0.95, 0.72, 0.3], 0.38, 3);
    };
  }

  const ICE = [0.45, 0.82, 1], FROST = [0.75, 0.92, 1];
  function fridgeObject(R, detail) {
    const body = R.geo("fbody", () => roundedBox(0.6, 1.08, 0.52, 0.08, 6));
    const shelf = R.geo("fshelf", () => roundedBox(0.5, 0.012, 0.4, 0.006, 2));
    const seam = R.geo("fseam", () => roundedBox(0.58, 0.014, 0.02, 0.007, 2));
    const handle = R.geo("fhandle", () => roundedBox(0.03, 0.3, 0.04, 0.015, 3));
    const ring = R.geo("fring", () => torus(0.56, 0.008, 96, 5));
    const arc = R.geo("farc", () => torus(0.56, 0.016, 72, 6, TAU * 0.72));
    const phone = R.geo("fphone", () => roundedBox(0.24, 0.46, 0.035, 0.045, 4));
    const screen = R.geo("fscreen", () => roundedBox(0.2, 0.38, 0.01, 0.03, 2));
    return (t, root, k) => {
      const swell = burst(k);
      const f = M(root, RY(-0.45 + Math.sin(t * TAU / 12) * 0.12), T(-0.18, 0, 0));
      R.mesh(body, glass(ICE, { a: 0.24, col: [0.1, 0.25, 0.4], rim: [0.55, 0.88, 1], emi: [0.02, 0.06, 0.1] }), f);
      R.glow(apply(f, [0, 0.05, 0]), 0.42, 0.62, [0.45, 0.8, 1], 0.55 + 0.6 * swell, 2.6);
      R.mesh(shelf, mat({ col: [0.6, 0.85, 1], a: 0.6, emi: [0.1, 0.25, 0.35], spec: 0.5 }), M(f, T(0, -0.12, 0)));
      R.mesh(shelf, mat({ col: [0.6, 0.85, 1], a: 0.6, emi: [0.1, 0.25, 0.35], spec: 0.5 }), M(f, T(0, -0.36, 0)));
      R.mesh(seam, mat({ col: [0.05, 0.1, 0.2], a: 1, rim: [0.4, 0.7, 1] }), M(f, T(0, 0.2, 0.26)));
      R.mesh(handle, mat({ col: [0.8, 0.9, 1], a: 1, spec: 1.6, env: 1, rim: [0.6, 0.85, 1] }), M(f, T(0.22, -0.1, 0.28)));
      R.mesh(handle, mat({ col: [0.8, 0.9, 1], a: 1, spec: 1.6, env: 1, rim: [0.6, 0.85, 1] }), M(f, T(0.22, 0.35, 0.28), S(1, 0.45, 1)));
      // The temperature ring: a faint full circle and a bright gauge.
      const tr = M(f, T(0, -0.02, 0), RX(0.18));
      R.mesh(ring, mat({ add: true, emi: [0.12, 0.3, 0.45] }), tr);
      R.mesh(arc, mat({ add: true, emi: [0.35, 0.85, 1] }), M(tr, RY(-t * TAU / 9 - ease(k) * TAU), S(1 + 0.12 * swell)));
      // The sensor's pulse goes to the phone, which lights up.
      const ph = M(root, T(0.62, -0.12, 0.22), RY(-0.55), RZ(0.08), T(0, Math.sin(t * 1.3) * 0.02, 0));
      R.mesh(phone, mat({ col: [0.06, 0.08, 0.14], a: 1, rim: [0.5, 0.75, 1], spec: 1.2, env: 0.8 }), ph);
      const cycle = (t % 3.2) / 3.2, travel = clamp01(cycle / 0.42), hit = Math.max(0, 1 - Math.abs(cycle - 0.5) * 6);
      R.mesh(screen, mat({ col: [0.05, 0.15, 0.25], a: 1, emi: mix3([0.04, 0.16, 0.3], [0.35, 0.8, 1], hit) }), M(ph, T(0, 0, 0.02)));
      if (detail || cycle < 0.5) {
        const a = apply(f, [0.24, 0.42, 0.22]), b = apply(ph, [0, 0.05, 0.04]);
        const u = ease(travel), mid = [(a[0] + b[0]) / 2, Math.max(a[1], b[1]) + 0.32, (a[2] + b[2]) / 2];
        const q = [0, 1, 2].map((i) => (1 - u) * (1 - u) * a[i] + 2 * (1 - u) * u * mid[i] + u * u * b[i]);
        if (cycle < 0.44) R.glow(q, 0.09, 0.09, [0.6, 0.9, 1], 1.6, 2.4);
        if (hit > 0) R.glow(apply(ph, [0, 0, 0.03]), 0.34, 0.5, [0.4, 0.8, 1], hit * 0.9, 2.6);
      }
      R.points(R.cloud("frost", () => cloudOf(detail ? 90 : 40, 31, (r) => { const a = r() * TAU, d = 0.25 + r() * 0.5; return [Math.cos(a) * d, -0.6 + r() * 0.4, Math.sin(a) * d, ...FROST, 0.01 + r() * 0.014]; })), f, { dir: [0, 1.3, 0], speed: 0.09, twinkle: 0.4 });
    };
  }

  const ARMOR = { violet: [0.56, 0.42, 1], lilac: [0.75, 0.66, 1], mint: [0.42, 0.96, 0.78] };
  function shieldObject(R, detail) {
    const shield = R.geo("shield", () => extrude(SHIELD, 0.12, 0.13));
    const inner = R.geo("shieldin", () => extrude(SHIELD.map((p) => [p[0] * 0.66, p[1] * 0.66 - 0.02]), 0.04, 0.07));
    const check = R.geo("check", () => extrude(CHECK, 0.12));
    const slots = [[-0.17, 0.08], [0.17, 0.08], [0, -0.2]];
    return (t, root, k) => {
      const pop = burst(k);
      const s = M(root, RY(Math.sin(t * TAU / 10) * 0.32), RX(-0.06));
      R.mesh(shield, glass(ARMOR.violet, { a: 0.5, col: [0.22, 0.16, 0.5], rim: [0.7, 0.6, 1], emi: [0.05, 0.03, 0.14] }), s);
      R.mesh(inner, glass(ARMOR.lilac, { a: 0.55, col: [0.4, 0.32, 0.8], emi: [0.08, 0.06, 0.2] }), M(s, T(0, 0, 0.09)));
      R.glow(apply(s, [0, 0, -0.1]), 0.95, 1.05, [0.5, 0.35, 1], 0.45, 3);
      // Checks orbit, then lock into the shield one after another (on the
      // home page's orbit they stay locked in).
      const cyc = detail ? ((t + 2.9) % 8) / 8 : 0.7;
      slots.forEach((slot, i) => {
        const a = t * TAU / 9 + (i / 3) * TAU;
        const orbit = apply(M(root, RX(0.35), RY(a)), [0.82, 0, 0]);
        const lockAt = 0.4 + i * 0.04;
        let lk = clamp01((cyc - lockAt) / 0.08);
        if (cyc > 0.9) lk = 1 - clamp01((cyc - 0.9) / 0.08);
        lk = ease(lk) * (1 - pop);
        const target = apply(s, [slot[0], slot[1], 0.22]);
        const p = mix3(orbit, target, lk);
        const size = (i === 2 ? 0.19 : 0.15);
        const m = M(T(...p), RY(mix(a * 2, 0, lk)), RX(mix(0.4, -0.06, lk)), S(size));
        R.mesh(check, mat({ col: scale3(ARMOR.mint, 0.7), emi: scale3(ARMOR.mint, 0.3 + 0.4 * lk), rim: ARMOR.mint, a: 1, spec: 1.2 }), m);
        const snap = Math.max(0, 1 - Math.abs(cyc - (lockAt + 0.08)) * 25);
        const lockIn = k > 0 && k < 1 ? Math.max(0, 1 - Math.abs(k - 0.82 - i * 0.04) * 9) : 0;
        if ((snap > 0 && detail) || lockIn > 0) R.glow(target, 0.24, 0.24, ARMOR.mint, Math.max(snap, lockIn) * 1.4, 2.4);
      });
    };
  }

  const RANK = { green: [0.2, 0.86, 0.48], gold: GOLD };
  function rankupObject(R, detail) {
    const coin = R.geo("coin", () => cylinder(0.34, 0.07, 56));
    const lip = R.geo("coinlip", () => torus(0.34, 0.036, 56, 8));
    const emboss = R.geo("coinstar", () => extrude(star(5, 0.17, 0.075), 0.03));
    const plate = R.geo("badge", () => extrude(HEX, 0.08, 0.05));
    const chev = R.geo("chev", () => extrude(CHEVRON, 0.06));
    return (t, root, k) => {
      // Springy, for the reward: the badge bounces, the coin spins twice.
      const pop = 1 + 0.35 * Math.exp(-4 * k) * Math.sin(3 * Math.PI * clamp01(k));
      const c = M(root, T(0.08, -0.12 + Math.sin(t * TAU / 6) * 0.03 + 0.12 * burst(k), 0.08), RY(t * TAU / 4.5 + 0.6 + ease(k) * TAU * 2), RX(0.12));
      R.mesh(coin, gold(), c);
      R.mesh(lip, gold({ col: [1, 0.78, 0.3] }), M(c, T(0, 0, 0.035), RX(Math.PI / 2)));
      R.mesh(lip, gold({ col: [1, 0.78, 0.3] }), M(c, T(0, 0, -0.035), RX(Math.PI / 2)));
      R.mesh(emboss, gold({ col: [1, 0.85, 0.4], emi: [0.15, 0.1, 0.02] }), M(c, T(0, 0, 0.045)));
      R.mesh(emboss, gold({ col: [1, 0.85, 0.4], emi: [0.15, 0.1, 0.02] }), M(c, T(0, 0, -0.045), RY(Math.PI)));
      R.glow(apply(c, [0, 0, 0]), 0.7, 0.7, [1, 0.72, 0.25], 0.42, 3);
      const b = M(root, T(-0.3, 0.3, -0.12), RZ(0.12 + Math.sin(t * TAU / 8) * 0.06), RY(0.35 + Math.sin(t * TAU / 10) * 0.2), S(pop * 0.85));
      R.mesh(plate, glass(RANK.green, { a: 0.55, col: [0.08, 0.4, 0.22], rim: [0.45, 1, 0.65], emi: [0.02, 0.12, 0.05] }), b);
      R.mesh(chev, gold({ emi: [0.18, 0.12, 0.02] }), M(b, T(0, 0.07, 0.07), S(0.5)));
      R.mesh(chev, gold({ emi: [0.18, 0.12, 0.02] }), M(b, T(0, -0.1, 0.07), S(0.5)));
      R.glow(apply(b, [0, 0, 0]), 0.5, 0.5, RANK.green, 0.35, 3);
      R.points(R.cloud("spark" + (detail ? 1 : 0), () => cloudOf(detail ? 46 : 18, 41, (r) => { const a = r() * TAU, d = 0.3 + r() * 0.55; return [Math.cos(a) * d, (r() - 0.4) * 0.9, Math.sin(a) * d * 0.6 + 0.1, 1, 0.88, 0.55, 0.014 + r() * 0.02]; })), root, { twinkle: 1 });
    };
  }

  const OBJECTS = { genesis: genesisObject, orbyt: orbytObject, appvault: appvaultObject, cyberlogix: fridgeObject, omniarmor: shieldObject, rankup: rankupObject };
  // The order around the horizon: the builders' tools, then the apps.
  const ORBIT = ["genesis", "orbyt", "appvault", "cyberlogix", "omniarmor", "rankup"];
  const TINT = { genesis: [1, 0.66, 0.3], orbyt: [0.95, 0.4, 0.66], appvault: [0.95, 0.78, 0.3], cyberlogix: [0.4, 0.75, 1], omniarmor: [0.6, 0.45, 1], rankup: [0.3, 0.9, 0.55] };

  // ---------- scenes ----------
  const SKY = { light: norm([-0.45, 0.8, 0.55]), fill: [0.25, 0.35, 0.7], lo: [0.02, 0.03, 0.08], hi: [0.32, 0.38, 0.6], band: [0.55, 0.65, 0.95], fog: [7, 22] };

  function horizonScene(R) {
    const planet = R.geo("planet", () => sphere(64));
    const ringGeo = R.geo("hring", () => torus(1, 0.004, 180, 4));
    const objs = ORBIT.map((key) => OBJECTS[key](R, false));
    const PR = 14, PC = [0, -PR - 1.05, -3];
    const lights = R.cloud("city", () => cloudOf(900, 5, (r) => {
      // Lights on the far side of the planet's top, thickest near the edge.
      const a = (r() - 0.5) * 0.9, b = -0.06 - Math.pow(r(), 1.8) * 0.5;
      const warm = r() < 0.35;
      return [Math.sin(a) * Math.cos(b) * PR, Math.cos(a) * Math.cos(b) * PR, Math.sin(b) * PR, ...(warm ? [1, 0.72, 0.42] : [0.4, 0.78, 1]), 0.01 + r() * 0.018];
    }));
    const trail = R.cloud("trail", () => cloudOf(160, 13, (r, i) => { const a = (i / 160) * TAU; return [Math.cos(a), (r() - 0.5) * 0.02, Math.sin(a), 0.55, 0.75, 1, 0.012 + r() * 0.012]; }));
    return {
      env: SKY, fov: 0.52, posterT: 3.4,
      // A computer's hero has the words over its left part: the orbit sits right.
      frame: (aspect) => (aspect > 2.2 ? { w: 3.85, h: 1.3, eye: [0, 0.55, 0], target: [0, 0.15, 0] } : { w: 3.4, h: 1.95, eye: [0, 0.8, 0], target: [-0.62, 0.2, 0] }),
      draw(t, ctx, cam) {
        const k = ctx.k, swell = burst(k);
        // The edge of the planet as the camera sees it, where the light rises.
        const ce = sub(cam.eye, PC), d = Math.hypot(ce[1], ce[2]);
        const u = [0, ce[1] / d, ce[2] / d], v = [0, u[2], -u[1]], th = Math.acos(PR / d);
        const limb = [0, PC[1] + PR * (Math.cos(th) * u[1] + Math.sin(th) * v[1]), PC[2] + PR * (Math.cos(th) * u[2] + Math.sin(th) * v[2])];
        // The wide sky glow is the stage's own background (site.css): a soft
        // gradient costs a poster many bytes.
        // (No stars of its own: the page's sky has them, behind.)
        R.mesh(planet, mat({ col: [0.015, 0.03, 0.08], a: 1, rim: [0.1, 0.25, 0.65], rimP: 5, spec: 0.15, env: 0.12, emi: [0.004, 0.008, 0.02] }), M(T(...PC), RY(t * TAU / 240), S(PR)));
        R.mesh(planet, { atmo: true, c1: [0.2, 0.85, 1], c2: [0.66, 0.38, 1], k: 0.3, i: 1 + 0.5 * swell, sweep: 14 }, M(T(...PC), S(PR * 1.03)));
        R.points(lights, T(...PC), { twinkle: 0.5 });
        // The sunrise on the edge: a bright thin line and a wide soft glow.
        R.glow([0, limb[1] + 0.02, limb[2] + 0.4], 3.2 * (1 + 0.6 * swell), 0.07, [0.7, 0.95, 1], 1.0 + swell, 2.0);
        R.glow([0, limb[1] + 0.05, limb[2] + 0.2], 5.5, 0.6, [0.25, 0.6, 1], 0.42 + 0.3 * swell, 2.6);
        // The orbit: a thin bright ellipse, tilted toward the camera.
        const tilt = M(T(0.4, 0.3 + ctx.scroll * 0.25, -1.1), RZ(-0.07), RX(0.24));
        const radius = [2.6, 1.1];
        const ring = M(tilt, S(radius[0], 1, radius[1]));
        R.mesh(ringGeo, mat({ add: true, emi: scale3([0.3, 0.52, 1], 1 + 1.5 * swell) }), ring);
        R.points(trail, M(tilt, RY(-t * 0.05), S(radius[0], 1, radius[1])), { twinkle: 0.9 });
        const turn = t * TAU / 70 + ctx.scroll * 0.9 - 0.305;
        objs.forEach((draw, i) => {
          // The hero moment: each object hops in turn as the light rises.
          const hop = burst((k * 1.4 - 0.15 - i * 0.08) / 0.7);
          const a = turn + (i / objs.length) * TAU;
          const local = [Math.cos(a) * radius[0], 0, Math.sin(a) * radius[1]];
          const p = apply(tilt, local);
          const near = (local[2] / radius[1] + 1) / 2;
          const s = 0.5 * (0.78 + 0.22 * near) * (1 + 0.12 * hop);
          const y = p[1] + hop * 0.22 + Math.sin(t * 0.8 + i * 1.7) * 0.05;
          R.glow([p[0], y - 0.02, p[2]], 0.75 * s, 0.75 * s, TINT[ORBIT[i]], 0.35 + 0.4 * hop, 3);
          R.unit = s;
          draw(t + i * 3, M(T(p[0], y, p[2]), RY(-0.35 * Math.sign(p[0])), S(s)), 1);
          R.unit = 1;
        });
      },
    };
  }

  function productScene(key) {
    return (R) => {
      const draw = OBJECTS[key](R, true);
      return {
        posterT: { cyberlogix: 4.2, appvault: 3.4, rankup: 3.6 }[key] || 3.2,
        env: { ...SKY, band: mix3([0.55, 0.65, 0.95], TINT[key], 0.45) }, fov: 0.5,
        frame: () => { const f = { orbyt: 1.2, omniarmor: 1.12, cyberlogix: 1.05 }[key] || 1.0; return { w: f, h: f, eye: [0, 0.32, 0], target: [0, 0, 0] }; },
        draw(t, ctx) {
          R.list.push({ kind: "glow", back: true, pos: [0, -0.05, -1.5], sx: 1.75, sy: 1.75, col: mix3([0.2, 0.3, 0.8], TINT[key], 0.5), i: 0.32, sharp: 2.6 });
          R.points(R.cloud("pdust", () => cloudOf(46, 9, (r) => [(r() - 0.5) * 3.2, (r() - 0.5) * 2.6, -0.6 - r() * 1.6, 0.75, 0.82, 1, 0.012 + r() * 0.016])), I(), { twinkle: 0.8 });
          draw(t, M(T(0, ctx.scroll * 0.15, 0), RX(ctx.scroll * 0.25)), ctx.k);
        },
      };
    };
  }

  const SCENES = { horizon: horizonScene };
  for (const key of ORBIT) SCENES[key] = productScene(key);

  // ---------- the stage ----------
  function camera(scene, aspect, w, h, dpr, ctx, t) {
    const f = scene.frame(aspect);
    const dist = fitDistance(f.w, f.h, aspect, scene.fov);
    const yaw = ctx.px * 0.07, pitch = ctx.py * 0.045 + ctx.scroll * 0.06;
    const eye = [f.target[0] + Math.sin(yaw) * dist, f.target[1] + f.eye[1] + Math.sin(pitch) * dist, f.target[2] + Math.cos(yaw) * dist];
    return { eye, view: lookAt(eye, f.target), proj: perspective(scene.fov, aspect, 0.1, 60), px: h / (2 * Math.tan(scene.fov / 2)), dpr, t };
  }

  // Live, a computer drawing WebGL without a graphics card (in software)
  // gets no context and keeps the poster: the scene would cost it a whole
  // processor. The posters themselves may be drawn in software.
  function context(canvas, still) {
    const o = { alpha: true, premultipliedAlpha: true, antialias: true, depth: true, powerPreference: "high-performance",
      preserveDrawingBuffer: !!still, failIfMajorPerformanceCaveat: !still };
    const gl = canvas.getContext("webgl", o) || canvas.getContext("experimental-webgl", o);
    if (!gl || still) return gl;
    const info = gl.getExtension("WEBGL_debug_renderer_info");
    const name = info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : "";
    if (/swiftshader|llvmpipe|softpipe|software|basic render/i.test(name)) {
      const lose = gl.getExtension("WEBGL_lose_context");
      if (lose) lose.loseContext();
      return null;
    }
    return gl;
  }

  // One frame at time t, for the posters (tools/gx_posters.py). The canvas
  // keeps the size it is given; the scene fits it.
  function still(canvas, name, t, ctx = { px: 0, py: 0, scroll: 0, k: 1 }) {
    const gl = context(canvas, true);
    if (!gl) return false;
    const R = new Renderer(gl), scene = SCENES[name](R);
    t = t ?? scene.posterT ?? 3.2;
    const cam = camera(scene, canvas.width / canvas.height, canvas.width, canvas.height, 2, ctx, t);
    scene.draw(t, ctx, cam);
    R.draw(cam, scene.env, canvas.width, canvas.height);
    return true;
  }

  // The canvas covers the poster exactly: the same shape, cropped the same
  // way (object-fit: cover), so the change from picture to 3D is invisible.
  function coverSize(boxW, boxH, aspect) {
    return boxW / boxH > aspect ? [boxW, boxW / aspect] : [boxH * aspect, boxH];
  }

  // The live scene in a stage: `<div class="gx-stage" data-gx="name">` holding
  // its poster `<img class="gx-poster">`. Returns { stop() }, or null where
  // there is no WebGL (the poster stays).
  function mount(stage, name, opts = {}) {
    const poster = stage.querySelector(".gx-poster");
    const make = SCENES[name];
    if (!make || !poster) return null;
    const canvas = document.createElement("canvas");
    canvas.className = "gx-canvas";
    canvas.setAttribute("aria-hidden", "true");
    const gl = context(canvas, false);
    if (!gl) return null;
    let R, scene;
    try { R = new Renderer(gl); scene = make(R); } catch (err) { return null; }
    stage.appendChild(canvas);
    const phone = matchMedia("(max-width: 720px)").matches;
    const dprCap = phone ? 1.5 : 2;
    const ctx = { px: 0, py: 0, scroll: 0, k: 0 }, aim = { px: 0, py: 0 };
    // The scene starts on the poster's own moment, so the change is seamless,
    // and plays its hero moment from there.
    const t0 = scene.posterT ?? 3.2;
    let aspect = 1, width = 1, height = 1, dpr = 1, raf = 0, visible = true, shown = false, stopped = false, started = 0, last = 0, clock = t0;

    const size = () => {
      aspect = (poster.naturalWidth && poster.naturalHeight) ? poster.naturalWidth / poster.naturalHeight : (Number(stage.dataset.gxAspect) || 1);
      const box = stage.getBoundingClientRect();
      dpr = Math.min(window.devicePixelRatio || 1, dprCap);
      let [cw, ch] = coverSize(Math.max(1, box.width), Math.max(1, box.height), aspect);
      // At most about 2.4 million pixels drawn per frame, fewer on a
      // computer that can't keep up (quality, below).
      const k = Math.min(1, Math.sqrt(2.4e6 / (cw * ch * dpr * dpr))) * quality;
      width = Math.round(cw * dpr * k); height = Math.round(ch * dpr * k);
      if (canvas.width !== width || canvas.height !== height) { canvas.width = width; canvas.height = height; }
    };
    const frame = (now) => {
      raf = 0;
      if (stopped || !visible || document.hidden) return;
      if (!started) { started = now; last = now; }
      // The first two seconds share the processor with the page still
      // settling in, so they don't count.
      if (now > last && now - started > 2000) pace(now - last);
      if (stopped) return;
      clock += Math.min(0.05, (now - last) / 1000); last = now;
      ctx.px += (aim.px - ctx.px) * 0.05; ctx.py += (aim.py - ctx.py) * 0.05;
      const rect = stage.getBoundingClientRect();
      ctx.scroll = clamp01(-rect.top / Math.max(1, rect.height));
      ctx.k = clamp01((clock - t0) / 1.4);
      const cam = camera(scene, aspect, width, height, dpr, ctx, clock);
      scene.draw(clock, ctx, cam);
      R.draw(cam, scene.env, width, height);
      if (!shown) { shown = true; stage.classList.add("gx-live"); }
      raf = requestAnimationFrame(frame);
    };
    // Keeping up: every 30 frames the typical frame time is looked at. Too
    // slow (under about 45 a second), the scene draws fewer pixels, down to
    // half; still far too slow at half, it gives way to the poster.
    let quality = 1, times = [], slow = 0;
    const pace = (dt) => {
      if (dt > 250) { times = []; return; }  // back from a pause
      times.push(dt);
      if (times.length < 30) return;
      const typical = times.sort((a, b) => a - b)[15];
      times = [];
      if (typical > 22 && quality > 0.5) { quality = Math.max(0.5, quality * 0.75); size(); }
      else if (typical > 50 && quality <= 0.5) { if (++slow >= 3) stop(); }
      else slow = 0;
    };
    const wake = () => { if (!raf && !stopped && visible && !document.hidden) { last = performance.now(); raf = requestAnimationFrame(frame); } };
    const io = new IntersectionObserver((es) => { visible = es[es.length - 1].isIntersecting; if (visible) wake(); }, { rootMargin: "80px" });
    io.observe(stage);
    // The pointer tilts the scene a few degrees; touch never does (and the
    // canvas takes no touches, so scrolling is the page's own).
    const move = (ev) => {
      if (ev.pointerType && ev.pointerType !== "mouse") return;
      aim.px = clamp01(ev.clientX / window.innerWidth) * 2 - 1;
      aim.py = clamp01(ev.clientY / window.innerHeight) * 2 - 1;
    };
    const onVis = () => { if (!document.hidden) wake(); };
    const onResize = () => size();
    const reduce = matchMedia("(prefers-reduced-motion: reduce)");
    const onReduce = () => { if (reduce.matches) stop(); };
    const calm = opts.calm || null;
    const onCalm = () => { if (calm && calm.checked) stop(); };
    window.addEventListener("pointermove", move, { passive: true });
    window.addEventListener("resize", onResize, { passive: true });
    document.addEventListener("visibilitychange", onVis);
    reduce.addEventListener?.("change", onReduce);
    calm?.addEventListener("change", onCalm);
    canvas.addEventListener("webglcontextlost", (ev) => { ev.preventDefault(); stop(); });
    function stop() {
      if (stopped) return;
      stopped = true;
      if (raf) cancelAnimationFrame(raf);
      io.disconnect();
      window.removeEventListener("pointermove", move);
      window.removeEventListener("resize", onResize);
      document.removeEventListener("visibilitychange", onVis);
      reduce.removeEventListener?.("change", onReduce);
      calm?.removeEventListener("change", onCalm);
      stage.classList.remove("gx-live");
      canvas.remove();
      const lose = gl.getExtension("WEBGL_lose_context");
      if (lose) lose.loseContext();
    }
    size();
    wake();
    return { stop, canvas, get clock() { return clock; } };
  }

  const GX3D = { clamp01, ease, burst, rng, T, S, RX, RY, RZ, M, apply, fitDistance, Geo, sphere, torus, roundedBox, crystal, earcut, extrude, cylinder, star, SHIELD, CHECK, CHEVRON, mat, glass, Renderer, OBJECTS, ORBIT, SCENES, still, coverSize, mount };
  if (typeof module === "object" && module.exports) module.exports = GX3D;
  else root.GX3D = GX3D;
})(typeof window !== "undefined" ? window : globalThis);
