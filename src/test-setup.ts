import 'fake-indexeddb/auto';
import '@testing-library/jest-dom/vitest';

// jsdom does not implement HTMLDialogElement.showModal/close natively.
// Polyfill them so tests using native <dialog> work correctly.
if (typeof HTMLDialogElement !== 'undefined') {
  if (!HTMLDialogElement.prototype.showModal) {
    HTMLDialogElement.prototype.showModal = function () {
      this.setAttribute('open', '');
      // NOTE: no `open` event is dispatched here - real Chrome does not fire
      // one on showModal(), and components must not depend on it.
    };
  }
  if (!HTMLDialogElement.prototype.close) {
    HTMLDialogElement.prototype.close = function () {
      this.removeAttribute('open');
      this.dispatchEvent(new Event('close'));
    };
  }
}

// jsdom does not implement scrollIntoView; components and dnd-kit call it
// on focus/activation, so make it a harmless no-op.
if (typeof Element !== 'undefined' && !Element.prototype.scrollIntoView) {
  Element.prototype.scrollIntoView = function () {};
}

// Polyfill full Storage interface for Node 22+ and jsdom
class MemoryStorage implements Storage {
  private store = new Map<string, string>();

  getItem(key: string): string | null {
    return this.store.get(String(key)) ?? null;
  }

  setItem(key: string, value: string): void {
    this.store.set(String(key), String(value));
  }

  removeItem(key: string): void {
    this.store.delete(String(key));
  }

  clear(): void {
    this.store.clear();
  }

  key(index: number): string | null {
    const keys = Array.from(this.store.keys());
    return keys[index] ?? null;
  }

  get length(): number {
    return this.store.size;
  }

  [name: string]: unknown;
}

const memoryStorage = new MemoryStorage();

try {
  Object.defineProperty(globalThis, 'localStorage', {
    value: memoryStorage,
    writable: true,
    configurable: true,
  });
} catch {
  try {
    (globalThis as unknown as Record<string, unknown>).localStorage = memoryStorage;
  } catch {
    // ignore
  }
}

if (typeof window !== 'undefined') {
  try {
    Object.defineProperty(window, 'localStorage', {
      value: memoryStorage,
      writable: true,
      configurable: true,
    });
  } catch {
    try {
      (window as unknown as Record<string, unknown>).localStorage = memoryStorage;
    } catch {
      // ignore
    }
  }
}
