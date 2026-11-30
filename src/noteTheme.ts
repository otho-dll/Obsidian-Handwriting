import type { NoteData } from './types';

/**
 * Light and dark notes. A dark note has black paper saved in the file (defaults.paper), so it is dark everywhere –
 * on screen, in thumbnails and in PDF exports – unlike the display-only "Dark pages on screen" (oledCare.ts).
 * Its pen writes white: black ink colors are shown and used as white, and the other way round in a light note.
 */
export const LIGHT_PAPER = '#ffffff';
export const DARK_PAPER = '#000000';

const HEX = /^#[0-9a-f]{6}$/i;

/** Relative brightness 0–1 of a #rrggbb color (null for anything else). */
export function luma(hex: string): number | null {
    if (!HEX.test(hex)) return null;
    const r = parseInt(hex.slice(1, 3), 16), g = parseInt(hex.slice(3, 5), 16), b = parseInt(hex.slice(5, 7), 16);
    return (0.299 * r + 0.587 * g + 0.114 * b) / 255;
}

/** Near-black and near-white ink (colors in between keep their hue in both note styles). */
const isBlackInk = (c: string) => { const l = luma(c); return l !== null && l < 0.2; };
const isWhiteInk = (c: string) => { const l = luma(c); return l !== null && l > 0.85; };

/** Whether the paper is dark (the same threshold as the page pattern colors and the dark display mode). */
export function isDarkPaper(hex: string): boolean {
    const l = luma(hex);
    return l !== null && l < 0.45;
}

/** The ink to use for `color` in a note of this style: black becomes white in a dark note, white black in a light one. */
export function inkForNote(color: string, dark: boolean): string {
    if (dark && isBlackInk(color)) return '#ffffff';
    if (!dark && isWhiteInk(color)) return '#000000';
    return color;
}

/** Black ↔ white (a note switched between light and dark); other colors stay. */
export function swapInk(color: string): string {
    if (isBlackInk(color)) return '#ffffff';
    if (isWhiteInk(color)) return '#000000';
    return color;
}

/**
 * Turns a whole note light or dark: the note's paper, no per-page paper, and black ↔ white ink of every stroke
 * (also the ink an inserted solid / circuit is redrawn with). Returns false when the note already has that style.
 */
export function setNoteStyle(note: NoteData, dark: boolean, fallbackPaper: string): boolean {
    const was = isDarkPaper(note.defaults?.paper ?? fallbackPaper);
    const pagesDiffer = note.pages.some(p => p.paper !== undefined);
    if (was === dark && !pagesDiffer) return false;
    note.defaults = { ...(note.defaults ?? {}), paper: dark ? DARK_PAPER : LIGHT_PAPER };
    for (const p of note.pages) {
        const pageWas = p.paper !== undefined ? isDarkPaper(p.paper) : was;
        delete p.paper;
        if (pageWas === dark) continue;
        for (const s of p.strokes) {
            s.color = swapInk(s.color);
            if (s.fillColor) s.fillColor = swapInk(s.fillColor);
            if (s.src) s.src.ink = swapInk(s.src.ink);
        }
    }
    return true;
}
