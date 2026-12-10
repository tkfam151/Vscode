// 🎨 Themes for the main events of each month. Light colours only: a theme
// tints the page, colours the buttons and hangs a thin strip of decorations
// under the top bar. The owner picks one for everyone (and the schools they
// tick); a school's admins can pick their own. 'off' is the classic look.

// g: the banner's three colours, left to right; tag: a short line under the name.
export const THEMES = [
  { id: 'jan', month: 1, name: 'New Year', emoji: '🎆', deco: '🎆 ✨ 🎉 🥳 🎇', tag: 'New year, new code', primary: '#b45309', bg: '#fffbeb', strip: '#fef3c7', g: ['#f59e0b', '#ec4899', '#8b5cf6'] },
  { id: 'feb', month: 2, name: 'Lunar New Year', emoji: '🧧', deco: '🧧 🏮 🐉 🍊 🏮', tag: 'Good luck and good code', primary: '#b91c1c', bg: '#fff5f5', strip: '#fee2e2', g: ['#991b1b', '#dc2626', '#f59e0b'] },
  { id: 'mar', month: 3, name: 'Spring', emoji: '🌸', deco: '🌸 🌱 🌼 🦋 🌷', tag: 'Ideas in full bloom', primary: '#be185d', bg: '#fdf4f8', strip: '#fce7f3', g: ['#db2777', '#f472b6', '#4ade80'] },
  { id: 'apr', month: 4, name: 'Songkran', emoji: '💦', deco: '💦 🌊 🐘 💧 🔫', tag: 'Happy Thai New Year', primary: '#0369a1', bg: '#f0f9ff', strip: '#e0f2fe', g: ['#0369a1', '#0ea5e9', '#22d3ee'] },
  { id: 'may', month: 5, name: 'Nature', emoji: '🌿', deco: '🌿 🐝 🌻 🍃 🐞', tag: 'Grow something great', primary: '#15803d', bg: '#f3fbf5', strip: '#dcfce7', g: ['#15803d', '#22c55e', '#facc15'] },
  { id: 'jun', month: 6, name: 'Ocean', emoji: '🐠', deco: '🐠 🐚 🐙 🌊 🐳', tag: 'Dive deep', primary: '#0e7490', bg: '#f0fbfc', strip: '#cffafe', g: ['#1e3a8a', '#0e7490', '#2dd4bf'] },
  { id: 'jul', month: 7, name: 'Space', emoji: '🚀', deco: '🚀 🌙 ⭐ 🪐 🛸', tag: 'To infinity and beyond', primary: '#4338ca', bg: '#f5f5ff', strip: '#e0e7ff', g: ['#1e1b4b', '#5b21b6', '#db2777'] },
  { id: 'aug', month: 8, name: 'Science', emoji: '🔬', deco: '🔬 🧪 🧲 💡 ⚗️', tag: 'Test, try, discover', primary: '#7c3aed', bg: '#f8f5ff', strip: '#ede9fe', g: ['#7c3aed', '#2563eb', '#10b981'] },
  { id: 'sep', month: 9, name: "Programmers' Day", emoji: '💻', deco: '💻 ⌨️ 🐍 🧩 🤖', tag: 'print("Hello, world!")', primary: '#0f766e', bg: '#f2fbf9', strip: '#ccfbf1', g: ['#0f172a', '#0f766e', '#22c55e'] },
  { id: 'oct', month: 10, name: 'Halloween', emoji: '🎃', deco: '🎃 🦇 👻 🍬 🕸️', tag: 'Spooky bugs beware', primary: '#c2410c', bg: '#fff8f1', strip: '#ffedd5', g: ['#3b0764', '#7c2d12', '#f97316'] },
  { id: 'nov', month: 11, name: 'Loy Krathong', emoji: '🪷', deco: '🪷 🕯️ 🌕 ✨ 🏮', tag: 'Float your wishes', primary: '#a16207', bg: '#fefcf0', strip: '#fef9c3', g: ['#1e3a8a', '#6d28d9', '#f59e0b'] },
  { id: 'dec', month: 12, name: 'Christmas', emoji: '🎄', deco: '🎄 ⭐ 🎁 ❄️ ⛄', tag: 'Merry coding', primary: '#b91c1c', bg: '#f7fbf7', strip: '#dcfce7', g: ['#14532d', '#b91c1c', '#ef4444'] },
];

/** The theme to show for a setting ('off', 'monthly' or a month's id) on a date. */
export function resolveTheme(id, date = new Date()) {
  if (!id || id === 'off' || id === 'site') return null;
  // 🎉 an event theme from the school or the owner: 'ev:{"name","deco","colour"}'
  if (typeof id === 'string' && id.startsWith('ev:')) {
    let ev;
    try {
      ev = JSON.parse(id.slice(3));
    } catch {
      return null;
    }
    const base = THEMES.find((t) => t.id === ev?.colour) || THEMES[0];
    const deco = String(ev.deco || '').slice(0, 40).trim() || base.deco;
    return { ...base, tag: 'Today’s event', id: 'event', name: String(ev.name || '').slice(0, 40), emoji: [...deco][0] || base.emoji, deco };
  }
  if (id === 'monthly') return THEMES[date.getMonth()];
  return THEMES.find((t) => t.id === id) || null;
}

/** Puts a theme on the page (or takes it off). strip: false for pages with no room (the workspace). */
export function applyTheme(id, { strip = true } = {}) {
  const t = resolveTheme(id);
  document.getElementById('cc-theme')?.remove();
  document.querySelector('.theme-strip')?.remove();
  document.documentElement.toggleAttribute('data-theme', !!t);
  delete document.documentElement.dataset.event;
  if (!t) return null;
  document.documentElement.dataset.theme = t.id;
  if (t.id === 'event' && strip) document.documentElement.dataset.event = t.name;
  // in a <style>, so a school's own colour (set on the page itself) still wins
  const css = document.createElement('style');
  css.id = 'cc-theme';
  css.textContent = `:root{--primary:${t.primary};--bg:${t.bg};--theme-strip:${t.strip};--t1:${t.g[0]};--t2:${t.g[1]};--t3:${t.g[2]}}`;
  document.head.append(css);
  if (strip) {
    // a bold banner: the theme's colours, decorations floating across it and the name in the middle
    const s = document.createElement('div');
    s.className = 'theme-strip';
    s.setAttribute('aria-hidden', 'true');
    const icons = t.deco.split(/\s+/).filter(Boolean);
    const float = document.createElement('div');
    float.className = 'theme-float';
    for (let i = 0; i < 14; i++) {
      const e = document.createElement('span');
      e.textContent = icons[i % icons.length];
      // spread out, skipping the middle where the name sits
      const x = i < 7 ? 2 + i * 5.2 : 62 + (i - 7) * 5.4;
      e.style.cssText = `left:${x}%;--s:${[1, 0.75, 1.15, 0.85, 1.3, 0.7, 1][i % 7]};--d:${(i * 0.37) % 2.6}s;--r:${i % 2 ? 12 : -12}deg;--y:${[30, 62, 40, 70, 25, 55, 45][i % 7]}%`;
      float.append(e);
    }
    const name = h('div', { class: 'theme-title' + (t.id === 'event' ? ' theme-event' : '') }, h('span', { class: 'theme-emoji' }, t.emoji), h('span', {}, h('b', {}, t.name), t.tag ? h('small', {}, t.tag) : null));
    s.append(float, name);
    const top = document.querySelector('.top');
    if (top) top.after(s);
    else document.body.prepend(s);
  }
  return t;
}

const LABEL = (t) => `${t.emoji} ${t.name} (${new Date(2000, t.month - 1, 1).toLocaleString('en', { month: 'long' })})`;

function h(tag, attrs = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'class') e.className = v;
    else if (k === 'value') e.value = v;
    else e.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat()) if (c != null && c !== false) e.append(c);
  return e;
}

const picker = (value, extra = []) => {
  const sel = h('select', { 'aria-label': 'Theme' }, extra.map(([v, t]) => h('option', { value: v }, t)), h('option', { value: 'off' }, 'Classic (no theme)'), h('option', { value: 'monthly' }, '📅 Every month: the theme changes by itself'), THEMES.map((t) => h('option', { value: t.id }, LABEL(t))));
  sel.value = value;
  return sel;
};

/** The owner's card: the theme for everyone without a school, and the schools that also get it. */
export function ownerThemeCard({ backend, onApplied }) {
  const box = h('div', { class: 'card theme-card' }, h('h3', {}, '🎨 Site theme'), h('p', { class: 'muted small' }, 'Loading…'));
  Promise.all([backend.siteTheme(), backend.listOrgs ? backend.listOrgs().catch(() => []) : []]).then(([cur, orgs]) => {
    const sel = picker(cur.theme || 'off');
    const ticked = new Set(cur.orgs || []);
    const msg = h('p', { class: 'small', role: 'status' });
    const schools = h(
      'div',
      { class: 'chip-row' },
      orgs.map((o) => h('label', { class: 'inline chip' }, h('input', { type: 'checkbox', checked: ticked.has(o.id) || null, onchange: (e) => (e.target.checked ? ticked.add(o.id) : ticked.delete(o.id)) }), ` ${o.name}`)),
    );
    box.replaceChildren(
      h('h3', {}, '🎨 Site theme'),
      h('p', { class: 'muted small' }, "For everyone who isn't in a school or CCA. Tick a school to give it this theme too. A school's admins can also choose their own, which wins."),
      h('label', {}, 'Theme ', sel),
      ...(orgs.length ? [h('p', { class: 'small' }, 'Also for these schools and CCAs:'), schools] : []),
      h(
        'button',
        {
          class: 'btn primary',
          type: 'button',
          onclick: async () => {
            try {
              await backend.setSiteTheme(sel.value, [...ticked]);
              msg.textContent = '✓ Saved';
              onApplied?.();
            } catch (e) {
              msg.textContent = '⚠ ' + e.message;
            }
          },
        },
        'Save theme',
      ),
      msg,
      eventsCard({ load: () => backend.siteEvents(), save: (ev) => backend.setSiteEvents(ev).then(() => onApplied?.()), who: 'everyone the site theme reaches' }),
    );
  });
  return box;
}

/** A school admin's card: this school's own theme, or the owner's. */
export function orgThemeCard({ backend, orgId, onApplied }) {
  const box = h('div', { class: 'card theme-card' }, h('h3', {}, '🎨 Theme'), h('p', { class: 'muted small' }, 'Loading…'));
  backend.orgTheme(orgId).then((cur) => {
    const sel = picker(cur || 'site', [['site', 'Use the site theme (if the owner turned it on for this school)']]);
    const msg = h('p', { class: 'small', role: 'status' });
    box.replaceChildren(
      h('h3', {}, '🎨 Theme'),
      h('p', { class: 'muted small' }, "Decorations and colours for everyone in this school: a theme for each month's main event, or Classic."),
      h('label', {}, 'Theme ', sel),
      h(
        'button',
        {
          class: 'btn primary',
          type: 'button',
          onclick: async () => {
            try {
              await backend.setOrgTheme(orgId, sel.value);
              msg.textContent = '✓ Saved';
              onApplied?.();
            } catch (e) {
              msg.textContent = '⚠ ' + e.message;
            }
          },
        },
        'Save theme',
      ),
      msg,
      eventsCard({ load: () => backend.orgEvents(orgId), save: (ev) => backend.setOrgEvents(orgId, ev).then(() => onApplied?.()), who: 'everyone in this school' }),
    );
  });
  return box;
}

// 🎉 Event themes: a theme on dates you choose (sports day, a school anniversary,
// exam week). They win over the usual theme while they're on.
const COLOURS = THEMES.map((t) => [t.id, `${t.emoji} ${t.name} colours`]);
export function eventsCard({ load, save, who }) {
  const box = h('div', { class: 'card theme-card events-card', 'data-feature': 'eventthemes' }, h('h3', {}, '🎉 Event themes'), h('p', { class: 'muted small' }, 'Loading…'));
  const list = h('div', { class: 'event-rows' });
  const msg = h('p', { class: 'small', role: 'status' });
  const today = new Date().toLocaleDateString('en-CA');
  const row = (e = {}) => {
    const name = h('input', { value: e.name || '', maxlength: 40, placeholder: 'Sports day', 'aria-label': 'Event name' });
    const deco = h('input', { value: e.deco || '', maxlength: 40, placeholder: '🏅 🏃 🥇', 'aria-label': 'Decorations (emoji)', class: 'event-deco' });
    const colour = h('select', { 'aria-label': 'Colours' }, COLOURS.map(([v, t]) => h('option', { value: v }, t)));
    colour.value = e.colour || 'may';
    const from = h('input', { type: 'date', value: e.from || today, 'aria-label': 'From' });
    const to = h('input', { type: 'date', value: e.to || e.from || today, 'aria-label': 'To' });
    const r = h('div', { class: 'event-row' }, name, deco, colour, from, h('span', { class: 'muted' }, 'to'), to, h('button', { class: 'icon', type: 'button', title: 'Remove', onclick: () => r.remove() }, '✕'));
    r.read = () => ({ id: e.id, name: name.value.trim(), deco: deco.value.trim(), colour: colour.value, from: from.value, to: to.value });
    list.append(r);
  };
  load()
    .then((events) => {
      for (const e of events || []) row(e);
      box.replaceChildren(
        h('h3', {}, '🎉 Event themes'),
        h('p', { class: 'muted small' }, `A theme with your own name and emoji decorations on the dates you choose, for ${who}. While an event is on, it is shown instead of the usual theme.`),
        list,
        h('div', { class: 'row' }, h('button', { class: 'btn small', type: 'button', onclick: () => row() }, '＋ Add an event')),
        h(
          'button',
          {
            class: 'btn primary',
            type: 'button',
            onclick: async () => {
              const events = [...list.children].map((r) => r.read()).filter((e) => e.name);
              try {
                await save(events);
                msg.textContent = `✓ Saved ${events.length} event${events.length === 1 ? '' : 's'}`;
              } catch (e) {
                msg.textContent = '⚠ ' + e.message;
              }
            },
          },
          'Save events',
        ),
        msg,
      );
    })
    .catch((e) => box.replaceChildren(h('h3', {}, '🎉 Event themes'), h('p', { class: 'error' }, e.message)));
  return box;
}
