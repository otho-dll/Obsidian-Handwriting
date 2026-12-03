import { test } from 'node:test';
import assert from 'node:assert/strict';
import { geometryMixin } from '../src/view/geometry';
import type { Point, Stroke } from '../src/types';

const P = (x: number, y: number): Point => ({ x, y, pressure: 0.5 });

/** The eraser methods with just enough of the view around them. */
function view(shapeErase: 'off' | 'whole' | 'partial' = 'partial') {
    return Object.assign(Object.create(null) as object, geometryMixin, {
        bboxCache: new WeakMap(),
        plugin: { settings: { shapeErase, highlighterErase: 'partial' } },
    }) as typeof geometryMixin;
}
const arrow = (): Stroke => ({ points: [P(0, 0), P(200, 0)], color: '#000000', width: 2, isHighlighter: false, shape: 'line', arrow: true, g: 'g1' });

test('an arrow cut in the middle: two lines, the head stays on the piece at the tip', () => {
    const v = view();
    const res = v.eraseFromList([arrow()], P(100, -20), P(100, 20), 5);
    assert.equal(res.changed, true);
    assert.equal(res.list.length, 2);
    for (const s of res.list) { assert.equal(s.shape, 'line'); assert.equal(s.points.length, 2); assert.equal(s.g, 'g1'); assert.ok(!s.poly); }
    const tip = res.list.find(s => s.points[1].x === 200);
    const tail = res.list.find(s => s.points[0].x === 0);
    assert.ok(tip?.arrow, 'the piece at the tip keeps the head');
    assert.ok(tail && !tail.arrow, 'the other piece has no head');
    assert.ok(tail.points[1].x < 100 && tip.points[0].x > 100);
});

test('erasing the arrow head leaves the line without a head', () => {
    const v = view();
    // a wing of the head goes back and up/down from the tip – touch only the wing, not the line
    const res = v.eraseFromList([arrow()], P(192, -6), P(192, -5), 1);
    assert.equal(res.changed, true);
    assert.equal(res.list.length, 1);
    assert.equal(res.list[0].arrow, undefined);
    assert.equal(res.list[0].points[1].x, 200);
});

test('erasing the tip end of an arrow: the rest has no head', () => {
    const v = view();
    const res = v.eraseFromList([arrow()], P(195, -20), P(195, 20), 8);
    assert.equal(res.list.length, 1);
    assert.ok(!res.list[0].arrow);
    assert.ok(res.list[0].points[1].x < 195);
});

test('"whole" shapes: an arrow goes whole', () => {
    const v = view('whole');
    const res = v.eraseFromList([arrow()], P(100, -20), P(100, 20), 5);
    assert.equal(res.list.length, 0);
});

/** A stroke of an inserted circuit / solid (a plain polyline with the drawing's id). */
const drawingStroke = (): Stroke => ({ points: Array.from({ length: 21 }, (_, i) => P(i * 10, 50)), color: '#000000', width: 2, isHighlighter: false, sid: 'd1' });

test('"Shapes: off" leaves circuits and 3D solids alone', () => {
    const v = view('off');
    const s = drawingStroke();
    const res = v.eraseFromList([s], P(100, 30), P(100, 70), 5, undefined, undefined, { shapes: true, highlighter: false });
    assert.equal(res.changed, false);
    assert.deepEqual(res.list, [s]);
});

test('"Shapes: whole" removes a circuit / solid stroke whole', () => {
    const v = view('whole');
    const res = v.eraseFromList([drawingStroke()], P(100, 30), P(100, 70), 5, undefined, undefined, { shapes: false, highlighter: false });
    assert.equal(res.list.length, 0);
});

test('"Shapes: part" cuts a circuit / solid stroke (the pieces keep the drawing id)', () => {
    const v = view('partial');
    const res = v.eraseFromList([drawingStroke()], P(100, 30), P(100, 70), 5, undefined, undefined, { shapes: false, highlighter: false });
    assert.equal(res.list.length, 2);
    for (const s of res.list) assert.equal(s.sid, 'd1');
});
