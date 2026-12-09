# ClassCode

[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE) [![PRs welcome](https://img.shields.io/badge/PRs-welcome-brightgreen.svg)](CONTRIBUTING.md)

**A free, open-source coding classroom for CCAs and classes.** It runs on **GitHub Pages + Supabase**, with no server to rent or look after. Live at [classcode.net](https://classcode.net).

Anyone can use it, run their own copy for their school or club, and help improve it: see [Contributing](#contributing).

| Homepage | Teacher's class page | Student workspace |
| --- | --- | --- |
| ![The ClassCode homepage](docs/screenshots/homepage.png) | ![A teacher's class page with a help request](docs/screenshots/class-page.png) | ![A student's workspace running Python](docs/screenshots/workspace.png) |

**Try it:** open [classcode.net](https://classcode.net) and press **Try the demo**. It needs no account and runs on made-up data in your browser only. **Run it yourself:** serve the `docs/` folder with any static web server (for example `python3 -m http.server`) and open `/docs/`. With no Supabase details in `docs/config.js` it runs in demo mode. For a real class, follow [Setup](#setup).

- **Admins** create teacher accounts. The teacher gets an email with a link and chooses their own password. Nobody can sign up as a teacher on the website.
- **Teachers** create classes and get a join code for each class.
- **Teachers message the whole class**: a message typed on the class page pops up on every student's screen right away, or the next time they open their workspace, and shows on their dashboard. Teachers can delete a message for everyone.
- **Learning materials**: on the class page a teacher adds **notes** (written in Markdown, with headings, code blocks, pictures and links), **links** to websites and videos, and **files** up to 3 MB (PDFs, slides, worksheets, pictures, code). They can edit, reorder and delete them, and "Tell the class" sends a message saying something new is there. Students open them from **📚 Materials** on their dashboard or the **Learn** tab in their workspace, where a note opens beside their code and a code file can be put straight into their files with **＋ Add to my files**.
- **Assignments and a gradebook**: teachers set **coding work** (a folder with starter files, plus optional automatic checks that run the student's program with typed input and compare what it prints) or a **quiz** (one-answer, several-answer and short-answer questions; the answers are kept secret and the quiz is marked as soon as it is handed in). Students press **Start** in the **Work** tab of their workspace, can **Run checks**, and **Hand in** (or unsubmit and hand in again); late hand-ins are marked late. Teachers mark everything themselves in the **📊 Gradebook**: a score (filled in from a **rubric** if there is one), written feedback and **comments on lines of code**, then **Save & return** (or **Return all marked**). Students only see their mark once it is returned, and the line comments show up in their editor. The gradebook shows missing and late work, averages with letter grades (A 80%+, B 70%+, C 60%+, D 50%+), exports to CSV, and can **check for copied work** by comparing the shape of everyone's code.
- **Email students from your own Gmail** (class page or gradebook → **✉ Email students**): everyone, chosen students, students who haven't handed in an assignment, students below a mark, or students with any missing work. Tags such as `{{name}}`, `{{first_name}}`, `{{score}}`, `{{max}}`, `{{percent}}`, `{{grade}}`, `{{feedback}}`, `{{average}}`, `{{missing_list}}` and `{{link}}` are filled in separately for each student, with a preview before sending and ready-made templates (mark for an assignment, missing-work reminder, progress report). The same tags also work in marking feedback. Needs step 6 of the setup.
- **Documents to sign** (**✍️ Documents to sign** on the class page): send an agreement or form and students sign it with a finger on their **phone or iPad** (or a mouse), after ticking "I have read this and I agree" and typing their name. It can also need a **parent or guardian's** signature on the same device. Ready-made templates (edit them before sending): **AI Usage Agreement**, **Coding CCA Code of Conduct**, **Computer & Internet Acceptable Use** (with a parent), **Photo & Video Consent** (with a parent), and an **Academic Honesty Pledge**. The teacher sees who has signed (with each signature), can **print or save signed copies as PDF**, export a CSV, and reset a signature so a student signs again. Each signature keeps the exact text that was signed, so editing the document later doesn't change what students agreed to. Students see **✍️ To sign** on their dashboard.
- **Help robot and help requests**: a **💬 Need help?** robot on the sign-in page and a **Help** tab in the workspace answer common questions from stored answers (what ClassCode is, signing in, joining a class, handing in, common Python errors...). It needs no AI service or key, and nothing is sent anywhere. To change its answers, edit `docs/js/faq.js`. When the robot can't help, students use **🙋 Ask a teacher** to write what they need, optionally pointing at the file and line they're on. This also raises their ✋ hand. The class's teachers (and admins) see it at once under **🙋 Help requests** on the class page, reply, and mark it solved. The student sees the reply in their workspace straight away.
- **Sign in with Google or Apple** for teachers and students (any Google account, including school ones, or an Apple ID), alongside email and password. Needs steps 6 and 7 of the setup.
- **Class controls** on the class page: **🔒 Lock screens** (every student's workspace is covered with your message, and typing is blocked, until you unlock), **📝 Test mode** (learning materials are hidden and every screen shows "Test mode"), and a **⏱ timer** that counts down at the top of every student's screen. They apply at once and still apply if a student reloads.
- **Add students by email** (or upload a CSV class list): they're put in the class automatically the first time they sign in, with Google or with an account made with that email, so no join code is needed.
- **Attendance**: a page per class showing which days each student had their workspace open, from when to when, and about how many minutes they were active. It exports to CSV.
- **Code history**: the **🕘** button shows earlier versions of a file (one is kept about every minute, the last 60, including deleted files), side by side with the file now. **▶ Replay** steps through how the code was written, and any version can be restored. Teachers can use it on a student's workspace too.
- **Schools and CCAs**: one ClassCode can serve many schools and CCAs, each with its own admins, teachers, classes and link (`classcode.net/<name>`). An **owner** runs the whole site; **school admins** run their own school. See step 5 of the setup.
- **Co-teachers**: a class's teacher (or an admin) can add other teachers from the same school or CCA to share the class. They can do everything a teacher can, except delete the class or change its co-teachers.
- **School settings** (school admins; owners use **⚙ Features** on Schools & CCAs): an on/off switch for each feature, so a school or CCA can hide what it doesn't use. That includes assignments, learning materials, documents to sign, help robot and help requests, raise hand, class messages, email, class controls, attendance, adding students by email, code history, block coding, show my screen, badges and progress reports. Switched-off features disappear for that school's teachers and students; nothing is deleted. (It hides features in the app; it isn't a security setting.)
- **Setup checklist** (**Setup**, for owners and admins): checks the database version, the `admin-users` function and Google sign-in, and lists what's left to do.
- **Show my screen**: in their own workspace for a class (**🧑‍🏫 My workspace**), a teacher presses **📺 Show my screen**, and every student in the class sees the teacher's editor live in a window they can shrink, move, copy from or hide.
- **Block coding**: **🧩** in the Files tab makes a `.blocks` program, with drag-and-drop blocks for text, input, logic, loops, maths, lists, variables and functions. Beside the blocks, students see the **Python** their blocks make. It's saved as a `.py` file with the same name, so **Run** runs it, and teachers can watch and help live as with any file. A gentle step from blocks to real Python. (Uses Google's Blockly, loaded only when a blocks file is opened.)
- **Exercise library** (**📚 Exercise library** on the class page): 18 ready-made Python challenges, from "Hello, you!" to FizzBuzz, at beginner and intermediate level, each with automatic checks. One click adds one to the class as an assignment you can edit.
- **Badges & points**: students earn points for handing in (10, plus 5 if on time), for returned marks (up to 10) and for coming to class (2 a day), and badges such as 🚀 First hand-in, 💯 Perfect score and 📅 Regular (**🏅 Badges** on their dashboard). Teachers see everyone's points on the class page and can turn on a **class leaderboard**. It's off by default, and even then students only see names and points, never anyone else's marks.
- **Progress reports** (**📄 Reports** on the class page): a printable page per student with their marks, hand-ins, attendance, points and badges, plus your comments. Print it or save it as a PDF.
- **Install as an app**: ClassCode can be installed on phones, iPads, Chromebooks and computers (**📲 Install app** at the bottom of the page, or Share → Add to Home Screen on iPhone and iPad). It opens full-screen with its own icon.
- **🌐 Publish my website**: in their workspace, students publish a web page (and the other pages in its folder) to its own link, **`classcode.net/show/<name>`**, to share with family and friends. It's a snapshot: they publish again to update it. The page runs sealed off from ClassCode and anyone's account, shows no names, and has a "Report this page" link. Each class has a **🌐 Gallery** of its published pages. Students can take theirs down, and teachers can take down any page in their class. School admins can switch publishing off.
- **📊 Usage** (owners and school admins): real numbers: schools, classes, teachers, students, students active today, this week and in the last 30 days, hand-ins, published pages, a 30-day activity chart, and (for owners) a breakdown by school, with a summary to copy.
- **🎓 Certificates** (class page): printable A4 landscape certificates of completion in the ClassCode style, for chosen students, with your wording, date and signature, and optionally their badges. If the school or CCA has a logo, it appears as "ClassCode × School". Print them or save as PDF.
- **🏫 School logo** (School settings): school admins upload their logo (PNG, JPG, WebP or SVG). It shows next to ClassCode on certificates and on the school's own page (`classcode.net/<school>`).
- **📊 Live polls** (class page): ask the class a quick question, as multiple choice (with Yes/No, 👍👌👎, A–D and 1–5 shortcuts) or a typed answer. It pops up on every student's workspace, and the answers come in live. You choose whether to show the results to students and can see who said what. Only one poll is open at a time.
- **🗓 Session calendar** (class page): add the dates and times the class meets, once or every week for a number of weeks, with what and where. Students see the next session (or "Today") on their dashboard, a list of all sessions, and can add them to their phone or Google Calendar (.ics).
- **📦 School data export** (School settings): school admins and the owner download every class, student, mark and attendance day as spreadsheets (CSV) in one .zip.
- **🪜 Step-by-step lessons** (class page): write a lesson as steps, each with instructions (Markdown), optional starter code, and optional output the program should print. Students follow it in the **Learn** tab of their workspace: they put the starter code in with one click, press **Check my code**, and move on once it prints the right thing. You see how far each student has got.
- **🤝 Peer review** (class page): open peer review for a coding assignment. Students who handed in get 1–5 classmates' work to review without names: "what's good" and "one idea to make it better". They read what classmates said about their own work; you see every review with names and can hide any.
- **🏁 Hackathons** (class page): a timed team challenge. Set a theme and length, make random or hand-picked teams, and teams hand in a project (name, description, link, e.g. a published page). Then open voting (one vote each, not for your own team) and show the results with 🥇🥈🥉.
- **👥 Pair programming** (class page): pair students by hand or at random. Each partner gets a button on their dashboard to open the other's workspace and code together live (same files, same terminal), like the teacher's view. Splitting a pair ends the access at once. Class controls (lock screens, test mode) still apply.
- **👪 Family view**: a student makes a private link (**👪 Family view** on their dashboard) for their parents or carers. The read-only page shows their classes, work, marks once returned, teacher feedback and how often they code, but not their code. Students can have up to 5 links and turn any off; no parent accounts are needed.
- **🐙 Download for GitHub** (workspace ⬇ menu): downloads the workspace or one folder as a .zip laid out as a GitHub repository, with a README (how to run it) and a .gitignore, plus step-by-step upload instructions. No GitHub sign-in is connected to ClassCode.
- **🧰 Class tools** (class page):
  - **👀 Watch the class**: a live grid showing each student's most recently changed file, who has their workspace open, who hasn't changed anything for 5 minutes, and raised hands. Each tile is coloured by the student's last run: **red** when it stopped with an error (the message is shown and the line is marked in their code), **green** when their checks pass, **yellow** when some pass, **blue** when it ran without errors. Counts across the top show the room at a glance; filter to only errors or hands up, or sort errors first. Click a tile to open that workspace.
  - **🕘 Code replay**: the 🕘 on a tile replays the student's whole workspace: drag the timeline or press Play to watch every saved version, with new lines in green. The server marks **likely pastes** (lots of text arriving faster than typing) in red and pauses of 10+ minutes, and sums it up (versions, time span, pastes, longest pause). Teachers only.
  - **🔒 Hidden checks and leaderboard**: when adding automatic checks, tick **🔒 Hidden** on any of them. Their expected output is stored with the answer keys and never sent to students' browsers: students press **Hidden checks** in the Work tab, their program runs on the hidden inputs, and the server compares what it printed. Students see how many passed and, for each failed check, a guiding question instead of the answer ("the answer is right but the capital letters are different", "what happens when the number is 0?"). Their best result is kept; tick **🏆 Show students a class leaderboard** for a ranking by checks passed, then who got there first. Teachers see the leaderboard in the gradebook. Switch: `hiddenchecks`.
  - **✅ Marks from checks**: tick **Mark it from the checks when it is handed in** and the mark is filled in when a student hands in: the share of checks passed times the points (4 of 5 checks on a 10-point task gives 8). Hidden checks count only as the server recorded them; the visible ones can't count for more than there are. The gradebook shows "✅ From the checks" next to the mark, and the teacher can change it. Switch: `automark`.
  - **🔍 Check for copied work**: compares the code handed in for one assignment and lists pairs that look very alike, ignoring renamed variables, comments and the starter code. It is a prompt for a conversation, not proof.
  - **🪑 Seating plan**: drag students onto a classroom map (rows × columns), seat everyone at random, print it, and see live who is online or has a hand up.
  - **🎲 Pick a name / make groups**: a random name picker (optionally never the same student twice) and a random group maker with copy-to-clipboard.
- **🐞 Fix the bug & 🧱 Project templates** (exercise library): broken programs for students to debug (with checks that pass once fixed), and starter projects such as a guessing game, quiz app, adventure story, calculator, personal website, JavaScript catch game and turtle art.
- **🐢 Turtle drawing**: Python programs that `import turtle` draw on a canvas next to the code (shapes, fills, circles, dots, text, colours, speed, several turtles, `ontimer` animations), with **⬇ Save picture**. Switch: `turtle`.
- **🎟 Exit tickets**: one click on the Live poll card asks every student, at the end of a lesson, how confident they feel (😟 1 to 😄 5), one thing they learned and a question they still have. The teacher sees the average, who needs a check-in, and the lists of what was learned and still unclear. Switch: `exittickets`.
- **🪜 Hint ladder**: up to 5 hints per assignment (coding or quiz), from a small nudge to a big help, kept hidden until a student reveals them one at a time. The gradebook and marking page show how many hints each student used. Switch: `hintladder`.
- **⏱ Timed & 🔀 shuffled quizzes**: a time limit in minutes (the clock starts when the student presses Start, survives closing the page, and hands the quiz in automatically when time is up; late hand-ins are flagged ⏱ in the gradebook), and a different but stable question and option order for each student. Switch: `quiztimer`.
- **🧩 Daily challenge**: a "what does this print?" Python puzzle every day on the student home page (40 built-in puzzles, every answer checked by running it), one try a day, with a 🔥 streak that weekends don't break, +1 point per right answer and two badges (🧩 Puzzle solver, 🔥 On fire). Only right/wrong per day is stored. Switch: `daily`.
- **🎵 Sound & music** (`import sound`): `play("C4 E G C5:2")`, `note("F#5", 2)`, `tone(440, 1)`, `beep()`, tempo, volume, four wave shapes, built-in tunes and `say("hello")` with the computer's voice. Switch: `sound`.
- **🪟 Python apps** (`import ui`): a simple app window next to the code with labels, buttons, text boxes, sliders, checkboxes and dropdowns; `ui.run()` waits for clicks and calls the student's functions. Starter projects "Make a tune" and "My first app" are in the exercise library. Switch: `pyui`.
- **🖨 Official printouts**: progress reports, certificates, signed documents and the PDPA papers print on the school's letterhead (school logo, name, address and phone, with the ClassCode logo), with a reference number, dates like "Tuesday 8 December 2026" (or Buddhist-era years, as a school setting), signature lines for the teacher and the principal to sign by hand, a box for the school stamp, and a footer on every page. Set the letterhead in **School settings**.
- **🔎 Documents anyone can check**: certificates, reports, course records and letters carry a QR code and a reference number. Scanning it opens `verify.html`, which says whether the document is genuine (with the student's name, school, class and date) or was withdrawn. Every printed document is kept in a register for the class and the school, where it can be withdrawn.
- **🏫 Term report** (School settings): now with a Coding table for each class: code handed in, the average share of checks passed, hidden checks passed (checked on the server), battles, contest problems solved and websites published.
- **🖨 Printing page** (on each class's Students tab): a mark sheet for the head of department, a monthly attendance register, course completion records, letters to parents with a reply slip, a quiz as a question paper with its answer key, join-code slips (10 per page) and sign-in cards. Also: coursework evidence packs (each student's handed-in code with marks and feedback, for moderators), an honour roll, parent meeting sheets, a scheme of work, a confidential incident record (printed only, never stored) and an exam seating chart. Print for the whole class at once, and mark copies ORIGINAL or COPY.
- **🏫 Term report for the principal** (School settings): one page with every class: students, average marks, work handed in and attendance.
- **🎓 More certificates**: completion, participation (with each student's hours and sessions, for CCAs), contest winner, hackathon and merit.
- **🏫 School library**: teachers share assignments, lessons, quiz questions (a question bank, in the quiz editor) and feedback comments with the rest of their school. Anything added to a class arrives as a draft.
- **💬 Comment bank** when marking: insert saved comments, save your own, or share them with the school.
- **🔔 Needs attention** (class page, Students tab): students with missing work, a long gap since they last coded, or a low overall mark.
- **🧭 Skills map**: tag assignments with the skills they practise; the map shows each student's average mark on each skill.
- **🌱 Three levels of a task**: an easier and a challenge version of an assignment; students pick their level.
- **🧑‍🏫 Cover teacher link**: a page for a cover teacher with your plan, the students' names (a register to tick) and current work, without an account, for 4 to 48 hours.
- **📅 Due this week** on students' home page, and a **🔔 notification bell** in the header: new marks, teacher messages, work due within two days, and (for teachers) new hand-ins.
- **Aa Reading support** (header): an easy-read font, larger text, more line spacing, high contrast and 🔊 read aloud (English and Thai voices). Kept on the device.
- **⏱ Extra time** on timed quizzes per student (+25%, +50% or +100%), set on the Students tab, for special educational needs. The student sees their own longer limit.
- **⌨ Typing practice**: real lines of Python, JavaScript and HTML, with words a minute, accuracy and a personal best.
- **📊 Practice data** (workspace file toolbar): planets, ASEAN countries, class scores, a year of weather, shop sales (JSON) and a word list, to practise reading files and data. Made-up files say so.
- **👪 Reports for parents**: the family page prints as a report, and **✉ Email students** can send to parents too (a "Report for parents" template). Parents' addresses are typed by the teacher and kept only in their browser.
- **⏯ Code replay timeline**: drag through a student's code history, pause, and play at 1× to 8×.
- **👀 Left the page during a test** (Live lesson tab): when test mode is on, ClassCode notes when a student's workspace was hidden (another tab or app) and for how long. Switch: `focuslog`.
- **🎒 Equipment loans** (Students tab): lend robots, laptops or kits to students and tick them off when they come back.
- **📆 New school year** (School settings): copy classes into the new year (renamed, e.g. Y7 → Y8) with their starter files, assignments (as drafts), lessons and materials, and archive the old ones.
- **🖼 Picture sign-in** for young students on a shared class computer: after one normal sign-in, tap your animal and three pictures. Only on that device; off unless the school switches it on (`picturesignin`).
- **📝 End-of-term survey** (Extras tab): a short anonymous survey; the teacher sees totals and comments without names.
- **🔍 Search** (Ctrl+K or ⌘K): jump to any class, assignment, student or page.
- **⏰ Scheduled publish**: an assignment appears for students at a set date and time (⏰ on the teacher's list until then).
- **⏳ Late rules**: take off a percentage a day for late work (shown with a "Take off" button when marking), or close an assignment at its due date.
- **✅ Checklist before handing in**: up to 6 things students tick before Hand in works.
- **📋 One assignment, several classes**: when creating an assignment, add it to your other classes too.
- **✍ Marking queue**: Save, return & next jumps to the next hand-in waiting for a mark (Ctrl+Enter; Alt+← and Alt+→ move between students).
- **🗓 My calendar**: students see a month of everything due across their classes, with school holidays.
- **🐞 Visual run** (workspace): run Python one line at a time, with ◀ ▶, a slider and Play (slow, normal or fast). Every variable is a box that flashes when it changes ("was 3"); lists and tuples are drawn as numbered cells and dictionaries as key → value, with the changed cells lit up. When a function is called you see the call chain and its own variables next to the main program's. Each step is explained in plain words ("Line 4 changed total from 3 to 7. Next: line 3 (time 3: we are going round a loop 🔁)"), the editor shows how many times each line has run, and the output printed by that step is highlighted. Switch: `debugger`.
- **🧷 Code snippets** (workspace): ready-made loops, if/else, functions, file reading and more for Python, JavaScript, HTML and CSS, inserted at the cursor. Switch: `snippets`.
- **🔎 Search code** (Class tools): search every student's files in a class for some text ("input(", "while True", a library name), with or without matching capitals. Results are grouped by student, with the file, the line number and the line, and a link to open their workspace. Switch: `codesearch`.
- **📤 Send a file to everyone** (Class tools): put a file into every student's workspace right now: type it, pick one of the starter files, or upload one (pictures too). Students who already have a file with that name keep theirs, unless you tick **Replace it** (their old version stays in Code history). Students with ClassCode open get it straight away. Switch: `pushfile`.
- **🩺 Check my page** (workspace, for .html and .css files): friendly checks with line numbers, without sending anything anywhere: tags that are never closed (or closed without being opened), pictures with no alt text or no src, links and pictures pointing at files that aren't in the workspace (spelling and capitals), a missing `<title>`, `lang` or charset, ids used twice, headings that skip a level, text boxes with no label, and in CSS braces that don't match and missing colons or semicolons. Click a problem to jump to its line. Switch: `webcheck`.
- **💾 Restore from a .zip** (workspace): uploading a .zip (like one from ⬇ Download as .zip, or a GitHub download) unpacks it into the selected folder, after asking. Files with the same name are replaced (the old versions stay in Code history); anything that isn't text, code or a picture is skipped and listed. Switch: `restorezip`.
- **🗓 Plan the term** (Classwork → 🗓 Plan the term): choose the term's first day and how many weeks, then put each assignment in a week. It stays hidden until that week's first day (at the time you choose), then appears by itself; drafts become published on their day. Optionally set each one's due date to a day of the same week. The term at a glance shows every week's work. Switch: `termplan`.
- **📱 Symbol bar** (workspace): a row of keys for `( ) : " ' [ ] { } = < > + - * / # _ , .`, Tab, ← → and undo, under the editor. It shows by itself on touch screens (tablets, phones); anyone can turn it on or off with **( ) Symbols** in the status bar. Switch: `symbolbar`.
- **↺ Start again** (workspace, Work tab): puts a task's starter files back as they were. The old code stays in 🕘 Code history, and other files are not touched. Switch: `startagain`.
- **🔑 Teachers set student passwords**: for a student who forgot their password and has no email, the teacher presses 🔑 next to them on the Students tab and gives them a new one (a kid-friendly one like `panda-river-42` is suggested). The student signs in with it once and must then choose their own. On the Printing page, **🔑 Make first passwords** does this for the chosen students and prints each new password on their sign-in card, for the first lesson. Needs the `admin-users` function (version 5). Switch: `setpassword`.
- **🔥 Common errors right now** (Live lesson tab): which errors students' programs stopped with in the last 20 minutes, how many students, who, and what it means in plain English. Switch: `commonerrors`.
- **🎯 Today's objective**: the teacher types "Today we will…" in Class controls and it shows at the top of every student's workspace. Switch: `objective`.
- **👥 Smart groups** (Pick a name / make groups): random, mixed ability or similar ability (from each student's average mark), and pairs to keep apart (kept on the teacher's computer).
- **🙋 Peer helpers** (workspace Help tab): students who have finished offer to help ("I can help with loops") and classmates see who to ask first. Offers last 3 hours. Switch: `helpers`.
- **💬 Class stream**: announcements and question posts (short answer or multiple choice, with classmates' answers shown after answering if the teacher allows), comments under every post, 📌 pinned and ⏰ scheduled posts. Teachers choose whether students can post, only comment, or neither, and can mute a student. Switch: `stream`.
- **📂 Classwork topics**: group work under topics such as "Week 3: Loops"; drag work or whole topics (or use ↑ ↓) to change the order. Students see their work grouped the same way. Switch: `topics`.
- **👥 Work for some students**: give an assignment to only some students (extension or catch-up work). Others don't see it, and the gradebook doesn't count it as missing for them. Switch: `assignsome`.
- **♻ Reuse work**: copy any assignment (quiz answers and hints too) from any of your classes, past ones included, into another class as a draft. Switch: `reuse`.
- **📎 Attachments**: links, YouTube videos (played on the page) and small files (2 MB in all) on an assignment. "Give each student their own copy" puts a text or code file into each student's folder. Switch: `attachments`.
- **🔗 Join by link or QR code**: a join link and QR code for each class (students who aren't signed in yet join right after signing in), a button for a new code, and a switch to turn joining off. Switch: `joinlink`.
- **📋 Student to-do**: one page of work from every class, in three lists: Assigned, Missing and Done, with a class filter. Switch: `todo`.
- **📥 Teacher to-review**: work waiting to be marked or returned, across all a teacher's classes, with a link straight to marking. Switch: `toreview`.
- **⚖ Grade categories and periods**: total points or weighted categories (e.g. Homework 40%, Tests 60%; work with no category shares what's left), grading periods such as terms, an overall grade per period in the gradebook and CSV, and (if the teacher allows) each student's own overall grade from returned work. Switch: `gradecategories`.
- **↩ Return many at once**: tick which students to return an assignment to, or return every marked piece of work in a class in one go. Switch: `returnmany`.
- **👪 Weekly family summaries**: a "Family summary" button on the Students tab opens the email dialog ready to go: the weekly template for parents (work handed in, marks given back, due in the next 7 days, missing work, overall grade, class announcements), sent from the teacher's own Gmail. It shows when it was last sent from this browser. Parents' addresses stay in the teacher's browser. New tags: `{{due_next_week}}`, `{{week_news}}`; `{{average}}` follows the class's grading settings. Switch: `guardiansummary`.
- **🎥 Video call link**: teachers paste a Google Meet, Zoom or Teams link on the class page ("Start the call"); students get a "Join video call" button on their class card. Switch: `videocall`.
- **🎟 Guest accounts**: on **Manage teachers**, an admin makes a 48-hour trial account: a guest name (a word, not an email), a password (a friendly one is made for you), and teacher or student. The guest signs in with that word, sees how many hours are left, and the account and everything it made are deleted when the time is up (**+48 h** gives more time). Needs the admin-users function redeployed (version 4). Switch: `guests`.
- **🧩 More quiz types**: fill in the blanks (answers in [brackets], several right answers with |), matching, put in order, label a picture (click to place numbered labels) and number answers for maths (a tolerance; students may type 3/4). Blanks, labels and matching give part marks; the database and the demo mark them the same way. Questions shared to the question bank are filed by subject, and the bank can be filtered by subject. Switch: `quiztypes`.
- **🔒 Private comments** on every assignment, between the student and the class's teachers (on the assignment page and the marking page). Switch: `privatecomments`.
- **📋 Official PDPA papers**: the record of processing and data processing agreement fill in from School settings (principal, DPO, database region), with a document number, review date, signature lines and a stamp box. On long documents the letterhead and footer repeat on every page.
- **🔧 Robot builder**: on the VEX practice field, kids build their own robot: wheel size, gears, one or two motors a side, body size, sensors (distance, bumper, optical, inertial), arm, claw, colour and a name, with a live drawing and stats. The field uses the build: speed gears and big wheels really go faster, a wide robot may not fit through gaps, and using a sensor the robot doesn't have gives a friendly "add one in 🔧 Build" message. Part of the `vex` switch.
- **🔒 View-only learning files**: students open PDFs, pictures, videos and text files in a built-in viewer, with no download button (PDFs are drawn page by page, so the browser's PDF toolbar never appears). Teachers can still download. Word and PowerPoint files need to be saved as PDF to be viewable. It keeps files in the browser; it can't stop a photo or screenshot of the screen. Switch: `viewonly`.
- **📽 Present mode**: teachers show a PDF, picture or note full screen on the board, page by page (arrow keys or clicks), with a pen to write on worksheets. A note becomes slides by putting a line with just `---` between them. Switch: `present`.
- **🧘 Compact screens**: student class cards show only what's used every lesson (plus anything urgent, like a document to sign or a running contest); the rest is under **More**. Teacher pages use tighter spacing, with explanations as hover tips.
- **🏆 Coding contest**: a timed live contest for a class (up to a day long). The teacher picks problems from 14 built-in ones (each checked against hidden tests in the browser); students get a live scoreboard ranked by problems solved, then time plus 5 minutes per wrong try. Students see classmates' first names only. Switch: `contest`.
- **⚔️ Code battles**: a student challenges a classmate (More → ⚔️ Battle) to race on the same built-in Python problem. After a 5-second countdown both see each other's progress bars live. Each player's code runs in their own browser, but only what it printed goes to the server, which compares it with the expected output (never sent to the page), keeps the score and decides the winner: the first to pass every check, or after 10 minutes whoever passed more. Wrong answers get a guiding question, not the answer. The class page shows a top-battlers list; teachers can watch every battle from **Class tools → ⚔️ Battles**. Switch: `battle`.
- **📡 Works offline**: if the school Wi-Fi drops, the workspace keeps going. Saves wait on the device and upload by themselves when the connection is back (nothing is thrown away), and the last copy of a workspace can open again without internet. Saved copies are cleared on sign-out; changes still waiting to upload are kept.
- **📓 Journal & 🎯 goals**: a private journal per class where students write a few lines after a lesson (with prompts and a mood) and set goals with a progress bar. Only they and the class's teachers can read it; teachers see a summary per student (entries, goals done, recent moods) and can reply under any entry or goal. Switch: `journal`.
- **🙌 Kudos**: students thank a classmate for one of five reasons (helped me, great idea, kind feedback, teamwork, effort), 3 a day and once per classmate a day. The person thanked sees the reason, not the sender; teachers see who thanked whom. Each kudos is worth 2 points, with the 🤝 Helper and 💛 Class favourite badges. Switch: `kudos`.
- **🌟 Spotlight**: teachers pick one published project in the class gallery, with a short note, to show on every student's class card. Switch: `spotlight`.
- **🗂 Portfolio**: one printable page (or PDF) per student of everything they published, handed in, earned and the goals they reached, across all their classes. Switch: `portfolio`.
- **💡 Explain my error and 🔎 code hints**: after a Python or JavaScript error the terminal adds a plain-English explanation ("You tried to join text and a number…"), and the editor underlines common beginner mistakes before running (missing colon, `=` instead of `==`, `print "hi"`, curly quotes, `&&`, `true`, unclosed brackets, mixed Tabs and spaces). Switches: `explain`, `codehints`.
- **🤖 VEX robotics**: students program a VEX V5 or VEX IQ (2nd gen) robot with **robot blocks** (🤖 in the Files bar: drivetrain, motors, Brain screen, sensors, controller) or with VEXcode-style Python (`from vex import *`). Pressing ▶ Run drives a **practice robot** on a field next to the code (empty, obstacles, colour zones or maze), with a working distance sensor, bumper, optical sensor, inertial heading, arm and claw motors, Brain screen, sounds, and a controller driven by the keyboard. **⬇ Download for VEXcode** saves a `.v5python` / `.iqpython` file to open in VEXcode and send to the real robot. Teachers get a **🤖 Robotics & hardware** card on the class page (robot starters for the model workspace, and six robot challenges in the exercise library).
- **🍓 Raspberry Pi Pico & micro:bit**: with a board plugged in by USB (Chrome or Edge on a computer), students run the open MicroPython file on it, save it as `main.py`, stop or restart it, and type into the board's prompt. Teachers can add a Pico starter from the Robotics card.
- **🔐 PDPA (Thailand data protection)**: everyone agrees to the privacy notice the first time they sign in, and students under 20 record a parent or guardian's consent. **My data & privacy** (footer link) lets anyone download all their data as JSON, ask for it to be corrected or deleted, object, or withdraw consent. School admins get a **Data protection** page: answer requests (30-day reminder), erase a student, a consent table with CSV export, remove old inactive accounts, printable Record of Processing (ROPA) and Data Processing Agreement templates, and 72-hour data breach steps. Needs schema v29 and the admin-users function redeployed (version 4 now). Switch: `consent`.
- **🛡 Safety**: students press **🚩 Tell a teacher** (on their class card) or **🚩 Report** on a classmate's published page, peer feedback or hackathon project; the class's teachers see a **Safety reports** card on the Live tab and admins get a **Safety** page for the whole school, where they mark each report dealt with and note what they did. The **word filter** hides rude words (English and Thai, plus the school's own list) in help requests, peer feedback, hackathon projects and names, and reports them to the teacher. **Quiet hours** stop students using their workspace at night or at weekends (set under School settings → Safety; the database blocks saves too). The **📬 Weekly summary** email template tells each student what they handed in, marks given back, days they coded and missing work. Switches: `reporting`, `wordfilter`, `quiethours`, `weekly`. Needs schema v30.
- **🏫 School admin tools**: a **School dashboard** (nav: Dashboard) shows every class this week (students, who coded, minutes, hand-ins, work to mark, open help and safety reports), sends a **message to the whole school**, and **archives classes at the end of term** (read-only for students, can't be joined, nothing deleted; restore any time). **Set up classes from a CSV** (class, teacher_email, student_email, student_name) makes each class for its teacher and invites the students. The **Activity log** records who changed what (classes, staff and roles, settings, reports, data requests) and downloads as CSV. School settings add the **school colour** (buttons and links) and **term dates and holidays** (teachers see the term and days left; everyone sees a note on holidays). New teachers get a **🎓 Getting started** checklist that ticks itself off, with a link to a practice class. Switch: `guide`. Needs schema v31.
- **Students raise a hand (✋)** when they need help: the teacher's class page shows who, sorted to the top (and counted in the browser tab), and the teacher can lower it, which tells the student they've been seen.
- **Teachers download everyone's work** for a class as one `.zip`, with a folder per student, for marking.
- **"Forgot password?"** on the sign-in page emails a link to choose a new password (needs the email setup below).
- **Teachers have their own workspace in every class** (**🧑‍🏫 My workspace** on the class page), for demos and trying things out. It starts with the model workspace's files, keeps its own changes, and isn't shown to students or counted as one.
- **Each class has a model workspace**: starter files the teacher writes (and can try out in their own terminal). Every student who joins the class gets their own copy. A button also gives the files to students who joined earlier; it only adds files a student doesn't have, so it never overwrites a student's work.
- **Students** create their own account, join with the code, and get their own workspace: a VS Code-style editor, a terminal, and a web-page preview.
- **Teachers watch any student's terminal live**, can type into it, and can **edit the student's files and press Run**. When the student isn't there, the teacher can still open the workspace, edit and run the code (it runs in the teacher's own browser).
- **Admins have full access to every class**: an **All classes** page lists every class grouped by teacher, with search. Admins can open any class and do everything its teacher can (roster, live view and editing of students' workspaces, model workspace, messages, downloads, deleting). They can also **change a class's join code to anything they like** (4 to 20 letters or numbers, e.g. `CCA2026`; **✎ Change code** on the class page), create a class for any teacher, and **change a class's teacher**; its students, files and messages stay with the class.
- **Workspaces close after 1 hour without activity.** The student has to reopen it each time; their files are kept.

Students can write any language (the editor colours 80+ languages, including Java, C, C++, C#, Go, Rust, Ruby and PHP). These run in the browser:

| Language | Run with |
| --- | --- |
| **Python** | **Run**, `python main.py`, an interactive `python` prompt, `input()`, reading and writing files, `pip install` |
| **JavaScript** | **Run**, `node app.js` |
| **TypeScript** | **Run**, `node app.ts` (compiled by the editor's built-in TypeScript) |
| **HTML / CSS / JS web pages** | **Run** or `preview` shows the page in the preview pane |
| **Pictures (JPG, PNG, GIF, WebP, SVG...)** | Upload with the ⬆ button or drag them onto the file list. Click one to view it. Web pages can use them with `<img src="cat.jpg">`, CSS `url(...)`, or from JavaScript (`img.src = 'player.png'`), and Markdown with `![](cat.jpg)`. Python reads and writes them as real image files. Photos bigger than 1600 px are scaled down on upload; pictures can be up to about 2 MB. |
| **Markdown** | **Run** or `preview notes.md` shows it formatted |
| **SQL (SQLite)** | **Run** on a `.sql` file prints result tables; `sqlite` opens an interactive `sqlite>` prompt. Each run starts with an empty database. |
| **Lua** | **Run**, `lua game.lua` (Lua 5.3; `io.read` input isn't supported) |
| **Shell scripts** | **Run**, `bash build.sh`: runs the terminal commands below, one per line |
| **Packages** | `pip install NAME` (also `-r requirements.txt`, `pip list`, `uninstall`, `freeze`, `show`) and `npm install NAME` (also `npm init`, `uninstall`, `ls`, `run`, `start`, `test`). pip remembers packages in `requirements.txt` and npm in `package.json`, so they come back automatically next time. JavaScript can `require()` or `import` installed packages. |
| **A Mac-style terminal** | `alice@CCA ~ %` prompt (teachers and admins see their name, like `tonkla@CCAADMIN ~ %`), Tab completion, history, pipes (`cat nums.txt \| sort -n \| head`), `&&` `\|\|` `;`, redirects (`> >> <`), `*.py` wildcards, `$VARIABLES` and `$?`, and `ls -la`, `cd`, `cat`, `head`, `tail`, `wc`, `grep`, `find`, `tree`, `sort`, `uniq`, `mkdir -p`, `cp -r`, `mv`, `rm -r`, `history`, `export`, `which`, `open`, `code FILE`… Programs can read typed or piped input (`echo 5 \| python double.py`). |
| **Internet from the terminal** | `curl` (GET, POST, `-H`, `-d`, `--json`, `-X`, `-i`, `-I`, `-o`, `-O`, `-f`, `-s`, `-w`) and `wget URL`. These are real web requests, so they work with sites that let web pages read them, which most public APIs do (for example `curl https://api.github.com/users/octocat`). Pictures downloaded with `-o` or `wget` appear in the file list. |
| **Folders** | Make folders with the 📁 button or `mkdir`. Select a folder and press **Run** (or type `run folder`) to run its main file: `main.py`, `__main__.py`, `app.py`, `index.html`, `main.js`, `index.js`, `main.ts`, `main.lua`, `main.sql` or `main.sh`. Python runs inside that folder, so files next to each other can import each other. |

Java, C, C++, C#, Go, Rust, Ruby, PHP and other compiled languages can be written and saved but not run here: pressing Run explains that. They need the server version ([SERVER.md](SERVER.md)).

**About packages:** pip and npm download real packages from the internet (PyPI through Pyodide, and npm through the jsDelivr CDN), so the school network must allow `pypi.org`, `files.pythonhosted.org` and `cdn.jsdelivr.net`. In the browser, pip can install pure-Python packages plus the science packages Pyodide provides (numpy, pandas, matplotlib, scikit-learn, …), and npm packages work when they run in a browser (lodash, dayjs, date, maths and text libraries, validators, …). Packages that need a real computer, such as web servers (express), database drivers or anything with compiled parts, don't. Tools like git, apt, brew, gcc and java show a clear "not available here" message, and so do terminal programs from npm such as `icoa-cli` (`npm i icoa-cli` still records it, with a note). **For `icoa-cli`, Homebrew and anything else that needs a real computer, use the server version**: there every student has a real Linux terminal with Node.js 22, npm, Python, git and compilers, where `npm i -g icoa-cli` and the official Homebrew install command work (see [SERVER.md](SERVER.md)).

## Logo and name

Set these in [`docs/config.js`](docs/config.js):

```js
export const APP_NAME = 'ClassCode';      // shown next to the logo and in the browser tab
export const SCHOOL_LOGO = 'logo.png';    // a file in the docs folder
export const SITE_ICON = 'favicon.png';   // the browser-tab icon
export const SCHOOL_NAME = 'CCA';         // used in the terminal prompt: alice@CCA, tonkla@CCAADMIN
```

The ClassCode logo (`docs/logo.png`) and tab icon (`docs/favicon.png`) are included. To replace one on GitHub: open the `docs` folder, choose **Add file → Upload files**, upload a file with the same name, and commit to the branch your Pages site uses. A PNG with a transparent background, about 200–250 px tall, works best. If the logo file is missing, the name is shown as text.

## The workspace

A light, VS Code-style layout (one light theme, whatever the computer's setting):

- **Tabs** for open files; close with × or middle-click.
- **Files and Search** panels: search every file at once, then click a result to jump to that line.
- **Quick open** a file by typing part of its name (**Ctrl+P**).
- **Status bar**: line and column, language, save state, **Format** (tidies JavaScript, TypeScript, HTML, CSS and JSON), word wrap, and text size **A− / A+** (editor and terminal together).
- **Drag the dividers** to resize the file list, the terminal and the preview. Text size, wrap and panel sizes are remembered on that computer.
- **Terminal buttons**: **Stop** a running program and **Clear** the screen.
- **Download** the whole workspace as a `.zip` (⬇ in the file list).
- **Keyboard shortcuts** (the ⌨ button lists them all): Ctrl+Enter run, Ctrl+S save now, Ctrl+Shift+F search, Shift+Alt+F format, Ctrl+/ comment lines, Alt+Z wrap, Ctrl+\` jump between editor and terminal, F1 every editor command.

## What this is not

The terminal runs inside the student's own browser tab. It is **not a real Linux machine**: there is no `apt`, `git`, `gcc`, Java, or other system software, and programs cannot open network servers. If you need that, use the server version in this repository instead — see [SERVER.md](SERVER.md). It needs a Linux server but gives every student the real VS Code and a real Linux terminal.

## Try it first (no setup)

Until you add Supabase details, the site runs in **demo mode**: accounts and files are stored in your browser only, and no emails are sent. The first account you create becomes the admin. From **Manage teachers** you can invite a teacher; demo mode shows the "set password" link on screen instead of emailing it. Use a second tab as the teacher and a third as a student to try the live view.

## Setup

You need a free [Supabase](https://supabase.com) account and an email-sending account (see step 3).

### 1. Create the Supabase project and database

1. Create a new project in Supabase (the free plan is enough to start).
2. Open **SQL Editor**, paste in the whole of [`supabase/schema.sql`](supabase/schema.sql), and press **Run**. (If you set up an earlier version, run it again: it updates in place.)
3. Open **Authentication → Sign In / Providers → Email** and turn **Confirm email** off, so students can sign in straight after signing up.
4. Open **Realtime → Settings** and turn **Allow public access** off, so live channels can only be used by people the database rules allow.
5. Open **Project Settings → API** and copy the **Project URL** and the **anon public** key.

### 2. Add your project details to the site and turn on GitHub Pages

Edit [`docs/config.js`](docs/config.js):

```js
export const SUPABASE_URL = 'https://YOUR-PROJECT.supabase.co';
export const SUPABASE_ANON_KEY = 'YOUR-ANON-PUBLIC-KEY';
```

Both values are meant to be public: what each person can see or change is enforced by `schema.sql`. Never put the **service_role** key in the site.

Then in the repository on GitHub: **Settings → Pages → Deploy from a branch**, choose your branch and the **`/docs`** folder, and save. The site appears at `https://<your-username>.github.io/<repository>/`.

### 3. Set up email (needed for teacher invites)

Supabase's built-in email only delivers to the members of your Supabase project and only a few per hour, so invites to your teachers would not arrive. Use your own email provider:

1. Get SMTP details from an email service (for example Resend, Brevo, SendGrid, Amazon SES, or your school's Google Workspace / Microsoft 365 mail).
2. In Supabase open **Authentication → Emails → SMTP Settings**, turn on **custom SMTP**, and enter the host, port, username, password and sender address.
3. Open **Authentication → URL Configuration**. Set **Site URL** to your Pages address (`https://<your-username>.github.io/<repository>/`) and add `https://<your-username>.github.io/<repository>/set-password.html` under **Redirect URLs**. The invite link only works with this in place.
4. Optional: in **Authentication → Emails → Templates**, edit the **Invite user** email (for example "You've been added as a teacher on ClassCode").

### 4. Deploy the admin-users function

Creating teacher accounts and sending invites needs Supabase's secret service-role key, so it runs on Supabase as an Edge Function, not in the website. Either:

- **In the Supabase dashboard:** **Edge Functions → Deploy a new function → Via Editor**, name it exactly `admin-users`, replace the example code with the contents of [`supabase/functions/admin-users/index.ts`](supabase/functions/admin-users/index.ts), and deploy.
- **Or with the Supabase CLI:** `supabase functions deploy admin-users --project-ref <your-project-ref>` from this repository.

The function reads the project URL and secret key that Supabase provides to every function; there is nothing else to configure. It checks for itself that the caller is an admin, so in the function's **Details** you can turn **Verify JWT with legacy secret** off. Do that if the admin page reports "Invalid JWT" or "Unauthorized" (projects using the newer `sb_publishable_…` keys need it off).

### 5. Make yourself the owner

1. Open the site and create an account with your own email, or use **Continue with Google**. It starts as a student account.
2. In Supabase's **SQL Editor**, run this with your email. It only works once the email address has been confirmed:

```sql
update public.profiles set role = 'owner'
where id = (select id from auth.users where email = 'you@example.org' and email_confirmed_at is not null);
```

3. Sign out and back in. As the **owner** you run the whole site:
   - **Schools & CCAs**: add each school or CCA, give it a link (`classcode.net/<name>`), and add its **school admins**.
   - **Staff**: every teacher and admin, and which school or CCA they belong to.
   - **Setup**: a checklist of what's set up and what to fix.

**Roles:**
- An **owner** sees and manages everything.
- A **school admin** manages only their own school or CCA: its teachers (**Manage teachers**) and its classes.
- A **teacher** manages their own classes, plus any class where they've been added as a **co-teacher**.
- Admins who don't belong to a school or CCA manage the classes that don't belong to one either, as before.

**School links:** `classcode.net/<name>` opens ClassCode for just that school or CCA.
- The page shows its name.
- Join codes only work for its classes.
- Teachers and admins from other schools are turned away.
- **Owners can sign in on any school's link, or on the main link.**

This works on GitHub Pages through `docs/404.html`. If you later move the domain to a host with wildcard subdomains, such as Cloudflare, `<name>.classcode.net` works too, with no code change.

### 6. Google sign-in and emailing students (optional)

With this, everyone can press **Continue with Google** (school Google accounts and any other Google account), and teachers can **email students from their own Gmail** with each student's marks filled in (`{{name}}`, `{{score}}`, `{{grade}}`...; the full list is in the email window).

1. Go to [console.cloud.google.com](https://console.cloud.google.com), sign in, and create a project called **ClassCode**.
2. **APIs & Services → Library**: search for **Gmail API** and press **Enable**.
3. **Google Auth Platform** (or **OAuth consent screen**):
   - **Branding**: app name `ClassCode`, your support email, home page `https://classcode.net`, and under **Authorized domains** add `classcode.net` and `supabase.co`.
   - **Audience**: choose **External**, so school accounts *and* other Google accounts can sign in.
   - **Data access**: add the scopes `openid`, `.../auth/userinfo.email`, `.../auth/userinfo.profile` and `.../auth/gmail.send`.
4. **Clients → Create client → Web application**:
   - **Authorized JavaScript origins**: `https://classcode.net`
   - **Authorized redirect URIs**: `https://YOUR-PROJECT.supabase.co/auth/v1/callback` (your SUPABASE_URL followed by `/auth/v1/callback`)
   - Copy the **Client ID** and the **Client secret**.
5. In Supabase: **Authentication → Sign In / Providers → Google**: turn it on and paste the Client ID and Client secret. Then **Authentication → URL Configuration**: set **Site URL** to `https://classcode.net` and add `https://classcode.net/**` under **Redirect URLs**.
6. In `docs/config.js`: `GOOGLE_SIGN_IN` is already `true` (until step 5 is done, the button says Google isn't switched on yet). Paste the Client ID into `GOOGLE_CLIENT_ID` to let teachers send email from Gmail. Never put the client secret in the site.

Things to know:
- **Who becomes what:** someone who signs in with Google for the first time gets a student account. A teacher or student who already has an account with the same email address keeps it: Google is just another way into it.
- **Testing vs published:** while the Google app's **Audience** is in *Testing*, only the people you add as **test users** (up to 100) can use it. Press **Publish app** when you're ready. Sign-in only needs basic permissions, so it works for everyone straight away. Sending email (`gmail.send`) is a "sensitive" permission: until Google verifies the app, teachers see a "Google hasn't verified this app" screen the first time (they can press **Advanced → Go to ClassCode**), and at most 100 people can give that permission. That's fine for teachers, because students never send email. To remove the warning, submit the app for verification under **Verification Center**. Because you own `classcode.net`, you can prove it in Google Search Console as part of that.
- **A school's Google Workspace** may block apps it doesn't know. If school accounts get an "access blocked" or "admin hasn't approved" message, a Workspace admin should go to **admin.google.com → Security → Access and data control → API controls → Manage third-party app access**, add the app by its Client ID, and mark it **Trusted**.
- **Without Gmail set up**, the email window still lets you write and preview personal emails, copy everyone's addresses for BCC, or download them as a CSV for a mail-merge tool.

### 7. Sign in with Apple (optional)

The **Continue with Apple** button is built in but hidden (`APPLE_SIGN_IN = false` in `docs/config.js`); set it to `true` after these steps. Apple requires a paid **Apple Developer Program** membership (US$99 a year).

1. At [developer.apple.com](https://developer.apple.com/account) → **Certificates, Identifiers & Profiles → Identifiers → +**:
   - **App IDs → App**: description `ClassCode`, Bundle ID `net.classcode.app`, tick **Sign in with Apple**, then **Register**.
   - **+** again → **Services IDs**: description `ClassCode Web`, identifier `net.classcode.web`, **Register**. Open it, tick **Sign in with Apple → Configure**: primary App ID `net.classcode.app`; **Domains** `YOUR-PROJECT.supabase.co` and `classcode.net`; **Return URLs** `https://YOUR-PROJECT.supabase.co/auth/v1/callback`. **Save**.
2. **Keys → +**: name `ClassCode sign in`, tick **Sign in with Apple → Configure** (choose `net.classcode.app`), **Register**, and **download the .p8 file** (Apple only lets you download it once). Note the **Key ID**, and your **Team ID** (top right of the developer site).
3. In Supabase: **Authentication → Sign In / Providers → Apple**: turn it on, put `net.classcode.web` in **Client IDs**, and for the **Secret Key** use the generator in Supabase's guide ([Login with Apple](https://supabase.com/docs/guides/auth/social-login/auth-apple)) with your Team ID, Key ID, Services ID and .p8 file. **Save**.
4. **The Apple secret expires after 6 months**: put a reminder in your calendar to generate a new one (step 3) before then, or Apple sign-in stops working.

People who sign in with Apple for the first time get a student account. Apple lets people hide their email address (it then gives an `@privaterelay.appleid.com` address), so those accounts won't match an existing account or an email-list invite. Students who want to be added by email should use Google or their school email.

## How it works

```
GitHub Pages   serves the site (editor, terminal, Python runtime) as plain files
Supabase       accounts, classes, saved files, and the live relay between student and teacher
Browser        runs the student's code
```

- **Running code**: Python runs through [Pyodide](https://pyodide.org) (Python compiled for the browser); JavaScript and TypeScript run in a Node.js-like runner (`require`/`import`, npm packages, `fs`, `path`, `readline`, `process`); Lua and SQLite have their own runners. Each program runs in a background worker, so Stop (Ctrl+C) always works. Web pages render in a sealed preview frame that can't reach the rest of the site; files a page names that aren't in the workspace simply fail to load, as they would on a real web server.
- **Live view**: the student's tab sends terminal output and file edits over a private Supabase Realtime channel. The teacher's tab shows them and sends back keystrokes, file edits and Run. Only the student, the class's teacher and admins can join a workspace's channel.
- **Model workspace**: starter files live in their own table (`class_files`). When a student joins, the database copies them into the student's workspace in the same step. Later changes to the model don't change students' copies; use **Give to students already in the class** to add new files to everyone.
- **Accounts**: everyone who signs up on the site is a student. The `admin-users` function invites teachers by email and gives them the teacher role; the "set password" link lands on `set-password.html`. On **Manage teachers** an admin can resend an invite, send a password-reset email to a teacher who has forgotten theirs, or remove a teacher (which also deletes that teacher's classes and the students' work in them).
- **Idle close**: the workspace page watches for keyboard, mouse and touch input (the teacher typing also counts). After `IDLE_MINUTES` (set in `docs/config.js`, default 60) the session ends and a "Reopen workspace" button appears. Closing the tab also closes the workspace.
- **Files** are saved to Supabase as the student types: up to 200 files and folders per workspace, text files up to 256 KB and pictures up to about 2 MB each.
- **Assignments** are stored in `assignments` (quiz answers separately in `assignment_keys`, which only the teacher can read) and `submissions`. Students can only hand in and unsubmit through database functions, so they can't change their own marks; quizzes are marked by the database.
- **Class controls** are columns on `classes`, changed through `set_class_state`; **attendance** is written by `mark_present` (a student can only mark their own workspace); **students added by email** wait in `class_invites` until `claim_invites` runs at their sign-in; **code history** is kept in `file_versions` by a trigger on `files`.
- **Signatures** are saved by `sign_document` (once per student, and only for a class they're in) as small PNG images in `signatures`, together with the document's text at that moment; students can't change or delete them, and teachers can reset them.
- **Learning materials** are stored in the `materials` table (files as data URLs, up to about 3 MB each, 150 per class); only that class's teacher (or an admin) can add, change or delete them, and only the class can read them. Notes are shown in a frame where no scripts can run.
- **Class messages** are stored in the `announcements` table and sent live over the class's channel; only that class's teacher (or an admin) can post or delete them, and only its students can read them.

## Things to know

- **Use Chrome or Edge.** Python's `input()` relies on a browser feature that Firefox and Safari may not have yet. Everything else works in any modern browser.
- **Packages need the internet.** Python's science packages (`numpy`, `pandas`, `matplotlib`, …) load from `cdn.jsdelivr.net` the first time they're imported, `pip install` downloads from `pypi.org` and `files.pythonhosted.org`, and npm packages come from `cdn.jsdelivr.net`. If the school network blocks those addresses, only the built-in libraries work. Try `pip install cowsay` and `npm install lodash` once on your network to check.
- **Anyone who finds the site can create a student account.** Without a join code it can't see any class, but it does use your Supabase quota.
- **Forgotten passwords:** anyone can use **Forgot password?** on the sign-in page (this needs the email setup in step 3). Admins can also send a reset to a teacher from **Manage teachers**.
- **A student's code runs on the student's own device.** A slow laptop means slow programs, and Ctrl+C stops a runaway program by restarting Python.
- **When a teacher and student type in the same file at once**, both edits are kept, but if they type on the same line at the same moment the result can be jumbled. In practice, take turns on a line.
- **Supabase free plan limits** apply (database size, simultaneous live connections, messages per month). A typical single class is well inside them; check Supabase's pricing page if you plan to run many classes at once.

## Running it for a school

[OPERATIONS.md](OPERATIONS.md) has a 15-minute check to run after every update, load test results (2,000 students on one project), how to keep and test backups, a pilot checklist for a new school, and what to do when something goes wrong. Re-run the load test with `tools/load-test/run.sh` (needs Docker).

## Updating the site

Every page loads its files with a version tag (`?v=...`), so after an update browsers fetch the new files instead of reusing old copies. If you change files in `docs/` yourself, run this before committing so the tag changes:

```bash
node tools/stamp-version.mjs
```

(GitHub Pages also tells browsers to keep each page for up to 10 minutes, so a just-published change can take a few minutes, or a hard reload, to appear.)

## Repository layout

| Path | What |
| --- | --- |
| `docs/` | The GitHub Pages site |
| `docs/config.js` | Supabase details, idle timeout, school name and logo |
| `docs/logo.png`, `docs/favicon.png` | The logo and the browser-tab icon |
| `docs/js/` | Dashboard, workspace page, terminal (`shell.js`), program runners (`py-worker.js`, `node-worker.js`, `lua-worker.js`), data layers |
| `docs/vendor/` | Bundled libraries: Monaco editor, xterm.js, Pyodide, supabase-js, marked, sql.js, Fengari (see `docs/vendor/README.md`) |
| `tools/stamp-version.mjs` | Adds version tags to the site's files (run after changing `docs/`) |
| `tools/load-test/` | Load test: a pretend school of 2,000 students on a throwaway database (see OPERATIONS.md) |
| `supabase/schema.sql` | Tables, access rules and functions |
| `supabase/functions/admin-users/` | Edge Function: invite, resend and remove teacher accounts |
| `server.js`, `src/`, `public/`, `test/` | The separate server version ([SERVER.md](SERVER.md)) |

## Continuous integration

Every push and pull request runs [`.github/workflows/ci.yml`](.github/workflows/ci.yml). It checks that all JavaScript parses, that the server tests pass, that the version tags in `docs/` are up to date, and that `supabase/schema.sql` applies twice to a real Supabase Postgres with Row Level Security on every table ([`tools/check-schema.sh`](tools/check-schema.sh)).

## Contributing

ClassCode is open source and contributions are welcome, from teachers and students as well as developers:

- **Report bugs and suggest ideas** in [Issues](../../issues).
- **Improve the help robot's answers** in [`docs/js/faq.js`](docs/js/faq.js), or add a **document template** in [`docs/js/doc-templates.js`](docs/js/doc-templates.js). Both are good first contributions.
- **Fix bugs and build features:** see [CONTRIBUTING.md](CONTRIBUTING.md) for how to run ClassCode locally in demo mode and how to open a pull request.

Please follow the [Code of Conduct](CODE_OF_CONDUCT.md), and report security problems privately as described in [SECURITY.md](SECURITY.md).

## License

ClassCode is released under the [MIT License](LICENSE): you can use, copy, change and share it freely, including for your own school or club. The libraries in [`docs/vendor/`](docs/vendor/README.md) keep their own licenses (MIT, and MPL-2.0 for Pyodide).
