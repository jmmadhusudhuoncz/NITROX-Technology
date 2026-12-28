import test from 'node:test';
import assert from 'node:assert/strict';
import { generateQrMatrix } from './qrCode';

test('generateQrMatrix produces square 21x21 QR code with valid finder & timing patterns', () => {
  const matrix = generateQrMatrix('https://wa.me/8801866075871');
  const size = matrix.length;
  assert.equal(size, 21);
  for (const row of matrix) {
    assert.equal(row.length, size);
  }

  // Top-left, top-right, and bottom-left finder patterns outer 7x7 border + inner 3x3
  for (const [r0, c0] of [
    [0, 0],
    [0, size - 7],
    [size - 7, 0],
  ]) {
    for (let i = 0; i < 7; i++) {
      assert.equal(matrix[r0][c0 + i], true);
      assert.equal(matrix[r0 + 6][c0 + i], true);
      assert.equal(matrix[r0 + i][c0], true);
      assert.equal(matrix[r0 + i][c0 + 6], true);
    }
    assert.equal(matrix[r0 + 3][c0 + 3], true);
    assert.equal(matrix[r0 + 1][c0 + 1], false);
  }

  // Timing patterns alternate along row 6 and column 6
  assert.equal(matrix[6][8], true);
  assert.equal(matrix[6][9], false);
  assert.equal(matrix[8][6], true);
  assert.equal(matrix[9][6], false);
});

test('generateQrMatrix varies output for distinct URLs', () => {
  const m1 = generateQrMatrix('https://nitroxtechnology.com/contact');
  const m2 = generateQrMatrix('https://example.org/other');
  assert.notEqual(JSON.stringify(m1), JSON.stringify(m2));
});
