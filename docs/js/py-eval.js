// Runs small bits of Python for the strings, lists and types labs: each step is an expression
// (its value is shown) or a statement (it is run). Names set by one step are kept for the next.

/** Returns [{ repr, type, error, after }] for each step; `watch` names a variable to show after each step. */
export async function evalPy(setup, steps, watch = '') {
  const data = JSON.stringify(JSON.stringify({ setup, steps, watch }));
  const code = `import json as _j
_d = _j.loads(${data})
_g = {}
_out = []
exec(_d['setup'], _g)
for _s in _d['steps']:
    _r = {}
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
    if _d['watch'] and _d['watch'] in _g:
        _r['after'] = repr(_g[_d['watch']])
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
