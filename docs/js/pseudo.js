// 📝 A runner for exam-style pseudocode (the kind used in IGCSE and GCSE computer science papers).
// Supports DECLARE/CONSTANT, ← assignment, INPUT/OUTPUT, IF/ELSE, CASE, FOR/NEXT (STEP), WHILE,
// REPEAT/UNTIL, PROCEDURE/CALL, FUNCTION/RETURN, 1D and 2D arrays, DIV/MOD, AND/OR/NOT, & and
// string and maths functions. Runs as a generator so it can be stepped line by line.

export class PseudoError extends Error {
  constructor(msg, line) {
    super(line ? `Line ${line}: ${msg}` : msg);
    this.line = line;
  }
}

const KEYWORDS = new Set('DECLARE CONSTANT INPUT OUTPUT PRINT IF THEN ELSE ENDIF CASE OF OTHERWISE ENDCASE FOR TO STEP NEXT WHILE DO ENDWHILE REPEAT UNTIL PROCEDURE ENDPROCEDURE CALL FUNCTION RETURNS RETURN ENDFUNCTION AND OR NOT DIV MOD TRUE FALSE ARRAY BYREF BYVAL'.split(' '));
const TYPES = new Set(['INTEGER', 'REAL', 'STRING', 'CHAR', 'BOOLEAN', 'DATE']);

export function tokenize(src) {
  const toks = [];
  const lines = src.replace(/\r/g, '').split('\n');
  lines.forEach((text, li) => {
    const line = li + 1;
    let i = 0;
    const push = (type, value) => toks.push({ type, value, line });
    while (i < text.length) {
      const c = text[i];
      if (c === ' ' || c === '\t') i++;
      else if (text.startsWith('//', i)) break;
      else if (c === '"' || c === '“' || c === '”') {
        let j = i + 1;
        while (j < text.length && !'"“”'.includes(text[j])) j++;
        if (j >= text.length) throw new PseudoError('a string is missing its closing "', line);
        push('str', text.slice(i + 1, j));
        i = j + 1;
      } else if (c === "'" || c === '‘' || c === '’') {
        const j = text.slice(i + 1).search(/['‘’]/);
        if (j < 0) throw new PseudoError("a character is missing its closing '", line);
        push('str', text.slice(i + 1, i + 1 + j));
        i += j + 2;
      } else if (/[0-9]/.test(c) || (c === '.' && /[0-9]/.test(text[i + 1] || ''))) {
        const m = /^[0-9]*\.?[0-9]+(e[+-]?[0-9]+)?|^[0-9]+/i.exec(text.slice(i));
        push('num', Number(m[0]));
        i += m[0].length;
      } else if (/[A-Za-z_]/.test(c)) {
        const m = /^[A-Za-z_][A-Za-z0-9_]*/.exec(text.slice(i))[0];
        const up = m.toUpperCase();
        if (KEYWORDS.has(up)) push('kw', up === 'PRINT' ? 'OUTPUT' : up);
        else if (TYPES.has(up)) push('type', up);
        else push('id', m);
        i += m.length;
      } else {
        const two = text.slice(i, i + 2);
        if (['<-', '<=', '>=', '<>', '!='].includes(two)) {
          push('op', two === '<-' ? '←' : two === '!=' ? '<>' : two);
          i += 2;
        } else if ('←+-*/^&()[],:=<>.'.includes(c)) {
          push('op', c);
          i++;
        } else if (c === '≠' || c === '≤' || c === '≥') {
          push('op', { '≠': '<>', '≤': '<=', '≥': '>=' }[c]);
          i++;
        } else throw new PseudoError(`I don't understand "${c}"`, line);
      }
    }
    push('nl', null);
  });
  toks.push({ type: 'eof', line: lines.length });
  return toks;
}

export function parse(src) {
  const t = tokenize(src);
  let p = 0;
  const peek = (o = 0) => t[p + o];
  const is = (type, value) => peek().type === type && (value === undefined || peek().value === value);
  const kw = (v) => is('kw', v);
  const op = (v) => is('op', v);
  const take = () => t[p++];
  const need = (type, value, what) => {
    if (!is(type, value)) {
      const got = peek();
      throw new PseudoError(`expected ${what || value || type} but found ${got.type === 'nl' ? 'the end of the line' : got.type === 'eof' ? 'the end of the program' : `"${got.value}"`}`, got.line);
    }
    return take();
  };
  const endLine = () => {
    if (is('eof')) return;
    need('nl', undefined, 'the end of the line');
  };
  const skipBlank = () => {
    while (is('nl')) take();
  };

  // expressions
  const expr = () => orE();
  const orE = () => {
    let l = andE();
    while (kw('OR')) (take(), (l = { k: 'bin', o: 'OR', l, r: andE() }));
    return l;
  };
  const andE = () => {
    let l = notE();
    while (kw('AND')) (take(), (l = { k: 'bin', o: 'AND', l, r: notE() }));
    return l;
  };
  const notE = () => (kw('NOT') ? (take(), { k: 'not', e: notE() }) : cmp());
  const cmp = () => {
    let l = add();
    while (['=', '<>', '<', '>', '<=', '>='].some((o) => op(o))) l = { k: 'bin', o: take().value, l, r: add() };
    return l;
  };
  const add = () => {
    let l = mul();
    while (op('+') || op('-') || op('&')) l = { k: 'bin', o: take().value, l, r: mul() };
    return l;
  };
  const mul = () => {
    let l = pow();
    while (op('*') || op('/') || kw('DIV') || kw('MOD')) l = { k: 'bin', o: take().value, l, r: pow() };
    return l;
  };
  const pow = () => {
    const l = unary();
    return op('^') ? (take(), { k: 'bin', o: '^', l, r: pow() }) : l;
  };
  const unary = () => (op('-') ? (take(), { k: 'neg', e: unary() }) : op('+') ? (take(), unary()) : atom());
  const args = () => {
    const out = [];
    need('op', '(');
    if (!op(')')) {
      out.push(expr());
      while (op(',')) (take(), out.push(expr()));
    }
    need('op', ')');
    return out;
  };
  const atom = () => {
    const tk = peek();
    if (tk.type === 'num') return take(), { k: 'lit', v: tk.value };
    if (tk.type === 'str') return take(), { k: 'lit', v: tk.value };
    if (kw('TRUE') || kw('FALSE')) return take(), { k: 'lit', v: tk.value === 'TRUE' };
    if (op('(')) {
      take();
      const e = expr();
      need('op', ')');
      return e;
    }
    if (tk.type === 'id') {
      take();
      if (op('(')) return { k: 'call', name: tk.value, args: args(), line: tk.line };
      return ref(tk);
    }
    throw new PseudoError(`expected a value but found ${tk.type === 'nl' ? 'the end of the line' : `"${tk.value}"`}`, tk.line);
  };
  const ref = (tk) => {
    if (op('[')) {
      take();
      const idx = [expr()];
      while (op(',')) (take(), idx.push(expr()));
      need('op', ']');
      return { k: 'idx', name: tk.value, idx, line: tk.line };
    }
    return { k: 'var', name: tk.value, line: tk.line };
  };
  const typeSpec = () => {
    if (kw('ARRAY')) {
      take();
      need('op', '[');
      const dims = [];
      do {
        if (op(',')) take();
        const lo = expr();
        need('op', ':');
        dims.push([lo, expr()]);
      } while (op(','));
      need('op', ']');
      need('kw', 'OF');
      need('type', undefined, 'a data type');
      return { dims };
    }
    need('type', undefined, 'a data type (INTEGER, REAL, STRING, CHAR or BOOLEAN)');
    return null;
  };

  // statements
  const block = (...ends) => {
    const body = [];
    skipBlank();
    while (!ends.some((e) => kw(e)) && !is('eof')) {
      body.push(stmt());
      skipBlank();
    }
    if (is('eof') && ends.length) throw new PseudoError(`missing ${ends.join(' or ')}`, peek().line);
    return body;
  };
  const params = () => {
    const out = [];
    if (!op('(')) return out;
    take();
    while (!op(')')) {
      if (kw('BYREF') || kw('BYVAL')) take();
      const name = need('id', undefined, 'a parameter name').value;
      if (op(':')) (take(), typeSpec());
      out.push(name);
      if (op(',')) take();
      else break;
    }
    need('op', ')');
    return out;
  };
  const stmt = () => {
    const tk = peek();
    const line = tk.line;
    if (kw('DECLARE')) {
      take();
      const names = [need('id', undefined, 'a variable name').value];
      while (op(',')) (take(), names.push(need('id', undefined, 'a variable name').value));
      need('op', ':');
      const arr = typeSpec();
      endLine();
      return { k: 'declare', names, arr, line };
    }
    if (kw('CONSTANT')) {
      take();
      const name = need('id', undefined, 'a name').value;
      if (op('=') || op('←')) take();
      else need('op', '=');
      const e = expr();
      endLine();
      return { k: 'const', name, e, line };
    }
    if (kw('INPUT')) {
      take();
      const target = ref(need('id', undefined, 'a variable to put the input in'));
      endLine();
      return { k: 'input', target, line };
    }
    if (kw('OUTPUT')) {
      take();
      const items = [expr()];
      while (op(',')) (take(), items.push(expr()));
      endLine();
      return { k: 'output', items, line };
    }
    if (kw('IF')) {
      take();
      const cond = expr();
      skipBlank();
      need('kw', 'THEN');
      const then = block('ELSE', 'ENDIF');
      let els = [];
      if (kw('ELSE')) {
        take();
        els = block('ENDIF');
      }
      need('kw', 'ENDIF');
      endLine();
      return { k: 'if', cond, then, els, line };
    }
    if (kw('CASE')) {
      take();
      need('kw', 'OF');
      const subject = expr();
      endLine();
      const arms = [];
      let other = null;
      skipBlank();
      while (!kw('ENDCASE')) {
        if (is('eof')) throw new PseudoError('missing ENDCASE', line);
        if (kw('OTHERWISE')) {
          take();
          if (op(':')) take();
          other = is('nl') ? block('ENDCASE') : [stmt()];
          skipBlank();
          continue;
        }
        const lo = expr();
        const hi = kw('TO') ? (take(), expr()) : null;
        need('op', ':');
        const body = [];
        if (!is('nl')) body.push(stmt());
        else skipBlank();
        arms.push({ lo, hi, body, line: peek().line });
        skipBlank();
      }
      take();
      endLine();
      return { k: 'case', subject, arms, other, line };
    }
    if (kw('FOR')) {
      take();
      const v = need('id', undefined, 'a counter variable').value;
      need('op', '←', '← (or <-)');
      const from = expr();
      need('kw', 'TO');
      const to = expr();
      const step = kw('STEP') ? (take(), expr()) : null;
      endLine();
      const body = block('NEXT');
      take();
      if (is('id')) take();
      endLine();
      return { k: 'for', v, from, to, step, body, line };
    }
    if (kw('WHILE')) {
      take();
      const cond = expr();
      if (kw('DO')) take();
      endLine();
      const body = block('ENDWHILE');
      take();
      endLine();
      return { k: 'while', cond, body, line };
    }
    if (kw('REPEAT')) {
      take();
      endLine();
      const body = block('UNTIL');
      take();
      const cond = expr();
      endLine();
      return { k: 'repeat', cond, body, line };
    }
    if (kw('PROCEDURE') || kw('FUNCTION')) {
      const fn = take().value === 'FUNCTION';
      const name = need('id', undefined, 'a name').value;
      const ps = params();
      if (fn) {
        need('kw', 'RETURNS');
        typeSpec();
      }
      endLine();
      const body = block(fn ? 'ENDFUNCTION' : 'ENDPROCEDURE');
      take();
      endLine();
      return { k: 'def', fn, name, ps, body, line };
    }
    if (kw('CALL')) {
      take();
      const name = need('id', undefined, 'a procedure name').value;
      const a = op('(') ? args() : [];
      endLine();
      return { k: 'callstmt', name, args: a, line };
    }
    if (kw('RETURN')) {
      take();
      const e = expr();
      endLine();
      return { k: 'return', e, line };
    }
    if (tk.type === 'id') {
      take();
      const target = ref(tk);
      if (op('=')) throw new PseudoError(`use ← (or <-) to give ${tk.value} a value, not =`, line);
      need('op', '←', '← (or <-)');
      const e = expr();
      endLine();
      return { k: 'assign', target, e, line };
    }
    throw new PseudoError(tk.type === 'kw' ? `${tk.value} is in the wrong place` : `I don't understand "${tk.value ?? ''}"`, line);
  };
  return block();
}

const show = (v) => (typeof v === 'boolean' ? (v ? 'TRUE' : 'FALSE') : typeof v === 'number' ? String(Math.round(v * 1e10) / 1e10) : v?.dims ? '[array]' : v === undefined ? '' : String(v));

/** Runs a program; a generator that yields { line, vars, out } before each statement. */
export function* run(src, { input = () => '', output = () => {}, maxSteps = 500000 } = {}) {
  const prog = parse(src);
  const defs = {};
  for (const s of prog) if (s.k === 'def') defs[s.name.toUpperCase()] = s;
  const globals = new Map();
  const consts = new Set();
  let frame = globals;
  let steps = 0;
  const RET = Symbol('return');
  const lookup = (name, line) => {
    if (frame.has(name)) return frame;
    if (globals.has(name)) return globals;
    throw new PseudoError(`${name} has not been given a value yet`, line);
  };
  const num = (v, line, what = 'a number') => {
    if (typeof v !== 'number' || Number.isNaN(v)) throw new PseudoError(`expected ${what} but got ${typeof v === 'string' ? `"${v}"` : show(v)}`, line);
    return v;
  };
  const cell = (arr, idx, line) => {
    if (!arr?.dims) throw new PseudoError('that is not an array', line);
    if (idx.length !== arr.dims.length) throw new PseudoError(`this array needs ${arr.dims.length} index${arr.dims.length > 1 ? 'es' : ''}`, line);
    idx.forEach((i, d) => {
      if (!Number.isInteger(i) || i < arr.dims[d][0] || i > arr.dims[d][1]) throw new PseudoError(`index ${show(i)} is outside the array (${arr.dims[d][0]} to ${arr.dims[d][1]})`, line);
    });
    return idx.join(',');
  };
  const BUILTIN = {
    LENGTH: (s) => String(s).length,
    UCASE: (s) => String(s).toUpperCase(),
    LCASE: (s) => String(s).toLowerCase(),
    TO_UPPER: (s) => String(s).toUpperCase(),
    TO_LOWER: (s) => String(s).toLowerCase(),
    SUBSTRING: (s, a, n) => String(s).substr(a - 1, n),
    MID: (s, a, n) => String(s).substr(a - 1, n),
    LEFT: (s, n) => String(s).slice(0, n),
    RIGHT: (s, n) => (n > 0 ? String(s).slice(-n) : ''),
    ROUND: (x, n = 0) => Math.round(x * 10 ** n) / 10 ** n,
    INT: (x) => Math.trunc(x),
    RANDOM: () => Math.random(),
    RAND: (n) => Math.random() * n,
    SQRT: (x) => Math.sqrt(x),
    ABS: (x) => Math.abs(x),
    NUM_TO_STR: (x) => show(x),
    STR_TO_NUM: (s) => Number(s),
    ASC: (c) => String(c).charCodeAt(0),
    CHR: (n) => String.fromCharCode(n),
    IS_NUM: (s) => String(s).trim() !== '' && !Number.isNaN(Number(s)),
  };
  function* call(name, argNodes, line, wantValue) {
    const def = defs[name.toUpperCase()];
    const vals = [];
    for (const a of argNodes) vals.push(yield* ev(a));
    if (!def) {
      const b = BUILTIN[name.toUpperCase()];
      if (!b) throw new PseudoError(`there is no function or procedure called ${name}`, line);
      return b(...vals);
    }
    if (wantValue && !def.fn) throw new PseudoError(`${name} is a PROCEDURE, so it gives back no value (use CALL)`, line);
    if (vals.length !== def.ps.length) throw new PseudoError(`${name} needs ${def.ps.length} value${def.ps.length === 1 ? '' : 's'} but got ${vals.length}`, line);
    const saved = frame;
    frame = new Map(def.ps.map((p, i) => [p, vals[i]]));
    callDepth++;
    if (callDepth > 500) throw new PseudoError('too many calls inside calls (does your recursion stop?)', line);
    try {
      const r = yield* exec(def.body);
      if (def.fn && (r === undefined || r.k !== RET)) throw new PseudoError(`FUNCTION ${name} ended without RETURN`, def.line);
      return r?.v;
    } finally {
      frame = saved;
      callDepth--;
    }
  }
  let callDepth = 0;
  function* ev(e) {
    switch (e.k) {
      case 'lit':
        return e.v;
      case 'var': {
        const f = lookup(e.name, e.line);
        return f.get(e.name);
      }
      case 'idx': {
        const arr = lookup(e.name, e.line).get(e.name);
        const idx = [];
        for (const i of e.idx) idx.push(yield* ev(i));
        const k = cell(arr, idx, e.line);
        if (!arr.data.has(k)) throw new PseudoError(`${e.name}[${idx.join(', ')}] has not been given a value yet`, e.line);
        return arr.data.get(k);
      }
      case 'neg':
        return -num(yield* ev(e.e), curLine);
      case 'not': {
        const v = yield* ev(e.e);
        if (typeof v !== 'boolean') throw new PseudoError('NOT needs TRUE or FALSE', curLine);
        return !v;
      }
      case 'call':
        return yield* call(e.name, e.args, e.line, true);
      case 'bin': {
        const l = yield* ev(e.l);
        if (e.o === 'AND' && l === false) return false;
        if (e.o === 'OR' && l === true) return true;
        const r = yield* ev(e.r);
        switch (e.o) {
          case '+':
            if (typeof l === 'string' || typeof r === 'string') throw new PseudoError('use & to join strings, not +', curLine);
            return num(l, curLine) + num(r, curLine);
          case '-':
            return num(l, curLine) - num(r, curLine);
          case '*':
            return num(l, curLine) * num(r, curLine);
          case '/':
            if (num(r, curLine) === 0) throw new PseudoError('dividing by zero', curLine);
            return num(l, curLine) / r;
          case 'DIV':
            if (num(r, curLine) === 0) throw new PseudoError('dividing by zero', curLine);
            return Math.floor(num(l, curLine) / r);
          case 'MOD':
            if (num(r, curLine) === 0) throw new PseudoError('dividing by zero', curLine);
            return ((num(l, curLine) % r) + r) % r;
          case '^':
            return num(l, curLine) ** num(r, curLine);
          case '&':
            return show(l) + show(r);
          case '=':
            return l === r;
          case '<>':
            return l !== r;
          case '<':
            return l < r;
          case '>':
            return l > r;
          case '<=':
            return l <= r;
          case '>=':
            return l >= r;
          case 'AND':
          case 'OR':
            if (typeof l !== 'boolean' || typeof r !== 'boolean') throw new PseudoError(`${e.o} needs TRUE or FALSE on both sides`, curLine);
            return e.o === 'AND' ? l && r : l || r;
        }
      }
    }
    throw new PseudoError('something went wrong', curLine);
  }
  const cond = function* (e, line) {
    const v = yield* ev(e);
    if (typeof v !== 'boolean') throw new PseudoError(`the condition must be TRUE or FALSE, not ${show(v)}`, line);
    return v;
  };
  function* assign(target, v, line) {
    if (consts.has(target.name)) throw new PseudoError(`${target.name} is a CONSTANT and cannot change`, line);
    if (target.k === 'var') {
      const f = frame.has(target.name) || !globals.has(target.name) ? frame : globals;
      if (f.get(target.name)?.dims) throw new PseudoError(`${target.name} is an array: say which item, e.g. ${target.name}[1]`, line);
      f.set(target.name, v);
    } else {
      const arr = lookup(target.name, line).get(target.name);
      const idx = [];
      for (const i of target.idx) idx.push(yield* ev(i));
      arr.data.set(cell(arr, idx, line), v);
    }
  }
  let curLine = 0;
  const vars = () => {
    const out = [];
    const add = (m, scope) => {
      for (const [k, v] of m) if (!out.some((x) => x[0] === k)) out.push([k, v?.dims ? `[${[...v.data].map(([i, x]) => `${i}:${show(x)}`).join(' ')}]` : show(v), scope]);
    };
    add(frame, frame === globals ? '' : 'local');
    if (frame !== globals) add(globals, '');
    return out;
  };
  function* exec(list) {
    for (const s of list) {
      if (s.k === 'def') continue;
      curLine = s.line;
      if (++steps > maxSteps) throw new PseudoError('the program ran too long (is there a loop that never ends?)', s.line);
      yield { line: s.line, vars: vars() };
      switch (s.k) {
        case 'declare':
          for (const n of s.names) {
            if (s.arr) {
              const dims = [];
              for (const [lo, hi] of s.arr.dims) dims.push([num(yield* ev(lo), s.line), num(yield* ev(hi), s.line)]);
              frame.set(n, { dims, data: new Map() });
            } else if (!frame.has(n)) frame.set(n, undefined);
          }
          break;
        case 'const':
          frame.set(s.name, yield* ev(s.e));
          consts.add(s.name);
          break;
        case 'assign':
          yield* assign(s.target, yield* ev(s.e), s.line);
          break;
        case 'input': {
          const got = yield { line: s.line, vars: vars(), wantsInput: s.target.name };
          const raw = String(got ?? input(s.target.name) ?? '');
          const v = raw.trim() !== '' && !Number.isNaN(Number(raw)) ? Number(raw) : raw.toUpperCase() === 'TRUE' ? true : raw.toUpperCase() === 'FALSE' ? false : raw;
          yield* assign(s.target, v, s.line);
          break;
        }
        case 'output': {
          const parts = [];
          for (const i of s.items) parts.push(show(yield* ev(i)));
          output(parts.join(''));
          break;
        }
        case 'if': {
          const r = yield* exec((yield* cond(s.cond, s.line)) ? s.then : s.els);
          if (r) return r;
          break;
        }
        case 'case': {
          const v = yield* ev(s.subject);
          let hit = null;
          for (const a of s.arms) {
            const lo = yield* ev(a.lo);
            if (a.hi ? v >= lo && v <= (yield* ev(a.hi)) : v === lo) {
              hit = a.body;
              break;
            }
          }
          const r = yield* exec(hit || s.other || []);
          if (r) return r;
          break;
        }
        case 'for': {
          const from = num(yield* ev(s.from), s.line);
          const to = num(yield* ev(s.to), s.line);
          const step = s.step ? num(yield* ev(s.step), s.line) : 1;
          if (step === 0) throw new PseudoError('STEP cannot be 0', s.line);
          for (let i = from; step > 0 ? i <= to : i >= to; i += step) {
            yield* assign({ k: 'var', name: s.v }, i, s.line);
            const r = yield* exec(s.body);
            if (r) return r;
            if (++steps > maxSteps) throw new PseudoError('the program ran too long', s.line);
          }
          break;
        }
        case 'while':
          while (yield* cond(s.cond, s.line)) {
            const r = yield* exec(s.body);
            if (r) return r;
            if (++steps > maxSteps) throw new PseudoError('the program ran too long (is there a loop that never ends?)', s.line);
          }
          break;
        case 'repeat':
          do {
            const r = yield* exec(s.body);
            if (r) return r;
            if (++steps > maxSteps) throw new PseudoError('the program ran too long (is there a loop that never ends?)', s.line);
          } while (!(yield* cond(s.cond, s.line)));
          break;
        case 'callstmt':
          yield* call(s.name, s.args, s.line, false);
          break;
        case 'return':
          if (frame === globals) throw new PseudoError('RETURN is only used inside a FUNCTION', s.line);
          return { k: RET, v: yield* ev(s.e) };
      }
    }
  }
  yield* exec(prog);
  return { vars: vars() };
}
