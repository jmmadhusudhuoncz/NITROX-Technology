import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeCircularOffset,
  getNextCoverflowIndex,
  stepCoverflowIndex,
  computeCoverflowStyle,
} from './coverflowMath';

test('computeCircularOffset wraps seamlessly around ring boundaries with zero gaps', () => {
  // 5 items: indices 0, 1, 2, 3, 4
  // When active is 0:
  // item 0 -> 0 (center)
  // item 1 -> +1 (first right)
  // item 2 -> +2 (second right)
  // item 3 -> -2 (second left, wrapped!)
  // item 4 -> -1 (first left, wrapped!)
  assert.equal(computeCircularOffset(0, 0, 5), 0);
  assert.equal(computeCircularOffset(1, 0, 5), 1);
  assert.equal(computeCircularOffset(2, 0, 5), 2);
  assert.equal(computeCircularOffset(3, 0, 5), -2);
  assert.equal(computeCircularOffset(4, 0, 5), -1);
});

test('getNextCoverflowIndex advances left-to-right (ltr) or right-to-left (rtl) with circular wrap', () => {
  // LTR visual movement shifts left card (-1) into center (index decrements modulo total)
  assert.equal(getNextCoverflowIndex(0, 5, 'ltr'), 4);
  assert.equal(getNextCoverflowIndex(4, 5, 'ltr'), 3);
  // RTL visual movement shifts right card (+1) into center (index increments modulo total)
  assert.equal(getNextCoverflowIndex(4, 5, 'rtl'), 0);
  assert.equal(getNextCoverflowIndex(0, 5, 'rtl'), 1);
});

test('stepCoverflowIndex handles negative and multi-step deltas', () => {
  assert.equal(stepCoverflowIndex(0, -1, 5), 4);
  assert.equal(stepCoverflowIndex(4, 1, 5), 0);
  assert.equal(stepCoverflowIndex(1, -3, 5), 3);
});

test('computeCoverflowStyle produces symmetric 3D perspective transforms', () => {
  const center = computeCoverflowStyle(2, 2, 5);
  const left1 = computeCoverflowStyle(1, 2, 5);
  const right1 = computeCoverflowStyle(3, 2, 5);

  assert.equal(center.isActive, true);
  assert.equal(center.translateX, 0);
  assert.equal(center.rotateY, 0);
  assert.ok(center.scale > left1.scale);
  assert.ok(center.zIndex > left1.zIndex);

  // Left and right cards have opposite horizontal translation and Y rotation
  assert.equal(left1.translateX, -right1.translateX);
  assert.equal(left1.rotateY, -right1.rotateY);
  assert.equal(left1.scale, right1.scale);
});
