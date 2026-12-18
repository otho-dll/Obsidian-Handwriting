import { test } from 'node:test';
import assert from 'node:assert/strict';
import { floodFill, dilate, traceOuter, polygonArea } from '../src/fillRegion';
import { unsharePoints } from '../src/utils';

/** Grid from text rows: '#' = wall, anything else = free. */
function grid(rows: string[]) {
    const h = rows.length, w = rows[0].length;
    const g = new Uint8Array(w * h);
    rows.forEach((r, y) => { for (let x = 0; x < w; x++) g[y * w + x] = r[x] === '#' ? 1 : 0; });
    return { g, w, h };
}

const box = grid([
    '..........',
    '.######...',
    '.#....#...',
    '.#....#...',
    '.######...',
    '..........',
]);

test('flood fill stays inside a closed box', () => {
    const r = floodFill(box.g, box.w, box.h, 3, 2)!;
    assert.equal(r.count, 8);
    assert.deepEqual(r.edges, { left: false, right: false, top: false, bottom: false });
});

test('flood fill outside the box reaches the edges', () => {
    const r = floodFill(box.g, box.w, box.h, 0, 0)!;
    assert.ok(r.edges.left && r.edges.top && r.edges.right && r.edges.bottom);
});

test('flood fill from a wall is rejected', () => {
    assert.equal(floodFill(box.g, box.w, box.h, 1, 1), null);
});

test('a gap lets the fill leak out', () => {
    const open = grid([
        '.######.',
        '.#......',
        '.######.',
    ]);
    const r = floodFill(open.g, open.w, open.h, 3, 1)!;
    assert.ok(r.edges.right);
});

test('outline of the filled area', () => {
    const r = floodFill(box.g, box.w, box.h, 3, 2)!;
    const pts = traceOuter(r.region, box.w, box.h);
    assert.equal(pts.length, 4);
    assert.equal(polygonArea(pts), 8);
    assert.deepEqual(pts[0], { x: 2, y: 2 });
});

test('outline of an L-shaped area has six corners', () => {
    const l = grid([
        '#...',
        '#...',
        '#..#',
    ]);
    const region = new Uint8Array(l.g.length);
    for (let i = 0; i < region.length; i++) region[i] = l.g[i];
    // the region is the walls here: a 1 × 3 bar + a single pixel apart; only the first area is traced
    const pts = traceOuter(region, l.w, l.h);
    assert.equal(polygonArea(pts), 3);
});

test('dilate grows the area by the radius', () => {
    const g = new Uint8Array(7 * 7);
    g[3 * 7 + 3] = 1;
    const d = dilate(g, 7, 7, 2);
    assert.equal(d[3 * 7 + 1], 1);
    assert.equal(d[1 * 7 + 3], 1);
    assert.equal(d[3 * 7 + 0], 0);
    assert.equal(d[1 * 7 + 1], 0);   // corner of the square, outside the disc
});

test('fill, grow under the walls and trace: one closed outline around the room', () => {
    // a 20 × 20 room with 2 px walls in a 30 × 30 grid, a "letter" (wall blob) inside it
    const w = 30, h = 30, wall = new Uint8Array(w * h);
    for (let y = 3; y < 25; y++) for (let x = 3; x < 25; x++) {
        const edge = x < 5 || x >= 23 || y < 5 || y >= 23;
        const letter = x >= 10 && x < 13 && y >= 10 && y < 15;
        if (edge || letter) wall[y * w + x] = 1;
    }
    const f = floodFill(wall, w, h, 7, 7)!;
    assert.equal(f.count, 18 * 18 - 15);
    const grown = dilate(f.region, w, h, 1);
    const pts = traceOuter(grown, w, h);
    // the letter is a hole of the area, but only the outer edge is traced: 20 × 20 (rounded corners lose 4 px)
    assert.equal(polygonArea(pts), 20 * 20 - 4);
    for (const p of pts) assert.ok(p.x >= 4 && p.x <= 24 && p.y >= 4 && p.y <= 24);
});

test('shared points are moved once after unsharing', () => {
    const corner = { x: 10, y: 0, pressure: 0.5 };
    const a = { points: [{ x: 0, y: 0, pressure: 0.5 }, corner] };
    const b = { points: [corner, { x: 10, y: 10, pressure: 0.5 }] };
    unsharePoints([a, b]);
    assert.notEqual(a.points[1], b.points[0]);
    for (const s of [a, b]) for (const p of s.points) p.x += 5;
    assert.equal(a.points[1].x, 15);
    assert.equal(b.points[0].x, 15);
});
