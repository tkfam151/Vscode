// 🍪 Cookies and sessions lab: log in to a pretend site and watch the cookie the server sets,
// the Cookie header the browser sends back on every page, and the server's list of sessions.
// Edit a cookie to see why keeping the user's name in it is unsafe, and why a session id is safer.
import { h } from './assignments.js';
import { panel, best } from './labs.js';
import { newSite, visit, closeBrowser, SITE_USERS } from './lab-kit.js';

export function lab() {
  let site = newSite();
  let jar = {};
  let mode = 'session';
  let last = null;
  const found = new Set();
  const pageBox = h('div', { class: 'ck-page' });
  const jarBox = h('div', {});
  const sessBox = h('div', {});
  const wire = h('pre', { class: 'mono small ck-wire' });
  const tip = h('p', { class: 'small', role: 'status' });
  const user = h('input', { value: 'ploy', 'aria-label': 'Username', autocapitalize: 'off', class: 'mono' });
  const pass = h('input', { value: 'cat123', 'aria-label': 'Password', autocapitalize: 'off', class: 'mono' });
  const remember = h('input', { type: 'checkbox', 'aria-label': 'Remember me' });
  const go = (path, form) => {
    last = visit(site, jar, { path, form, mode });
    site = last.site;
    jar = last.jar;
    if (path === '/secret' && last.status === 200 && mode === 'name') found.add('tamper');
    if (last.set.length && path === '/login') found.add('login');
    best('cookies', found.size);
    draw();
  };
  const draw = () => {
    pageBox.replaceChildren(
      h('div', { class: 'ck-bar mono small' }, `🔒 school.example${last ? last.req[0].split(' ')[1] : '/'}`),
      h('h4', {}, last ? last.page.title : 'Home'),
      h('p', {}, last ? last.page.text : 'Hello, guest. You are not logged in.'),
    );
    const names = Object.keys(jar);
    jarBox.replaceChildren(
      names.length
        ? h('table', { class: 'grid-table small' }, h('tr', {}, h('th', {}, 'Name'), h('th', {}, 'Value (you can change it)'), h('th', {}, 'Kept after closing?')),
          names.map((k) => h('tr', {}, h('td', { class: 'mono' }, k), h('td', {}, h('input', { class: 'mono ck-val', value: jar[k].value, 'aria-label': `Value of ${k}`, onchange: (e) => ((jar = { ...jar, [k]: { ...jar[k], value: e.target.value.trim() } }), (tip.textContent = `You changed the ${k} cookie. Now open a page and see what the server thinks.`)) })), h('td', {}, jar[k].keep ? 'Yes, for 7 days' : 'No'))))
        : h('p', { class: 'muted small' }, 'No cookies yet.'),
    );
    const s = Object.entries(site.sessions);
    sessBox.replaceChildren(mode === 'name' ? h('p', { class: 'muted small' }, 'In this mode the server keeps no list: it believes whatever name the cookie says.') : s.length ? h('table', { class: 'grid-table small' }, h('tr', {}, h('th', {}, 'Session id'), h('th', {}, 'Who')), s.map(([id, who]) => h('tr', {}, h('td', { class: 'mono' }, id), h('td', {}, who)))) : h('p', { class: 'muted small' }, 'No one is logged in.'));
    wire.textContent = last ? `${last.req.join('\n')}\n\n← HTTP/1.1 ${last.status} ${{ 200: 'OK', 302: 'Found', 401: 'Unauthorized', 403: 'Forbidden', 404: 'Not Found' }[last.status]}${last.set.map((c) => `\nSet-Cookie: ${c}`).join('')}` : 'Open a page to see what the browser sends and what comes back.';
  };
  const modeSel = h('select', { 'aria-label': 'How the site remembers you', onchange: () => ((mode = modeSel.value), (site = newSite()), (jar = {}), (last = null), (tip.textContent = mode === 'name' ? 'Log in as ploy, then change the user cookie to admin and open the admin page.' : 'Log in, then try changing the sid cookie to anything else.'), draw()) },
    h('option', { value: 'session' }, '🎫 Session id in the cookie (the usual way)'),
    h('option', { value: 'name' }, '⚠️ User name in the cookie (unsafe)'));
  draw();
  const nav = (label, path) => h('button', { type: 'button', class: 'btn small', onclick: () => go(path) }, label);
  return h('div', {},
    panel('🍪 How a site remembers you',
      h('p', { class: 'small muted' }, `HTTP forgets you between pages. A cookie is a small note the server asks your browser to keep and send back on every page. Logins to try: ${Object.entries(SITE_USERS).map(([u, p]) => `${u} / ${p}`).join(', ')}.`),
      modeSel,
      h('div', { class: 'ck-two' },
        h('div', {},
          h('h4', {}, '🖥 The browser'),
          h('div', { class: 'row' }, nav('🏠 Home', '/'), nav('🔒 Admin page', '/secret'), nav('🚪 Log out', '/logout'), h('button', { type: 'button', class: 'btn small', onclick: () => ((jar = closeBrowser(jar)), (last = null), (tip.textContent = 'You closed the browser. Cookies without a time limit are gone.'), draw()) }, '✕ Close the browser')),
          h('div', { class: 'row' }, user, pass, h('label', { class: 'small' }, remember, ' Remember me'), h('button', { class: 'btn primary small', type: 'button', onclick: () => go('/login', { user: user.value, pass: pass.value, ...(remember.checked ? { remember: 'on' } : {}) }) }, 'Log in')),
          pageBox),
        h('div', {}, h('h4', {}, '🍪 Cookies in the browser'), jarBox, h('h4', {}, '🗄 Sessions on the server'), sessBox)),
      tip,
      h('h4', {}, '📨 The last request and reply'),
      wire),
    h('details', { class: 'card' }, h('summary', {}, '📖 What to notice'), h('ul', { class: 'small' },
      h('li', {}, 'After you log in, every request carries a Cookie: line. That is how the next page knows it is you.'),
      h('li', {}, 'With the name in the cookie, anyone can edit it and become admin. With a session id, a made-up id matches no one on the server.'),
      h('li', {}, 'HttpOnly stops JavaScript on the page reading the cookie. Max-Age keeps it after the browser closes ("Remember me").'),
      h('li', {}, 'Logging out deletes the session on the server and tells the browser to forget the cookie (Max-Age=0).'))),
  );
}
