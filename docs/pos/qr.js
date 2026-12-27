// ▦ classcode.net/pos: QR codes (docs/vendor/qrcode), as rows of dots and as a drawing.
export function qrBits(text) {
  const q = qrcode(0, 'M');
  q.addData(text);
  q.make();
  const n = q.getModuleCount();
  return Array.from({ length: n }, (_, r) => Array.from({ length: n }, (__, c) => q.isDark(r, c)));
}
export function qr(text) {
  const bits = qrBits(text);
  const n = bits.length;
  const d = bits.map((row, r) => row.map((on, c) => (on ? `M${c} ${r}h1v1h-1z` : '')).join('')).join('');
  return `<svg viewBox="-3 -3 ${n + 6} ${n + 6}" shape-rendering="crispEdges" aria-hidden="true"><path d="${d}"/></svg>`;
}
