// The pseudocode runner (docs/js/pseudo.js) gives the same output as an exam mark scheme.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { run } from '../docs/js/pseudo.js';

const go = (src, inputs = []) => {
  const out = [];
  const it = run(src, { output: (s) => out.push(s) });
  let r = it.next();
  let i = 0;
  while (!r.done) r = r.value?.wantsInput ? it.next(inputs[i++]) : it.next();
  return out.join('\n');
};
const fails = (src, msg) => assert.throws(() => go(src), (e) => e.message === msg);

test('pseudocode: loops, selection, arrays and subroutines', () => {
  assert.equal(go('Total ← 0\nFOR i ← 1 TO 5\n  Total ← Total + i\nNEXT i\nOUTPUT Total'), '15');
  assert.equal(go('FOR i ← 10 TO 1 STEP -3\n OUTPUT i\nNEXT'), '10\n7\n4\n1');
  assert.equal(go('n ← 1\nWHILE n < 100 DO\n n ← n * 2\nENDWHILE\nOUTPUT n'), '128');
  assert.equal(go('c ← 0\nREPEAT\n c ← c + 1\nUNTIL c = 3\nOUTPUT c'), '3');
  assert.equal(go('INPUT age\nIF age >= 18\n THEN\n  OUTPUT "Adult"\n ELSE\n  OUTPUT "Child"\nENDIF', ['12']), 'Child');
  assert.equal(go('g ← 72\nCASE OF g\n  90 TO 100 : OUTPUT "A"\n  70 TO 89 : OUTPUT "B"\n  OTHERWISE OUTPUT "C"\nENDCASE'), 'B');
  assert.equal(go('DECLARE a : ARRAY[1:5] OF INTEGER\nFOR i ← 1 TO 5\n a[i] ← i * i\nNEXT i\nOUTPUT a[3] & "," & a[5]'), '9,25');
  assert.equal(go('FUNCTION F(n : INTEGER) RETURNS INTEGER\n IF n <= 1 THEN\n  RETURN 1\n ELSE\n  RETURN n * F(n - 1)\n ENDIF\nENDFUNCTION\nOUTPUT F(5)'), '120');
  assert.equal(go('PROCEDURE Hi(name : STRING)\n OUTPUT "Hi " & name\nENDPROCEDURE\nCALL Hi("Mai")'), 'Hi Mai');
  assert.equal(go('OUTPUT 17 DIV 5, " ", 17 MOD 5'), '3 2');
  assert.equal(go('OUTPUT LENGTH("hello"), UCASE("ab"), SUBSTRING("Computer", 1, 3)'), '5ABCom');
});

test('pseudocode: clear errors with line numbers', () => {
  fails('CONSTANT Pi = 3.14\nPi ← 3', 'Line 2: Pi is a CONSTANT and cannot change');
  fails('x = 3', 'Line 1: use ← (or <-) to give x a value, not =');
  fails('OUTPUT y', 'Line 1: y has not been given a value yet');
  fails('DECLARE a : ARRAY[1:3] OF INTEGER\na[4] ← 1', 'Line 2: index 4 is outside the array (1 to 3)');
  fails('WHILE TRUE DO\n x ← 1\nENDWHILE', 'Line 1: the program ran too long (is there a loop that never ends?)');
});
