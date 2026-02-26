import 'fake-indexeddb/auto';
import '@testing-library/jest-dom/vitest';

// jsdom does not implement HTMLDialogElement.showModal/close natively.
// Polyfill them so tests using native <dialog> work correctly.
if (typeof HTMLDialogElement !== 'undefined') {
  if (!HTMLDialogElement.prototype.showModal) {
    HTMLDialogElement.prototype.showModal = function () {
      this.setAttribute('open', '');
    };
  }
  if (!HTMLDialogElement.prototype.close) {
    HTMLDialogElement.prototype.close = function () {
      this.removeAttribute('open');
      this.dispatchEvent(new Event('close'));
    };
  }
}

// Node 25+ ships a built-in localStorage that lacks the full Storage API
// (no getItem, setItem, removeItem, clear, key, length). This clobbers
// jsdom's proper implementation. Polyfill it so tests work correctly.
if (typeof globalThis.localStorage !== 'undefined' && typeof globalThis.localStorage.getItem !== 'function') {
  const store = new Map<string, string>();
  const storage = {
    getItem(key: string) { return store.get(key) ?? null; },
    setItem(key: string, value: string) { store.set(key, String(value)); },
    removeItem(key: string) { store.delete(key); },
    clear() { store.clear(); },
    key(index: number) { return [...store.keys()][index] ?? null; },
    get length() { return store.size; },
  };
  Object.defineProperty(globalThis, 'localStorage', { value: storage, writable: true, configurable: true });
  Object.defineProperty(window, 'localStorage', { value: storage, writable: true, configurable: true });
}
