import { CAT_TEMPLATES } from './cat-templates.js';

const SIGNATURE_SIZE = 24;
const BACKGROUND_DISTANCE = 24;
const MAX_CAT_DISTANCE = 0.16;
const FOREGROUND_COLOR_DISTANCE = 24;
const MIN_DOMINANT_FOREGROUND_SHARE = 0.45;
const EMPTY_FOREGROUND_FRACTION = 0.025;
const DIAGONAL_HALF_WIDTH = 0.2;
const MIN_DIAGONAL_SHARE = 0.94;
const MIN_CROSS_AREA_FRACTION = 0.06;
const CROSS_CENTER_HALF_WIDTH = 0.1;
const CROSS_ARM_START = 0.16;
const MIN_STROKE_SAMPLES = 4;

/** Normalize cell contents independently of screenshot resolution and region color. */
export function createSymbolSignature({ data, width }, cell, background) {
  return sampleCell({ data, width }, cell, background).signature;
}

function sampleCell({ data, width }, cell, background) {
  let signature = '';
  const foreground = [];
  for (let row = 0; row < SIGNATURE_SIZE; row++) {
    for (let column = 0; column < SIGNATURE_SIZE; column++) {
      const x = ((column + 0.5) / SIGNATURE_SIZE - 0.5) * 0.88;
      const y = ((row + 0.5) / SIGNATURE_SIZE - 0.5) * 0.88;
      const offset =
        4 *
        (Math.round(cell.y + y * cell.height) * width +
          Math.round(cell.x + x * cell.width));
      const rgb = Array.from(data.slice(offset, offset + 3));
      const distance = Math.hypot(
        ...rgb.map((channel, index) => channel - background[index]),
      );
      const brightness = Math.round((rgb[0] + rgb[1] + rgb[2]) / 3 / 17);
      signature += distance < BACKGROUND_DISTANCE ? '.' : brightness.toString(16);
      if (distance >= BACKGROUND_DISTANCE) {
        foreground.push({ index: row * SIGNATURE_SIZE + column, rgb });
      }
    }
  }
  return { signature, foreground };
}

/** X marks carry no constraints; only confidently recognized cats are fixed. */
export function detectFixedCats(imageData, grid, colors, palette) {
  const fixedCats = [];
  for (let row = 0; row < grid.length; row++) {
    for (let column = 0; column < grid.length; column++) {
      const { signature, foreground } = sampleCell(
        imageData,
        grid[row][column],
        palette[colors[row][column]],
      );
      if (foreground.length < SIGNATURE_SIZE ** 2 * EMPTY_FOREGROUND_FRACTION) continue;
      if (isCross(foreground.map(({ index }) => index))) continue;
      const distance = Math.min(
        ...CAT_TEMPLATES.map((template) => signatureDistance(signature, template)),
      );
      // Preserve recognized cats before trying to separate an X from its shadow.
      if (distance <= MAX_CAT_DISTANCE) {
        fixedCats.push({ row, column });
        continue;
      }
      if (!isShadowedCross(foreground)) {
        throw new Error(
          `Could not recognize the symbol at row ${row + 1}, column ${column + 1}. Try a clearer screenshot.`,
        );
      }
    }
  }
  return fixedCats;
}

function isCross(indices) {
  if (indices.length < SIGNATURE_SIZE ** 2 * MIN_CROSS_AREA_FRACTION) return false;
  let diagonalCount = 0;
  const armCounts = [0, 0, 0, 0];
  let centerCount = 0;
  for (const index of indices) {
    const x = ((index % SIGNATURE_SIZE) + 0.5) / SIGNATURE_SIZE;
    const y = (Math.floor(index / SIGNATURE_SIZE) + 0.5) / SIGNATURE_SIZE;
    if (Math.min(Math.abs(x - y), Math.abs(x + y - 1)) < DIAGONAL_HALF_WIDTH)
      diagonalCount++;
    const distanceX = Math.abs(x - 0.5);
    const distanceY = Math.abs(y - 0.5);
    if (distanceX < CROSS_CENTER_HALF_WIDTH && distanceY < CROSS_CENTER_HALF_WIDTH)
      centerCount++;
    if (distanceX > CROSS_ARM_START && distanceY > CROSS_ARM_START) {
      armCounts[(y >= 0.5 ? 2 : 0) + (x >= 0.5 ? 1 : 0)]++;
    }
  }
  // Require both crossing strokes, not just arbitrary pixels near one diagonal.
  return (
    diagonalCount / indices.length > MIN_DIAGONAL_SHARE &&
    centerCount >= MIN_STROKE_SAMPLES &&
    armCounts.every((count) => count >= MIN_STROKE_SAMPLES)
  );
}

function isShadowedCross(foreground) {
  const colorGroups = [];
  for (const pixel of foreground) {
    let group = colorGroups.find(
      ({ rgb }) =>
        Math.hypot(...rgb.map((channel, index) => channel - pixel.rgb[index])) <
        FOREGROUND_COLOR_DISTANCE,
    );
    if (!group) {
      group = { rgb: pixel.rgb, indices: [] };
      colorGroups.push(group);
    }
    group.indices.push(pixel.index);
  }
  colorGroups.sort((first, second) => second.indices.length - first.indices.length);
  const dominant = colorGroups[0];
  // Classify the colored stroke itself, not the surrounding blurred shadow.
  // No particular hue/brightness is required: dark and colored Xs work too.
  return (
    dominant.indices.length / foreground.length >= MIN_DOMINANT_FOREGROUND_SHARE &&
    isCross(dominant.indices)
  );
}

function signatureDistance(signature, template) {
  let difference = 0;
  let totalWeight = 0;
  for (let index = 0; index < signature.length; index++) {
    const actual = signature[index];
    const expected = template[index];
    const x = ((index % SIGNATURE_SIZE) + 0.5) / SIGNATURE_SIZE;
    const y = (Math.floor(index / SIGNATURE_SIZE) + 0.5) / SIGNATURE_SIZE;
    // Eye direction and blinking animate. Give this band less influence than
    // the stable ears, head outline, and muzzle rather than requiring exact eyes.
    const weight = x > 0.2 && x < 0.8 && y > 0.35 && y < 0.6 ? 0.4 : 1;
    totalWeight += weight;
    if (actual === '.' || expected === '.') {
      difference += actual === expected ? 0 : weight;
    } else {
      difference +=
        (weight * Math.abs(parseInt(actual, 16) - parseInt(expected, 16))) / 15;
    }
  }
  return difference / totalWeight;
}
