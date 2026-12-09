import '@testing-library/jest-dom/vitest'

// jsdom implements no layout engine: Range.getClientRects (which CodeMirror
// calls while measuring text) is missing entirely, and getBoundingClientRect
// returns an empty object. Stub both with zeroed results so measurements
// complete instead of throwing in a requestAnimationFrame callback.
if (typeof Range !== 'undefined') {
  const rects = {
    length: 0,
    item: () => null,
    [Symbol.iterator]: function* () {},
  } as unknown as DOMRectList
  Range.prototype.getClientRects = () => rects
  Range.prototype.getBoundingClientRect = () =>
    ({ x: 0, y: 0, top: 0, right: 0, bottom: 0, left: 0, width: 0, height: 0 }) as DOMRect
}
