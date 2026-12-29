// What Mendowa's ticket machine may ask of Lumen POS, and how the answers are read. Kept apart from index.ts so it
// can be tested (test/mendowa-link.test.js). The other end is Kiosk.gs in the Lumen POS repository.

const ask = async ({ url, key, fetch }, body) => {
  try {
    // Apps Script answers with a redirect to the page that holds the JSON; fetch follows it
    const r = await fetch(url, { method: 'POST', body: JSON.stringify({ ...body, kioskKey: key }), headers: { 'Content-Type': 'text/plain' }, signal: AbortSignal.timeout(18000) });
    return await r.json();
  } catch {
    return null; // no answer, or not JSON
  }
};

/** Only the parts Lumen POS needs, so nothing else can ride along. */
const order = (o) => ({
  id: String(o?.id ?? ''), test: o?.test === true, orderType: String(o?.orderType ?? ''), way: String(o?.way ?? ''), total: Number(o?.total), createdAt: String(o?.createdAt ?? ''),
  phone: o?.test === true ? '' : String(o?.phone ?? ''),
  ...(o?.coupon && { coupon: { code: String(o.coupon.code ?? ''), label: String(o.coupon.label ?? ''), off: Number(o.coupon.off) } }),
  ...(o?.points && { points: { n: Number(o.points.n), off: Number(o.points.off) } }),
  items: (Array.isArray(o?.items) ? o.items : []).slice(0, 21).map((x) => ({ id: String(x?.id ?? ''), name: String(x?.name ?? ''), qty: Number(x?.qty), price: Number(x?.price), note: String(x?.note ?? ''), ...(x?.pick && { pick: String(x.pick) }) })),
});

const PHONE = /^0[689]\d{8}$/;
const REASONS = ['phone', 'none', 'used', 'expired', 'many', 'line', 'wrong', 'old', 'off', 'few', 'back', 'id'];
/** The first name for the welcome: one word, 20 letters at most (Kiosk.gs cuts it too). */
const name = (r) => { const n = Array.from(String(r.name ?? '').trim().split(/\s+/)[0].replace(/[<>&"'`]/g, '')).slice(0, 20).join(''); return n && { name: n }; };
/** How the points of an order went, for staff: a word and a number, nothing about the member. */
const WENT = ['earned', 'pending', 'later', 'off', 'error'];
const WHY = ['limit', 'phone', 'key', 'member', 'other'];
const went = (p) => (WENT.includes(p?.status) ? { points: { status: p.status, n: Number(p.n) || 0, line: p.line === true, ...(WHY.includes(p.why) && { why: p.why }) } } : {});
const CAN = ['coupon', 'join', 'wallet', 'points'];
/** Coupons, points and the usual order (Kiosk.gs v2): what goes to Lumen POS, and what of its answer the page gets. */
const MORE = {
  coupon: [(b) => ({ action: 'kioskCoupon', code: String(b.code ?? '') }), (r) => ({ coupon: { code: String(r.coupon.code), kind: String(r.coupon.kind), value: r.coupon.value === null ? null : Number(r.coupon.value), label: String(r.coupon.label), title: String(r.coupon.title) } })],
  hold: [(b) => ({ action: 'kioskHold', id: String(b.id ?? ''), ...(b.code ? { code: String(b.code) } : { points: Number(b.points), token: String(b.token ?? '') }) }), (r) => ({ points: Number(r.points) || 0, baht: Number(r.baht) || 0 })],
  free: [(b) => ({ action: 'kioskFree', id: String(b.id ?? ''), ...(b.code && { code: String(b.code) }) }), () => ({})],
  ask: [(b) => ({ action: 'kioskAsk', phone: b.phone }), () => ({})],
  open: [(b) => ({ action: 'kioskOpen', phone: b.phone, code: String(b.code ?? '') }), (r) => ({ token: String(r.token), points: Number(r.points) || 0, pointBaht: Number(r.pointBaht) || 0,
    coupons: (r.coupons || []).map((c) => ({ code: String(c.code), kind: String(c.kind), value: c.value === null ? null : Number(c.value), label: String(c.label), title: String(c.title), expires: String(c.expires || '') })),
    usual: (r.usual || []).map((x) => ({ id: String(x.id), qty: Number(x.qty) || 1, pick: String(x.pick) })) })],
};

/** `pos` is { url, key, fetch }. Gives { status, body } for the browser. The address and the key never go in it. */
export async function handle(body, pos) {
  const set = /^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(pos.url || '') && !!pos.key;
  if (body?.action === 'status') {
    if (!set) return { status: 200, body: { pos: 'no', crm: 'no' } };
    const r = await ask(pos, { action: 'kioskStatus' });
    if (!r) return { status: 200, body: { pos: 'away', crm: 'away' } };
    return { status: 200, body: r.success ? { pos: 'yes', crm: ['yes', 'away'].includes(r.crm) ? r.crm : 'no', can: (Array.isArray(r.can) ? r.can : []).filter((x) => CAN.includes(x)) } : { pos: 'no', crm: 'no' } };
  }
  if (!['member', 'order', ...Object.keys(MORE)].includes(body?.action)) return { status: 400, body: { error: 'Unknown action' } };
  if (!set) return { status: 503, body: { error: 'Not linked yet' } };
  const more = Object.hasOwn(MORE, body.action) && MORE[body.action];
  if (more) {
    if ('phone' in body && !PHONE.test(body.phone)) return { status: 400, body: { error: 'Not a mobile number' } };
    const r = await ask(pos, more[0](body));
    if (r?.success) return { status: 200, body: { ok: true, ...more[1](r) } };
    // an answer that is a no, like a used coupon, isn't a broken link
    return REASONS.includes(r?.reason) ? { status: 200, body: { ok: false, reason: r.reason } } : { status: 502, body: { error: 'No answer' } };
  }
  if (body.action === 'member') {
    if (!PHONE.test(body.phone)) return { status: 400, body: { error: 'Not a mobile number' } };
    const r = await ask(pos, { action: 'kioskMember', phone: body.phone });
    return r?.success ? { status: 200, body: { found: r.found === true, ...(r.found === true && name(r)), ...(/^https:\/\/(liff\.line\.me|line\.me)\/[\w\/?=&.~%-]+$/.test(r.join || '') && { join: r.join }) } } : { status: 502, body: { error: 'No answer' } };
  }
  const r = await ask(pos, { action: 'kioskOrder', order: order(body.order) });
  if (r?.success) return { status: 200, body: { ok: true, ...went(r.points) } };
  return r?.refused ? { status: 200, body: { ok: false, refused: true } } : { status: 502, body: { error: 'No answer' } };
}
