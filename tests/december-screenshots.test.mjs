import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { startTestServer } from './helpers/server.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const fixtures = [
  {
    filename: 'iphone/IMG_4773.png',
    size: 10,
    cats: [
      { row: 8, column: 0 },
      { row: 9, column: 9 },
    ],
  },
  {
    filename: 'iphone/IMG_4774.png',
    size: 10,
    cats: [
      { row: 2, column: 9 },
      { row: 7, column: 6 },
    ],
  },
  { filename: 'iphone/IMG_4775.png', size: 11, cats: [] },
  { filename: 'ipad_new/IMG_5141.png', size: 7, cats: [{ row: 6, column: 0 }] },
  { filename: 'ipad_new/IMG_5142.png', size: 9, cats: [] },
  {
    filename: 'ipad_new/IMG_5143.png',
    size: 9,
    cats: [
      { row: 3, column: 4 },
      { row: 7, column: 3 },
    ],
  },
];

test('December screenshots survive browser resampling and solve through the UI', async (context) => {
  const baseUrl = await startTestServer(context);
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  context.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto(baseUrl);
  mkdirSync('test-results', { recursive: true });

  for (const fixture of fixtures) {
    const variants = await page.evaluate(async ({ filename }) => {
      const { detectBoard } = await import('./src/detection/board.js');
      const image = new Image();
      image.src = './screenshots/2026_12_screenshots/' + filename;
      await image.decode();
      const variants = [];
      // Exercise actual Canvas interpolation, including the app's 1000px width.
      for (const width of [585, 1000, image.naturalWidth, 1640]) {
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = Math.round((image.naturalHeight * width) / image.naturalWidth);
        const drawing = canvas.getContext('2d');
        drawing.drawImage(image, 0, 0, canvas.width, canvas.height);
        const board = detectBoard(
          drawing.getImageData(0, 0, canvas.width, canvas.height),
        );
        variants.push({
          width,
          size: board.size,
          colors: board.colors,
          cats: board.fixedCats,
        });
      }
      return variants;
    }, fixture);
    for (const variant of variants) {
      assert.equal(
        variant.size,
        fixture.size,
        `${fixture.filename}, width ${variant.width}`,
      );
      assert.deepEqual(variant.cats, fixture.cats);
      assert.deepEqual(variant.colors, variants[0].colors);
    }

    await page
      .locator('#photo')
      .setInputFiles(`screenshots/2026_12_screenshots/${fixture.filename}`);
    await page.waitForFunction(() => !document.querySelector('#solve').disabled);
    await page.locator('#solve').click();
    await page.waitForFunction(() => !document.querySelector('#solve').disabled, null, {
      timeout: 60000,
    });
    assert.match(
      await page.locator('#status').innerText(),
      new RegExp(`Solved ${fixture.size} × ${fixture.size}`),
    );
    const label = await page.locator('#preview').getAttribute('aria-label');
    const solution = label
      .match(/by row: (.*)\./)[1]
      .split(', ')
      .map((value) => Number(value) - 1);
    assert.equal(new Set(solution).size, fixture.size);
    assert.equal(
      new Set(solution.map((column, row) => variants[0].colors[row][column])).size,
      fixture.size,
    );
    assert.ok(
      solution.every(
        (column, row) => row === 0 || Math.abs(column - solution[row - 1]) >= 2,
      ),
    );
    assert.ok(fixture.cats.every(({ row, column }) => solution[row] === column));
    await page.screenshot({
      path: `test-results/december-${fixture.filename.replaceAll('/', '-')}`,
      fullPage: true,
    });
  }
  assert.deepEqual(errors, []);
});

test('X classification tolerates varied colors, scales and shadows without accepting other shapes', async (context) => {
  const baseUrl = await startTestServer(context);
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  context.after(() => browser.close());
  const page = await browser.newPage();
  await page.goto(baseUrl);
  const results = await page.evaluate(async () => {
    const { detectFixedCats } = await import('./src/detection/symbols.js');
    const results = [];
    for (const size of [28, 55, 92, 140]) {
      for (const color of ['#ffffff', '#ec4820', '#151515', '#3066dd']) {
        for (const shadow of [0, 0.03, 0.06]) {
          for (const shape of ['cross', 'square', 'circle', 'slash', 'plus']) {
            const canvas = document.createElement('canvas');
            canvas.width = size;
            canvas.height = size;
            const drawing = canvas.getContext('2d');
            const background = [150, 110, 165];
            drawing.fillStyle = `rgb(${background.join(',')})`;
            drawing.fillRect(0, 0, size, size);
            drawing.shadowColor = 'rgba(0,0,0,0.7)';
            drawing.shadowBlur = size * shadow;
            drawing.shadowOffsetX = (size * shadow) / 2;
            drawing.shadowOffsetY = size * shadow;
            drawing.fillStyle = color;
            drawing.strokeStyle = color;
            drawing.lineWidth = size * 0.13;
            drawing.lineCap = 'round';
            drawing.beginPath();
            if (shape === 'square') {
              drawing.fillRect(size * 0.2, size * 0.2, size * 0.6, size * 0.6);
            } else if (shape === 'circle') {
              drawing.arc(size / 2, size / 2, size * 0.3, 0, Math.PI * 2);
              drawing.fill();
            } else {
              const lines =
                shape === 'plus'
                  ? [
                      [0.5, 0.23, 0.5, 0.77],
                      [0.23, 0.5, 0.77, 0.5],
                    ]
                  : shape === 'slash'
                    ? [[0.23, 0.23, 0.77, 0.77]]
                    : [
                        [0.23, 0.23, 0.77, 0.77],
                        [0.23, 0.77, 0.77, 0.23],
                      ];
              for (const [x1, y1, x2, y2] of lines) {
                drawing.moveTo(x1 * size, y1 * size);
                drawing.lineTo(x2 * size, y2 * size);
              }
              drawing.stroke();
            }
            let outcome;
            try {
              const cats = detectFixedCats(
                drawing.getImageData(0, 0, size, size),
                [[{ x: (size - 1) / 2, y: (size - 1) / 2, width: size, height: size }]],
                [[0]],
                [background],
              );
              outcome = cats.length ? 'cat' : 'ignored';
            } catch {
              outcome = 'unknown';
            }
            results.push({ size, color, shadow, shape, outcome });
          }
        }
      }
    }
    return results;
  });
  for (const result of results) {
    assert.equal(
      result.outcome,
      result.shape === 'cross' ? 'ignored' : 'unknown',
      JSON.stringify(result),
    );
  }
});
