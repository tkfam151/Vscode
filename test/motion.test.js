import test from 'node:test';
import assert from 'node:assert/strict';
import { isLoadingText, isWin, labelChanged, iconOf, tiltFor, installMotion } from '../docs/js/motion.js';

test('loading placeholders', () => {
  assert.ok(isLoadingText('Loading…'));
  assert.ok(isLoadingText("Loading today's challenge…"));
  assert.ok(!isLoadingText('Loading'));
  assert.ok(!isLoadingText('Not loading…'));
  assert.ok(!isLoadingText(null));
});

test('wins that get confetti', () => {
  assert.ok(isWin('✅ All 5 checks passed!'));
  assert.ok(isWin('🎉 All 3 hidden checks passed!'));
  assert.ok(isWin('🎉 You escaped!'));
  assert.ok(!isWin('2 of 5 checks passed.'));
  assert.ok(!isWin(''));
});

test('button label swaps', () => {
  assert.ok(labelChanged('▶ Run', '⏹ Stop'));
  assert.ok(labelChanged('Copy', '✓ Copied'));
  assert.ok(!labelChanged('Stop (12s)', 'Stop (11s)'));
  assert.ok(!labelChanged('', 'Run'));
  assert.equal(iconOf('▶ Run main.py'), '▶');
  assert.equal(iconOf('⏹ Stop'), '⏹');
  assert.equal(iconOf('Run'), '');
});

test('tilt follows the pointer', () => {
  assert.deepEqual(tiltFor(50, 50, 100, 100), { rx: 0, ry: 0, gx: 50, gy: 50 });
  assert.deepEqual(tiltFor(100, 0, 100, 100), { rx: 8, ry: 8, gx: 100, gy: 0 });
  assert.deepEqual(tiltFor(-20, 200, 100, 100, 4), { rx: -4, ry: -4, gx: 0, gy: 100 });
});

test('installMotion does nothing without a page', () => {
  assert.doesNotThrow(() => installMotion());
});
