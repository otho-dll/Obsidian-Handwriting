import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parsePageRange } from '../src/pageRange';

test('single pages and ranges', () => {
    assert.deepEqual(parsePageRange('2', 5), [1]);
    assert.deepEqual(parsePageRange('1-3, 5', 5), [0, 1, 2, 4]);
    assert.deepEqual(parsePageRange(' 1 - 2 ;4', 5), [0, 1, 3]);
});

test('open and reversed ranges', () => {
    assert.deepEqual(parsePageRange('4-', 5), [3, 4]);
    assert.deepEqual(parsePageRange('3-1', 5), [0, 1, 2]);
});

test('duplicates and order', () => {
    assert.deepEqual(parsePageRange('3, 1, 1-2, 3', 5), [0, 1, 2]);
});

test('pages beyond the note are dropped', () => {
    assert.deepEqual(parsePageRange('4-9', 5), [3, 4]);
    assert.equal(parsePageRange('7', 5), null);
    assert.equal(parsePageRange('0', 5), null);
});

test('garbage is rejected', () => {
    assert.equal(parsePageRange('', 5), null);
    assert.equal(parsePageRange('abc', 5), null);
    assert.equal(parsePageRange('1, x', 5), null);
    assert.equal(parsePageRange('-3', 5), null);
});
