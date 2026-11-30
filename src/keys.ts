/** Keys with modifiers, as stored in the settings: "KeyQ", "Ctrl+Shift+KeyR" (Ctrl also stands for Cmd). */

const MODIFIER_CODES = /^(Control|Shift|Alt|Meta|OS)(Left|Right)?$/;

/** The key combination of a key press, or '' for a modifier alone. */
export function keyCombo(e: KeyboardEvent): string {
    if (!e.code || MODIFIER_CODES.test(e.code)) return '';
    return [e.ctrlKey || e.metaKey ? 'Ctrl' : '', e.altKey ? 'Alt' : '', e.shiftKey ? 'Shift' : '', e.code].filter(Boolean).join('+');
}

/** A stored combination for people: "Ctrl + Shift + R". */
export function keyComboLabel(combo: string): string {
    if (!combo) return 'Off';
    return combo.split('+').map(p => p.replace(/^Key/, '').replace(/^Digit/, '').replace(/^(Alt|Control|Shift|Meta)(Left|Right)$/, '$2 $1')).join(' + ');
}
