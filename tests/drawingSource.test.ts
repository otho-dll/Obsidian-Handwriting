import { test } from 'node:test';
import assert from 'node:assert/strict';
import { editableDrawing, markDrawing, placeLike } from '../src/view/drawingSource';
import { newSolidSpec } from '../src/solid/types';
import type { Stroke, StrokeSource } from '../src/types';

const line = (x0: number, n: number): Stroke => ({ points: Array.from({ length: n }, (_, i) => ({ x: x0 + i, y: 0, pressure: 0.5 })), color: '#000000', width: 2, isHighlighter: false, g: 'g1' });
const source = (): StrokeSource => ({ type: 'solid', spec: newSolidSpec(), ink: '#000000', width: 2, id: 'd1', n: 0, pts: 0 });

/** A drawing of 3 strokes (10 points each) and a handwritten stroke next to it. */
function page() {
    const drawing = [line(0, 10), line(20, 10), line(40, 10)];
    markDrawing(drawing, source());
    const writing = line(100, 5);
    return { drawing, writing, strokes: [...drawing, writing] };
}

test('a whole drawing can be edited, from any of its strokes', () => {
    const p = page();
    const e = editableDrawing([p.drawing[1]], p.strokes);
    assert.ok(e);
    assert.equal(e.strokes.length, 3);
    assert.equal(e.src.n, 3);
    assert.equal(e.src.pts, 30);
});

test('writing over it or selecting it together with writing does not matter', () => {
    const p = page();
    assert.ok(editableDrawing([...p.drawing, p.writing], p.strokes));
});

test('moved or scaled: still editable', () => {
    const p = page();
    for (const s of p.drawing) for (const pt of s.points) { pt.x = pt.x * 2 + 50; pt.y += 30; }
    assert.ok(editableDrawing(p.drawing, p.strokes));
});

test('a piece erased: not editable any more', () => {
    // the eraser cuts a stroke into pieces – they keep all its fields (also sid and src) but lose points
    const p = page();
    const cut = p.drawing[0];
    const a: Stroke = { ...cut, points: cut.points.slice(0, 4) }, b: Stroke = { ...cut, points: cut.points.slice(6) };
    const strokes = [a, b, p.drawing[1], p.drawing[2], p.writing];
    assert.equal(editableDrawing([a, b, p.drawing[1], p.drawing[2]], strokes), null);
});

test('a whole stroke erased: not editable', () => {
    const p = page();
    assert.equal(editableDrawing(p.drawing.slice(0, 2), [p.drawing[0], p.drawing[1], p.writing]), null);
});

test('two drawings selected together, or only writing: nothing to edit', () => {
    const p = page(), q = [line(200, 4), line(210, 4)];
    markDrawing(q, { ...source(), id: 'd2' });
    assert.equal(editableDrawing([...p.drawing, ...q], [...p.strokes, ...q]), null);
    assert.equal(editableDrawing([p.writing], p.strokes), null);
});

test('placeLike keeps the scale and the middle of the drawing on the page', () => {
    // the old drawing was 100 × 50 model units, on the page it is now 200 × 100 around (300, 400)
    const at = placeLike({ x0: 0, y0: 0, x1: 100, y1: 50 }, { x0: 200, y0: 350, x1: 400, y1: 450 });
    assert.equal(at.k, 2);
    assert.deepEqual([at.ox, at.oy, at.ax, at.ay], [50, 25, 300, 400]);
});
