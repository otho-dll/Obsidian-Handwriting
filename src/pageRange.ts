/**
 * Page numbers typed by the user, as in a print dialog: "1-3, 5, 8-10" (1-based; "7-" = from 7 to the end,
 * "5-3" = 3 to 5). Returns sorted, unique 0-based indices within `count`, or null when nothing valid is given.
 */
export function parsePageRange(text: string, count: number): number[] | null {
    const parts = text.split(/[,;]/).map(s => s.trim()).filter(Boolean);
    if (parts.length === 0 || count <= 0) return null;
    const out = new Set<number>();
    for (const part of parts) {
        const m = /^(\d+)\s*(?:[-–]\s*(\d*))?$/.exec(part);
        if (!m) return null;
        const a = parseInt(m[1], 10);
        const b = m[2] === undefined ? a : m[2] === '' ? count : parseInt(m[2], 10);
        const lo = Math.max(1, Math.min(a, b)), hi = Math.min(count, Math.max(a, b));
        for (let p = lo; p <= hi; p++) out.add(p - 1);
    }
    return out.size ? [...out].sort((x, y) => x - y) : null;
}
