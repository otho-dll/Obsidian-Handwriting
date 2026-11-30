import { test } from 'node:test';
import assert from 'node:assert/strict';
import { barrelRising } from '../src/penButton';

test('a held side button repeated by Windows every 0.8 s counts as one press', () => {
    let seen = 0, was = false, presses = 0;
    // the button appears on a pointermove, then pointerover / pointermove keep it held for 4 s
    for (let t = 1000, i = 0; t <= 5000; t += 800, i++) {
        const type = i % 2 ? 'pointerover' : 'pointermove';
        if (barrelRising(type, true, was, t, seen)) presses++;
        seen = t; was = true;
    }
    assert.equal(presses, 1);
});

test('the pointer id may change between the repeats: still one press', () => {
    // `was` is false every time (a new pointer), but the button was seen held just before
    assert.equal(barrelRising('pointermove', true, false, 1000, 0), true);
    assert.equal(barrelRising('pointermove', true, false, 1800, 1000), false);
    assert.equal(barrelRising('pointermove', true, false, 2600, 1800), false);
});

test('released and pressed again later: a new press; pointerover alone never starts one', () => {
    assert.equal(barrelRising('pointermove', true, false, 5000, 3000), true);
    assert.equal(barrelRising('pointerover', true, false, 5000, 0), false);
    assert.equal(barrelRising('pointermove', false, false, 5000, 0), false);
});
