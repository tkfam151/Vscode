// Picks the data layer: Supabase when configured, otherwise the in-browser demo.
//
// Both implementations expose the same async API:
//   init() -> user | null                user = { id, displayName, email, role: 'owner' | 'admin' | 'teacher' | 'student', orgId }
//                                       owner: the whole site; admin: one school or CCA (orgId)
//   signUp({ email, password, displayName }) -> user   (always a student)
//   signIn({ email, password }) -> user
//   signInWith('google' | 'apple')     goes to Google/Apple and comes back signed in (Supabase only)
//   signOut()
//   listStaff() -> [{ id, displayName, email, role, status: 'invited' | 'active' }]   admin only
//   inviteStaff({ email, displayName, role }) -> { demoLink? }                      admin only, emails an invite
//   resendInvite(id) -> { sent: 'invite' | 'reset', demoLink? }                     admin only
//   removeStaff(id)                                                                 admin only
//   invitedUser() -> { email, displayName } | null      on set-password.html, from the email link
//   requestPasswordReset(email) -> { demoLink? }      "Forgot password?": emails a set-password link
//   setPassword(password)                               on set-password.html; signs the user in
//   listClasses()        teacher/admin: [{ id, name, joinCode, studentCount }]
//                        student: [{ id, name, teacherName, workspaceId }]
//   createClass(name, teacherId?) -> { id }              admins may name another teacher
//   setJoinCode(classId, code) -> { joinCode }        admin only: any 4-20 letters/numbers, e.g. CCA2026
//   Schools and CCAs (owners): listOrgs() -> [{ id, name, kind, admins, teacherCount, classCount }],
//     createOrg({ name, kind: 'school'|'cca' }), updateOrg(id, {...}), deleteOrg(id), setUserOrg(userId, orgId)
//   inviteStaff takes orgId (owners); admins always invite into their own school/CCA
//   Co-teachers: addCoTeacher(classId, teacherId), removeCoTeacher(...), classTeacherChoices(classId) -> [{ id, displayName }]
//   classProgress(classId) -> { showLeaderboard, students: [{ studentId, displayName, points, handIns, onTime, perfect, quizzes, days, me }] }
//       badges & points; students get their own numbers, and everyone's name + points only if the leaderboard is on
//   Published websites: publishSite({ workspaceId, slug, title, entry, pages: { path: html }, gallery }) -> { slug }
//     getSite(slug) -> { slug, title, entry, pages }  (anyone)   classGallery(classId) -> [{ slug, title, author, updatedAt, mine, inGallery }]
//     unpublishSite(slug)   the author or the class's teacher
//   usageStats() -> { scope, schools, classes, teachers, students, activeToday, active7, active30, handIns30, sites, byDay, bySchool }   admins
//   Live polls: startPoll(classId, { question, kind: 'choice'|'text'|'exit', options }) -> { id }  (closes the last one)
//     kind 'exit' is an exit ticket: the answer is JSON {c: 1-5 confidence, learned, question}
//     updatePoll(id, { open, resultsShared })   currentPoll(classId) -> { id, question, kind, options, open, resultsShared, myAnswer, counts, total } | null
//     answerPoll(pollId, answer)  students   pollAnswers(pollId) -> [{ name, answer, at }]  teachers
//   Session calendar: listSessions(classId) -> [{ id, startsAt, endsAt, title, location }]
//     saveSessions(classId, [{ startsAt, endsAt, title, location }])   deleteSession(id)   teachers
//   schoolExport(orgId) -> { school, exportedAt, classes, students, marks, attendance }   the school's admins, owners
//   issueDocuments(classId, kind, [{ ref, studentId, title }]) -> count  records printed documents (teachers of the class)
//   verifyDocument(ref) -> { ref, kind, title, studentName, className, schoolName, issuedAt, revoked, revokedAt, revokedReason } | null   anyone
//   listIssued({ classId } | { orgId }) -> [{ ref, kind, title, studentName, className, issuedAt, printedCount, issuedBy, revoked, revokedReason }]
//   revokeDocument(ref, reason)                      withdraws (or restores) a document
//   School library (teachers; shared with their own school): libraryAdd(kind, title, data, tags) -> id
//     kind: 'assignment' | 'lesson' | 'question' | 'comment';  libraryList(kind?) -> [{ id, kind, title, data, tags, author, mine, createdAt }]
//     libraryDelete(id)   the teacher who shared it, or a school admin
//   Cover teacher links: coverCreate(classId, note, hours) -> token   coverList(classId)   coverDelete(token)
//     coverView(token) -> { className, note, expiresAt, teacher, school, logo, students: [name], work: [{ title, kind, dueAt }] } | null   anyone with the link
//   setExtraTime(classId, studentId, percent)   extra time on timed quizzes (0 to 200%); getRoster students carry extraTime  teachers
//   Test mode tab log: logFocus(classId, leftAt, seconds) student;  focusLog(classId, hours) -> [{ studentId, name, leftAt, seconds }] teachers
//   Stream: streamList(classId) -> { mode: 'post'|'comment'|'none', muted, posts: [{ id, body, kind, question, pinned, publishAt, byStudent, authorName, comments, myAnswer, answers }] } members;
//     streamPost(classId, { body, kind, question, publishAt, pinned }), streamDelete(id), streamPin(id, on), streamComment(postId, body), streamDeleteComment(id),
//     streamAnswer(postId, answer) student, streamSettings(classId, mode) / streamMute(classId, studentId, muted) teachers
//   Private comments on an assignment: privateThread(assignmentId, studentId?) / privateComment(assignmentId, body, studentId?) the student and the class's teachers
//   AI helper: aiHelper({ action: 'status' }) -> { role, limit, used, left }   aiHelper({ action: 'ask', question, history, file, code }) -> { reply, tokens, limit, used, left }
//     limit/left null = no limit (owners). Daily limits in supabase/functions/ai-helper/limits.js. Demo mode throws.
//   mendowaLink({ action: 'status' | 'member' | 'order', ... })   Mendowa's ticket machine only (docs/pos/link.js); owners. Not in the demo.
//   Peer helpers: listHelpers(classId) -> [{ studentId, name, topic, since }] class;  setHelper(classId, topic | null) student
//   Common errors: logError(classId, kind) student;  classErrors(classId, minutes) -> [{ kind, n, students: [name] }] teachers
//   Loans: listLoans(classId) / addLoan(classId, { studentId, item, note, dueAt }) / returnLoan(id, back) / deleteLoan(id)   teachers
//   Surveys: saveSurvey(classId, { id?, title, questions: [{ id, type: 'rating'|'text'|'choice', text, options? }], open }) / deleteSurvey(id)
//     classSurveys(classId) -> [{ id, title, questions, open, count, answers: [{ qid: value }] }] teachers (no names)
//     openSurveys(classId) -> [{ id, title, questions, answered }] / answerSurvey(id, answers)   students
//   Picture sign-in: deviceSession() -> string   resumeSession(string) -> me   watchSession(fn(userId, session))
//     signOut({ keepOnDevice })
//   Lessons: listLessons(classId) -> [{ id, title, steps: [{ title, body, code, file, expected }], published, done }]
//     saveLesson(classId, { id?, title, steps, published }) -> { id }   deleteLesson(id)   lessonProgress(id) -> [{ name, done }]  teachers
//     setLessonDone(id, n) -> n   students (only goes up)
//   Peer review: startPeerReview(assignmentId, perStudent)  setPeerReviewOpen(assignmentId, open)  peerReviewsFor(assignmentId)  hidePeerReview(id, hidden)  teachers
//     myPeerReviews(assignmentId) -> { open, started, handedIn, toReview: [{ id, files, good, better }], aboutMe: [{ good, better }] }   submitPeerReview(id, good, better)  students
//   Hackathons: currentHackathon(classId) -> { id, title, theme, startsAt, endsAt, stage: 'building'|'voting'|'results', myTeam, myVote, teams: [{ id, name, memberNames, entry, votes }] }
//     createHackathon(classId, {...}) updateHackathon(id, {...}) deleteHackathon(id) setHackTeams(id, [{ id?, name, members }])  teachers
//     saveHackEntry(teamId, { title, description, link })  voteHack(hackathonId, teamId)  students
//   Pairs: setPairs(classId, [[studentA, studentB]])  listPairs(classId)  teachers;  myPartner(classId) -> { name, workspaceId } | null
//     a paired student opens their partner's workspace with role 'partner'
//   Family view: createFamilyLink() -> token  listFamilyLinks()  deleteFamilyLink(token)  students;  familyReport(token)  anyone with the link
//   setupStatus() -> { demo, schemaVersion, adminFunction: 'ok'|'old'|'missing'|'error', googleProvider }   setup checklist
//   setClassTeacher(classId, teacherId)                 admin only: give the class to another teacher
//   deleteClass(id)
//   getRoster(classId) -> { class: { id, name, joinCode }, students: [{ workspaceId, studentId, displayName }] }
//   listStarterFiles(classId) / saveStarterFile(classId, path, content) / deleteStarterFile(classId, path)
//                        the class's model workspace; teacher/admin only
//   copyStarterToStudents(classId) -> { files, students }   adds missing starter files to every student
//   listAnnouncements(classId) -> [{ id, classId, body, createdAt, authorName }]   newest first; class members
//   postAnnouncement(classId, body) -> { id, classId, body, createdAt }            teacher/admin
//   deleteAnnouncement(id)                                                          teacher/admin
//   listMaterials(classId) -> [{ id, classId, kind: 'note'|'link'|'file', title, body, fileName, size, position, createdAt }]
//                        in order; class members. body is Markdown (note) or the URL (link); null for files
//   materialFile(id) -> data URL                       a file material's contents
//   addMaterial(classId, { kind, title, body, fileName? }) -> material             teacher/admin
//   updateMaterial(id, { title?, body?, position? })                                teacher/admin
//   deleteMaterial(id)                                                              teacher/admin
//   Assignments (kind 'code' | 'quiz'); a = { id, classId, title, instructions, kind, dueAt, points, folder,
//     starter: [{path, content}], tests: [{name, input, expected, match}], testFile, quiz: [{id, type, text, options, points}],
//     rubric: [{id, text, points}], published, key (teacher only: { questionId: answer }), mine (the caller's submission) }
//   submission = { id, assignmentId, studentId, status: 'working'|'turned_in'|'returned', turnedInAt, returnedAt, gradedAt,
//     files, answers, checkResults, score, autoScore, feedback, rubricScores, comments: [{path, line, text}] }
//     (students only see score, feedback and comments once the teacher returns the work)
//   listAssignments(classId) -> [a without starter/quiz bodies, + questions, turnedIn (teacher), mine]
//   getAssignment(id) -> a
//   saveAssignment(classId, a) -> { id }        create or update (teacher/admin)
//   deleteAssignment(id)
//     a.topic (a name or null), a.assignees ([student ids] or null = everyone),
//     a.attachments ([{ kind: 'link'|'youtube', title, url } | { kind: 'file', title, name, data }])
//   classTopics(classId) -> [topic names in order]
//   setClasswork(classId, topics, [{ id, topic, position }])   (teacher) topic order and where work sits
//   classGrading(classId) -> { mode: 'total'|'weighted', categories: [{ id, name, weight }],
//     periods: [{ id, name, start, end }], showOverall }     setGrading(classId, g)   (teacher)
//   listAssignments also gives teachers toMark (handed in, no mark) and toReturn (marked, not returned)
//   setClassBackdrop(classId, id|null)  (teacher) the picture behind the class's name (js/backdrops.js); the class lists and getRoster give backdrop
//   setMeetLink(classId, link|null)   (teacher) a video call link; getRoster's class and students' listClasses give meetLink
//   saveDraft(assignmentId, { files, answers })   (student) work in progress, not handed in
//   resetJoinCode(classId) -> new code      setJoinOpen(classId, open)   (teacher)
//   turnIn(id, { files, answers, checks }) -> { status, turnedInAt, late }    student
//   unsubmit(id)                                                            student
//   revealHint(id, more) -> { total, used, hints }   hint ladder (more: reveal the next one)  student
//   giveKudos(classId, toId, reason) / classKudos(classId) -> { mates, received, givenToday, all }   kudos (reasons: helped idea kind teamwork effort)
//   listJournal(classId, studentId?) / saveJournal(classId, { id?, kind: 'entry'|'goal', body, mood, done, due }) / deleteJournal(id) / journalNote(id, note)
//   setSpotlight(classId, slug|null, note) / classSpotlight(classId) -> { slug, title, author, note, at } | null
//   Coding contest: startContest(classId, { title, minutes, problems }) / endContest(id) teachers;
//     currentContest(classId) -> { id, title, problems, startsAt, endsAt, running, mine, board } / contestAttempt(id, problemId, passed)
//   startQuiz(id) -> startedAt   starts a timed quiz's clock (once)                          student
//   myDaily(day) / answerDaily(day, item, correct) -> { today, streak, solved, tried }   daily challenge
//   gradebook(classId) -> { students: [{ studentId, workspaceId, displayName, email }], assignments, submissions }
//   getSubmission(assignmentId, studentId) -> submission | null              teacher
//   gradeSubmission(assignmentId, studentId, { score, feedback, rubricScores, comments, status? })  teacher
//   classState(classId) -> { locked, lockMessage, testMode, timerEnd, timerLabel }   class members
//   setClassState(classId, changes) -> state                                       teacher/admin
//   markPresent(workspaceId)            the student's workspace, when opened and while in use
//   attendance(classId, days) -> [{ workspaceId, day: 'YYYY-MM-DD', firstSeen, lastSeen, minutes }]   teacher
//   listInvites(classId) -> [{ email, name, createdAt }]   students added by email, not signed in yet
//   addInvites(classId, [{ email, name }]) -> { added }    teacher; they join on their first sign-in
//   removeInvite(classId, email)
//   claimInvites() -> number of classes joined            called after a student signs in
//   fileHistory(workspaceId, path) -> [{ id, savedAt, content, deleted }]   earlier versions, newest first
//   Help requests (a student asks their class's teachers; teachers and admins reply):
//   askTeacher({ workspaceId, message, filePath?, line? }) -> id            student, from their workspace
//   helpRequests(classId, includeSolved = true) -> [{ id, workspaceId, studentId, studentName, message, filePath, line,
//       status: 'open'|'answered'|'solved', createdAt, updatedAt, replies: [{ authorName, fromStudent, body, createdAt }] }]
//       a student gets their own; a teacher gets everyone's (unsolved first)
//   replyHelp(requestId, body)          teacher reply marks it answered; a student reply opens it again
//   setHelpStatus(requestId, 'open' | 'solved')
//   Documents to sign (e.g. an AI Usage Agreement):
//   listDocuments(classId) -> [{ id, title, requireGuardian, dueAt, published, createdAt, signedAt (student), signedCount, studentCount (teacher) }]
//   getDocument(id) -> { id, classId, title, body, requireGuardian, dueAt, published, mine: signature | null }
//   saveDocument(classId, { id?, title, body, requireGuardian, dueAt, published }) -> { id }     teacher
//   deleteDocument(id)                                                                          teacher
//   signDocument(id, { name, signature, guardianName?, guardianSignature? }) -> { signedAt }     student, once
//   documentSignatures(id) -> [{ studentId, signerName, signature, guardianName, guardianSignature, signedTitle, signedBody, signedAt }]   teacher
//   resetSignature(documentId, studentId)               teacher: the student signs again
//   (signature images are PNG data URLs)
//   teacherWorkspace(classId) -> workspaceId          the teacher's own workspace in the class (made on first use)
//   joinClass(code)      a new student starts with a copy of the starter files
//   removeStudent(workspaceId)
//   classSnapshot(classId) -> [{ workspaceId, studentId, name, path, content (first 4000 chars), updatedAt, files }]   teacher:
//                        each student's most recently changed file, for the "watch the class" grid
//   getSeating(classId) -> { cols, rows, layout: { studentId: { x, y } } }        teacher
//   saveSeating(classId, { cols, rows, layout })                                  teacher
//   Data protection (PDPA): request = { id, userId, requesterName, kind: 'access'|'correct'|'delete'|'object'|'withdraw'|'other',
//     message, status: 'open'|'done'|'declined', response, createdAt, updatedAt }
//   myDataExport() -> everything kept about the caller (JSON)
//   makeDataRequest(kind, message) -> id        myDataRequests() -> [request]
//   dataRequests() -> [request]                  admins: requests from their school's people
//   answerDataRequest(id, status, response)     admins
//   myConsent() -> { version, guardianName, guardianRelation, acceptedAt } | null
//   giveConsent(version, guardianName?, guardianRelation?)   withdrawConsent(message)
//   consentStatus(orgId) -> [{ userId, name, version, guardian, relation, acceptedAt, lastActive }]   admins
//   reportContent({ classId, kind, target, excerpt, reason, note }) -> id   class members (kind: site/peer/hack/help/other)
//   reports({ classId | orgId, openOnly }) -> [{ id, kind, reason, excerpt, note, status, action, className, reporterName, targetName, createdAt }]   teachers (class) / admins (school)
//   handleReport(id, 'open'|'resolved'|'dismissed', action)   setOrgSafety(orgId, { words, quiet: { on, from, to, days, tz } })   staff / admins
//   schoolDashboard(orgId) -> [{ id, name, teacherName, archivedAt, students, active7, minutes7, handIns7, toMark, openHelp, openReports }]   admins
//   schoolAnnounce(orgId, body) -> number of classes   setClassesArchived([classId], archived)   activityLog(orgId) -> [{ actor, action, detail, at }]
//   setOrgLook(orgId, { color, calendar: { terms: [{ name, start, end }], holidays: [{ date, name }] } })   admins
//   eraseStudent(id)      admins: delete a student's account and all their data (admin-users function)
//   getWorkspace(id) -> { id, classId, className, studentId, studentName, role: 'student' | 'teacher', kind: 'student' | 'teacher' }
//                        role = the viewer's relation to it; kind 'teacher' = a teacher's own workspace
//   listFiles(workspaceId) -> [{ path, content }]
//   saveFile(workspaceId, path, content)
//   deleteFile(workspaceId, path)
//   channel(name) -> live channel, see below
//   openRoom(name) -> { ready, on, send, close }   Mendowa's screens only (docs/pos/room.js locks every message). Not in the demo.
//
// A live channel relays messages between everyone allowed on it:
//   await ch.ready
//   ch.on(event, (payload) => {})
//   ch.send(event, payload)
//   ch.track(state)            announce "I am here" (presence)
//   ch.onPresence((states) => {})
//   ch.close()

import { SUPABASE_URL, SUPABASE_ANON_KEY } from '../config.js';

// "Try the demo" (?demo=1, remembered for this tab) runs on made-up data in this
// browser only, even when Supabase is set up: it never reaches the real database.
export const tryDemo = (() => {
  try {
    if (new URLSearchParams(location.search).has('demo')) sessionStorage.setItem('classcode_try_demo', '1');
    return sessionStorage.getItem('classcode_try_demo') === '1';
  } catch {
    return false;
  }
})();

export const demoMode = tryDemo || !SUPABASE_URL || !SUPABASE_ANON_KEY;

const mod = demoMode ? await import('./backend-local.js') : await import('./backend-supabase.js');
export const backend = demoMode ? mod.create({ tryDemo }) : mod.create(SUPABASE_URL, SUPABASE_ANON_KEY);

/** Leave "Try the demo" and go back to the real sign-in page. */
export function exitTryDemo() {
  try {
    sessionStorage.removeItem('classcode_try_demo');
    sessionStorage.removeItem('classcode_try_user');
  } catch {}
  location.href = location.pathname.replace(/[^/]*$/, '');
}
