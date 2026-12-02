// The help robot's answers. It runs in the browser and matches questions to
// these stored answers by their words; nothing is sent anywhere.
//
// To add or change an answer, edit FAQ below: `keys` are words or phrases a
// question might contain (longer phrases count for more), `a` is the answer
// (Markdown). `public: true` answers are also used on the sign-in page.

const FAQ = [
  {
    public: true,
    q: 'What is ClassCode?',
    keys: ['what is classcode', 'what is this', 'classcode', 'what does it do', 'about', 'what can i do', 'website', 'site', 'app'],
    a: "**ClassCode** is an online coding classroom for SISB's coding CCA. You write and run code right in your web browser: each student has their own **workspace** with a code editor (like VS Code), a terminal, and a preview for web pages. Nothing to install.\n\nTeachers set work, share learning materials, help you live in your workspace, and mark your work.",
  },
  {
    public: true,
    q: 'How do I create an account?',
    keys: ['create an account', 'create account', 'sign up', 'signup', 'register', 'new account', 'make an account', 'new student', 'join classcode'],
    a: 'Students: on the sign-in page press **Create an account**, then type your name, your email and a password (at least 8 characters).\n\nOr press **Continue with Google** to use your Google account (your school `@sisbschool.com` account works too).\n\nAfter that, type the **class code** your teacher gives you and press **Join class**.',
  },
  {
    public: true,
    q: 'How do I sign in?',
    keys: ['sign in', 'signin', 'log in', 'login', 'logon', 'log on', 'cant get in', "can't get in", 'enter', 'access my account', 'wrong password', 'incorrect password', 'invalid login'],
    a: 'Type your **email** and **password** and press **Sign in**. If you made your account with Google, press **Continue with Google** instead.\n\n"Wrong email or password"? Check the email is typed correctly, then try **Forgot password?** under the password box.',
  },
  {
    public: true,
    q: 'I forgot my password',
    keys: ['forgot', 'forget', 'forgotten', 'reset password', 'reset my password', 'new password', 'change password', 'lost password', 'password'],
    a: 'Press **Forgot password?** under the password box, type your email and press **Send reset link**. Open the email (check your spam folder) and choose a new password.\n\nIf you sign in with Google, you don\'t need a ClassCode password: just press **Continue with Google**.',
  },
  {
    public: true,
    q: 'How do I use Google to sign in?',
    keys: ['google', 'gmail', 'continue with google', 'school account', 'sisbschool'],
    a: 'Press **Continue with Google** on the sign-in page and pick your Google account (your `@sisbschool.com` account works). The first time, a student account is made for you. If you already have a ClassCode account with the same email, Google signs you into that one.',
  },
  {
    public: true,
    q: 'How do I join my class?',
    keys: ['join', 'class code', 'join code', 'join a class', 'join my class', 'code from teacher', 'no class found', 'enroll', 'add class'],
    a: 'After you sign in you\'ll see **My classes**. Type the **class code** your teacher gives you in the box and press **Join class**.\n\n"No class found with that code"? Check the code with your teacher (capitals and spaces don\'t matter). If your teacher added you by email, you join automatically the first time you sign in.',
  },
  {
    public: true,
    q: "I'm a teacher. How do I get an account?",
    keys: ['teacher account', 'i am a teacher', "i'm a teacher", 'im a teacher', 'teacher', 'staff', 'admin', 'administrator', 'invite'],
    a: "Teacher accounts are made by the school's ClassCode **admin**. You'll get an email with a link to set your password. (If you sign up on the website yourself, you get a *student* account.) Ask the admin if your invite hasn't arrived, and check your spam folder.",
  },
  {
    public: true,
    q: 'Which coding languages can I use?',
    keys: ['language', 'languages', 'python', 'javascript', 'java', 'html', 'css', 'c++', 'what can i code', 'typescript', 'sql', 'lua'],
    a: 'These **run** in ClassCode: **Python** (with `pip install`), **JavaScript** and **TypeScript** (`node`, `npm install`), **HTML/CSS/JS web pages**, **Markdown**, **SQL** (SQLite), **Lua** and shell scripts.\n\nJava, C, C++, C#, Go, Rust and others can be written and saved, but not run here.',
  },
  {
    public: true,
    q: 'Which browser should I use?',
    keys: ['browser', 'chrome', 'safari', 'firefox', 'edge', 'ipad', 'phone', 'mobile', 'tablet', 'chromebook', 'computer'],
    a: "ClassCode works best in **Chrome** or **Edge** on a laptop or desktop. Python's `input()` may not work in Firefox or Safari. Phones and tablets can open it, but a keyboard and bigger screen make coding much easier.",
  },
  {
    public: true,
    q: 'Do I need to install anything? Is it free?',
    keys: ['install', 'download', 'free', 'cost', 'pay', 'price'],
    a: 'No installing: ClassCode runs in your web browser. It is free for students in the class.',
  },
  {
    public: true,
    q: 'Is my work private?',
    keys: ['privacy', 'private', 'who can see', 'data', 'safe', 'secure', 'terms'],
    a: 'Only you, your teachers and the school admins can see your work. Other students can\'t. The **Privacy Policy** and **Terms of Service** are linked at the bottom of the sign-in box.',
  },
  {
    public: true,
    q: 'Why did my workspace close?',
    keys: ['closed', 'close', 'closes', 'timed out', 'timeout', 'expired', 'inactive', 'reopen', 'kicked out', 'logged out'],
    a: "A workspace closes after **60 minutes** with no typing or clicking. Your files are saved: press **Reopen workspace** (or **Open workspace** on your dashboard) to carry on.",
  },
  {
    q: 'How do I run my code?',
    keys: ['run', 'run my code', 'execute', 'start my program', 'play button', 'how to run', 'output'],
    a: 'Open the file and press **▶ Run** at the top (or **Ctrl+Enter**). The output shows in the **terminal** at the bottom. You can also type a command in the terminal, like `python main.py` or `node app.js`.\n\nTo run a whole folder, select the folder and press **Run** (it runs `main.py`, `index.html` or `main.js` inside it).',
  },
  {
    q: 'How do I make a new file or folder?',
    keys: ['new file', 'create file', 'make a file', 'add file', 'new folder', 'create folder', 'folder', 'rename', 'delete file'],
    a: 'In the **Files** tab, press **＋** for a new file or **📁** for a new folder (give it a name like `game.py`). **✎** renames and **🗑** deletes the selected file. You can also use the terminal: `touch notes.txt`, `mkdir project`.',
  },
  {
    q: 'How do I add pictures?',
    keys: ['image', 'picture', 'photo', 'upload', 'jpg', 'png', 'img'],
    a: 'Press **⬆** in the Files tab (or drag pictures onto the file list). Then use them in a web page with `<img src="cat.jpg">`. Pictures can be up to about 2 MB.',
  },
  {
    q: 'How do I see my web page?',
    keys: ['preview', 'web page', 'webpage', 'html page', 'see my website', 'show my page'],
    a: 'Open your `.html` file and press **▶ Run** or **Preview**: the page appears on the right. It updates as you type.',
  },
  {
    q: 'How do I install a package (pip / npm)?',
    keys: ['pip', 'npm', 'package', 'module', 'library', 'import', 'modulenotfounderror', 'no module named', 'numpy', 'pandas'],
    a: 'In the terminal type `pip install NAME` for Python, or `npm install NAME` for JavaScript. Then `import` it in your code. Packages that need a real computer (like web servers or database drivers) don\'t work in the browser.',
  },
  {
    q: 'Is my work saved?',
    keys: ['save', 'saved', 'saving', 'lost my work', 'lost my code', 'undo', 'restore', 'old version', 'history', 'deleted'],
    a: 'Yes, files **save automatically** as you type (the bottom bar says "All changes saved"). Lost something? Select the file and press **🕘** to see earlier versions and restore one. **⬇** downloads your whole workspace.',
  },
  {
    q: 'How do I hand in an assignment?',
    keys: ['hand in', 'handin', 'submit', 'turn in', 'assignment', 'homework', 'due', 'deadline', 'unsubmit', 'work tab'],
    a: 'Open the **Work** tab in your workspace and click the assignment:\n1. **▶ Start** gets the folder and starter files.\n2. **✔ Run checks** (if there are any) tests your program.\n3. **⬆ Hand in** sends it to your teacher.\n\nMade a mistake? **↩ Unsubmit**, fix it, and hand in again. Quizzes are done on the assignment page (**Do the quiz**).',
  },
  {
    q: 'Where are my marks?',
    keys: ['mark', 'marks', 'grade', 'grades', 'score', 'feedback', 'result', 'comments'],
    a: 'You see your mark and feedback after your teacher **returns** the work: in the **Work** tab, and on **📝 Assignments** on your dashboard. Comments on your code show as lines with a **blue mark** in the editor (point at them to read).',
  },
  {
    q: 'Where are the learning materials?',
    keys: ['material', 'materials', 'notes', 'slides', 'learn', 'lesson', 'worksheet', 'resources'],
    a: "Your teacher's notes, links and files are in the **Learn** tab of your workspace, and under **📚 Materials** on your dashboard. Code files can go straight into your files with **＋ Add to my files**. (They're hidden during a test.)",
  },
  {
    q: 'How do I get help from my teacher?',
    keys: ['help', 'teacher help', 'ask teacher', 'ask a teacher', 'stuck', 'raise hand', 'hand', 'need help'],
    a: 'Press **✋ Ask for help** at the top to raise your hand, or use **🙋 Ask a teacher** in this Help tab to write what you need. Your teacher sees it straight away and replies here.',
  },
  {
    q: 'My screen is locked / there is a timer',
    keys: ['locked', 'lock', 'cant type', "can't type", 'frozen', 'timer', 'test mode', 'eyes on'],
    a: 'Your teacher can **lock** all screens (look up and listen!), run a **timer**, or turn on **test mode** (learning materials are hidden). It unlocks when your teacher says so. Your work is safe.',
  },
  {
    q: 'What does IndentationError mean?',
    keys: ['indentationerror', 'indentation', 'indent', 'unexpected indent', 'expected an indented block'],
    a: "Python uses **spaces at the start of lines** to group code. After a line ending in `:` (like `if`, `for`, `def`), the next lines must be indented (4 spaces). Lines in the same block must line up exactly.\n\n```python\nfor i in range(3):\n    print(i)   # indented\n```",
  },
  {
    q: 'What does SyntaxError mean?',
    keys: ['syntaxerror', 'syntax error', 'invalid syntax', 'unexpected eof', 'eol while scanning', 'unterminated string'],
    a: "Python couldn't read a line. Look at the line number in the error (and the line above it). Common causes:\n- a missing `:` after `if`, `for`, `while`, `def`\n- a missing `)` or `\"`\n- `=` where you meant `==` in an `if`",
  },
  {
    q: 'What does NameError mean?',
    keys: ['nameerror', 'is not defined', 'not defined', 'undefined', 'referenceerror'],
    a: "You used a name Python doesn't know yet. Check the **spelling and capitals** (`Score` is not `score`), that you made the variable **before** using it, and that text is in quotes (`print(\"hello\")`, not `print(hello)`).",
  },
  {
    q: 'What does TypeError mean?',
    keys: ['typeerror', 'can only concatenate', 'unsupported operand', 'not callable', 'str and int', 'must be str'],
    a: "You mixed types that don't go together, often text and numbers. `input()` always gives text: use `int(input())` for whole numbers. To join a number into text use `str(n)` or an f-string: `print(f\"You scored {n}\")`.",
  },
  {
    q: 'What does ValueError mean?',
    keys: ['valueerror', 'invalid literal', 'could not convert'],
    a: 'A value was the wrong kind, often `int()` given text that isn\'t a number (like `int("five")` or an empty answer). Check what was typed, or what the input contains.',
  },
  {
    q: 'My program is stuck / never ends',
    keys: ['stuck', 'infinite loop', 'never ends', 'not stopping', 'frozen program', 'keeps running', 'loop forever', 'stop'],
    a: 'Press **■ Stop** (or **Ctrl+C** in the terminal). Then check your loop: does something change each time so the `while` condition becomes false? Is the program waiting for you to type an answer with `input()`?',
  },
  {
    q: 'Keyboard shortcuts',
    keys: ['shortcut', 'shortcuts', 'keyboard', 'ctrl', 'hotkey'],
    a: '**Ctrl+Enter** run · **Ctrl+S** save · **Ctrl+P** open a file · **Ctrl+Shift+F** search · **Ctrl+/** comment lines · **Shift+Alt+F** tidy code · **Alt+Z** wrap lines. Press **⌨ Shortcuts** at the bottom for the full list.',
  },
];

export const PUBLIC_TOPICS = ['What is ClassCode?', 'How do I create an account?', 'How do I join my class?', 'I forgot my password', "I'm a teacher. How do I get an account?"];
export const STUDENT_TOPICS = ['How do I run my code?', 'How do I hand in an assignment?', 'Is my work saved?', 'What does SyntaxError mean?'];

const norm = (t) =>
  ` ${String(t || '')
    .toLowerCase()
    .replace(/[’']/g, "'")
    .replace(/[^a-z0-9+#' ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()} `;

/** The best stored answer for a question (Markdown). */
export function answer(question, { signedIn = true } = {}) {
  const t = norm(question);
  if (/^ (hi|hello|hey|hii|good (morning|afternoon)|sawasdee|sawatdee)\b/.test(t) && t.split(' ').length <= 5) {
    return `Hello! 👋 Ask me something like ${(signedIn ? STUDENT_TOPICS : PUBLIC_TOPICS).slice(0, 2).map((q) => `"${q}"`).join(' or ')}.`;
  }
  if (/\b(thanks|thank you|thx|ty|ok|okay|cool|great)\b/.test(t) && t.split(' ').length <= 6) return "You're welcome! 😊";
  let best = null;
  let bestScore = 0;
  for (const f of FAQ) {
    if (!signedIn && !f.public) continue;
    let score = 0;
    for (const k of f.keys) if (t.includes(norm(k))) score += k.split(' ').length * 2 + (k.length > 6 ? 1 : 0);
    if (norm(f.q) === t) score += 50;
    if (score > bestScore) {
      bestScore = score;
      best = f;
    }
  }
  if (best) return `**${best.q}**\n\n${best.a}`;
  const topics = (signedIn ? FAQ : FAQ.filter((f) => f.public)).slice(0, 8).map((f) => `- ${f.q}`).join('\n');
  return signedIn
    ? `Sorry, I don't have an answer for that. 🤖 Try **🙋 Ask a teacher** above: your teacher will reply here.\n\nI can answer things like:\n${topics}`
    : `Sorry, I can only answer simple questions about using ClassCode. 🤖 For anything else, ask your teacher.\n\nTry one of these:\n${topics}`;
}
