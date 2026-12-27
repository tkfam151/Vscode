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
  items: (Array.isArray(o?.items) ? o.items : []).slice(0, 21).map((x) => ({ id: String(x?.id ?? ''), name: String(x?.name ?? ''), qty: Number(x?.qty), price: Number(x?.price), note: String(x?.note ?? '') })),
});

/** `pos` is { url, key, fetch }. Gives { status, body } for the browser. The address and the key never go in it. */
export async function handle(body, pos) {
  const set = /^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(pos.url || '') && !!pos.key;
  if (body?.action === 'status') {
    if (!set) return { status: 200, body: { pos: 'no', crm: 'no' } };
    const r = await ask(pos, { action: 'kioskStatus' });
    if (!r) return { status: 200, body: { pos: 'away', crm: 'away' } };
    return { status: 200, body: r.success ? { pos: 'yes', crm: ['yes', 'away'].includes(r.crm) ? r.crm : 'no' } : { pos: 'no', crm: 'no' } };
  }
  if (!['member', 'order'].includes(body?.action)) return { status: 400, body: { error: 'Unknown action' } };
  if (!set) return { status: 503, body: { error: 'Not linked yet' } };
  if (body.action === 'member') {
    if (!/^0[689]\d{8}$/.test(body.phone)) return { status: 400, body: { error: 'Not a mobile number' } };
    const r = await ask(pos, { action: 'kioskMember', phone: body.phone });
    return r?.success ? { status: 200, body: { found: r.found === true } } : { status: 502, body: { error: 'No answer' } };
  }
  const r = await ask(pos, { action: 'kioskOrder', order: order(body.order) });
  if (r?.success) return { status: 200, body: { ok: true } };
  return r?.refused ? { status: 200, body: { ok: false, refused: true } } : { status: 502, body: { error: 'No answer' } };
}
