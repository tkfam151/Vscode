// "What does this error mean?": plain-English explanations of the errors
// beginners meet most, shown in the terminal under the real error. Stored
// here; nothing is sent anywhere.

const PY = [
  [/^NameError: name '(.+?)' is not defined/, (m) => `Python doesn't know the name "${m[1]}". Check the spelling and capital letters, make sure you created it (with =) before this line, and put quotes around it if you meant text: "${m[1]}".`],
  [/^SyntaxError: expected ':'/, () => 'A line that starts with if, elif, else, for, while, def or class must end with a colon ( : ).'],
  [/^SyntaxError: invalid syntax\. Perhaps you forgot a comma\?/, () => 'Python found two things next to each other with nothing between them. You probably need a comma, or a + to join text.'],
  [/^SyntaxError: '\(' was never closed/, () => 'A bracket ( was opened but never closed. Count your ( and ) on that line: there should be the same number of each.'],
  [/^SyntaxError: unmatched '(.)'/, (m) => `There is a closing ${m[1]} without an opening one before it. Check the brackets on that line.`],
  [/^SyntaxError: unterminated string literal/, () => 'Some text is missing its closing quote. Text must start and end with the same kind of quote: "like this" or \'like this\'.'],
  [/^SyntaxError: unterminated triple-quoted string/, () => 'A """ (three quotes) was opened but not closed.'],
  [/^SyntaxError: invalid syntax\. Maybe you meant '==' or ':=' instead of '='\?/, () => 'To compare two things in an if or while, use == (two equals signs). A single = puts a value into a variable.'],
  [/^SyntaxError: cannot assign to (.+?) here\. Maybe you meant '==' instead of '='\?/, () => 'To compare two things use == (two equals signs). A single = puts a value into a variable.'],
  [/^SyntaxError: Missing parentheses in call to 'print'/, () => 'In Python 3, print needs brackets: print("hello").'],
  [/^SyntaxError: invalid character '(.)'/, (m) => `The character ${m[1]} isn't allowed in code. It often comes from copying from a document: retype quotes as " or ' and dashes as -.`],
  [/^SyntaxError: (EOL|EOF) while scanning/, () => 'Some text or bracket is not closed before the end of the line or file.'],
  [/^SyntaxError: unexpected EOF while parsing|^SyntaxError: incomplete input/, () => 'Python reached the end of the file while something was still open: a bracket, a quote, or a block with nothing in it.'],
  [/^SyntaxError: 'return' outside function/, () => 'return can only be used inside a function (a def). Check the indentation: is this line inside the def?'],
  [/^SyntaxError:/, () => "Python couldn't understand how this line is written. Look at the ^ marker: the mistake is there or just before it (a missing bracket, colon, comma or quote)."],
  [/^IndentationError: expected an indented block/, () => 'After a line ending in a colon ( : ), the next lines must be indented (moved right with Tab or 4 spaces).'],
  [/^IndentationError: unexpected indent/, () => "This line is indented (moved right) but it shouldn't be. Line it up with the lines around it."],
  [/^IndentationError: unindent does not match/, () => "This line's indentation doesn't line up with any block above it. Use the same number of spaces (usually 4) for each level."],
  [/^TabError/, () => "This file mixes Tabs and spaces for indentation. Use only one of them (the editor's Tab key adds spaces)."],
  [/^TypeError: can only concatenate str \(not "(.+?)"\) to str/, (m) => `You tried to join text and a ${m[1] === 'int' || m[1] === 'float' ? 'number' : m[1]} with +. To show them together, turn the number into text with str(...) or use an f-string: f"Score: {score}". To do maths with text from input(), turn the text into a number first: int(age) + 1.`],
  [/^TypeError: unsupported operand type\(s\) for ([+\-*/]+): '(int|float)' and 'str'/, () => 'You tried to do maths with a number and some text. input() always gives text: use int(input(...)) or float(input(...)) to get a number.'],
  [/^TypeError: unsupported operand type\(s\) for ([+\-*/]+): 'str' and '(int|float)'/, () => 'You tried to do maths with some text and a number. If the text holds a number, change it with int(...) or float(...).'],
  [/^TypeError: '(.+?)' object is not callable/, (m) => `You put brackets ( ) after something that is a ${m[1]}, not a function. Did you use the same name for a variable and a function, or forget a * for multiplying?`],
  [/^TypeError: '(.+?)' object is not subscriptable/, (m) => `You used [ ] on a ${m[1]}, which doesn't have items inside it. Check what this variable really holds.`],
  [/^TypeError: (.+?)\(\) missing (\d+) required positional argument/, (m) => `${m[1]}() needs more values in its brackets: ${m[2]} more. Look at its def line to see what it needs.`],
  [/^TypeError: (.+?)\(\) takes (\d+) positional arguments? but (\d+) (was|were) given/, (m) => `${m[1]}() was given ${m[3]} values but it takes ${m[2]}. If it is a method in a class, remember self as the first parameter.`],
  [/^TypeError: '(<|>|<=|>=)' not supported between instances of '(.+?)' and '(.+?)'/, (m) => `You compared a ${m[2]} with a ${m[3]}. Turn them into the same type first (for example int(...) for numbers typed with input()).`],
  [/^ValueError: invalid literal for int\(\) with base 10: '(.*)'/, (m) => `int() can only turn whole-number text into a number, and "${m[1]}" isn't one. Check what was typed, or use float() for decimals.`],
  [/^ValueError: could not convert string to float: '(.*)'/, (m) => `float() can't turn "${m[1]}" into a number. Check what was typed.`],
  [/^ValueError: too many values to unpack/, () => 'There are more values than variables on the left of =. Make the counts match.'],
  [/^ValueError: not enough values to unpack/, () => 'There are fewer values than variables on the left of =. Make the counts match.'],
  [/^IndexError: list index out of range/, () => "You asked for an item number the list doesn't have. Lists start at 0, so a list of 3 items has 0, 1 and 2. Check len(...) and your loop's range."],
  [/^IndexError: string index out of range/, () => "You asked for a character position the text doesn't have. Positions start at 0 and stop at len(text) - 1."],
  [/^KeyError: (.+)/, (m) => `The dictionary has no key ${m[1]}. Check the spelling, or use .get(${m[1]}) to get None instead of an error.`],
  [/^AttributeError: '(.+?)' object has no attribute '(.+?)'/, (m) => `A ${m[1]} doesn't have "${m[2]}". Check the spelling, or whether the variable holds what you think it does.`],
  [/^AttributeError: module '(.+?)' has no attribute '(.+?)'/, (m) => `The ${m[1]} module has no "${m[2]}". Check the spelling. If you named one of your own files ${m[1]}.py, rename it: Python imports your file instead.`],
  [/^ZeroDivisionError/, () => 'You divided by zero, which has no answer. Check the number you divide by is not 0 (an if can test it first).'],
  [/^ModuleNotFoundError: No module named '(.+?)'/, (m) => `There's no module called "${m[1]}" here. Check the spelling. If it's a package from the internet, install it in the terminal with: pip install ${m[1]}`],
  [/^ImportError: cannot import name '(.+?)'/, (m) => `"${m[1]}" isn't in that module. Check the spelling and capital letters.`],
  [/^RecursionError/, () => 'A function kept calling itself without stopping. It needs a case where it returns without calling itself again.'],
  [/^UnboundLocalError: .*'(.+?)'/, (m) => `Inside this function, "${m[1]}" is used before it gets a value. If it's a variable from outside the function, pass it in as a parameter (or use global ${m[1]}).`],
  [/^FileNotFoundError: .*'(.+?)'/, (m) => `There's no file "${m[1]}". Check the name and folder in the Files list. Paths are relative to the folder the program runs in.`],
  [/^EOFError/, () => 'input() was waiting for typing but the input ended. Run the program again and type your answer in the terminal.'],
  [/^KeyboardInterrupt/, () => 'The program was stopped (Ctrl+C or ■ Stop).'],
  [/^OverflowError/, () => 'A number got too big for Python to handle. Check for a calculation that grows very fast.'],
  [/^AssertionError/, () => 'An assert check failed: something the program expected to be True was False.'],
];

const JS = [
  [/ReferenceError: (.+?) is not defined/, (m) => `JavaScript doesn't know "${m[1]}". Check the spelling and capital letters, and that you made it with let, const or function first.`],
  [/TypeError: (.+?) is not a function/, (m) => `"${m[1]}" isn't a function, so it can't be called with ( ). Check the spelling, or what the variable holds.`],
  [/TypeError: Cannot read propert(y|ies) of (undefined|null)/, (m) => `Something is ${m[2]} where an object was expected. Check the variable before the dot has a value (and that the element or item really exists).`],
  [/TypeError: Assignment to constant variable/, () => 'A const variable can\'t be given a new value. Use let if it needs to change.'],
  [/SyntaxError: Unexpected token/, () => "JavaScript found a character it didn't expect. Check brackets { } ( ) [ ], commas and quotes near that line."],
  [/SyntaxError: Unexpected end of input/, () => 'The file ended while a bracket { ( [ was still open.'],
  [/SyntaxError: Invalid or unexpected token/, () => 'There is a character that isn\'t allowed, often a missing or curly quote.'],
  [/RangeError: Maximum call stack size exceeded/, () => 'A function kept calling itself without stopping.'],
];

/** A plain-English explanation of the last error in `output`, or null. */
export function explainError(output, lang = 'python') {
  const lines = String(output || '').replace(/\x1b\[[0-9;]*m/g, '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const list = lang === 'python' ? PY : JS;
  for (let i = lines.length - 1; i >= Math.max(0, lines.length - 6); i--) {
    for (const [re, fn] of list) {
      const m = re.exec(lines[i]);
      if (m) return fn(m);
    }
  }
  return null;
}
