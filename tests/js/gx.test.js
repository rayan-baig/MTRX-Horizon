// The motion and 3D code's plain parts (1.43.0): `node --test tests/js/gx.test.js`.
// static/js/gx.js and static/js/gx-3d.js, read here without a page.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");

const load = async (name) => require(path.join(__dirname, "..", "..", "static", "js", name));

test("numbers to count up keep their commas, decimals and words", async () => {
  const { GX } = await load("gx.js");
  const c = GX.parseCount("1,234 apps");
  assert.deepEqual(c, { before: "", value: 1234, decimals: 0, comma: true, after: " apps" });
  assert.equal(GX.formatCount(c, 617), "617 apps");
  assert.equal(GX.formatCount(c, 1234), "1,234 apps");
  const p = GX.parseCount("99.9%");
  assert.equal(GX.formatCount(p, 50), "50.0%");
  assert.equal(GX.parseCount("Six"), null);
  assert.equal(GX.formatCount(GX.parseCount("6"), 6), "6");
});

test("3D only where it is wanted", async () => {
  const { GX } = await load("gx.js");
  const win = (o = {}) => ({
    matchMedia: (q) => ({ matches: !!o.reduce && q.includes("reduce") }),
    navigator: { connection: { saveData: !!o.save }, deviceMemory: o.mem },
    document: { getElementById: () => (o.calm ? { checked: true } : null) },
  });
  assert.equal(GX.wants3d(win()), true);
  assert.equal(GX.wants3d(win({ mem: 8 })), true);
  assert.equal(GX.wants3d(win({ reduce: true })), false);
  assert.equal(GX.wants3d(win({ save: true })), false);
  assert.equal(GX.wants3d(win({ mem: 2 })), false);
  assert.equal(GX.wants3d(win({ calm: true })), false);
});

test("outlines cut into triangles that cover them exactly", async () => {
  const G = await load("gx-3d.js");
  const area = (pts, tris) => tris.reduce((s, [a, b, c]) => s + Math.abs(
    (pts[b][0] - pts[a][0]) * (pts[c][1] - pts[a][1]) - (pts[b][1] - pts[a][1]) * (pts[c][0] - pts[a][0])) / 2, 0);
  const shoelace = (pts) => Math.abs(pts.reduce((s, p, i) => { const q = pts[(i + 1) % pts.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0)) / 2;
  for (const [name, pts] of Object.entries({ shield: G.SHIELD, check: G.CHECK, chevron: G.CHEVRON, star: G.star(5, 1, 0.45) })) {
    const tris = G.earcut(pts);
    assert.equal(tris.length, pts.length - 2, name);
    assert.ok(Math.abs(area(pts, tris) - shoelace(pts)) < 1e-9, name);
  }
});

test("the drawing covers its box like the poster does", async () => {
  const { coverSize, fitDistance } = await load("gx-3d.js");
  assert.deepEqual(coverSize(1600, 1000, 1.6), [1600, 1000]);
  assert.deepEqual(coverSize(800, 1000, 1.6), [1600, 1000]);
  assert.deepEqual(coverSize(2000, 1000, 1.6), [2000, 1250]);
  // A unit half-height at 90 degrees: one unit away.
  assert.ok(Math.abs(fitDistance(0.1, 1, 1, Math.PI / 2) - 1) < 1e-12);
  assert.ok(fitDistance(2, 1, 1, Math.PI / 2) > fitDistance(1, 1, 1, Math.PI / 2));
});

test("every app has its object, and the home scene orbits them all", async () => {
  const G = await load("gx-3d.js");
  assert.deepEqual(Object.keys(G.OBJECTS).sort(), [...G.ORBIT].sort());
  assert.deepEqual(Object.keys(G.SCENES).sort(), ["horizon", ...G.ORBIT].sort());
  // The hero moment starts and ends at rest, so the poster is its first frame.
  assert.equal(G.burst(0), 0);
  assert.ok(Math.abs(G.burst(1)) < 1e-12);
  assert.equal(G.ease(1), 1);
});
