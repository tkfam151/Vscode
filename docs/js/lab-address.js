// 🔗 Web address lab: split a URL into its parts with what each one does, then follow a pretend
// DNS lookup from the browser to the server's IP address. Nothing is looked up for real.
import { h } from './assignments.js';
import { panel } from './labs.js';
import { addressParts, dnsSteps } from './lab-kit.js';

const EXAMPLES = ['https://www.classcode.net/labs/index.html?class=7A&tab=2#top', 'http://shop.example.com:8080/cart', 'https://en.wikipedia.org/wiki/Domain_Name_System'];

export function lab() {
  const url = h('input', { class: 'mono ht-url', value: EXAMPLES[0], 'aria-label': 'Web address', spellcheck: 'false', autocapitalize: 'off' });
  const parts = h('div', { 'aria-live': 'polite' });
  const dns = h('ol', { class: 'dns-steps small' });
  let shown = 0;
  let host = '';
  const draw = () => {
    const a = addressParts(url.value);
    shown = 0;
    dns.replaceChildren();
    if (!a) return parts.replaceChildren(h('p', { class: 'ht-status bad small' }, 'That doesn’t look like a web address. Try one like https://www.example.com/page'));
    host = a.host;
    parts.replaceChildren(
      h('div', { class: 'addr-bar mono' }, a.parts.map(([k, text]) => h('span', { class: `addr-${k}` }, text))),
      h('ul', { class: 'addr-list small' }, a.parts.map(([k, text, what]) => h('li', {}, h('span', { class: `addr-${k} mono` }, text), ' ', h('b', {}, k), ': ', what))),
      a.query ? h('p', { class: 'small' }, 'The query as pairs: ', h('code', {}, JSON.stringify(Object.fromEntries(new URLSearchParams(a.query))))) : '');
  };
  const next = () => {
    const { steps } = dnsSteps(host);
    if (shown >= steps.length) shown = 0, dns.replaceChildren();
    const [who, said] = steps[shown++];
    dns.append(h('li', {}, h('b', {}, who), ': ', said));
  };
  url.oninput = draw;
  draw();
  return h('div', {},
    panel('🔗 Take a web address apart', url, h('div', { class: 'row git-chips' }, EXAMPLES.map((e) => h('button', { type: 'button', class: 'chip mono', onclick: () => ((url.value = e), draw()) }, e.replace(/^https?:\/\//, '').slice(0, 28)))), parts),
    panel('🌍 Find the server (DNS)', h('p', { class: 'small muted' }, 'Computers find each other by IP address. DNS is the internet’s phone book. Press Next to follow one lookup.'),
      h('div', { class: 'row' }, h('button', { type: 'button', class: 'btn small primary', onclick: next }, 'Next step ▶'), h('button', { type: 'button', class: 'btn small', onclick: () => { while (shown < 7) next(); } }, 'Show all')), dns,
      h('p', { class: 'small muted' }, 'The IP address shown is made up for practice.')),
  );
}
