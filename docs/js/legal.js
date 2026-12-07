// The Privacy Policy and Terms of Service pages: logo, name and contact address from config.js.
import * as config from '../config.js';
import { applyBrand } from './brand.js';

// read loosely, so an older config.js without CONTACT_EMAIL still works
const { CONTACT_EMAIL = '', APP_NAME = 'ClassCode', SCHOOL_NAME = '', OPEN_SOURCE_PUBLIC = false } = config;
for (const el of document.querySelectorAll('[data-oss]')) el.hidden = OPEN_SOURCE_PUBLIC !== true;

for (const el of document.querySelectorAll('[data-contact]')) {
  if (CONTACT_EMAIL) {
    const a = document.createElement('a');
    a.href = 'mailto:' + CONTACT_EMAIL;
    a.textContent = CONTACT_EMAIL;
    el.replaceChildren(a);
  } else el.textContent = "your school's ClassCode administrator";
}
for (const el of document.querySelectorAll('[data-app]')) el.textContent = APP_NAME || 'ClassCode';
for (const el of document.querySelectorAll('[data-school]')) el.textContent = SCHOOL_NAME || 'your school';
applyBrand();
