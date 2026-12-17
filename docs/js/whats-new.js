// 🆕 What's new: the newest coding and website features, newest first, each with a link to try it.
// Opened from the CS labs page (#/whats-new). Add a line at the top of NEWS when a feature ships.
import { h } from './assignments.js';

/** [date, icon, name, what it does, link]. Newest first. */
export const NEWS = [
  ['2026-12-17', '⚡', 'Faster screen sharing on TVs', 'Shared screens are smaller and quicker, and the board app (2.4.4) skips pictures it falls behind on. It also no longer crashes when closed on Android 14, and can show a shared screen over other apps.', ''],
  ['2026-12-17', '🔄', 'The board app updates itself', 'From version 2.4.3 the ClassCode board app checks for a new version every 6 hours and installs it by itself (Android 12 and newer), waiting while a screen is being shared. There is a switch to turn it off and a Check for updates button.', ''],
  ['2026-12-17', '📦', 'Install APK and APKM files on the board', 'The ClassCode board app (2.4.2) can install an APK, or an APKM bundle a TV can\'t open by itself, from a downloaded file or a link. Android asks before each install.', ''],
  ['2026-12-17', '📺', 'Share your screen to a Google TV', 'The ClassCode board app (2.4.1) can show a teacher\'s shared screen while it is open, even on TVs that won\'t turn on the Remote switch.', ''],
  ['2026-12-14', '⌨', 'Use ClassCode with just the keyboard', 'Press Tab for a Skip to main content link on every page. The file list, editor tabs, search results, flowcharts, bug hunts, bingo cards and lab grids now work with Tab, Enter and Space, and Escape closes dialog boxes.', ''],
  ['2026-12-14', '🎉', 'Party games: draw and guess, and a quiz race', 'Owners open classcode.net/party and put the lobby on the TV. Players scan the QR code and type a name. In 🎨 Draw and guess one player draws a secret word on their phone while everyone else races to guess it. In 🧠 Quiz race everyone answers history, maths, Christmas and coding questions on their phones, and faster right answers score more.', ''],
  ['2026-12-14', '🖥', 'Share your screen to the smartboard', 'Teachers open classcode.net/remote on a computer, sign in, type the board\'s code and press Share my screen. It fills the board until they stop. Needs the latest board app.', ''],
  ['2026-12-14', '🎱', 'Number bingo', 'Owners run a bingo game at classcode.net/bingo: open a lobby where players’ names pop up as they join, press Start, call numbers, end a game or start again from any game number, open a 📺 big-screen page on the TV (no sign-in, no controls), print a different card for every guest, and watch the automatic leaderboard rank everyone live and record wins by itself. Players need no account: they scan the QR code or type the game code, type their name and play on their phone, or link their printed card.', ''],
  ['2026-12-14', '🔗', 'SQL joins lab', 'See which rows INNER, LEFT and RIGHT JOIN keep, and where NULL appears.', '#/labs/joins'],
  ['2026-12-14', '🧮', 'Functions and scope', 'In the classes lab: local and global variables, return and None.', '#/labs/classes'],
  ['2026-12-14', '📦', 'Tuples and unpacking', 'In the lists lab: x, y = point, swapping and *rest.', '#/labs/lists'],
  ['2026-12-14', '⚡', 'List comprehensions', 'In the lists lab: one-line lists with if, map and filter.', '#/labs/lists'],
  ['2026-12-14', '🔢', 'enumerate and zip', 'In the loops lab: index and item together, and two lists side by side.', '#/labs/loops'],
  ['2026-12-14', '🧮', 'Counting with a dictionary', 'In the dictionaries lab: count votes and letters, and Counter.', '#/labs/dicts'],
  ['2026-12-14', '🗂', 'JSON and CSV', 'In the files lab: the same data written both ways and read back.', '#/labs/files'],
  ['2026-12-14', '🧪', 'Test your own function', 'In the exceptions lab: one assert per line, and which tests pass.', '#/labs/exceptions'],
  ['2026-12-14', '🗺', 'CSS grid areas', 'In the CSS layout lab: name the parts of a page and draw the layout.', '#/labs/layout'],
  ['2026-12-14', '✨', 'CSS transitions', 'In the CSS layout lab: duration and easing on a box you hover.', '#/labs/layout'],
  ['2026-12-13', '✏️', 'AI helper makes files in the model workspace', 'Teachers can ask the AI helper in a model workspace (or their own) to make or change files, and undo it.', ''],
  ['2026-12-13', '📄', 'PDFs and saving code in the AI helper', 'Teachers and owners can add a PDF to the AI helper and save code from its answers as a file.', ''],
  ['2026-12-13', '✨', 'AI helper on the teachers\' main page', 'Teachers open ✨ AI helper from the bottom corner of their main page to ask for examples, exercises and marking guides.', ''],
  ['2026-12-13', '✨', 'AI helper', "In the workspace's Help tab: ask an AI about your code or an error and get hints. Students have 30,000 AI tokens a day, teachers 60,000.", ''],
  ['2026-12-13', '🧩', 'Classes lab', 'Make objects from a class and watch their attributes change, step by step.', '#/labs/classes'],
  ['2026-12-13', '🔐', 'Input validation lab', 'Presence, type, range, length and format checks, and boundary test data.', '#/labs/validate'],
  ['2026-12-13', '🗺', 'Sitemap checker', 'Plan a site’s links and find orphan pages and broken links.', '#/labs/sitemap'],
  ['2026-12-13', '🌐', 'Web page speed lab', 'How file sizes and the connection change how long a page takes to load.', '#/labs/pagespeed'],
  ['2026-12-13', '📍', 'CSS position', 'In the CSS layout lab: static, relative, absolute, fixed and sticky on a box you move.', '#/labs/layout'],
  ['2026-12-13', '🤔', 'Truthy and falsy', 'In the types lab: what if treats as True or False, and or for defaults.', '#/labs/types'],
  ['2026-12-13', '🔀', 'Sort by key', 'In the lists lab: sorted() with key=, lambda and reverse=True.', '#/labs/lists'],
  ['2026-12-13', '📝', 'Docstrings', 'In the strings lab: comments, docstrings and help() on your own function.', '#/labs/strings'],
  ['2026-12-13', '🎲', 'random module', 'In the loops lab: randint, choice, shuffle and seed.', '#/labs/loops'],
  ['2026-12-13', '✅', 'Testing with assert', 'In the exceptions lab: assert checks a function, and AssertionError when it fails.', '#/labs/exceptions'],
  ['2026-12-13', '⚖', 'Which CSS rule wins?', 'In the selectors game: two selectors scored by specificity, and which one styles the tag.', '#/labs/selectors'],
  ['2026-12-13', '⌨', 'Tab order and semantic HTML', 'In the HTML tree lab: the order the Tab key visits your page, and tips for header, nav, main and footer.', '#/labs/html'],
  ['2026-12-13', '▦', 'Sets and 2D lists', 'In the lists lab: a Venn diagram for set operations, and grid[row][col] on a grid.', '#/labs/lists'],
  ['2026-12-13', '🧵', 'f-strings', 'In the strings lab: widths, decimals and alignment on a ruler.', '#/labs/strings'],
  ['2026-12-13', '🗂', 'Files lab', 'Write, append and read a pretend file step by step.', '#/labs/files'],
  ['2026-12-13', '🐍', 'Exceptions lab', 'See which lines run in try, except, else and finally.', '#/labs/exceptions'],
  ['2026-12-13', '📖', 'Dictionaries lab', 'Keys and values drawn as a table, with methods run in real Python.', '#/labs/dicts'],
  ['2026-12-13', '🔁', 'Loops lab', 'range() on a number line, nested loops on a grid, and a quiz.', '#/labs/loops'],
  ['2026-12-12', '⏳', 'Async JavaScript lab', 'Guess the order setTimeout, promises and await print, then watch the event loop step by step.', '#/labs/async'],
  ['2026-12-12', '🔍', 'Search and share preview', 'Check my page now shows how the page looks in a search result and when its link is shared, with tips.', ''],
  ['2026-12-12', '🧨', 'Cross-site scripting demo', 'In the SQL playground: post a comment that would run code, then fix it by escaping.', '#/labs/sql'],
  ['2026-12-12', '📦', 'Box model tab', 'In the CSS layout lab: drag margin, border and padding and see content-box against border-box.', '#/labs/layout'],
  ['2026-12-12', '⏱', 'Big-O of your own code', 'In the algorithm speed lab: run your Python for growing n, count the steps and get a guess at its order.', '#/labs/speed'],
  ['2026-12-12', '🎯', 'CSS selectors game', 'Write a selector that picks exactly the highlighted tags, over 10 levels.', '#/labs/selectors'],
  ['2026-12-12', '📁', 'File paths lab', 'Relative and absolute paths on a pretend website folder, so links and pictures stop breaking.', '#/labs/paths'],
  ['2026-12-12', '📋', 'JSON as a table', 'In the HTTP lab: any JSON reply shown as a table you can sort.', '#/labs/http'],
  ['2026-12-12', '🏷', 'Types and casting lab', 'See the type of any Python value and what int(), float(), str() and bool() turn it into.', '#/labs/types'],
  ['2026-12-12', '📚', 'Lists lab', 'Python list methods drawn as boxes, with indexes and what each method gives back.', '#/labs/lists'],
  ['2026-12-12', '🔤', 'Strings lab', 'Python string methods to try, and slicing with positive and negative indexes drawn on the letters.', '#/labs/strings'],
  ['2026-12-12', '🌿', 'More Git challenges', 'Unstage a file, delete a merged branch, and merge two branches into main.', '#/labs/git'],
  ['2026-12-12', '✨', 'Smooth motion', 'Small animations on every page: ticks, ripples, shakes on errors and confetti when all checks pass.', ''],
  ['2026-12-12', '🖱', 'JavaScript events lab', 'See events as they fire, with their facts, addEventListener code and bubbling.', '#/labs/events'],
  ['2026-12-12', '🧾', 'Form builder lab', 'Write a form and see exactly what it sends with GET or POST.', '#/labs/forms'],
  ['2026-12-12', '🍪', 'Cookies and sessions lab', 'A pretend login that shows the cookie and why session ids are safer.', '#/labs/cookies'],
  ['2026-12-12', '🔧', 'Bitwise lab', 'AND, OR, XOR, NOT and shifts on clickable bits, plus flags and masks.', '#/labs/bitwise'],
  ['2026-12-12', '♿', 'Accessibility checks', 'Check my page now points out missing alt text, labels and low-contrast text.', ''],
  ['2026-12-12', '💉', 'SQL injection demo', 'In the SQL playground: break a pretend login, then fix it.', '#/labs/sql'],
  ['2026-12-11', '🌿', 'Git playground', 'Real Git commands drawn as a picture of commits and branches.', '#/labs/git'],
  ['2026-12-11', '📡', 'HTTP and JSON lab', 'Send requests to a pretend school API and read the replies.', '#/labs/http'],
  ['2026-12-11', '📱', 'Device preview sizes', 'See a web page as a phone, tablet or laptop would show it.', ''],
];

export function whatsNewView({ page }) {
  const days = [...new Set(NEWS.map((n) => n[0]))];
  const nice = (d) => new Date(`${d}T12:00:00`).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });
  return page(
    h('h2', {}, '🆕 What’s new'),
    h('p', {}, h('a', { href: '#/labs' }, '← CS labs')),
    h('p', { class: 'muted' }, 'The newest coding and website features in ClassCode, newest first.'),
    ...days.map((d) =>
      h('section', { class: 'card wn-day' },
        h('h3', {}, nice(d)),
        h('ul', { class: 'wn-list' }, NEWS.filter((n) => n[0] === d).map(([, icon, name, text, link]) =>
          h('li', {}, h('span', { class: 'wn-icon', 'aria-hidden': 'true' }, icon), h('div', {}, link ? h('a', { href: link }, h('b', {}, name)) : h('b', {}, name), h('div', { class: 'muted small' }, text))))))),
  );
}
