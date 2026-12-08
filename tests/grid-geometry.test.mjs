import { test } from 'node:test';
import assert from 'node:assert/strict';
import { findSquareGrid } from '../src/detection/grid.js';

function makeCells(size, spacing) {
  return Array.from({ length: size * size }, (_, index) => {
    const row = Math.floor(index / size);
    const column = index % size;
    return {
      x:
        Math.round(31.3 + column * spacing) +
        (column === 0 ? -0.5 : column === 1 ? 0.5 : 0),
      y: Math.round(279.7 + row * spacing),
      width: Math.round(spacing * 0.92),
      height: Math.round(spacing * 0.92),
    };
  });
}

for (let size = 5; size <= 12; size++) {
  for (const spacing of [32.5, 86.25, 113.7]) {
    test(`${size}×${size} grid tolerates pixel rounding at spacing ${spacing}`, () => {
      assert.equal(findSquareGrid(makeCells(size, spacing))?.length, size);
    });
  }
}

test('fitting does not accept a genuinely displaced cell', () => {
  const cells = makeCells(11, 86.25);
  cells[5 * 11 + 5].x += 20;
  assert.equal(findSquareGrid(cells), null);
});

test('fitting does not accept a rectangular lattice', () => {
  const cells = makeCells(11, 86.25);
  cells.forEach((cell) => {
    cell.y *= 1.2;
  });
  assert.equal(findSquareGrid(cells), null);
});
