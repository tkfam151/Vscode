// Runs small bits of Python for the strings, lists and types labs: each step is an expression
// (its value is shown) or a statement (it is run). Names set by one step are kept for the next.

/**
 * Returns [{ repr, type, error, printed, after, items }] for each step. `watch` is a name or expression shown after
 * each step (`items` too when it is a dictionary); with `raw`, a string result comes back as it is.
 */
export async function evalPy(setup, steps, watch = '', raw = false) {
  const data = JSON.stringify(JSON.stringify({ setup, steps, watch, raw }));
  const code = `import json as _j, io as _io, sys as _sys
_d = _j.loads(${data})
_g = {}
_out = []
_old = _sys.stdout
exec(_d['setup'], _g)
for _s in _d['steps']:
    _r = {}
    _buf = _io.StringIO()
    _sys.stdout = _buf
    try:
        try:
            _c = compile(_s, '<step>', 'eval')
        except SyntaxError:
            _c = None
        if _c is not None:
            _v = eval(_c, _g)
            _r['repr'] = repr(_v)
            _r['type'] = type(_v).__name__
        else:
            exec(_s, _g)
    except Exception as _x:
        _r['error'] = type(_x).__name__ + ': ' + str(_x)
    _sys.stdout = _old
    if _buf.getvalue():
        _r['printed'] = _buf.getvalue()
    if _d['watch']:
        try:
            _w = eval(_d['watch'], _g)
            _r['after'] = _w if isinstance(_w, str) and _d['raw'] else repr(_w)
            if isinstance(_w, dict):
                _r['items'] = [[repr(_k), repr(_v)] for _k, _v in _w.items()]
        except Exception:
            pass
    _out.append(_r)
print('@@EV@@' + _j.dumps(_out))
`;
  const { runPython } = await import('./contest.js');
  const r = await runPython(code, '', 15000);
  const at = r.output.lastIndexOf('@@EV@@');
  if (at < 0) {
    const msg = r.output.trim().split('\n').pop() || '';
    throw new Error(r.status === 124 ? 'It ran for too long.' : msg || 'Python could not run it.');
  }
  return JSON.parse(r.output.slice(at + 6).trim().split('\n')[0]);
}

/**
 * Runs a whole program and records the lines it runs, in order: { lines, output, error }.
 * `vars` is set before it runs (like { text: '5' }); used by the exceptions lab.
 */
export async function tracePy(code, vars = {}) {
  const data = JSON.stringify(JSON.stringify({ code, vars }));
  const wrap = `import sys, io, json as _j
_d = _j.loads(${data})
_lines = []
def _t(frame, event, arg):
    if frame.f_code.co_filename != '<lab>':
        return None
    if event == 'line':
        _lines.append(frame.f_lineno)
        if len(_lines) > 5000:
            raise RuntimeError('stopped after 5000 lines')
    return _t
_buf = io.StringIO()
_old = sys.stdout
_err = ''
_g = dict(_d['vars'])
try:
    _c = compile(_d['code'], '<lab>', 'exec')
    sys.stdout = _buf
    sys.settrace(_t)
    exec(_c, _g)
except BaseException as _x:
    _err = type(_x).__name__ + ': ' + str(_x)
finally:
    sys.settrace(None)
    sys.stdout = _old
print('@@TR@@' + _j.dumps({'lines': _lines, 'output': _buf.getvalue(), 'error': _err}))
`;
  const { runPython } = await import('./contest.js');
  const r = await runPython(wrap, '', 15000);
  const at = r.output.lastIndexOf('@@TR@@');
  if (at < 0) throw new Error(r.status === 124 ? 'It ran for too long.' : 'Python could not run it.');
  return JSON.parse(r.output.slice(at + 6).trim().split('\n')[0]);
}
