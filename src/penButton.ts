/**
 * The pen's side button seen in pointer events (no DOM – testable in Node).
 *
 * Windows pens report the button only with the tip on the screen. While it stays held and the pen rests on the
 * screen, Windows keeps sending `pointerover` with the button bit every ~0.8 s – that must not count as new presses.
 */

/** A button held within this long (ms) means it is still the same press. */
export const BARREL_SAME_PRESS_MS = 1200;

/**
 * Whether a pen event starts a new press of the side button (not a pen down – a pointerdown with the button always
 * counts): the button bit appeared on a pointermove, and the button was not seen held just before.
 * `held`: the event has the button bit; `was`: the last event of this pointer had it; `lastSeen`: when any pen event
 * last had it (0 = never).
 */
export function barrelRising(type: string, held: boolean, was: boolean, now: number, lastSeen: number): boolean {
    if (type !== 'pointermove' || !held || was) return false;
    return lastSeen <= 0 || now - lastSeen > BARREL_SAME_PRESS_MS;
}
