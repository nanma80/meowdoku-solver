const MIN_BOARD_SIZE = 5;
const MAX_BOARD_SIZE = 12;
const CELL_SIZE_TOLERANCE = 0.12;
const ROW_ALIGNMENT_TOLERANCE = 0.15;
const GRID_ALIGNMENT_TOLERANCE = 0.08;
const MAX_SPACING_TO_WIDTH_RATIO = 1.4;

/** Return the largest square grid, or null if no square grid is found. */
export function findSquareGrid(candidateCells) {
  let largestGrid = null;
  for (const anchorCell of candidateCells) {
    const similarCells = candidateCells.filter((cell) => {
      return (
        Math.abs(cell.width - anchorCell.width) <
          anchorCell.width * CELL_SIZE_TOLERANCE &&
        Math.abs(cell.height - anchorCell.height) <
          anchorCell.height * CELL_SIZE_TOLERANCE
      );
    });
    const rows = groupCellsIntoRows(similarCells, anchorCell.height);

    for (let boardSize = MIN_BOARD_SIZE; boardSize <= MAX_BOARD_SIZE; boardSize++) {
      if (boardSize <= (largestGrid?.length ?? 0)) continue;
      const matchingRows = rows.filter((row) => row.length === boardSize);

      for (let offset = 0; offset <= matchingRows.length - boardSize; offset++) {
        const grid = matchingRows.slice(offset, offset + boardSize);
        if (isRegularSquareGrid(grid, anchorCell.width)) {
          largestGrid = grid;
        }
      }
    }
  }

  return largestGrid;
}

function groupCellsIntoRows(cells, cellHeight) {
  const rows = [];
  cells.sort((first, second) => first.y - second.y || first.x - second.x);

  for (const cell of cells) {
    let matchingRow = rows.find((row) => {
      return Math.abs(row[0].y - cell.y) < cellHeight * ROW_ALIGNMENT_TOLERANCE;
    });

    if (!matchingRow) {
      matchingRow = [];
      rows.push(matchingRow);
    }
    matchingRow.push(cell);
  }

  for (const row of rows) {
    row.sort((first, second) => first.x - second.x);
  }

  return rows;
}

function isRegularSquareGrid(grid, cellWidth) {
  const horizontal = fitAxis(grid, 'x');
  const vertical = fitAxis(grid, 'y');
  const cellHeight =
    grid.flat().reduce((sum, cell) => sum + cell.height, 0) / grid.length ** 2;
  if (
    horizontal.spacing < cellWidth ||
    horizontal.spacing > cellWidth * MAX_SPACING_TO_WIDTH_RATIO ||
    vertical.spacing < cellHeight ||
    vertical.spacing > cellHeight * MAX_SPACING_TO_WIDTH_RATIO
  ) {
    return false;
  }

  // Fit both axes independently to absorb pixel rounding, but still require a
  // square lattice. A single distorted cell must not loosen the residual check.
  const tolerance =
    Math.min(horizontal.spacing, vertical.spacing) * GRID_ALIGNMENT_TOLERANCE;
  if (Math.abs(horizontal.spacing - vertical.spacing) > tolerance) return false;
  return grid.every((row, rowIndex) => {
    return row.every((cell, columnIndex) => {
      const expectedX = horizontal.origin + columnIndex * horizontal.spacing;
      const expectedY = vertical.origin + rowIndex * vertical.spacing;
      return (
        Math.abs(cell.x - expectedX) < tolerance &&
        Math.abs(cell.y - expectedY) < tolerance
      );
    });
  });
}

// Least-squares fit of center = origin + index * spacing, using every cell.
// Unlike a first-neighbor estimate, rounding error does not accumulate with N.
function fitAxis(grid, axis) {
  const meanIndex = (grid.length - 1) / 2;
  const meanPosition =
    grid.flat().reduce((sum, cell) => sum + cell[axis], 0) / grid.length ** 2;
  let covariance = 0;
  let variance = 0;
  grid.forEach((row, rowIndex) => {
    row.forEach((cell, columnIndex) => {
      const index = axis === 'x' ? columnIndex : rowIndex;
      covariance += (index - meanIndex) * (cell[axis] - meanPosition);
      variance += (index - meanIndex) ** 2;
    });
  });
  const spacing = covariance / variance;
  return { origin: meanPosition - meanIndex * spacing, spacing };
}
