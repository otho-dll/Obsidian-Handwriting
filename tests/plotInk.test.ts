import { test } from 'node:test';
import assert from 'node:assert/strict';
import { plotInk } from '../src/math/plotInk';
import { defaultPlot2D, type Plot2D } from '../src/math/plot';
import { layoutText } from '../src/circuit/font';

const spec = (patch: Partial<Plot2D> = {}): Plot2D => ({ ...defaultPlot2D(), axisColor: '#112233', gridColor: '#cccccc', ...patch });

test('sin(x) as ink: the curve in its color, axes and numbers in the axis color, grid in the grid color', () => {
    const { items, w, h } = plotInk(spec());
    assert.equal(w, 800); assert.equal(h, 600);
    const curve = items.filter(i => i.color === '#d62728' && !i.fill);
    assert.ok(curve.length >= 1, 'the curve is there');
    // the curve is long (sampled densely) and stays inside the plot
    assert.ok(curve.some(c => c.pts.length > 100));
    for (const c of curve) for (const [x, y] of c.pts) assert.ok(x >= 0 && x <= 800 && y >= 0 && y <= 600);
    assert.ok(items.filter(i => i.color === '#112233').length > 20, 'axes, frame, numbers and legend text');
    assert.ok(items.some(i => i.color === '#cccccc'), 'grid lines');
    assert.ok(!items.some(i => i.color === '#ffffff' || i.color.startsWith('rgba')), 'no white background or legend boxes');
});

test('no grid: no grid lines', () => {
    const { items } = plotInk(spec({ grid: false }));
    assert.ok(!items.some(i => i.color === '#cccccc'));
});

test('a steep curve is cut at the plot edge (no lines far outside)', () => {
    const { items } = plotInk(spec({ curves: [{ expr: 'tan(x)', color: '#00ff00', type: 'fx' }], autoY: false, ymin: -3, ymax: 3 }));
    const curve = items.filter(i => i.color === '#00ff00' && !i.fill);
    assert.ok(curve.length > 3, 'tan x: several branches');
    for (const c of curve) for (const [, y] of c.pts) assert.ok(y >= 13 && y <= 571, `y ${y} inside the plot area`);
});

test('data points become small filled shapes; clean style draws filled arrow heads', () => {
    const pts = plotInk(spec({ curves: [{ expr: '', color: '#0000ff', type: 'points', data: '1, 2\n2, 3\n3, 5' }] }));
    assert.equal(pts.items.filter(i => i.fill && i.color === '#0000ff').length, 3);
    const clean = plotInk(spec({ clean: true }));
    assert.equal(clean.items.filter(i => i.fill && i.color === '#112233').length, 2, 'two axis arrows');
});

test('the single-stroke font draws the characters plots use', () => {
    for (const ch of ['−', '²', '°', '√', 'θ', 'π', '∈']) {
        const qm = layoutText('?', 10).lines.length;
        const t = layoutText(ch, 10);
        assert.ok(t.lines.length > 0 && t.width > 0, ch);
        if (ch !== '?') assert.ok(JSON.stringify(t.lines) !== JSON.stringify(layoutText('?', 10).lines) || qm === 0, `${ch} is not drawn as "?"`);
    }
    // x² : the 2 is smaller and higher than a normal 2
    const two = layoutText('2', 10), sup = layoutText('²', 10);
    assert.ok(sup.width < two.width);
    const top = (ls: [number, number][][]) => Math.min(...ls.flat().map(p => p[1]));
    assert.ok(top(sup.lines) < top(two.lines) + 1);
});
