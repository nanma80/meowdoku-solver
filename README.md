# Meowdoku solver

A static, browser-only screenshot solver. Choose a clean or partially filled screenshot, click **Solve**, and place cats on the white silhouettes. Existing cats are fixed placements; X marks are ignored regardless of their color. Photos stay on the device.

## Run locally

With Node.js installed, run `npm start` from this folder and open <http://127.0.0.1:4173>. No dependency installation is needed to run the app. Stop the server with Ctrl+C.

The development server defaults to this computer only. To temporarily test over home Wi-Fi in PowerShell, run `$env:HOST='0.0.0.0'; npm start`, then open the computer's Wi-Fi IP on port 4173 from your phone. Stop the server afterward and run `Remove-Item Env:HOST` to restore the default for future runs.

## Tests

Run `npm install` to install development dependencies, then `npm test`. Browser tests use installed Microsoft Edge in headless mode. They start their own loopback-only server on an available port and stop it afterward. Tests cover both real input screenshots, known solutions, game constraints, permutation exhaustion, malformed input, image replacement, and desktop/phone-sized layouts. Generated browser screenshots are saved in the ignored `test-results/` directory.

Use `npm run format` to format source and documentation, or `npm run format:check` to check formatting without changing files. Prettier's settings are in `.prettierrc.json`.

During initial development, tests were run with the bundled Codex Node packages through `NODE_PATH`, without installing dependencies into this project.

## Implementation

```text
index.html                 Page structure
styles/app.css             Responsive appearance
src/
  app.js                   UI events, preview state, and worker lifecycle
  image.js                 Local image decoding and detection-size sampling
  overlay.js               Cat silhouettes for new placements on the screenshot
  solver.js                Permutation search and game constraints
  solver-worker.js         Detection and solving outside the UI thread
  detection/
    board.js               Coordinate the detection pipeline
    cells.js               Flood fill to find candidate colored cells
    grid.js                Match cells to a regular square grid
    colors.js              Sample backgrounds and assign color IDs
    symbols.js             Recognize cats and ignore Xs at normalized cell size
    cat-templates.js       Small grayscale reference samples of cat artwork
scripts/server.mjs         Local static development server
scripts/generate-cat-templates.mjs  Rebuild cat references from the seven-cat fixture
tests/                     Solver, detection, and browser tests
screenshots/               Input fixtures and completed-board references
```

Start reading at `src/app.js` for the UI flow, `src/detection/board.js` for image interpretation, or `src/solver.js` for the search algorithm. Only module entry points are exported; helper functions remain private to their module.

The worker receives image pixels and returns a board plus an array of zero-based cat columns. A board contains `size`, `colors` (the region-ID matrix), `palette` (RGB colors), `fixedCats` (zero-based `{ row, column }` positions), and `cells` (a matrix of `{ x, y, width, height }`). Cell centers and dimensions are in detection-image pixels. The overlay converts them back into original-image coordinates using the sampling scale.

Detection supports 5×5 through 12×12. Both solid-cell and marked-cell geometry searches run, and the largest regular square grid is selected. This prevents a remaining unmarked section from being mistaken for the full board. The marked-cell search allows gaps made by symbols in the colored backgrounds. Background colors come from a histogram over proportional outer bands, avoiding gutters and rounded corners. Foreground shapes are normalized to 24×24: diagonal Xs are ignored without a color assumption, while cats are approximately matched against seven reference poses. Eye pixels have less weight to tolerate animation. Unknown symbols produce a cell-specific error instead of silently imposing a cat constraint.

Grid spacing and origin are fitted from all cell centers along each axis, rather than extrapolated from the first two cells. The fit must still satisfy square-grid and per-cell alignment checks. This absorbs rounding introduced by image resizing without accepting irregular grids.

For shadowed Xs, the detector checks whether the dominant foreground color forms both diagonal strokes and all four arms; the surrounding shadow does not need to match the X shape. This is independent of the X's color. Recognized cats are preserved before attempting that shadow-aware check. No December-specific cat templates or screenshot coordinates are used.

The solver keeps the permutation algorithm and additionally requires every detected cat to match. Conflicting fixed cats are rejected before searching. This assumes displayed cats are correct, as specified by the game's behavior.

Tests cover real clean 8×8/12×12 and marked 8×8/10×10 screenshots, agreement between clean and marked color matrices, resized images, small eye shifts, and synthetic rounded grids for all sizes 5–12 with white, red, black, and blue Xs. Synthetic checks do not establish support for every real device or animation frame; more real marked iPad and 12×12 screenshots would improve coverage. Celebration overlays and manual correction controls remain unsupported.

December regression fixtures in `screenshots/2026_12_screenshots/iphone/` include two marked 10×10 boards and a clean 11×11 board. The `ipad_new/` subfolder adds independent 7×7 and 9×9 iPad fixtures, with zero, one, or two existing cats. Tests exercise actual browser interpolation at widths 585, 1000, 1170, and 1640, then the complete upload/worker/overlay flow. Separate synthetic tests cover rounding at all supported board sizes and varied symbol colors, sizes, and shadows, including rejection of non-X shapes. All six December fixtures pass browser resampling and the full solve flow without device-specific algorithm changes.

To deliberately rebuild the reference artwork after changing its source fixture, run `node scripts/generate-cat-templates.mjs`, then format and test. This is not needed to run or deploy the app.

## GitHub Pages

The runtime uses only HTML, CSS, JavaScript, and relative asset URLs. The Pages workflow deploys `index.html`, `src/`, and `styles/` on pushes to `main`; there is no build step or backend. The development server, tests, and fixture screenshots are not included in the deployed site.

Live site: <https://www.nan.ma/meowdoku-solver/> (uses the GitHub account's existing Pages custom domain).

The initial MVP was also tested end to end on an iPhone over home Wi-Fi. The user reported a new 10×10 level solved in less than one second.

See [REQUIREMENTS.md](REQUIREMENTS.md) for agreed scope and acceptance criteria.
