/**
 * Exact form of a calculator result (like the S⇔D key on a scientific calculator): recognizes a decimal number as a
 * fraction (1/3), a root (√3/2, 2√2), a sum with a root ((1+√5)/2) or a multiple of π (2π/3).
 */

/** value = (a + b·R) / den, where R = √rad (rad > 1), π (pi) or 1 (a plain fraction: a = 0, b = numerator). */
export interface Exact {
    a: number;
    b: number;
    rad: number;
    pi: boolean;
    den: number;
}

const gcd = (x: number, y: number): number => { x = Math.abs(x); y = Math.abs(y); while (y) [x, y] = [y, x % y]; return x; };
const close = (x: number, y: number, tol: number) => Math.abs(x - y) <= tol * Math.max(1, Math.abs(x));

/** Best rational approximation p/q (q ≤ maxDen) by continued fractions, if it is within tol (relative). */
export function toFraction(x: number, maxDen: number, tol: number): [number, number] | null {
    if (!isFinite(x)) return null;
    let h0 = 0, h1 = 1, k0 = 1, k1 = 0, r = x;
    for (let i = 0; i < 64; i++) {
        const a = Math.floor(r);
        const h2 = a * h1 + h0, k2 = a * k1 + k0;
        if (k2 > maxDen) break;
        h0 = h1; h1 = h2; k0 = k1; k1 = k2;
        if (close(x, h1 / k1, tol)) return [h1, k1];
        const f = r - a;
        if (f < 1e-15) break;
        r = 1 / f;
    }
    return null;
}

/** n = s²·m with m square-free. */
function splitSquare(n: number): [s: number, m: number] {
    let s = 1, m = n;
    for (let i = 2; i * i <= m; i++) while (m % (i * i) === 0) { m /= i * i; s *= i; }
    return [s, m];
}

const SQUARE_FREE: number[] = [];
for (let n = 2; n <= 30; n++) if (splitSquare(n)[0] === 1) SQUARE_FREE.push(n);

export function recognizeExact(x: number): Exact | null {
    if (!isFinite(x) || Math.abs(x) < 1e-12 || Math.abs(x) > 1e6) return null;
    if (close(x, Math.round(x), 1e-12)) return null;   // a whole number needs no other form
    const sign = x < 0 ? -1 : 1, ax = Math.abs(x);

    // a fraction
    const fr = toFraction(ax, 1000, 1e-12);
    if (fr) return { a: 0, b: sign * fr[0], rad: 1, pi: false, den: fr[1] };

    // a root: x² is a fraction A/B → x = √(A·B)/B = s√m/B
    const sq = toFraction(ax * ax, 10000, 1e-11);
    if (sq && sq[0] <= 1e6) {
        const [s, m] = splitSquare(sq[0] * sq[1]);
        const g = gcd(s, sq[1]), num = s / g, den = sq[1] / g;
        if (m > 1 && m <= 1000 && den <= 100 && close(ax, num * Math.sqrt(m) / den, 1e-11))
            return { a: 0, b: sign * num, rad: m, pi: false, den };
    }

    // a multiple of π
    const pf = toFraction(ax / Math.PI, 100, 1e-12);
    if (pf && pf[0] <= 100) return { a: 0, b: sign * pf[0], rad: 1, pi: true, den: pf[1] };

    // a whole number plus a root: (a + b√n) / c
    for (let c = 1; c <= 24; c++) {
        for (const n of SQUARE_FREE) {
            const r = Math.sqrt(n);
            for (let bb = 1; bb <= 6; bb++) for (const b of [bb, -bb]) {
                const a = c * x - b * r, ar = Math.round(a);
                if (ar === 0 || Math.abs(a - ar) > 1e-10 * Math.max(1, Math.abs(c * x))) continue;
                const g = gcd(gcd(ar, b), c);
                if (g > 1) continue;   // the reduced form comes up with a smaller c
                return { a: ar, b, rad: n, pi: false, den: c };
            }
        }
    }
    return null;
}

/** Numerator without the sign of a single term, e.g. "√3", "2π", "1+√5". */
function numeratorText(e: Exact): string {
    const abs = Math.abs(e.b);
    const term = e.pi ? (abs === 1 ? 'π' : abs + 'π') : e.rad > 1 ? (abs === 1 ? '' : abs) + '√' + e.rad : String(abs);
    if (e.a === 0) return term;
    if (e.a < 0 && e.b > 0) return `${term}-${-e.a}`;   // √5-1 rather than -1+√5
    return `${e.a}${e.b < 0 ? '-' : '+'}${term}`;
}

/** Whether the whole value is written with a minus in front. */
export function exactNegative(e: Exact): boolean { return e.a === 0 ? e.b < 0 : e.a < 0 && e.b < 0; }

/** The same value with the minus in front taken out (for drawing). */
export function exactAbs(e: Exact): Exact {
    if (!exactNegative(e)) return e;
    return e.a === 0 ? { ...e, b: -e.b } : { ...e, a: -e.a, b: -e.b };
}

/** Text form: "√3/2", "-2π/3", "(1+√5)/2". */
export function exactToText(e: Exact): string {
    const neg = exactNegative(e) ? '-' : '';
    const p = exactAbs(e);
    const num = numeratorText(p);
    if (p.den === 1) return neg + num;
    return neg + (p.a !== 0 ? `(${num})` : num) + '/' + p.den;
}
