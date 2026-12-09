// Raspberry Pi Pico and micro:bit over USB (Web Serial, Chrome and Edge):
// run the open file on the board, save it as main.py so it runs on its own,
// and type into the board's MicroPython prompt.

import { h } from './assignments.js';

const CTRL_A = '\x01'; // raw REPL
const CTRL_B = '\x02'; // normal REPL
const CTRL_C = '\x03'; // stop
const CTRL_D = '\x04'; // run / soft reset

export const serialSupported = () => 'serial' in navigator;

export function picoPanel({ getFile, onClose }) {
  const log = h('pre', { class: 'pico-log', 'aria-live': 'polite' });
  const status = h('span', { class: 'small muted' }, 'Not connected');
  const input = h('input', { class: 'pico-input', placeholder: 'Type MicroPython here and press Enter', disabled: true, 'aria-label': 'MicroPython prompt' });
  let port = null;
  let writer = null;
  let reader = null;
  let buffer = ''; // what the board sent, while a command waits for it
  let busy = false;
  const enc = new TextEncoder();

  const show = (text) => {
    text = text.replace(/\x04>?/g, '');
    log.textContent = (log.textContent + text).slice(-20000);
    log.scrollTop = log.scrollHeight;
  };
  const send = (text) => writer.write(enc.encode(text));
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const waitFor = async (marker, ms = 4000) => {
    const end = Date.now() + ms;
    while (!buffer.includes(marker)) {
      if (Date.now() > end) throw new Error('The board did not answer. Press ■ Stop, or unplug it and connect again.');
      await sleep(20);
    }
    const i = buffer.indexOf(marker) + marker.length;
    const before = buffer.slice(0, i);
    buffer = buffer.slice(i);
    return before;
  };

  const readLoop = async () => {
    const dec = new TextDecoder();
    try {
      while (port?.readable) {
        reader = port.readable.getReader();
        try {
          for (;;) {
            const { value, done } = await reader.read();
            if (done) break;
            const text = dec.decode(value, { stream: true });
            buffer += text;
            if (!busy) show(text);
          }
        } finally {
          reader.releaseLock();
        }
      }
    } catch (e) {
      show(`\n[${e.message}]\n`);
    }
    disconnected();
  };

  const setConnected = (on) => {
    for (const b of [runBtn, saveBtn, stopBtn, resetBtn]) b.disabled = !on;
    input.disabled = !on;
    connectBtn.textContent = on ? 'Disconnect' : '🔌 Connect';
    status.textContent = on ? 'Connected ✓' : 'Not connected';
  };
  const disconnected = () => {
    port = writer = reader = null;
    setConnected(false);
  };

  const connect = async () => {
    if (port) {
      try {
        await reader?.cancel();
        writer?.releaseLock();
        await port.close();
      } catch {}
      return disconnected();
    }
    if (!serialSupported()) return show('Connecting to a board needs Chrome or Edge on a computer (Web Serial).\n');
    try {
      port = await navigator.serial.requestPort();
      await port.open({ baudRate: 115200 });
    } catch (e) {
      port = null;
      if (e.name !== 'NotFoundError') show(`Could not connect: ${e.message}\n`);
      return;
    }
    writer = port.writable.getWriter();
    setConnected(true);
    readLoop();
    await send(CTRL_C + CTRL_C + CTRL_B);
  };

  /** Run code in raw REPL mode; what it prints shows up live. */
  const runRaw = async (code) => {
    busy = true;
    try {
      await send(CTRL_C + CTRL_C);
      await sleep(100);
      buffer = '';
      await send(CTRL_A);
      await waitFor('raw REPL; CTRL-B to exit\r\n>');
      // send in small pieces so the board's buffer keeps up
      for (let i = 0; i < code.length; i += 256) {
        await send(code.slice(i, i + 256));
        await sleep(10);
      }
      await send(CTRL_D);
      await waitFor('OK');
      if (buffer) show(buffer);
      busy = false; // from here the read loop shows the program's output as it comes
      await waitFor('\x04>', 24 * 60 * 60 * 1000); // output, \x04, any error, \x04>
    } finally {
      busy = false;
      await send(CTRL_B).catch(() => {});
    }
  };

  const runBtn = h('button', { class: 'btn small primary', type: 'button', disabled: true }, '▶ Run on board');
  const saveBtn = h('button', { class: 'btn small', type: 'button', disabled: true, title: 'Save the open file to the board as main.py, so it runs whenever the board gets power' }, '💾 Save as main.py');
  const stopBtn = h('button', { class: 'btn small', type: 'button', disabled: true }, '■ Stop');
  const resetBtn = h('button', { class: 'btn small', type: 'button', disabled: true, title: 'Restart the board (runs main.py)' }, '↻ Restart');
  const connectBtn = h('button', { class: 'btn small primary', type: 'button', onclick: connect }, '🔌 Connect');
  // MicroPython that writes a file on the board, in small pieces
  const writeCode = (name, content) => {
    const parts = [];
    for (let i = 0; i < content.length; i += 200) parts.push(content.slice(i, i + 200));
    return `f = open(${JSON.stringify(name)}, 'w')\n${parts.map((p) => `f.write(${JSON.stringify(p)})`).join('\n')}\nf.close()\nprint('Saved ${name} (${content.length} characters)')\n`;
  };
  // files the program needs next to it (the robot car's vex.py)
  const sendExtra = async (f) => {
    for (const x of f.extra || []) await runRaw(writeCode(x.name, x.content));
  };
  runBtn.onclick = async () => {
    const f = getFile();
    if (!f) return show('Open a .py file first.\n');
    show(`\n>>> running ${f.path} on the board\n`);
    try {
      await sendExtra(f);
      await runRaw(f.content);
    } catch (e) {
      show(`\n${e.message}\n`);
    }
  };
  saveBtn.onclick = async () => {
    const f = getFile();
    if (!f) return show('Open a .py file first.\n');
    show(`\nSaving ${f.path} to the board as main.py…\n`);
    try {
      await sendExtra(f);
      await runRaw(writeCode('main.py', f.content));
    } catch (e) {
      show(`\n${e.message}\n`);
    }
  };
  stopBtn.onclick = () => send(CTRL_C + CTRL_C).catch(() => {});
  resetBtn.onclick = () => send(CTRL_C + CTRL_B + CTRL_D).catch(() => {});
  input.onkeydown = (e) => {
    if (e.key !== 'Enter' || !writer) return;
    send(input.value + '\r').catch(() => {});
    input.value = '';
  };

  const el = h(
    'div',
    { class: 'pico-view' },
    h('div', { class: 'robot-bar' }, h('strong', {}, '🍓 Pico / micro:bit'), status, h('span', { class: 'spacer' }), onClose ? h('button', { class: 'icon', type: 'button', title: 'Close', onclick: onClose }, '✕') : ''),
    h('p', { class: 'muted small' }, serialSupported() ? 'Plug the board in with a USB cable. It needs MicroPython on it (see thonny.org or micropython.org to install it once). Then connect and run the open .py file.' : 'Connecting to a board needs Chrome or Edge on a Windows, Mac, Chromebook or Linux computer. iPads and phones can\'t connect to USB boards.'),
    h('div', { class: 'row' }, connectBtn, runBtn, saveBtn, stopBtn, resetBtn),
    log,
    input,
  );
  return { el };
}
