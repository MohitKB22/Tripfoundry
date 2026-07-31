import '@testing-library/jest-dom/vitest';
import { afterEach, vi } from 'vitest';
import { cleanup } from '@testing-library/react';

// jsdom does not implement these; several components rely on them.
if (!window.matchMedia) {
  window.matchMedia = (query) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => false,
  });
}

// jsdom *declares* these but every call logs "Not implemented" to the virtual
// console, so stub them unconditionally to keep test output clean.
window.scrollTo = () => {};
window.scroll = () => {};
Element.prototype.scrollIntoView = () => {};
window.print = () => {};

if (!global.URL.createObjectURL) global.URL.createObjectURL = () => 'blob:mock';
if (!global.URL.revokeObjectURL) global.URL.revokeObjectURL = () => {};

// Fail loudly on React key/prop warnings so render bugs surface in CI.
const originalError = console.error;
vi.spyOn(console, 'error').mockImplementation((...args) => {
  const message = String(args[0] ?? '');
  if (/Warning:|Render error:/.test(message)) {
    throw new Error(`Unexpected console.error during render: ${message}`);
  }
  originalError(...args);
});

afterEach(() => {
  cleanup();
  window.localStorage.clear();
});
