// Features a school or CCA can switch off (School settings). Everything is on
// unless the school's admins turn it off; classes that don't belong to a school
// or CCA have everything on. Switching a feature off hides it in the app.

export const FEATURES = [
  ['assignments', '📝 Assignments, quizzes & gradebook', 'The Work tab, handing in, marking, and the exercise library.'],
  ['materials', '📚 Learning materials', 'Notes, links and files for each class (the Learn tab).'],
  ['viewonly', '🔒 View-only learning files', 'Students open learning files (PDFs, pictures, videos) in the browser only, with no download button. Teachers can still download them.'],
  ['present', '📽 Present mode', 'Teachers show PDFs, pictures and notes full screen on the board, page by page, with a pen to write on worksheets.'],
  ['documents', '✍️ Documents to sign', 'Agreements and forms students sign on their phone or iPad.'],
  ['help', '🙋 Help robot & Ask a teacher', 'The Help tab and help requests on the class page.'],
  ['hand', '✋ Raise hand', 'The "Ask for help" button in the workspace.'],
  ['messages', '📢 Class messages', 'Messages from the teacher that pop up for the class.'],
  ['email', '✉ Email students', 'Teachers emailing students from their Gmail.'],
  ['controls', '🎛 Class controls', 'Lock screens, test mode and the timer.'],
  ['attendance', '🗓 Attendance', 'Who opened their workspace on which day.'],
  ['invites', '👥 Add students by email', 'Adding students by email or a CSV list, as well as join codes.'],
  ['history', '🕘 Code history', 'Earlier versions of each file, replay and restore.'],
  ['blocks', '🧩 Block coding', 'Drag-and-drop block programs that make Python.'],
  ['screen', '📺 Show my screen', "Teachers showing their editor on students' screens."],
  ['badges', '🏅 Badges & points', 'Badges and points students earn, and the class leaderboard.'],
  ['reports', '📄 Progress reports', 'Printable reports for each student.'],
  ['publish', '🌐 Publish websites', 'Students publishing web pages to their own link, and the class gallery.'],
  ['polls', '📊 Live polls', 'Quick questions that pop up on students\' screens during a lesson.'],
  ['calendar', '🗓 Session calendar', 'The dates and times each class meets, shown to students.'],
  ['lessons', '🪜 Step-by-step lessons', 'Lessons students follow one step at a time in their workspace, with code checks.'],
  ['peerreview', '🤝 Peer review', "Students giving kind, useful feedback on classmates' handed-in work."],
  ['hackathon', '🏁 Hackathons', 'Timed team challenges with projects and class voting.'],
  ['pairs', '👥 Pair programming', "Teachers pair students, who can then code together in each other's workspace."],
  ['family', '👪 Family view', 'Students sharing a private, read-only progress page with their family.'],
  ['github', '🐙 Download for GitHub', 'Downloading a project laid out for GitHub, with a README and steps to upload it.'],
  ['watch', '👀 Watch the class', "Teachers seeing every student's latest code at once, live."],
  ['similarity', '🔍 Check for copied work', 'Comparing handed-in work to find pairs that look very alike.'],
  ['seating', '🪑 Seating plan', 'A classroom map showing who is online and who has a hand up.'],
  ['picker', '🎲 Name picker & groups', 'Picking a random student and making random groups.'],
  ['templates', '🧱 Project templates', 'Starter projects (games, websites, quizzes) in the exercise library.'],
  ['debugging', '🐞 Fix the bug', 'Broken programs for students to debug, in the exercise library.'],
  ['explain', '💡 Explain my error', 'A plain-English explanation under Python and JavaScript errors in the terminal ("You tried to join text and a number…").'],
  ['codehints', '🔎 Code hints', 'Wavy underlines in the editor for common beginner mistakes, like a missing colon or = instead of ==, before running.'],
  ['turtle', '🐢 Turtle drawing', 'Python turtle graphics (import turtle) drawn next to the code, with Save picture.'],
  ['exittickets', '🎟 Exit tickets', 'A quick end-of-lesson check: how confident each student feels (1 to 5), one thing they learned and a question they still have.'],
  ['hintladder', '🪜 Hint ladder', 'Hints a teacher writes for an assignment, which students reveal one at a time. The gradebook shows how many each student used.'],
  ['quiztimer', '⏱ Timed & shuffled quizzes', 'A time limit on a quiz (handed in automatically when time is up) and a different question order for each student.'],
  ['daily', '🔥 Daily challenge', 'A short "what does this print?" puzzle every day on the student home page, with streaks, points and a badge.'],
  ['journal', '📓 Journal & goals', 'A private journal for each class, where students write reflections and set goals with a progress bar. Teachers can read them and reply.'],
  ['kudos', '🙌 Kudos', 'Students thanking classmates for help, ideas, kindness, teamwork or effort (3 a day), with points and a 🤝 Helper badge.'],
  ['spotlight', '🌟 Spotlight', "Teachers showing off one student's published project on every class card."],
  ['portfolio', '🗂 Portfolio', 'A printable page of everything a student has published, handed in and earned.'],
  ['sound', '🎵 Sound & music', 'Python programs playing notes, tunes and tones (import sound) and saying text out loud.'],
  ['pyui', '🪟 Python apps', 'Python programs making a simple app window with buttons, text boxes, sliders and more (import ui).'],
  ['contest', '🏆 Coding contest', 'Timed Python races in class: students solve short problems and a live board ranks them.'],
  ['vex', '🤖 VEX robotics', 'VEX robot blocks and Python with a practice field, robot challenges, and downloads for VEXcode.'],
  ['pico', '🍓 Pico & micro:bit', 'Running MicroPython on a Raspberry Pi Pico or micro:bit plugged in by USB.'],
  ['consent', '🔐 Privacy consent on sign-in', "Everyone agrees to the privacy notice the first time they sign in (students also confirm a parent's or guardian's agreement). Switch off if your school collects consent on its own forms."],
  ['reporting', '🚩 Report something', "Students privately telling a teacher about something unkind or unsafe, and 🚩 Report on classmates' pages, feedback and projects. Teachers and admins see the reports."],
  ['wordfilter', '🧹 Word filter', 'Hiding rude words (English and Thai, plus your own list) in help requests, peer feedback, hackathon projects and names, and telling the teacher.'],
  ['quiethours', '🌙 Quiet hours', "Times students can't use their workspace, like late at night (set them under Safety below)."],
  ['weekly', '📬 Weekly summary email', "A ready-made weekly email for each student: what they handed in, marks, days they coded and missing work, sent from the teacher's Gmail."],
  ['certificates', '🎓 Certificates', 'Printable certificates of completion.'],
  ['printing', '🖨 Printing', 'Official paperwork on the school letterhead: mark sheets, attendance registers, letters to parents, completion records, paper quizzes, join slips and sign-in cards.'],
];

/** Is `key` switched on in these settings? */
export const featureOn = (features, key) => !features || features[key] !== false;

/** Hide everything marked data-feature="key" inside `root` that is switched off. */
export function applyFeatures(root, features) {
  for (const el of root.querySelectorAll('[data-feature]')) if (!featureOn(features, el.dataset.feature)) el.hidden = true;
}
