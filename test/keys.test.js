import test from 'node:test';
import assert from 'node:assert/strict';
import { press } from '../docs/js/keys.js';

test('press makes a keyboard button', () => {
  assert.deepEqual(press(3, 'Pixel 4'), { tabindex: '0', role: 'button', 'data-press': 'click', 'data-press-id': '3', 'aria-label': 'Pixel 4' });
  assert.equal(press(null)['data-press-id'], null);
  assert.equal(press('a', '', true)['data-press'], 'pointer');
  assert.equal(press('a')['aria-label'], null);
});
