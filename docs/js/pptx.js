// Showing PowerPoint (.pptx) slides in the browser, without PowerPoint or a server.
// A .pptx is a zip of XML files. This reads each slide's text boxes, pictures,
// shapes, tables and background (with the layout's and master's design behind
// them) and draws them as positioned HTML. It covers ordinary teaching slides;
// charts, SmartArt, animations and unusual effects are simplified or left out.

import { readZip } from './zip.js';

const EMU = 12700; // EMUs per point; slides are drawn 1 point = 1 CSS pixel, then scaled
const kids = (el, name) => (el ? [...el.children].filter((c) => c.localName === name) : []);
const kid = (el, ...path) => {
  for (const name of path) {
    el = kids(el, name)[0];
    if (!el) return null;
  }
  return el;
};
const all = (el, name) => (el ? [...el.getElementsByTagNameNS('*', name)] : []);
const num = (v, d = 0) => (v == null || v === '' || Number.isNaN(+v) ? d : +v);
const MIME = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', svg: 'image/svg+xml', bmp: 'image/bmp', webp: 'image/webp' };

function resolve(from, target) {
  if (target.startsWith('/')) return target.slice(1);
  const dir = from.split('/').slice(0, -1).join('/');
  return new URL(target, `http://x/${dir}/`).pathname.slice(1);
}

/** Read a .pptx (a data: URL or bytes) into { width, height, slides: [render(width) → element] }. */
export async function readPptx(data) {
  const bytes = typeof data === 'string' ? Uint8Array.from(atob(data.slice(data.indexOf(',') + 1)), (c) => c.charCodeAt(0)) : data;
  const files = new Map((await readZip(bytes)).map((f) => [f.name, f.data]));
  const dec = new TextDecoder();
  const xmlCache = new Map();
  const xml = (path) => {
    if (!xmlCache.has(path)) {
      const raw = files.get(path);
      xmlCache.set(path, raw ? new DOMParser().parseFromString(dec.decode(raw), 'application/xml').documentElement : null);
    }
    return xmlCache.get(path);
  };
  const rels = (path) => {
    const p = path.replace(/([^/]+)$/, '_rels/$1.rels');
    const map = {};
    for (const r of all(xml(p), 'Relationship')) map[r.getAttribute('Id')] = { target: resolve(path, r.getAttribute('Target') || ''), type: r.getAttribute('Type') || '', external: r.getAttribute('TargetMode') === 'External' };
    return map;
  };
  const urls = new Map();
  const media = (path) => {
    if (!urls.has(path)) {
      const raw = files.get(path);
      const type = MIME[(path.split('.').pop() || '').toLowerCase()];
      urls.set(path, raw && type ? URL.createObjectURL(new Blob([raw], { type })) : null);
    }
    return urls.get(path);
  };

  const pres = xml('ppt/presentation.xml');
  if (!pres) throw new Error("That isn't a PowerPoint (.pptx) file, or it is damaged.");
  const presRels = rels('ppt/presentation.xml');
  const size = kid(pres, 'sldSz');
  const W = num(size?.getAttribute('cx'), 12192000) / EMU;
  const H = num(size?.getAttribute('cy'), 6858000) / EMU;

  // the theme: colours and fonts
  const themeRel = Object.values(presRels).find((r) => r.type.endsWith('/theme'));
  const theme = themeRel ? xml(themeRel.target) : null;
  const scheme = {};
  for (const c of kid(all(theme, 'clrScheme')[0], 'dk1') ? [...all(theme, 'clrScheme')[0].children] : []) {
    const v = kid(c, 'srgbClr')?.getAttribute('val') || kid(c, 'sysClr')?.getAttribute('lastClr');
    if (v) scheme[c.localName] = v;
  }
  Object.assign(scheme, { tx1: scheme.dk1, bg1: scheme.lt1, tx2: scheme.dk2, bg2: scheme.lt2 });
  const majorFont = all(theme, 'majorFont')[0] ? kid(all(theme, 'majorFont')[0], 'latin')?.getAttribute('typeface') : '';
  const minorFont = all(theme, 'minorFont')[0] ? kid(all(theme, 'minorFont')[0], 'latin')?.getAttribute('typeface') : '';

  function colour(el, fallback = null) {
    if (!el) return fallback;
    const c = kid(el, 'srgbClr') || kid(el, 'schemeClr') || kid(el, 'sysClr') || kid(el, 'prstClr');
    if (!c) return fallback;
    let hex =
      c.localName === 'srgbClr' ? c.getAttribute('val') : c.localName === 'schemeClr' ? scheme[c.getAttribute('val')] : c.localName === 'sysClr' ? c.getAttribute('lastClr') : { black: '000000', white: 'FFFFFF', red: 'FF0000', blue: '0000FF', green: '008000' }[c.getAttribute('val')];
    if (!hex) return fallback;
    let [r, g, b] = [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16));
    const mod = num(kid(c, 'lumMod')?.getAttribute('val'), 100000) / 100000;
    const off = num(kid(c, 'lumOff')?.getAttribute('val'), 0) / 100000;
    const tint = kid(c, 'tint') && num(kid(c, 'tint').getAttribute('val'), 100000) / 100000;
    const shade = kid(c, 'shade') && num(kid(c, 'shade').getAttribute('val'), 100000) / 100000;
    [r, g, b] = [r, g, b].map((v) => {
      v = v * mod + 255 * off;
      if (tint) v = 255 - (255 - v) * tint;
      if (shade) v *= shade;
      return Math.round(Math.max(0, Math.min(255, v)));
    });
    const alpha = kid(c, 'alpha') ? num(kid(c, 'alpha').getAttribute('val'), 100000) / 100000 : 1;
    return `rgba(${r},${g},${b},${alpha})`;
  }

  // one part (slide, layout or master): its shapes, placeholders and background
  function part(path) {
    const root = xml(path);
    return { path, root, rels: rels(path), tree: kid(root, 'cSld', 'spTree'), bg: kid(root, 'cSld', 'bg') };
  }
  const phKey = (sp) => {
    const ph = all(kid(sp, 'nvSpPr') || kid(sp, 'nvPicPr') || sp, 'ph')[0];
    if (!ph) return null;
    return { type: ph.getAttribute('type') || 'body', idx: ph.getAttribute('idx') };
  };
  function findPh(p, key) {
    if (!p?.tree || !key) return null;
    const shapes = all(p.tree, 'sp');
    return shapes.find((s) => key.idx != null && phKey(s)?.idx === key.idx) || shapes.find((s) => phKey(s)?.type === key.type) || (key.type === 'ctrTitle' && shapes.find((s) => phKey(s)?.type === 'title')) || null;
  }
  const xfrmOf = (sp) => kid(sp, 'spPr', 'xfrm') || kid(sp, 'xfrm') || kid(sp, 'grpSpPr', 'xfrm');

  function box(sp, chain) {
    let x = xfrmOf(sp);
    if (!kid(x, 'off')) for (const p of chain) if ((x = xfrmOf(findPh(p, phKey(sp)) || {})) && kid(x, 'off')) break;
    if (!x || !kid(x, 'off')) return null;
    return {
      x: num(kid(x, 'off').getAttribute('x')) / EMU,
      y: num(kid(x, 'off').getAttribute('y')) / EMU,
      w: num(kid(x, 'ext')?.getAttribute('cx')) / EMU,
      h: num(kid(x, 'ext')?.getAttribute('cy')) / EMU,
      rot: num(x.getAttribute('rot')) / 60000,
    };
  }

  function background(bg, p, el) {
    if (!bg) return false;
    const pr = kid(bg, 'bgPr');
    const fill = pr && (kid(pr, 'solidFill') || kid(pr, 'gradFill') || kid(pr, 'blipFill'));
    if (fill?.localName === 'solidFill') el.style.background = colour(fill, '#fff');
    else if (fill?.localName === 'gradFill') {
      const stops = all(fill, 'gs').map((g) => `${colour(g, '#fff')} ${num(g.getAttribute('pos')) / 1000}%`);
      el.style.background = `linear-gradient(180deg, ${stops.join(', ')})`;
    } else if (fill?.localName === 'blipFill') {
      const id = all(fill, 'blip')[0]?.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'embed');
      const url = id && p.rels[id] && media(p.rels[id].target);
      if (url) el.style.background = `center / cover no-repeat url("${url}")`;
    } else if (kid(bg, 'bgRef')) el.style.background = colour(kid(bg, 'bgRef'), '#fff');
    else return false;
    return true;
  }

  function defaultSize(key, lvl, chain) {
    for (const p of chain) {
      const ph = findPh(p, key);
      const d = ph && all(kid(ph, 'txBody', 'lstStyle'), `lvl${lvl}pPr`)[0];
      const sz = d && kid(d, 'defRPr')?.getAttribute('sz');
      if (sz) return num(sz) / 100;
    }
    const master = chain[chain.length - 1]?.root;
    const style = master && kid(master, 'txStyles', /title/i.test(key?.type || '') ? 'titleStyle' : key ? 'bodyStyle' : 'otherStyle');
    const sz = style && kid(kid(style, `lvl${lvl}pPr`), 'defRPr')?.getAttribute('sz');
    return sz ? num(sz) / 100 : key && /title/i.test(key.type) ? 44 : 18;
  }

  function text(body, sp, chain, scale) {
    const out = document.createElement('div');
    out.className = 'pptx-text';
    const bp = kid(body, 'bodyPr');
    const anchor = bp?.getAttribute('anchor') || (phKey(sp) && /title/i.test(phKey(sp).type) ? 'ctr' : 't');
    out.style.justifyContent = { t: 'flex-start', ctr: 'center', b: 'flex-end' }[anchor] || 'flex-start';
    const ins = (a, d) => num(bp?.getAttribute(a), d) / EMU;
    out.style.padding = `${ins('tIns', 45720)}px ${ins('rIns', 91440)}px ${ins('bIns', 45720)}px ${ins('lIns', 91440)}px`;
    const fit = num(kid(bp, 'normAutofit')?.getAttribute('fontScale'), 100000) / 100000;
    const key = phKey(sp);
    const isTitle = key && /title/i.test(key.type);
    for (const para of kids(body, 'p')) {
      const ppr = kid(para, 'pPr');
      const lvl = num(ppr?.getAttribute('lvl')) + 1;
      const p = document.createElement('p');
      p.style.textAlign = { ctr: 'center', r: 'right', just: 'justify' }[ppr?.getAttribute('algn')] || (key?.type === 'ctrTitle' || key?.type === 'subTitle' ? 'center' : 'left');
      const base = defaultSize(key, lvl, chain);
      const bullet = kid(ppr, 'buNone') ? '' : kid(ppr, 'buChar')?.getAttribute('char') || (key && !isTitle && ['body', 'obj'].includes(key.type) && !kid(ppr, 'buAutoNum') ? '•' : '');
      const runs = [...para.children].filter((r) => r.localName === 'r' || r.localName === 'br' || r.localName === 'fld');
      let biggest = base;
      if (bullet && runs.some((r) => kid(r, 't')?.textContent)) {
        const b = document.createElement('span');
        b.textContent = `${bullet} `;
        p.append(b);
        p.style.paddingLeft = `${(lvl - 1) * 24}px`;
      }
      for (const r of runs) {
        if (r.localName === 'br') {
          p.append(document.createElement('br'));
          continue;
        }
        const rpr = kid(r, 'rPr');
        const s = document.createElement('span');
        s.textContent = kid(r, 't')?.textContent || '';
        const sz = rpr?.getAttribute('sz') ? num(rpr.getAttribute('sz')) / 100 : base;
        biggest = Math.max(biggest, sz);
        s.style.fontSize = `${sz * fit}px`;
        if (rpr?.getAttribute('b') === '1') s.style.fontWeight = '700';
        if (rpr?.getAttribute('i') === '1') s.style.fontStyle = 'italic';
        if (rpr?.getAttribute('u') && rpr.getAttribute('u') !== 'none') s.style.textDecoration = 'underline';
        const c = colour(kid(rpr, 'solidFill'));
        if (c) s.style.color = c;
        const face = kid(rpr, 'latin')?.getAttribute('typeface');
        if (face && !face.startsWith('+')) s.style.fontFamily = `"${face}", sans-serif`;
        p.append(s);
      }
      if (!runs.length) p.innerHTML = '&nbsp;';
      p.style.fontSize = `${biggest * fit}px`;
      p.style.lineHeight = String(num(kid(kid(ppr, 'lnSpc'), 'spcPct')?.getAttribute('val'), 100000) / 100000 * 1.15);
      out.append(p);
    }
    out.style.fontFamily = `"${(isTitle ? majorFont : minorFont) || 'Calibri'}", "Segoe UI", system-ui, sans-serif`;
    return out;
  }

  function place(el, b) {
    Object.assign(el.style, { position: 'absolute', left: `${b.x}px`, top: `${b.y}px`, width: `${b.w}px`, height: `${b.h}px` });
    if (b.rot) el.style.transform = `rotate(${b.rot}deg)`;
  }

  function shapes(tree, p, chain, into, onlyArt) {
    for (const sp of tree ? [...tree.children] : []) {
      const name = sp.localName;
      if (name === 'grpSp') {
        const g = document.createElement('div');
        const b = box(sp, []);
        const x = kid(sp, 'grpSpPr', 'xfrm');
        const ch = kid(x, 'chOff');
        const ce = kid(x, 'chExt');
        if (b && ch && ce) {
          place(g, b);
          const sx = b.w / (num(ce.getAttribute('cx'), 1) / EMU || 1);
          const sy = b.h / (num(ce.getAttribute('cy'), 1) / EMU || 1);
          const inner = document.createElement('div');
          Object.assign(inner.style, { position: 'absolute', left: '0', top: '0', transformOrigin: '0 0', transform: `scale(${sx}, ${sy}) translate(${-num(ch.getAttribute('x')) / EMU}px, ${-num(ch.getAttribute('y')) / EMU}px)` });
          g.append(inner);
          shapes(sp, p, chain, inner, onlyArt);
          into.append(g);
        } else shapes(sp, p, chain, into, onlyArt);
        continue;
      }
      if (!['sp', 'pic', 'graphicFrame', 'cxnSp'].includes(name)) continue;
      if (onlyArt && phKey(sp)) continue; // a layout's or master's placeholders only give positions
      const b = box(sp, chain);
      if (!b) continue;
      const el = document.createElement('div');
      el.className = 'pptx-shape';
      place(el, b);
      const spPr = kid(sp, 'spPr');
      if (name === 'pic' || kid(spPr, 'blipFill') || kid(sp, 'blipFill')) {
        const blip = all(sp, 'blip')[0];
        const id = blip?.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'embed');
        const url = id && p.rels[id] && media(p.rels[id].target);
        if (url) {
          const img = document.createElement('img');
          img.src = url;
          img.alt = '';
          img.draggable = false;
          el.append(img);
        }
      }
      const fill = kid(spPr, 'solidFill');
      if (fill) el.style.background = colour(fill, 'transparent');
      else if (kid(spPr, 'gradFill')) el.style.background = colour(all(kid(spPr, 'gradFill'), 'gs')[0], 'transparent');
      else if (!kid(spPr, 'noFill') && kid(sp, 'style', 'fillRef') && num(kid(sp, 'style', 'fillRef').getAttribute('idx')) > 0) el.style.background = colour(kid(sp, 'style', 'fillRef'), 'transparent');
      const ln = kid(spPr, 'ln');
      if (ln && !kid(ln, 'noFill')) {
        const c = colour(kid(ln, 'solidFill')) || (kid(sp, 'style', 'lnRef') && colour(kid(sp, 'style', 'lnRef')));
        if (c) el.style.border = `${Math.max(1, num(ln.getAttribute('w'), 12700) / EMU)}px solid ${c}`;
      } else if (!ln && name === 'cxnSp' && kid(sp, 'style', 'lnRef')) el.style.borderTop = `1px solid ${colour(kid(sp, 'style', 'lnRef'), '#000')}`;
      const geom = kid(spPr, 'prstGeom')?.getAttribute('prst');
      if (geom === 'ellipse') el.style.borderRadius = '50%';
      else if (geom === 'roundRect') el.style.borderRadius = `${Math.min(b.w, b.h) * 0.16}px`;
      const tbl = all(sp, 'tbl')[0];
      if (tbl) {
        const t = document.createElement('table');
        t.className = 'pptx-table';
        for (const tr of kids(tbl, 'tr')) {
          const row = t.insertRow();
          for (const tc of kids(tr, 'tc')) {
            if (tc.getAttribute('hMerge') === '1' || tc.getAttribute('vMerge') === '1') continue;
            const cell = row.insertCell();
            if (tc.getAttribute('gridSpan')) cell.colSpan = num(tc.getAttribute('gridSpan'), 1);
            if (tc.getAttribute('rowSpan')) cell.rowSpan = num(tc.getAttribute('rowSpan'), 1);
            const cf = kid(tc, 'tcPr', 'solidFill');
            if (cf) cell.style.background = colour(cf, 'transparent');
            const tb = kid(tc, 'txBody');
            if (tb) cell.append(text(tb, tc, [], 1));
          }
        }
        el.append(t);
      } else if (name === 'graphicFrame') {
        el.classList.add('pptx-missing');
        el.textContent = all(sp, 'chart').length ? '📊 Chart' : all(sp, 'relIds').length ? '🔷 Diagram' : '';
      }
      const tb = kid(sp, 'txBody');
      if (tb && all(tb, 't').some((t) => t.textContent)) el.append(text(tb, sp, chain, 1));
      into.append(el);
    }
  }

  // the slides in show order
  const slides = [];
  for (const id of all(kid(pres, 'sldIdLst'), 'sldId')) {
    const rel = presRels[id.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id')];
    if (!rel || !files.has(rel.target)) continue;
    if (xml(rel.target)?.getAttribute('show') === '0') continue; // hidden slide
    slides.push(rel.target);
  }

  function render(path, width) {
    const slide = part(path);
    const layoutRel = Object.values(slide.rels).find((r) => r.type.endsWith('/slideLayout'));
    const layout = layoutRel ? part(layoutRel.target) : null;
    const masterRel = layout && Object.values(layout.rels).find((r) => r.type.endsWith('/slideMaster'));
    const master = masterRel ? part(masterRel.target) : null;
    const chain = [layout, master].filter(Boolean);
    const page = document.createElement('div');
    page.className = 'pptx-slide';
    Object.assign(page.style, { width: `${W}px`, height: `${H}px`, background: '#fff' });
    background(slide.bg, slide, page) || background(layout?.bg, layout, page) || background(master?.bg, master, page);
    if (master && layout?.root?.getAttribute('showMasterSp') !== '0' && slide.root?.getAttribute('showMasterSp') !== '0') shapes(master.tree, master, [master], page, true);
    if (layout && slide.root?.getAttribute('showMasterSp') !== '0') shapes(layout.tree, layout, [layout, master].filter(Boolean), page, true);
    shapes(slide.tree, slide, chain, page, false);
    const holder = document.createElement('div');
    holder.className = 'pptx-holder';
    const scale = width / W;
    Object.assign(holder.style, { width: `${W * scale}px`, height: `${H * scale}px` });
    page.style.transform = `scale(${scale})`;
    holder.append(page);
    return holder;
  }

  return {
    width: W,
    height: H,
    count: slides.length,
    /** Slide n (1-based) drawn to fit width × height CSS pixels. */
    slide: (n, width, height = Infinity) => render(slides[n - 1], Math.min(width, height * (W / H))),
    close: () => urls.forEach((u) => u && URL.revokeObjectURL(u)),
  };
}
