import { test } from 'node:test';
import assert from 'node:assert/strict';
import { recognizeExact, exactToText } from '../src/math/exact';

const ex = (x: number) => { const e = recognizeExact(x); return e ? exactToText(e) : null; };

test('fractions', () => {
    assert.equal(ex(1 / 3), '1/3');
    assert.equal(ex(0.1 + 0.2), '3/10');
    assert.equal(ex(-5 / 8), '-5/8');
});

test('roots', () => {
    assert.equal(ex(Math.sin(Math.PI / 3)), '√3/2');
    assert.equal(ex(Math.cos(Math.PI / 4)), '√2/2');
    assert.equal(ex(Math.tan(Math.PI / 6)), '√3/3');
    assert.equal(ex(Math.sqrt(8)), '2√2');
    assert.equal(ex(-Math.sqrt(3) / 2), '-√3/2');
});

test('a whole number plus a root', () => {
    assert.equal(ex((1 + Math.sqrt(5)) / 2), '(1+√5)/2');
    assert.equal(ex(Math.cos(Math.PI / 5)), '(1+√5)/4');
    assert.equal(ex((Math.sqrt(5) - 1) / 2), '(√5-1)/2');
    assert.equal(ex(2 + Math.sqrt(3)), '2+√3');
});

test('multiples of π', () => {
    assert.equal(ex(Math.PI), 'π');
    assert.equal(ex(Math.acos(-0.5)), '2π/3');
    assert.equal(ex(Math.PI / 3), 'π/3');
});

test('no exact form', () => {
    assert.equal(ex(Math.E), null);
    assert.equal(ex(Math.LN2), null);
    assert.equal(ex(0.123456789), null);
    assert.equal(ex(4), null);
    assert.equal(ex(0), null);
});
