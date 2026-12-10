// 🎙 Spoken feedback: the teacher records a short voice note (up to 2 minutes) on a
// student's work; the student hears it once the work is returned.

import { h } from './assignments.js';

const MAX = 120;
const fmt = (s) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;
const toDataUrl = (blob) =>
  new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(r.result);
    r.onerror = () => rej(r.error);
    r.readAsDataURL(blob);
  });
// the smallest sound format this browser can record
const mimeType = () => ['audio/webm;codecs=opus', 'audio/ogg;codecs=opus', 'audio/mp4', 'audio/webm'].find((t) => window.MediaRecorder?.isTypeSupported?.(t)) || '';

/** For the teacher, under the feedback box: record, play back, save or delete. */
export function voiceRecorder({ backend, a, studentId }) {
  const box = h('div', { class: 'voice-box' });
  const msg = h('span', { class: 'muted small', role: 'status' });
  let rec = null;
  let timer = null;
  let saved = null;
  const draw = () => {
    const player = saved ? h('audio', { controls: true, src: saved.audio, preload: 'none' }) : '';
    box.replaceChildren(
      h('span', { class: 'small' }, '🎙 Spoken feedback'),
      player,
      saved && h('span', { class: 'muted small' }, fmt(saved.seconds)),
      h('button', { type: 'button', class: 'btn small', onclick: start }, saved ? '⟳ Record again' : '● Record'),
      saved && h('button', { type: 'button', class: 'btn small', onclick: remove }, '🗑'),
      msg,
    );
  };
  async function start() {
    if (!window.MediaRecorder || !navigator.mediaDevices?.getUserMedia) return (msg.textContent = 'This browser cannot record sound.');
    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      return (msg.textContent = 'Allow the microphone to record feedback.');
    }
    const chunks = [];
    const type = mimeType();
    rec = new MediaRecorder(stream, type ? { mimeType: type, audioBitsPerSecond: 24000 } : { audioBitsPerSecond: 24000 });
    const began = Date.now();
    rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    rec.onstop = async () => {
      clearInterval(timer);
      stream.getTracks().forEach((t) => t.stop());
      const seconds = Math.min(MAX, (Date.now() - began) / 1000);
      try {
        const audio = (await toDataUrl(new Blob(chunks, { type: rec.mimeType || type || 'audio/webm' }))).replace(/^data:audio\/([a-z0-9]+);codecs=([a-z0-9.,]+);base64,/i, (m, t, c) => `data:audio/${t.toLowerCase()};codecs=${c.toLowerCase()};base64,`);
        await backend.saveVoiceFeedback(a.id, studentId, audio, seconds);
        saved = { audio, seconds };
        msg.textContent = '✓ Saved: the student hears it when the work is returned.';
      } catch (e) {
        msg.textContent = e.message;
      }
      draw();
    };
    rec.start();
    box.replaceChildren(
      h('span', { class: 'voice-live' }, '● Recording'),
      h('span', { class: 'small', role: 'timer' }, '0:00'),
      h('button', { type: 'button', class: 'btn small primary', onclick: () => rec.state === 'recording' && rec.stop() }, '■ Stop'),
    );
    const clock = box.querySelector('[role=timer]');
    timer = setInterval(() => {
      const s = (Date.now() - began) / 1000;
      clock.textContent = `${fmt(s)} / ${fmt(MAX)}`;
      if (s >= MAX && rec.state === 'recording') rec.stop();
    }, 250);
  }
  async function remove() {
    if (!confirm('Delete this voice note?')) return;
    try {
      await backend.deleteVoiceFeedback(a.id, studentId);
      saved = null;
      msg.textContent = 'Deleted.';
    } catch (e) {
      msg.textContent = e.message;
    }
    draw();
  }
  backend
    .voiceFeedback(a.id, studentId)
    .then((v) => ((saved = v), draw()))
    .catch(() => draw());
  draw();
  return box;
}

/** For the student, on returned work: the teacher's voice note, if there is one. */
export function voicePlayer({ backend, a }) {
  const box = h('div', {});
  backend
    .voiceFeedback(a.id)
    .then((v) => v && box.replaceChildren(h('div', { class: 'card voice-box' }, h('strong', {}, '🔊 Your teacher’s spoken feedback'), h('audio', { controls: true, src: v.audio }), h('span', { class: 'muted small' }, fmt(v.seconds)))))
    .catch(() => {});
  return box;
}
