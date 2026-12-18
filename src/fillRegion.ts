/**
 * Bucket fill on a pixel grid: flood fill of the free area around a point, growing the area a bit (so the fill goes
 * under the lines around it) and tracing its outer edge as a polygon. No DOM / Obsidian here – testable in Node.
 * Grids are row-major Uint8Arrays of w × h pixels (1 = set).
 */

export interface FloodResult {
    region: Uint8Array;
    count: number;
    /** Which edges of the grid the area touches (it may leak out of the window there). */
    edges: { left: boolean; right: boolean; top: boolean; bottom: boolean };
}

/** Scanline flood fill (4-connected) of the free pixels (wall = 0) from (sx, sy). null: the start is on a wall / outside. */
export function floodFill(wall: Uint8Array, w: number, h: number, sx: number, sy: number): FloodResult | null {
    if (sx < 0 || sy < 0 || sx >= w || sy >= h || wall[sy * w + sx]) return null;
    const region = new Uint8Array(w * h);
    const edges = { left: false, right: false, top: false, bottom: false };
    let count = 0;
    const stack: number[] = [sx, sy];
    const free = (x: number, y: number) => !wall[y * w + x] && !region[y * w + x];
    while (stack.length > 0) {
        const y = stack.pop()!, x0 = stack.pop()!;
        if (!free(x0, y)) continue;
        let l = x0, r = x0;
        while (l > 0 && free(l - 1, y)) l--;
        while (r < w - 1 && free(r + 1, y)) r++;
        const row = y * w;
        for (let x = l; x <= r; x++) region[row + x] = 1;
        count += r - l + 1;
        if (l === 0) edges.left = true;
        if (r === w - 1) edges.right = true;
        if (y === 0) edges.top = true;
        if (y === h - 1) edges.bottom = true;
        // Seeds in the rows above and below: one per run of free pixels.
        for (const ny of [y - 1, y + 1]) {
            if (ny < 0 || ny >= h) continue;
            let inRun = false;
            for (let x = l; x <= r; x++) {
                if (free(x, ny)) { if (!inRun) { stack.push(x, ny); inRun = true; } }
                else inRun = false;
            }
        }
    }
    return { region, count, edges };
}

/** Grows the set pixels by a disc of radius r (pixels). */
export function dilate(src: Uint8Array, w: number, h: number, r: number): Uint8Array {
    const R = Math.max(0, Math.round(r));
    if (R === 0) return src.slice();
    const out = src.slice();
    // Offsets of the disc's edge pixels per row: only the pixels on the edge of the area are stamped.
    const span: number[] = [];
    for (let dy = -R; dy <= R; dy++) span.push(Math.floor(Math.sqrt(R * R - dy * dy)));
    for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
            const i = y * w + x;
            if (!src[i]) continue;
            // inner pixels (all 4 neighbours set) add nothing new
            if (x > 0 && x < w - 1 && y > 0 && y < h - 1 && src[i - 1] && src[i + 1] && src[i - w] && src[i + w]) continue;
            for (let dy = -R; dy <= R; dy++) {
                const yy = y + dy;
                if (yy < 0 || yy >= h) continue;
                const s = span[dy + R];
                const a = Math.max(0, x - s), b = Math.min(w - 1, x + s);
                out.fill(1, yy * w + a, yy * w + b + 1);
            }
        }
    }
    return out;
}

/**
 * Outer edge of the area containing the first set pixel (in row order), as corners on the pixel-corner lattice
 * (x 0..w, y 0..h), clockwise on screen. Only the corners where the direction changes are returned.
 */
export function traceOuter(region: Uint8Array, w: number, h: number): { x: number; y: number }[] {
    let start = -1;
    for (let i = 0; i < region.length; i++) if (region[i]) { start = i; break; }
    if (start < 0) return [];
    const at = (x: number, y: number) => x >= 0 && y >= 0 && x < w && y < h && region[y * w + x] === 1;
    const sx = start % w, sy = Math.floor(start / w);
    // Directions: 0 = east, 1 = south, 2 = west, 3 = north. The area is always on the right-hand side.
    const DX = [1, 0, -1, 0], DY = [0, 1, 0, -1];
    // pixels ahead (right / left of the travel direction) from corner (x, y)
    const aheadR = (d: number, x: number, y: number) => d === 0 ? at(x, y) : d === 1 ? at(x - 1, y) : d === 2 ? at(x - 1, y - 1) : at(x, y - 1);
    const aheadL = (d: number, x: number, y: number) => d === 0 ? at(x, y - 1) : d === 1 ? at(x, y) : d === 2 ? at(x - 1, y) : at(x - 1, y - 1);
    const out: { x: number; y: number }[] = [{ x: sx, y: sy }];
    let x = sx + 1, y = sy, d = 0;
    const limit = 4 * (w + 1) * (h + 1);
    for (let n = 0; n < limit; n++) {
        let nd: number;
        if (!aheadR(d, x, y)) nd = (d + 1) % 4;        // turn right
        else if (aheadL(d, x, y)) nd = (d + 3) % 4;    // turn left
        else nd = d;
        if (x === sx && y === sy && nd === 0) break;   // back at the start, going the same way
        if (nd !== d) out.push({ x, y });
        d = nd;
        x += DX[d]; y += DY[d];
    }
    return out;
}

/** Area of a polygon (absolute value). */
export function polygonArea(pts: { x: number; y: number }[]): number {
    let a = 0;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) a += (pts[j].x + pts[i].x) * (pts[j].y - pts[i].y);
    return Math.abs(a) / 2;
}
