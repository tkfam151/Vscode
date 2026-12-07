// A published student web page: classcode.net/show/<name> (GitHub Pages sends
// that to 404.html, which opens show.html?site=<name>). The page runs in a
// sealed frame with no access to ClassCode or anyone's account.

import { backend } from './backend.js';
import * as config from '../config.js';
import { applyBrand } from './brand.js';

const $ = (id) => document.getElementById(id);
const slug = (new URLSearchParams(location.search).get('site') || '').toLowerCase();

applyBrand();
const site = slug ? await backend.getSite(slug).catch(() => null) : null;
if (!site) {
  $('site').hidden = true;
  $('notFound').hidden = false;
} else {
  document.title = `${site.title} · made with ClassCode`;
  $('siteTitle').textContent = site.title;
  const show = (path) => {
    if (!(path in site.pages)) return;
    $('site').srcdoc = site.pages[path];
  };
  // links between the published pages
  window.addEventListener('message', (e) => {
    if (e.source === $('site').contentWindow && typeof e.data?.ccPage === 'string') show(e.data.ccPage);
  });
  show(site.entry);
  const contact = config.CONTACT_EMAIL;
  $('report').href = contact ? `mailto:${contact}?subject=${encodeURIComponent(`Report: classcode.net/show/${slug}`)}` : './';
  if (!contact) $('report').hidden = true;
}
