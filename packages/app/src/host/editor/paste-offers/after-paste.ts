/**
 * Runs `read` once the editor has applied the paste of the current event. A microtask is too early: after a real
 * Ctrl+V it runs between two listeners, before the editor's own. Only a dispatched event hides that, because there the
 * script that dispatched it is still on the stack.
 */
export function afterPaste(read: () => void): void {
  setTimeout(read, 0);
}
