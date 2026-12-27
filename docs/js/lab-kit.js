// Small pure helpers for the web colours, public-key, Game of Life and web address labs.
// No page code here, so they can be tested in Node.

// ---- colours ----
export const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
export function hexToRgb(hex) {
  let x = String(hex).trim().replace(/^#/, '');
  if (/^[0-9a-f]{3}$/i.test(x)) x = x.replace(/./g, (c) => c + c);
  if (!/^[0-9a-f]{6}$/i.test(x)) return null;
  return [0, 2, 4].map((i) => parseInt(x.slice(i, i + 2), 16));
}
export const rgbToHex = (rgb) => '#' + rgb.map((v) => clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0')).join('');
export function rgbToHsl([r, g, b]) {
  [r, g, b] = [r / 255, g / 255, b / 255];
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, Math.round(l * 100)];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let hue = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [Math.round(hue * 60) % 360, Math.round(s * 100), Math.round(l * 100)];
}
export function hslToRgb([hh, ss, ll]) {
  const s = ss / 100;
  const l = ll / 100;
  const k = (n) => (n + hh / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n) => l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1));
  return [f(0), f(8), f(4)].map((v) => Math.round(v * 255));
}
const lum = (rgb) => {
  const [r, g, b] = rgb.map((v) => {
    v /= 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
/** WCAG contrast ratio between two colours, from 1 to 21. */
export function contrast(a, b) {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return Math.round(((x + 0.05) / (y + 0.05)) * 100) / 100;
}

// ---- public-key (RSA with small numbers) ----
export const gcd = (a, b) => (b ? gcd(b, a % b) : Math.abs(a));
export function modpow(base, exp, mod) {
  let r = 1n;
  let b = BigInt(base) % BigInt(mod);
  let e = BigInt(exp);
  const m = BigInt(mod);
  while (e > 0n) {
    if (e & 1n) r = (r * b) % m;
    b = (b * b) % m;
    e >>= 1n;
  }
  return Number(r);
}
export function modInverse(a, m) {
  let [r0, r1, s0, s1] = [a, m, 1, 0];
  while (r1) {
    const q = Math.floor(r0 / r1);
    [r0, r1] = [r1, r0 - q * r1];
    [s0, s1] = [s1, s0 - q * s1];
  }
  return r0 === 1 ? ((s0 % m) + m) % m : null;
}
export const isPrime = (n) => {
  if (n < 2 || !Number.isInteger(n)) return false;
  for (let i = 2; i * i <= n; i++) if (n % i === 0) return false;
  return true;
};
/** Keys from two primes: { n, phi, e, d } or { error }. */
export function rsaKeys(p, q, e = 0) {
  if (!isPrime(p) || !isPrime(q)) return { error: 'Both numbers must be prime.' };
  if (p === q) return { error: 'Pick two different primes.' };
  const n = p * q;
  if (n < 128) return { error: 'p × q must be at least 128 so every letter code fits. Try bigger primes.' };
  const phi = (p - 1) * (q - 1);
  if (!e) for (e = 3; gcd(e, phi) !== 1; e += 2);
  if (gcd(e, phi) !== 1 || e <= 1 || e >= phi) return { error: `e must be between 1 and ${phi} and share no factor with ${phi}.` };
  return { n, phi, e, d: modInverse(e, phi) };
}
export const encrypt = (text, e, n) => [...text].map((c) => modpow(c.codePointAt(0), e, n));
export const decrypt = (nums, d, n) => nums.map((x) => String.fromCodePoint(modpow(x, d, n))).join('');

// ---- Game of Life ----
/** One generation on a wrapping grid of 0s and 1s. rule like "B3/S23". */
export function lifeStep(grid, rule = 'B3/S23') {
  const [, b = '3', s = '23'] = /B(\d*)\/S(\d*)/i.exec(rule) || [];
  const R = grid.length;
  const C = grid[0].length;
  return grid.map((row, y) =>
    row.map((v, x) => {
      let n = 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (dx || dy) n += grid[(y + dy + R) % R][(x + dx + C) % C];
      return (v ? s : b).includes(String(n)) ? 1 : 0;
    }),
  );
}
export const PATTERNS = {
  Glider: ['.#.', '..#', '###'],
  Blinker: ['###'],
  Toad: ['.###', '###.'],
  Beacon: ['##..', '##..', '..##', '..##'],
  'Lightweight spaceship': ['.#..#', '#....', '#...#', '####.'],
  Pulsar: ['..###...###..', '.............', '#....#.#....#', '#....#.#....#', '#....#.#....#', '..###...###..', '.............', '..###...###..', '#....#.#....#', '#....#.#....#', '#....#.#....#', '.............', '..###...###..'],
  'R-pentomino': ['.##', '##.', '.#.'],
};
export function place(grid, pattern) {
  const g = grid.map((r) => r.map(() => 0));
  const y0 = Math.floor((g.length - pattern.length) / 2);
  const x0 = Math.floor((g[0].length - pattern[0].length) / 2);
  pattern.forEach((row, y) => [...row].forEach((c, x) => c === '#' && (g[y0 + y][x0 + x] = 1)));
  return g;
}

// ---- web addresses ----
/** The parts of a web address, each with a short explanation. */
export function addressParts(text) {
  const t = String(text).trim();
  const m = /^(?:([a-z][a-z0-9+.-]*):\/\/)?([^/?#:]*)(?::(\d+))?([^?#]*)(?:\?([^#]*))?(?:#(.*))?$/i.exec(t);
  if (!m || !m[2]) return null;
  const [, scheme = '', host, port = '', path = '', query = '', frag = ''] = m;
  const labels = host.split('.').filter(Boolean);
  const parts = [];
  if (scheme) parts.push(['scheme', `${scheme}://`, scheme === 'https' ? 'How to talk to the server. https means the connection is encrypted.' : 'How to talk to the server. http is not encrypted.']);
  if (labels.length > 2) parts.push(['subdomain', labels.slice(0, -2).join('.') + '.', 'A part of the site, chosen by whoever owns the domain.']);
  parts.push(['domain', labels.slice(-2).join('.'), 'The name someone registered. DNS turns it into an IP address.']);
  if (port) parts.push(['port', `:${port}`, 'Which "door" on the server. Normally hidden: 443 for https, 80 for http.']);
  if (path) parts.push(['path', path, 'Which page or file on that server.']);
  if (query) parts.push(['query', `?${query}`, 'Extra information for the page, as name=value pairs joined by &.']);
  if (frag) parts.push(['fragment', `#${frag}`, 'A place inside the page. It never leaves the browser.']);
  return { scheme, host: host.toLowerCase(), port, path, query, frag, labels, parts };
}
/** A pretend DNS lookup: the servers asked, in order, and a made-up but stable IP address. */
export function dnsSteps(host) {
  const labels = String(host).toLowerCase().split('.').filter(Boolean);
  let hsh = 2166136261;
  for (const c of labels.join('.')) hsh = Math.imul(hsh ^ c.charCodeAt(0), 16777619) >>> 0;
  const ip = `${93 + (hsh % 100)}.${(hsh >>> 8) % 256}.${(hsh >>> 16) % 256}.${1 + ((hsh >>> 24) % 254)}`;
  const tld = labels.at(-1) || '';
  const domain = labels.slice(-2).join('.');
  return {
    ip,
    steps: [
      ['💻 Your computer', `Is ${host} in my cache? No. I'll ask my resolver.`],
      ['🏠 Resolver (your internet provider)', `Not in my cache either. I'll ask a root server.`],
      ['🌍 Root server', `I don't know ${host}, but the .${tld} servers do.`],
      [`📚 .${tld} server`, `I don't know ${host}, but the name server for ${domain} does.`],
      [`🏢 Name server for ${domain}`, `${host} is at ${ip}.`],
      ['🏠 Resolver', `Here it is: ${ip}. I'll remember it for a while (the TTL).`],
      ['💻 Your computer', `Now I can connect to ${ip} and ask for the page.`],
    ],
  };
}

// ---- HTML ----
const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr']);
/** Tags that are never closed, closed without being opened, or closed in the wrong order, with line numbers. */
export function tagProblems(html) {
  const out = [];
  const stack = [];
  const src = String(html).replace(/<!--[\s\S]*?-->/g, (m) => m.replace(/[^\n]/g, ' '));
  const re = /<(\/?)([a-zA-Z][a-zA-Z0-9-]*)\b[^>]*?(\/?)>/g;
  let m;
  const lineOf = (i) => src.slice(0, i).split('\n').length;
  while ((m = re.exec(src))) {
    const [, close, raw, self] = m;
    const tag = raw.toLowerCase();
    if (VOID.has(tag) || self) continue;
    if (!close) stack.push([tag, lineOf(m.index)]);
    else if (stack.length && stack.at(-1)[0] === tag) stack.pop();
    else if (stack.some(([t]) => t === tag)) {
      while (stack.at(-1)[0] !== tag) {
        const [t, l] = stack.pop();
        out.push(`Line ${l}: <${t}> is never closed (it should close before </${tag}> on line ${lineOf(m.index)}).`);
      }
      stack.pop();
    } else out.push(`Line ${lineOf(m.index)}: </${tag}> closes a tag that was never opened.`);
  }
  for (const [t, l] of stack) if (!['html', 'head', 'body', 'p', 'li'].includes(t)) out.push(`Line ${l}: <${t}> is never closed.`);
  return out;
}

// ---- image filters (data is RGBA bytes, like canvas ImageData.data) ----
export const KERNELS = {
  blur: [1, 1, 1, 1, 1, 1, 1, 1, 1].map((v) => v / 9),
  sharpen: [0, -1, 0, -1, 5, -1, 0, -1, 0],
  edges: [-1, -1, -1, -1, 8, -1, -1, -1, -1],
};
export function filterPixel([r, g, b], name, amount = 128) {
  const grey = Math.round(0.299 * r + 0.587 * g + 0.114 * b);
  if (name === 'greyscale') return [grey, grey, grey];
  if (name === 'invert') return [255 - r, 255 - g, 255 - b];
  if (name === 'threshold') return grey >= amount ? [255, 255, 255] : [0, 0, 0];
  if (name === 'brightness') return [r, g, b].map((v) => Math.max(0, Math.min(255, v + amount - 128)));
  if (name === 'sepia') return [0.393 * r + 0.769 * g + 0.189 * b, 0.349 * r + 0.686 * g + 0.168 * b, 0.272 * r + 0.534 * g + 0.131 * b].map((v) => Math.min(255, Math.round(v)));
  return [r, g, b];
}
export function applyFilter(data, w, h, name, amount) {
  const out = new Uint8ClampedArray(data.length);
  const k = KERNELS[name];
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      let px;
      if (k) {
        px = [0, 0, 0];
        for (let dy = -1; dy <= 1; dy++)
          for (let dx = -1; dx <= 1; dx++) {
            const j = (Math.min(h - 1, Math.max(0, y + dy)) * w + Math.min(w - 1, Math.max(0, x + dx))) * 4;
            const kv = k[(dy + 1) * 3 + dx + 1];
            for (let c = 0; c < 3; c++) px[c] += data[j + c] * kv;
          }
      } else px = filterPixel([data[i], data[i + 1], data[i + 2]], name, amount);
      out[i] = px[0];
      out[i + 1] = px[1];
      out[i + 2] = px[2];
      out[i + 3] = data[i + 3];
    }
  return out;
}

// ---- memory diagrams ----
/** Python that runs `code` and prints @@MEM@@ then JSON steps: [{ line, frames: [{ name, vars: {name: ref} }], heap: {id: obj}, out }]. */
export function memWrap(code) {
  return `import sys as _sys, json as _json, io as _io
_steps = []
_out = _io.StringIO()
_real = _sys.stdout
_sys.stdout = _out
_PRIM = (int, float, bool, str, type(None))
def _ref(v, heap, ids):
    if isinstance(v, _PRIM):
        r = repr(v)
        return {'v': r if len(r) <= 30 else r[:27] + '...'}
    k = id(v)
    if k not in ids:
        ids[k] = len(ids) + 1
        n = ids[k]
        if len(heap) > 40:
            heap[n] = {'t': type(v).__name__, 'items': [{'v': '...'}]}
        elif isinstance(v, (list, tuple, set)):
            heap[n] = {'t': type(v).__name__, 'items': None}
            heap[n]['items'] = [_ref(x, heap, ids) for x in list(v)[:12]]
        elif isinstance(v, dict):
            heap[n] = {'t': 'dict', 'pairs': None}
            heap[n]['pairs'] = [[repr(a)[:20], _ref(b, heap, ids)] for a, b in list(v.items())[:12]]
        elif hasattr(v, '__dict__') and not callable(v):
            heap[n] = {'t': type(v).__name__, 'pairs': None}
            heap[n]['pairs'] = [[a, _ref(b, heap, ids)] for a, b in list(vars(v).items())[:12]]
        else:
            heap[n] = {'t': type(v).__name__, 'items': [], 'fn': True}
    return {'r': ids[k]}
def _keep(name, v):
    return not name.startswith('_') and not isinstance(v, type(_sys)) and not callable(v)
def _snap(frame, line):
    frames = []
    f = frame
    while f is not None and f.f_code.co_filename == '<mem>':
        if f.f_code.co_name == '<module>' or f.f_code.co_flags & 1:
            frames.append(f)
        f = f.f_back
    frames.reverse()
    heap, ids = {}, {}
    fr = []
    for f in frames:
        name = 'Global' if f.f_code.co_name == '<module>' else f.f_code.co_name + '()'
        items = f.f_globals if f.f_code.co_name == '<module>' else f.f_locals
        fr.append({'name': name, 'vars': {k: _ref(v, heap, ids) for k, v in list(items.items()) if _keep(k, v)}})
    _steps.append({'line': line, 'frames': fr, 'heap': heap, 'out': _out.getvalue()[-400:]})
def _t(frame, event, arg):
    if frame.f_code.co_filename != '<mem>':
        return None
    if len(_steps) >= 300:
        raise RuntimeError('too many steps to show (over 300)')
    if event in ('line', 'return') and (frame.f_code.co_name == '<module>' or frame.f_code.co_flags & 1):
        _snap(frame, frame.f_lineno)
    return _t
_err = ''
try:
    _c = compile(${JSON.stringify(code)}, '<mem>', 'exec')
    _sys.settrace(_t)
    exec(_c, {'__name__': '__main__'})
except Exception as _e:
    _err = type(_e).__name__ + ': ' + str(_e)
finally:
    _sys.settrace(None)
    _sys.stdout = _real
print('@@MEM@@' + _json.dumps({'steps': _steps, 'error': _err}))
`;
}

// ---- bitwise ----
export const BIT_OPS = {
  AND: { sym: '&', text: 'a bit is 1 only if both bits are 1' },
  OR: { sym: '|', text: 'a bit is 1 if either bit is 1' },
  XOR: { sym: '^', text: 'a bit is 1 if the two bits are different' },
  NOT: { sym: '~', text: 'every bit of A is flipped' },
  SHL: { sym: '<<', text: 'the bits move left; each step doubles the number' },
  SHR: { sym: '>>', text: 'the bits move right; each step halves the number (rounding down)' },
};
/** One bitwise operation on `bits`-bit unsigned numbers (B is the shift amount for SHL and SHR). */
export function bitOp(op, a, b, bits = 8) {
  const mask = 2 ** bits - 1;
  const r = { AND: a & b, OR: a | b, XOR: a ^ b, NOT: ~a, SHL: a << b, SHR: a >>> b }[op];
  return r & mask;
}
export const toBits = (n, bits = 8) => (n >>> 0).toString(2).padStart(bits, '0').slice(-bits);

// ---- heaps (binary heap in a list) ----
const before = (a, b, max) => (max ? a > b : a < b);
/** Add v to a heap list; returns { heap, steps } and leaves the old list alone. */
export function heapPush(list, v, max = false) {
  const heap = [...list, v];
  const steps = [`Put ${v} at the end (position ${heap.length - 1}).`];
  let i = heap.length - 1;
  while (i > 0) {
    const p = (i - 1) >> 1;
    if (!before(heap[i], heap[p], max)) {
      steps.push(`${heap[i]} is not ${max ? 'bigger' : 'smaller'} than its parent ${heap[p]}, so it stays.`);
      break;
    }
    steps.push(`${heap[i]} is ${max ? 'bigger' : 'smaller'} than its parent ${heap[p]}: swap them.`);
    [heap[i], heap[p]] = [heap[p], heap[i]];
    i = p;
  }
  return { heap, steps };
}
/** Take the top off a heap list; returns { heap, top, steps }. */
export function heapPop(list, max = false) {
  if (!list.length) return { heap: [], top: undefined, steps: ['The heap is empty.'] };
  const heap = [...list];
  const top = heap[0];
  const last = heap.pop();
  const steps = [`Take ${top} off the top.`];
  if (!heap.length) return { heap, top, steps };
  heap[0] = last;
  steps.push(`Move the last item, ${last}, to the top.`);
  let i = 0;
  for (;;) {
    const l = 2 * i + 1;
    const r = l + 1;
    let c = i;
    if (l < heap.length && before(heap[l], heap[c], max)) c = l;
    if (r < heap.length && before(heap[r], heap[c], max)) c = r;
    if (c === i) {
      steps.push(`${heap[i]} is in the right place.`);
      break;
    }
    steps.push(`Swap ${heap[i]} with its ${max ? 'bigger' : 'smaller'} child ${heap[c]}.`);
    [heap[i], heap[c]] = [heap[c], heap[i]];
    i = c;
  }
  return { heap, top, steps };
}

// ---- SQL injection ----
/** The login query built by gluing text together (the unsafe way). */
export const loginQuery = (user, pass) => `SELECT * FROM Users WHERE Username = '${user}' AND Password = '${pass}';`;
export const looksInjected = (s) => /'|--|;/.test(s);

// ---- cross-site scripting (XSS) ----
/** Text made safe to put inside HTML: < > & " ' become entities, so they show as letters. */
export const escapeHtml = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
/** What in a comment would run as code if it were put straight into a page. */
export function xssRisks(s) {
  const t = String(s);
  const out = [];
  if (/<script\b/i.test(t)) out.push('a <script> tag, which runs JavaScript');
  for (const m of t.matchAll(/<[a-z][^>]*\s(on[a-z]+)\s*=/gi)) out.push(`an ${m[1].toLowerCase()}= attribute, which runs JavaScript when that event happens`);
  if (/(?:href|src|action)\s*=\s*["']?\s*javascript:/i.test(t)) out.push('a javascript: link, which runs code when it is clicked');
  if (/<(iframe|object|embed)\b/i.test(t)) out.push('an <iframe> or <object>, which can load another site inside this one');
  if (/<(form|input)\b/i.test(t)) out.push('a form, which could ask visitors for their password');
  if (/<style\b|\sstyle\s*=/i.test(t) && /position\s*:\s*(fixed|absolute)/i.test(t)) out.push('CSS that can cover the whole page with something fake');
  return [...new Set(out)];
}

// ---- cookies and sessions ----
export const SITE_USERS = { ploy: 'cat123', sam: 'dog456', admin: 'Sup3r!' };
export const newSite = () => ({ sessions: {}, next: 4096 });
const cookieHeader = (jar) => Object.entries(jar).map(([k, c]) => `${k}=${c.value}`).join('; ');
/** Close the browser: cookies without Max-Age are forgotten. */
export const closeBrowser = (jar) => Object.fromEntries(Object.entries(jar).filter(([, c]) => c.keep));
/**
 * One visit to the pretend site. mode 'name' keeps the user's name in the cookie (unsafe);
 * mode 'session' keeps a session id that the server looks up. Returns the new site and jar,
 * the request lines, the response status, Set-Cookie lines and the page.
 */
export function visit(site0, jar0, { path = '/', form = null, mode = 'session' } = {}) {
  const site = JSON.parse(JSON.stringify(site0));
  let jar = { ...jar0 };
  const req = [`${form ? 'POST' : 'GET'} ${path} HTTP/1.1`, 'Host: school.example'];
  if (Object.keys(jar).length) req.push(`Cookie: ${cookieHeader(jar)}`);
  if (form) req.push('', new URLSearchParams(form).toString());
  const who = mode === 'name' ? jar.user?.value || null : site.sessions[jar.sid?.value] || null;
  const set = [];
  const setCookie = (name, value, { keep = false, clear = false } = {}) => {
    set.push(`${name}=${value}; HttpOnly${clear ? '; Max-Age=0' : keep ? '; Max-Age=604800' : ''}`);
    if (clear) delete jar[name];
    else jar[name] = { value, keep };
  };
  let status = 200;
  let page;
  if (path === '/login' && form) {
    const u = String(form.user || '').toLowerCase();
    if (SITE_USERS[u] && SITE_USERS[u] === form.pass) {
      if (mode === 'name') setCookie('user', u, { keep: !!form.remember });
      else {
        const sid = (site.next++ * 2654435761 % 4294967296).toString(16);
        site.sessions[sid] = u;
        setCookie('sid', sid, { keep: !!form.remember });
      }
      status = 302;
      page = { title: 'Logged in', text: `Hello ${u}! The server sent a cookie, and your browser will send it back on every page.` };
    } else {
      status = 401;
      page = { title: 'Wrong name or password', text: 'Try ploy / cat123.' };
    }
  } else if (path === '/logout') {
    if (mode === 'session' && jar.sid) delete site.sessions[jar.sid.value];
    for (const k of Object.keys(jar)) setCookie(k, '', { clear: true });
    page = { title: 'Logged out', text: 'The server told your browser to forget the cookie.' };
  } else if (path === '/secret') {
    if (who === 'admin') page = { title: '🔒 Admin page', text: 'Secret: the exam is on Friday. Only admin should see this.' };
    else {
      status = who ? 403 : 401;
      page = { title: who ? 'Not allowed' : 'Please log in', text: who ? `${who}, this page is for admin only.` : 'You are not logged in.' };
    }
  } else if (path === '/') page = { title: 'Home', text: who ? `Welcome back, ${who}!` : 'Hello, guest. You are not logged in.' };
  else {
    status = 404;
    page = { title: 'Not found', text: `Nothing at ${path}.` };
  }
  return { site, jar, req, status, set, page, who };
}

// ---- responsive CSS ----
/** Every @media rule's query, and whether it applies at this page width. */
export function activeMedia(css, width) {
  return [...String(css).matchAll(/@media([^{]*)\{/g)].map((m) => {
    const q = m[1].trim();
    const mins = [...q.matchAll(/min-width\s*:\s*(\d+)px/g)].map((x) => Number(x[1]));
    const maxs = [...q.matchAll(/max-width\s*:\s*(\d+)px/g)].map((x) => Number(x[1]));
    return { query: q, active: mins.every((v) => width >= v) && maxs.every((v) => width <= v) };
  });
}

// ---- forms ----
/** What a form sends: GET puts the fields in the address, POST puts them in the body. */
export function formRequest({ method = 'GET', action = '/submit', pairs = [] }) {
  const m = String(method).toUpperCase() === 'POST' ? 'POST' : 'GET';
  const data = new URLSearchParams(pairs).toString();
  const path = action || '/submit';
  if (m === 'GET') return { method: m, url: data ? `${path}${path.includes('?') ? '&' : '?'}${data}` : path, body: '', lines: [`GET ${data ? `${path}?${data}` : path} HTTP/1.1`, 'Host: school.example'] };
  return { method: m, url: path, body: data, lines: [`POST ${path} HTTP/1.1`, 'Host: school.example', 'Content-Type: application/x-www-form-urlencoded', `Content-Length: ${new TextEncoder().encode(data).length}`, '', data] };
}

// ---- Python slicing, worked out the way Python does it ----
/** The positions s[start:stop:step] picks from a sequence of length len (null means left out). */
export function sliceIndexes(len, start = null, stop = null, step = null) {
  const st = step ?? 1;
  if (st === 0) throw new Error('slice step cannot be zero');
  const fix = (v, dflt, lo, hi) => {
    if (v == null) return dflt;
    if (v < 0) v += len;
    return Math.min(Math.max(v, lo), hi);
  };
  const a = st > 0 ? fix(start, 0, 0, len) : fix(start, len - 1, -1, len - 1);
  const b = st > 0 ? fix(stop, len, 0, len) : fix(stop, -1, -1, len - 1);
  const out = [];
  for (let i = a; st > 0 ? i < b : i > b; i += st) out.push(i);
  return out;
}

// ---- file paths ----
/** Where `ref` (like ../images/cat.png) points from the file `from`; null if it climbs above the top. */
export function resolvePath(from, ref) {
  if (ref.startsWith('/')) return ref.slice(1).split('/').filter(Boolean).join('/');
  const parts = from.split('/').slice(0, -1);
  for (const p of ref.split('/')) {
    if (p === '..') {
      if (!parts.length) return null;
      parts.pop();
    } else if (p && p !== '.') parts.push(p);
  }
  return parts.join('/');
}
/** The shortest relative path from the file `from` to the file `to`. */
export function relativePath(from, to) {
  const a = from.split('/').slice(0, -1);
  const b = to.split('/');
  let i = 0;
  while (i < a.length && i < b.length - 1 && a[i] === b[i]) i++;
  return [...Array(a.length - i).fill('..'), ...b.slice(i)].join('/');
}

// ---- guessing Big-O from step counts ----
/** Best guess at the order of growth from step counts at doubling sizes of n. */
export function bigOGuess(ns, counts) {
  const fits = {
    'O(1)': () => 1,
    'O(log n)': (n) => Math.log2(n) + 1,
    'O(n)': (n) => n,
    'O(n log n)': (n) => n * (Math.log2(n) + 1),
    'O(n²)': (n) => n * n,
    'O(n³)': (n) => n ** 3,
    'O(2ⁿ)': (n) => 2 ** n,
  };
  let bestName = null;
  let bestErr = Infinity;
  for (const [name, f] of Object.entries(fits)) {
    // Fit counts ≈ a·f(n) + b on the bigger half of the sizes, then score by the log of the error.
    const pts = ns.map((n, i) => [f(n), counts[i]]).slice(Math.floor(ns.length / 3));
    const mx = pts.reduce((s, p) => s + p[0], 0) / pts.length;
    const my = pts.reduce((s, p) => s + p[1], 0) / pts.length;
    const vx = pts.reduce((s, p) => s + (p[0] - mx) ** 2, 0);
    const a = vx ? pts.reduce((s, p) => s + (p[0] - mx) * (p[1] - my), 0) / vx : 0;
    if (name !== 'O(1)' && a <= 0) continue;
    const b = my - a * mx;
    const err = pts.reduce((s, [x, y]) => s + Math.log((Math.abs(a * x + b) + 1) / (y + 1)) ** 2, 0);
    if (err < bestErr - 1e-9) (bestErr = err), (bestName = name);
  }
  return bestName;
}

// ---- JSON as a table ----
/** A list of objects (or one object) as { cols, rows }, with nested keys joined by dots. */
export function jsonTable(value) {
  const list = Array.isArray(value) ? value : value && typeof value === 'object' ? [value] : null;
  if (!list) return null;
  const flat = (o, pre = '', out = {}) => {
    if (o && typeof o === 'object' && !Array.isArray(o)) for (const [k, v] of Object.entries(o)) flat(v, pre ? `${pre}.${k}` : k, out);
    else out[pre || 'value'] = Array.isArray(o) ? o.map((x) => (x && typeof x === 'object' ? JSON.stringify(x) : String(x))).join(', ') : o;
    return out;
  };
  const rows = list.map((x) => flat(x));
  const cols = [...new Set(rows.flatMap((r) => Object.keys(r)))];
  return { cols, rows: rows.map((r) => cols.map((c) => r[c])) };
}

// ---- the CSS box model ----
/** Content width, width on the page and space taken (with margin) of a box, in px. */
export function boxSizes({ width, padding, border, margin, borderBox }) {
  const outer = borderBox ? width : width + 2 * padding + 2 * border;
  return { content: Math.max(0, borderBox ? width - 2 * padding - 2 * border : width), outer, space: outer + 2 * margin };
}

// ---- HTML opening tags with their attributes (for the semantic and tab-order checks) ----
/** Every opening tag in order: [{ tag, attrs, line, text }], text being the words right after it. */
export function htmlTags(html) {
  const src = String(html).replace(/<!--[\s\S]*?-->/g, (m) => m.replace(/[^\n]/g, ' '));
  const out = [];
  const re = /<([a-zA-Z][a-zA-Z0-9-]*)\b([^>]*)>([^<]*)/g;
  let m;
  while ((m = re.exec(src))) {
    const attrs = {};
    for (const a of m[2].matchAll(/([a-zA-Z_:][-a-zA-Z0-9_:.]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>/]+)))?/g)) attrs[a[1].toLowerCase()] = a[2] ?? a[3] ?? a[4] ?? '';
    out.push({ tag: m[1].toLowerCase(), attrs, line: src.slice(0, m.index).split('\n').length, text: m[3].trim().replace(/\s+/g, ' ').slice(0, 40) });
  }
  return out;
}
const SEMANTIC_HINTS = [
  [/^(header|top|masthead|banner)$/, 'header'],
  [/^(nav|navbar|menu|navigation)$/, 'nav'],
  [/^(main|content|main-content)$/, 'main'],
  [/^(footer|bottom)$/, 'footer'],
  [/^(article|post|story)$/, 'article'],
  [/^(sidebar|aside)$/, 'aside'],
];
/** Plain-English notes on how semantic a page's HTML is: [{ ok, text }]. */
export function semanticChecks(html) {
  const tags = htmlTags(html);
  const has = (t) => tags.some((x) => x.tag === t);
  const out = [];
  for (const t of ['header', 'nav', 'main', 'footer']) out.push({ ok: has(t), text: has(t) ? `Has a <${t}>.` : `No <${t}>. ${{ header: 'Put the top of the page (logo, title) in <header>.', nav: 'Put the menu links in <nav>.', main: 'Put the main content in <main>, once per page.', footer: 'Put the bottom of the page in <footer>.' }[t]}` });
  for (const x of tags) {
    if (x.tag !== 'div' && x.tag !== 'span') continue;
    const names = `${x.attrs.class || ''} ${x.attrs.id || ''}`.toLowerCase().split(/\s+/).filter(Boolean);
    for (const n of names) {
      const hit = SEMANTIC_HINTS.find(([re]) => re.test(n));
      if (hit) out.push({ ok: false, text: `Line ${x.line}: <${x.tag} ${x.attrs.id === n ? 'id' : 'class'}="${n}"> could be a <${hit[1]}>.` });
    }
  }
  const heads = tags.filter((x) => /^h[1-6]$/.test(x.tag)).map((x) => [Number(x.tag[1]), x.line]);
  const ones = heads.filter(([n]) => n === 1).length;
  if (heads.length && !ones) out.push({ ok: false, text: 'No <h1>. Each page should have one main heading.' });
  if (ones > 1) out.push({ ok: false, text: `${ones} <h1> headings. Usually a page has just one.` });
  for (let i = 1; i < heads.length; i++) if (heads[i][0] > heads[i - 1][0] + 1) out.push({ ok: false, text: `Line ${heads[i][1]}: <h${heads[i][0]}> comes after <h${heads[i - 1][0]}>, skipping a level.` });
  const divs = tags.filter((x) => x.tag === 'div').length;
  const sem = tags.filter((x) => ['header', 'nav', 'main', 'footer', 'article', 'section', 'aside'].includes(x.tag)).length;
  if (divs >= 6 && sem === 0) out.push({ ok: false, text: `${divs} <div>s and no semantic tags: screen readers and search engines can’t tell the parts apart.` });
  return out;
}

/** The order the Tab key visits a page's controls: [{ tag, line, label, tabindex }]. */
export function focusOrder(html) {
  const focusable = (x) => {
    if ('disabled' in x.attrs) return false;
    if (x.attrs.tabindex !== undefined) return Number(x.attrs.tabindex) >= 0;
    if (x.tag === 'a') return 'href' in x.attrs;
    if (x.tag === 'input') return (x.attrs.type || '').toLowerCase() !== 'hidden';
    return ['button', 'select', 'textarea', 'summary'].includes(x.tag);
  };
  const list = htmlTags(html).map((x, i) => ({ ...x, i })).filter(focusable);
  const pos = list.filter((x) => Number(x.attrs.tabindex) > 0).sort((a, b) => Number(a.attrs.tabindex) - Number(b.attrs.tabindex) || a.i - b.i);
  const rest = list.filter((x) => !(Number(x.attrs.tabindex) > 0));
  return [...pos, ...rest].map((x) => ({ tag: x.tag, line: x.line, tabindex: x.attrs.tabindex ?? null, label: x.text || x.attrs['aria-label'] || x.attrs.placeholder || x.attrs.value || x.attrs.name || x.attrs.href || '' }));
}

// ---- CSS specificity ----
/** [ids, classes/attributes/pseudo-classes, tags/pseudo-elements] for one selector. */
export function specificity(selector) {
  let s = String(selector).trim();
  let extra = [0, 0, 0];
  // :not(), :is() and :has() count their most specific argument; :where() counts nothing.
  s = s.replace(/:where\((?:[^()]|\([^()]*\))*\)/g, '');
  s = s.replace(/:(not|is|has)\(((?:[^()]|\([^()]*\))*)\)/g, (_, __, inner) => {
    const best = inner.split(',').map((x) => specificity(x)).sort((a, b) => b[0] - a[0] || b[1] - a[1] || b[2] - a[2])[0];
    extra = extra.map((v, i) => v + best[i]);
    return '';
  });
  s = s.replace(/"[^"]*"|'[^']*'/g, '""');
  const a = (s.match(/#[\w-]+/g) || []).length;
  const pseudoEl = (s.match(/::[\w-]+|:(before|after|first-line|first-letter)\b/g) || []).length;
  const b = (s.match(/\.[\w-]+/g) || []).length + (s.match(/\[[^\]]*\]/g) || []).length + (s.replace(/::[\w-]+|:(before|after|first-line|first-letter)\b/g, '').match(/:[\w-]+(\([^)]*\))?/g) || []).length;
  const c = (s.replace(/\[[^\]]*\]|"[^"]*"|:[\w-]+(\([^)]*\))?|[#.][\w-]+/g, ' ').match(/(^|[\s>+~(])[a-zA-Z][\w-]*/g) || []).length + pseudoEl;
  return [a + extra[0], b + extra[1], c + extra[2]];
}
/** Which of two selectors wins: 1 for the first, 2 for the second, 0 for a tie (then the later rule wins). */
export function specificityWinner(x, y) {
  const [p, q] = [specificity(x), specificity(y)];
  for (let i = 0; i < 3; i++) if (p[i] !== q[i]) return p[i] > q[i] ? 1 : 2;
  return 0;
}

// ---- Python range() and sets ----
/** The numbers range(start, stop, step) gives, up to `max` of them. */
export function rangeValues(start, stop, step = 1, max = 200) {
  if (!step) throw new Error('range() arg 3 must not be zero');
  const out = [];
  for (let i = start; step > 0 ? i < stop : i > stop; i += step) {
    out.push(i);
    if (out.length >= max) break;
  }
  return out;
}
/** Python set operations on two arrays: | & - ^. */
export function setOp(a, b, op) {
  const A = [...new Set(a)];
  const B = new Set(b);
  if (op === '|') return [...A, ...[...B].filter((x) => !A.includes(x))];
  if (op === '&') return A.filter((x) => B.has(x));
  if (op === '-') return A.filter((x) => !B.has(x));
  if (op === '^') return [...A.filter((x) => !B.has(x)), ...[...B].filter((x) => !A.includes(x))];
  throw new Error(`Unknown set operation ${op}`);
}

// ---- Input validation, page speed and sitemaps ----
/**
 * Checks one input against exam-style validation rules and returns [{ check, ok, why }].
 * rules: { presence, type: 'integer'|'number'|'text', min, max, minLen, maxLen, format: 'email'|'postcode'|'date' }
 */
export function validateValue(value, rules = {}) {
  const v = String(value ?? '');
  const out = [];
  const add = (check, ok, why) => out.push({ check, ok, why });
  if (rules.presence) add('Presence', v.trim() !== '', 'Something must be typed.');
  if (v.trim() === '') return out;
  if (rules.type === 'integer') add('Type', /^-?\d+$/.test(v.trim()), 'Must be a whole number.');
  if (rules.type === 'number') add('Type', v.trim() !== '' && !Number.isNaN(Number(v)), 'Must be a number.');
  const n = Number(v);
  const isNum = rules.type === 'integer' || rules.type === 'number';
  if (isNum && rules.min != null) add('Range', !Number.isNaN(n) && n >= rules.min, `Must be at least ${rules.min}.`);
  if (isNum && rules.max != null) add('Range', !Number.isNaN(n) && n <= rules.max, `Must be at most ${rules.max}.`);
  if (rules.minLen != null) add('Length', v.length >= rules.minLen, `Must be at least ${rules.minLen} characters.`);
  if (rules.maxLen != null) add('Length', v.length <= rules.maxLen, `Must be at most ${rules.maxLen} characters.`);
  const FORMATS = {
    email: [/^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'Must look like name@place.com.'],
    postcode: [/^\d{5}$/, 'Must be exactly 5 digits, like 10110.'],
    date: [/^\d{2}\/\d{2}\/\d{4}$/, 'Must look like DD/MM/YYYY.'],
  };
  if (rules.format && FORMATS[rules.format]) add('Format', FORMATS[rules.format][0].test(v.trim()), FORMATS[rules.format][1]);
  return out;
}

/**
 * Roughly how long a page takes to load: each file costs one round trip plus its size over the line,
 * and the browser fetches `parallel` files at a time. files: [{ name, kb }]. Returns { totalKb, seconds, rounds }.
 */
export function pageLoad(files, mbps, pingMs, parallel = 6) {
  const totalKb = files.reduce((s, f) => s + (Number(f.kb) || 0), 0);
  const rounds = Math.ceil(files.length / Math.max(1, parallel));
  const transfer = (totalKb * 8) / 1000 / Math.max(0.01, mbps);
  const seconds = Math.round((rounds * pingMs / 1000 + transfer + pingMs / 1000) * 100) / 100;
  return { totalKb, seconds, rounds };
}

/**
 * Checks a site map: pages is { 'index.html': ['about.html', …] }. Returns the pages you can reach from
 * home, the ones nothing reaches (orphans) and links to pages that don't exist (broken).
 */
export function sitemapCheck(pages, home = 'index.html') {
  const seen = new Set();
  const broken = [];
  const queue = pages[home] ? [home] : [];
  while (queue.length) {
    const p = queue.shift();
    if (seen.has(p)) continue;
    seen.add(p);
    for (const to of pages[p] || []) {
      if (!(to in pages)) broken.push([p, to]);
      else if (!seen.has(to)) queue.push(to);
    }
  }
  for (const [p, links] of Object.entries(pages)) if (!seen.has(p)) for (const to of links) if (!(to in pages)) broken.push([p, to]);
  return { reached: [...seen], orphans: Object.keys(pages).filter((p) => !seen.has(p)), broken };
}

/** Joins two tables (arrays of rows) on a column each: kind INNER, LEFT or RIGHT. Missing sides are null. */
export function sqlJoin(left, right, li, ri, kind = 'INNER') {
  const out = [];
  const nl = left[0]?.length ?? 0;
  const nr = right[0]?.length ?? 0;
  const usedR = new Set();
  for (const l of left) {
    const ms = right.filter((r) => r[ri] === l[li]);
    ms.forEach((r) => usedR.add(r));
    if (ms.length) for (const r of ms) out.push([...l, ...r]);
    else if (kind === 'LEFT') out.push([...l, ...Array(nr).fill(null)]);
  }
  if (kind === 'RIGHT') return [...out, ...right.filter((r) => !usedR.has(r)).map((r) => [...Array(nl).fill(null), ...r])];
  return out;
}

/**
 * SQL GROUP BY for the joins lab: rows grouped on column `by`, each group's COUNT, SUM and AVG of
 * column `num`, and whether it passes HAVING (a test on the group, or none). Groups come A to Z.
 */
export function sqlGroup(rows, by, num, having = null) {
  const groups = new Map();
  for (const r of rows) {
    if (!groups.has(r[by])) groups.set(r[by], []);
    groups.get(r[by]).push(r);
  }
  return [...groups.keys()].sort((a, b) => String(a).localeCompare(String(b))).map((key) => {
    const members = groups.get(key);
    const sum = members.reduce((t, r) => t + r[num], 0);
    const g = { key, rows: members, count: members.length, sum, avg: Math.round((sum / members.length) * 10) / 10 };
    g.kept = having ? having(g) : true;
    return g;
  });
}
