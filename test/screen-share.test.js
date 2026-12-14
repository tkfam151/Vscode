import test from 'node:test';
import assert from 'node:assert/strict';
import { newKeyPair, sessionKey, startMessage, frameMessage, stopMessage, open, openText, frameSize, liveKeys, newSid } from '../docs/js/screen-share.js';

test('the board can open the sealed sign-in, frames and stop', async () => {
  const board = await newKeyPair();
  const sid = newSid();
  assert.match(sid, /^[0-9a-f]{16}$/);
  const { key, msg } = await startMessage(board.pub, sid, 'token.abc');
  const boardKey = await sessionKey(board.pair.privateKey, msg.k);
  assert.equal(await openText(boardKey, msg.iv, msg.c, `start:${sid}`), 'token.abc');
  const f = await frameMessage(key, sid, 3, new Uint8Array([255, 216, 1, 2]));
  assert.deepEqual([...(await open(boardKey, f.iv, f.c, `f:${sid}:3`))], [255, 216, 1, 2]);
  // a frame replayed with another number, or a start for another share, does not open
  await assert.rejects(open(boardKey, f.iv, f.c, `f:${sid}:4`));
  await assert.rejects(open(boardKey, msg.iv, msg.c, 'start:other'));
  const s = await stopMessage(key, sid);
  assert.equal(await openText(boardKey, s.iv, s.c, `stop:${sid}`), 'stop');
});

test('someone else on the channel cannot open it', async () => {
  const board = await newKeyPair();
  const other = await newKeyPair();
  const { msg } = await startMessage(board.pub, 'ab', 'secret');
  const wrong = await sessionKey(other.pair.privateKey, msg.k);
  await assert.rejects(open(wrong, msg.iv, msg.c, 'start:ab'));
});

test('frame size keeps the shape', () => {
  assert.deepEqual(frameSize(1920, 1080), { w: 1280, h: 720 });
  assert.deepEqual(frameSize(800, 600), { w: 800, h: 600 });
  assert.deepEqual(frameSize(2560, 1600, 960), { w: 864, h: 540 });
  assert.deepEqual(frameSize(0, 10), { w: 0, h: 0 });
});

test('live board keys', () => {
  const seen = new Map([['a', 1000], ['b', 20000]]);
  assert.deepEqual(liveKeys(seen, 21000), ['b']);
  assert.deepEqual(liveKeys(seen, 15000).sort(), ['a', 'b']);
});
