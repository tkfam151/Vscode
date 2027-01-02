// 🏠 classcode.net/pos: branches, in the Admin tab. Each has pages of its own (page.js) and keeps its own menu, orders,
// sales, staff and codes under its own name on the device (store.js), so nothing of it mixes with another shop's. A new
// one starts with a copy of this menu. Another iPad gets a branch by scanning a code here: its name, menu and map then
// go over through the locked room (room.js), with no orders, no sales, no codes and nothing of how it is paid.
// Lumen POS and the CRM can't tell shops apart yet, so a branch isn't linked to them (link.js).
import { ICONS } from './art.js';
import { bare } from './desk.js';
import { newCode } from './lock.js';
import { baht, esc } from './menu.js';
import { BRANCH, isBranch, pagesOf, slugOf } from './page.js';
import { qr } from './qr.js';
import { addBranch, branchCopy, branchFacts, cleanBranchName, dropBranch, loadBranches, nameBranch } from './store.js';

export const MAX_BRANCHES = 20;
const site = () => location.origin;

export function branchSide({ $, w, sound, toast, draw, askCode, sheet }) {
  let form = null; // { name, id, own, note }: a new branch being typed
  let sure = '';
  let sharing = null; // { id, room, said }

  const links = (id) => { const p = pagesOf(id); return `<div class="inline"><a class="plain" href="${p.home}">${w('brOpen')}</a><a class="plain" href="${p.kiosk}">${w('pageKiosk')}</a><a class="plain" href="${p.staff}">${w('pageStaff')}</a></div>`; };
  const address = (id) => `${site().replace(/^https?:\/\//, '')}/pos/${id}`;
  function panel() {
    const all = loadBranches();
    const me = all.find((x) => x.id === BRANCH);
    if (BRANCH) return `<div class="panel branches"><h3>${w('brThis')(esc(me?.name || BRANCH))}</h3><p class="hint">${w('brApart')}</p>${links(BRANCH)}<div class="inline"><button class="plain" data-do="brShare" data-v="${BRANCH}">${ICONS.qr}${w('brShare')}</button><a class="plain" href="/pos/staff/">${w('brFirst')}</a></div></div>`;
    return `<div class="panel branches"><h3>${w('brHead')}</h3><p class="hint">${w('brHint')}</p>${all.length ? `<ul class="rows team">${all.map((x) => `<li><i class="round">${esc([...x.name][0].toUpperCase())}</i><div><b>${esc(x.name)}</b><small>${address(x.id)}</small></div><button class="plain" data-do="brEdit" data-v="${x.id}">${w('brMore')}</button></li>`).join('')}</ul>` : ''}
      ${all.length < MAX_BRANCHES ? `<div class="inline"><button class="go small" data-do="brNew">${w('brAdd')}</button></div>` : ''}</div>`;
  }

  function drawForm() {
    sheet('person', `<h2>${w('brAdd')}</h2><form id="branchform" novalidate><label class="field"><span>${w('brName')}</span><input name="name" value="${esc(form.name)}" maxlength="16" autocomplete="off" autocorrect="off" spellcheck="false"></label>
      <label class="field"><span>${w('brAddress')}</span><span class="addr"><i>${site().replace(/^https?:\/\//, '')}/pos/</i><input name="address" value="${esc(form.id)}" maxlength="24" autocomplete="off" autocorrect="off" autocapitalize="none" spellcheck="false" inputmode="url"></span></label>
      <p class="hint">${w('brAddressHint')}</p><p class="bad" role="alert">${form.note || ''}</p><button class="go">${w('brMake')}</button></form>`);
    $('sheet').querySelector(form.note === w('brBadId') || form.note === w('brSame') ? 'input[name=address]' : 'input').focus();
  }
  function drawOne(id, note = '') {
    const x = loadBranches().find((y) => y.id === id);
    if (!x) return $('sheet').close();
    sheet('person branch', `<h2>${esc(x.name)}</h2><p class="hint">${address(id)}</p>${links(id)}<form id="branchname" data-id="${id}" novalidate><label class="field"><span>${w('brName')}</span><input name="name" value="${esc(x.name)}" maxlength="16" autocomplete="off" autocorrect="off" spellcheck="false"></label><p class="bad" role="alert">${note}</p><button class="plain wide">${w('save')}</button></form>
      <button class="plain wide" data-do="brShare" data-v="${id}">${ICONS.qr}${w('brShare')}</button><button class="quiet bad" data-do="brDrop" data-v="${id}">${w('brDrop')}</button>`);
  }
  function drawDrop(id) {
    const x = loadBranches().find((y) => y.id === id);
    const f = branchFacts(id);
    sheet('person wipeask', `${ICONS.bin}<h2>${w('brDropSure')(esc(x.name))}</h2><ul class="facts">${f.real ? `<li><b>${w('brDropReal')(f.real, baht(f.sum))}</b></li>` : ''}${f.test ? `<li>${w('brDropTest')(f.test)}</li>` : ''}<li>${w('brDropAll')}</li><li>${w('brDropHere')}</li></ul><button class="danger" data-do="brDropYes" data-v="${id}">${w(f.real ? 'wipeCode' : 'brDropYes')}</button><button class="quiet" data-do="close">${w('cancel')}</button>`);
  }
  const drop = (id) => { dropBranch(id); draw(); toast(w('brGone')); };

  // ---- another iPad ----
  function stopSharing() { clearTimeout(sharing?.timer); sharing?.room?.close(); sharing = null; }
  async function share(id) {
    stopSharing();
    const copy = branchCopy(id);
    const mine = { id, said: '', code: newCode() };
    sharing = mine;
    const show = () => { if (sharing === mine) sheet('person share', `<h2>${w('brShare')}</h2><div class="code-qr">${qr(`${site()}${pagesOf(id).home}#copy-${mine.code}`)}</div><ol class="steps">${w('brShareSteps').map((x) => `<li>${x}</li>`).join('')}</ol><p class="${mine.said === 'brCopied' ? 'good' : 'hint'}" role="status">${w(mine.said || 'brShareWait')}</p><button class="${mine.said === 'brCopied' ? 'go' : 'quiet'}" data-do="close">${w(mine.said === 'brCopied' ? 'gotIt' : 'cancel')}</button>`); };
    show();
    const { joinRoom } = await import('./room.js');
    const { menu, own } = bare(copy.menu);
    const room = await joinRoom(mine.code, async (kind, x) => {
      if (kind === 'copy-hello') { mine.said ||= 'brSending'; show(); return room.send('copy', { id, name: copy.name, map: copy.map, tables: copy.tables, menu, own }); }
      if (kind === 'copy-photos' && Array.isArray(x?.ids)) for (const p of [...copy.menu.items, ...copy.menu.extras].filter((y) => y.photo && x.ids.includes(y.id))) { await room.send('copy-photo', { id: p.id, photo: p.photo }); await new Promise((ok) => setTimeout(ok, 250)); }
      if (kind === 'copy-done') { mine.said = 'brCopied'; show(); sound('ready'); }
      return undefined;
    });
    if (sharing !== mine) return room.close(); // closed meanwhile
    mine.room = room;
    mine.timer = setTimeout(() => { if (sharing === mine) $('sheet').close(); }, 600000); // the code isn't good for longer
    return undefined;
  }

  const DO = {
    brNew: () => { form = { name: '', id: '', own: false }; drawForm(); },
    brEdit: (id) => drawOne(id),
    brShare: (id) => share(id),
    brDrop: (id) => drawDrop(id),
    brDropYes: (id) => { if (branchFacts(id).real) return askCode('ask', 'boss', { then: () => drop(id) }); $('sheet').close(); return drop(id); },
  };
  return {
    DO, panel,
    close: () => { stopSharing(); form = null; sure = ''; },
    closed: stopSharing,
    /** While the name is typed, the address follows it, until the address is typed itself. */
    input: (el) => {
      if (!form || el.form?.id !== 'branchform') return;
      if (el.name === 'address') { form.own = !!el.value; return; }
      if (!form.own) el.form.elements.address.value = slugOf(el.value);
    },
    /** True when the form was one of these. */
    submit: (e) => {
      const data = new FormData(e.target);
      const name = cleanBranchName(data.get('name'));
      const taken = (id) => loadBranches().some((x) => x.id !== id && x.name.toLowerCase() === name.toLowerCase());
      if (e.target.id === 'branchname') {
        const { id } = e.target.dataset;
        if (!name || taken(id)) { sound('no'); drawOne(id, w(name ? 'brSameName' : 'needName')); return true; }
        nameBranch(id, name);
        $('sheet').close();
        draw();
        toast(w('saved'));
        return true;
      }
      if (e.target.id !== 'branchform' || !form) return false;
      const id = String(data.get('address') || '').trim().toLowerCase();
      Object.assign(form, { name, id, note: !name ? w('needName') : !isBranch(id) ? w('brBadId') : loadBranches().some((x) => x.id === id) ? w('brSame') : taken('') ? w('brSameName') : '' });
      if (form.note) { sound('no'); drawForm(); return true; }
      const { menu, lang } = branchCopy('');
      const went = addBranch({ id, name, menu, lang });
      if (went === 'full') { form.note = w('full'); sound('no'); drawForm(); return true; }
      form = null;
      draw();
      drawOne(id);
      toast(w(went === 'bare' ? 'brNoPhotos' : 'brMade'));
      return true;
    },
  };
}
