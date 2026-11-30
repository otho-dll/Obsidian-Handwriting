import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildSolid } from '../src/solid/shapes';
import { drawSolid } from '../src/solid/hiddenLines';
import { orthoView } from '../src/solid/projection';
import { linesBox, renderSolid } from '../src/solid/render';
import { newSolidSpec, normalizeSolidSpec, solidLook, SOLIDS, type SolidSpec } from '../src/solid/types';
import type { Polyline } from '../src/circuit/font';

const len = (l: Polyline) => { let L = 0; for (let i = 1; i < l.length; i++) L += Math.hypot(l[i][0] - l[i - 1][0], l[i][1] - l[i - 1][1]); return L; };
const total = (ls: Polyline[]) => ls.reduce((s, l) => s + len(l), 0);
const spec = (over: Partial<SolidSpec>): SolidSpec => ({ ...newSolidSpec(), ...over });

test('cube in isometric view: 9 visible and 3 hidden edges', () => {
    const r = renderSolid(spec({ kind: 'cube', params: { cube: { a: 60 } }, projection: 'iso', hidden: 'dashed', axes: false }));
    assert.equal(r.visible.length, 9);
    assert.equal(r.hidden.length, 3);
    // every edge is 60 · √(2/3) ≈ 48.99 long in an isometric view
    for (const l of [...r.visible, ...r.hidden]) assert.ok(Math.abs(len(l) - 60 * Math.sqrt(2 / 3)) < 1, `edge length ${len(l)}`);
});

test('sphere seen from the front: the outline is a circle of radius r, nothing hidden', () => {
    const r = renderSolid(spec({ kind: 'sphere', params: { sphere: { r: 40 } }, projection: 'free', yaw: 0, pitch: 0, hidden: 'hide', axes: false }));
    const front = r.visible.filter(l => l.every(([x, y]) => Math.hypot(x, y) < 45));
    assert.ok(front.length >= 1);
    for (const l of front) for (const [x, y] of l) assert.ok(Math.abs(Math.hypot(x, y) - 40) < 0.4, `radius ${Math.hypot(x, y)}`);
    assert.ok(Math.abs(total(front) - 2 * Math.PI * 40) < 2 * Math.PI * 40 * 0.01);
    assert.equal(r.hidden.length, 0);
});

test('cylinder from the side, a little from above: both outlines visible, back of the bottom circle hidden', () => {
    const g = buildSolid('cylinder', { r: 30, h: 80 });
    const r = drawSolid(g, orthoView(0, 20), { hidden: 'dashed', axes: false });
    // two vertical outlines at x = ±30
    const sides = r.visible.filter(l => l.every(([x]) => Math.abs(Math.abs(x) - 30) < 0.5) && len(l) > 50);
    assert.equal(sides.length, 2);
    // hidden: the back half of the bottom circle – on the screen half an ellipse with semi-axes 30 and 30·sin 20°
    assert.ok(r.hidden.length >= 1);
    const hb = linesBox(r.hidden);
    assert.ok(hb.x1 - hb.x0 > 58, 'the hidden arc spans the whole width');
    const a = 30, b = 30 * Math.sin(20 * Math.PI / 180);
    const half = Math.PI * (3 * (a + b) - Math.sqrt((3 * a + b) * (a + 3 * b))) / 2;   // Ramanujan
    assert.ok(Math.abs(total(r.hidden) - half) / half < 0.05, `hidden length ${total(r.hidden)} vs ${half}`);
});

test('torus from above: two circles R ± r', () => {
    const g = buildSolid('torus', { R: 40, r: 14 });
    const r = drawSolid(g, orthoView(0, 90), { hidden: 'dashed', axes: false });
    const radii = r.visible.flatMap(l => l.map(([x, y]) => Math.hypot(x, y)));
    assert.ok(radii.every(q => Math.abs(q - 54) < 0.6 || Math.abs(q - 26) < 0.6), 'all points on R + r or R − r');
    assert.ok(radii.some(q => Math.abs(q - 54) < 0.6) && radii.some(q => Math.abs(q - 26) < 0.6));
    assert.equal(r.hidden.length, 0);
});

test('every solid and view draws something', () => {
    for (const s of SOLIDS) for (const projection of ['iso', 'free'] as const) {
        const r = renderSolid(spec({ kind: s.kind, projection }), 256);
        assert.ok(r.visible.length > 0, `${s.kind} ${projection}`);
        for (const l of [...r.visible, ...r.hidden, ...r.axes]) for (const [x, y] of l) assert.ok(Number.isFinite(x) && Number.isFinite(y), `${s.kind} ${projection}: finite`);
    }
});

test('centre lines run past the outline; an axis seen end-on becomes a cross', () => {
    const iso = renderSolid(spec({ kind: 'cylinder', params: { cylinder: { r: 30, h: 80 } }, projection: 'iso', axes: true }));
    const out = linesBox([...iso.visible, ...iso.hidden]);
    assert.equal(iso.axes.length, 1);
    const ax = linesBox(iso.axes);
    assert.ok(ax.y0 < out.y0 - 2 && ax.y1 > out.y1 + 2, 'the axis sticks out at the top and the bottom');

    // seen from above, the axis is end-on – a cross (one horizontal, one vertical line)
    const v = renderSolid(spec({ kind: 'cylinder', params: { cylinder: { r: 30, h: 80 } }, projection: 'free', yaw: 0, pitch: 89.999, axes: true }));
    const flat = (l: Polyline) => { const b = linesBox([l]); return [b.x1 - b.x0, b.y1 - b.y0]; };
    assert.ok(v.axes.some(l => flat(l)[1] < 1e-3 && flat(l)[0] > 60), 'horizontal line of the cross');
    assert.ok(v.axes.some(l => flat(l)[0] < 1e-3 && flat(l)[1] > 60), 'vertical line of the cross');
});

test('a circle seen edge-on stays a full line (front view of a cylinder is a rectangle)', () => {
    const g = buildSolid('cylinder', { r: 30, h: 80 });
    const r = drawSolid(g, orthoView(0, 0), { hidden: 'dashed', axes: false });
    const horiz = r.visible.filter(l => { const b = linesBox([l]); return b.y1 - b.y0 < 1e-6; });
    assert.equal(horiz.length, 2, 'top and bottom edge');
    for (const l of horiz) { const b = linesBox([l]); assert.ok(Math.abs(b.x1 - b.x0 - 60) < 0.5, `width ${b.x1 - b.x0}`); }
});

// ---------------------------------------------------------------- edges, shading and fills
import { polyArea } from '../src/solid/shading';

test('cube in isometric view: every edge line knows its edge (12 different numbers)', () => {
    const r = renderSolid(spec({ kind: 'cube', params: { cube: { a: 60 } }, projection: 'iso', hidden: 'dashed', axes: false }));
    assert.equal(r.visibleIds.length, r.visible.length);
    assert.equal(r.hiddenIds.length, r.hidden.length);
    assert.equal(new Set([...r.visibleIds, ...r.hiddenIds]).size, 12);
});

test('shaded cube: the three visible faces get three different tones, lit from the upper left', () => {
    const r = renderSolid(spec({ kind: 'cube', params: { cube: { a: 60 } }, projection: 'iso', hidden: 'hide', axes: false, look: { shaded: true, color: '#b8bcc2' } }));
    // layers: every face is filled in its own tone (a face is flat, so one tone each)
    const tones = new Set(r.fills.map(f => f.color));
    assert.equal(tones.size, 3, `tones: ${[...tones].join(' ')}`);
    // the top face (above the middle) is the lightest
    const lum = (c: string) => parseInt(c.slice(1, 3), 16) + parseInt(c.slice(3, 5), 16) + parseInt(c.slice(5, 7), 16);
    const midY = (f: { ring: Polyline }) => f.ring.reduce((t, [, y]) => t + y, 0) / f.ring.length;
    const top = [...r.fills].sort((a, b) => midY(a) - midY(b))[0];
    assert.ok([...tones].every(c => lum(c) <= lum(top.color)), 'the top is the lightest');
});

test('lines only: nothing is filled', () => {
    const r = renderSolid(spec({ kind: 'sphere', projection: 'iso', look: { shaded: false, color: '#b8bcc2' } }));
    assert.equal(r.fills.length, 0);
});

test('cube with its faces painted: three visible faces, together the outline of the cube', () => {
    const a = 60, faces = { 0: '#ff0000', 1: '#00ff00', 2: '#0000ff', 3: '#ffff00', 4: '#00ffff', 5: '#ff00ff' };
    const r = renderSolid(spec({ kind: 'cube', params: { cube: { a } }, projection: 'iso', hidden: 'hide', axes: false, look: { shaded: false, color: '#b8bcc2' }, paint: { cube: { faces, edges: {} } } }));
    const colors = new Set(r.fills.map(f => f.color));
    assert.equal(colors.size, 3);
    // the iso outline of a cube is a regular hexagon with side a·√(2/3)
    const s = a * Math.sqrt(2 / 3), hex = 3 * Math.sqrt(3) / 2 * s * s;
    const total = r.fills.reduce((t, f) => t + polyArea(f.ring), 0);
    assert.ok(Math.abs(total - hex) < hex * 0.03, `area ${total} vs ${hex}`);
});

test('filled torus from above: the hole stays empty', () => {
    const R = 40, rr = 14;
    const g = buildSolid('torus', { R, r: rr });
    const v = drawSolid(g, orthoView(0, 90), { hidden: 'hide', axes: false, shade: { fill: '#3366cc', shaded: false, faces: {} } });
    assert.equal(v.fills.length, 1);
    const ring = Math.PI * ((R + rr) ** 2 - (R - rr) ** 2);
    const got = polyArea(v.fills[0].ring);
    assert.ok(Math.abs(got - ring) < ring * 0.03, `area ${got} vs ring ${ring}`);
});

test('an old spec (three views, line colour, hatching) opens as isometric with the old fill as the shading colour', () => {
    const old = { ...newSolidSpec(), projection: 'views', layout: 'E', look: { line: '#ff0000', hatch: true, hatchDensity: 1, fill: '#3366cc', shaded: true } } as unknown as SolidSpec;
    const s = normalizeSolidSpec(old);
    assert.equal(s.projection, 'iso');
    assert.deepEqual(s.look, { line: '#ff0000', shaded: true, color: '#3366cc' });
    assert.ok(renderSolid(s, 128).visible.length > 0);
});

test('line colour: black by default; a solid from before keeps the pen colour it was drawn in', () => {
    assert.equal(solidLook(newSolidSpec()).line, '#000000');
    const before = { ...newSolidSpec(), look: { shaded: false, color: '#b8bcc2' } } as unknown as SolidSpec;
    assert.equal(solidLook(normalizeSolidSpec(before, '#1A7F37')).line, '#1a7f37');
    // a spec with its own line colour is not changed by the pen colour
    const own = { ...newSolidSpec(), look: { line: '#0000ff', shaded: false, color: '#b8bcc2' } };
    assert.equal(solidLook(normalizeSolidSpec(own, '#1a7f37')).line, '#0000ff');
});

// ---------------------------------------------------------------- proportions only (the size is set in the note)
import { solidDims, solidParams, solidDef } from '../src/solid/types';

test('an old cylinder (r 30, h 80 mm) becomes a proportion and keeps its shape', () => {
    const old = { ...newSolidSpec(), kind: 'cylinder', params: { cylinder: { r: 30, h: 80 } } } as SolidSpec;
    const s = normalizeSolidSpec(old);
    assert.deepEqual(Object.keys(s.params.cylinder ?? {}), ['height']);
    assert.ok(Math.abs(solidParams(s).height - 80 / 60) < 1e-9);
    const d = solidDims(s);
    assert.ok(Math.abs(d.h / (2 * d.r) - 80 / 60) < 1e-9, 'same height : diameter');
});

test('old specs of every kind: the converted proportions give the same shape', () => {
    const cases: [SolidSpec['kind'], Record<string, number>, (d: Record<string, number>) => number[]][] = [
        ['box', { a: 100, b: 40, c: 20 }, d => [d.b / d.a, d.c / d.a]],
        ['tube', { R: 50, r: 30, h: 50 }, d => [d.r / d.R, d.h / d.R]],
        ['frustum', { R: 40, r: 10, h: 40 }, d => [d.r / d.R, d.h / d.R]],
        ['torus', { R: 40, r: 10 }, d => [d.r / d.R]],
        ['prism', { n: 5, a: 20, h: 60 }, d => [d.n, d.h / d.a]],
        ['wedge', { a: 80, b: 40, h: 20 }, d => [d.b / d.a, d.h / d.a]],
    ];
    for (const [kind, old, ratios] of cases) {
        const s = normalizeSolidSpec({ ...newSolidSpec(), kind, params: { [kind]: { ...old } } });
        const got = ratios(solidDims(s)), want = ratios(old);
        got.forEach((v, i) => assert.ok(Math.abs(v - want[i]) < 1e-9, `${kind}: ${v} vs ${want[i]}`));
    }
});

test('cube, sphere, hemisphere and tetrahedron have no sliders; old sizes are dropped', () => {
    for (const k of ['cube', 'sphere', 'hemisphere', 'tetrahedron'] as const) {
        assert.equal(solidDef(k).params.length, 0);
        const s = normalizeSolidSpec({ ...newSolidSpec(), kind: k, params: { [k]: { a: 120, r: 10 } } });
        assert.deepEqual(s.params[k], {});
        assert.ok(renderSolid(s, 128).visible.length > 0);
    }
});

test('proportions stay within their limits', () => {
    const s = { ...newSolidSpec(), kind: 'torus', params: { torus: { hole: 5 } } } as SolidSpec;
    assert.equal(solidParams(s).hole, solidDef('torus').params[0].max);
    assert.ok(solidDims(s).r > 0);
});
