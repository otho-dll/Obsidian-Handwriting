import { test } from 'node:test';
import assert from 'node:assert/strict';
import { inkForNote, isDarkPaper, setNoteStyle, swapInk } from '../src/noteTheme';
import type { NoteData } from '../src/types';

test('black and white swap, colors stay', () => {
    assert.equal(swapInk('#000000'), '#ffffff');
    assert.equal(swapInk('#1f2328'), '#ffffff');
    assert.equal(swapInk('#ffffff'), '#000000');
    assert.equal(swapInk('#dc2626'), '#dc2626');
    assert.equal(swapInk('#2563eb'), '#2563eb');
    assert.equal(swapInk('red'), 'red');   // not #rrggbb: left alone
});

test('the pen color follows the note', () => {
    assert.equal(inkForNote('#000000', true), '#ffffff');
    assert.equal(inkForNote('#000000', false), '#000000');
    assert.equal(inkForNote('#ffffff', false), '#000000');
    assert.equal(inkForNote('#ffffff', true), '#ffffff');
    assert.equal(inkForNote('#16a34a', true), '#16a34a');
});

test('dark paper', () => {
    assert.equal(isDarkPaper('#000000'), true);
    assert.equal(isDarkPaper('#1f2937'), true);
    assert.equal(isDarkPaper('#ffffff'), false);
    assert.equal(isDarkPaper('#fdf6e3'), false);
});

const note = (): NoteData => ({
    pages: [
        { strokes: [{ points: [], color: '#000000', width: 1, isHighlighter: false }, { points: [], color: '#dc2626', width: 1, isHighlighter: false, fill: true, fillColor: '#ffffff' }] },
        { strokes: [{ points: [], color: '#000000', width: 1, isHighlighter: false }], paper: '#1f2937' },
    ],
});

test('a light note turned dark: paper in the note, black ink white, a page that was dark already is left alone', () => {
    const n = note();
    assert.equal(setNoteStyle(n, true, '#ffffff'), true);
    assert.equal(n.defaults?.paper, '#000000');
    assert.equal(n.pages[0].strokes[0].color, '#ffffff');
    assert.equal(n.pages[0].strokes[1].color, '#dc2626');
    assert.equal(n.pages[0].strokes[1].fillColor, '#000000');
    assert.equal(n.pages[1].paper, undefined);
    assert.equal(n.pages[1].strokes[0].color, '#000000');
});

test('dark and back gives the same note; the same style twice changes nothing', () => {
    const n = note();
    n.pages[1].paper = undefined;
    setNoteStyle(n, true, '#ffffff');
    assert.equal(setNoteStyle(n, true, '#ffffff'), false);
    setNoteStyle(n, false, '#ffffff');
    assert.equal(n.defaults?.paper, '#ffffff');
    assert.equal(n.pages[0].strokes[0].color, '#000000');
    assert.equal(n.pages[0].strokes[1].fillColor, '#ffffff');
});
