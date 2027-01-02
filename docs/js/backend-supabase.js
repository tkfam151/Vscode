// Supabase data layer. Tables, access rules and the functions called here are
// defined in supabase/schema.sql.

/* global supabase */

const fromSignature = (s) => ({
  studentId: s.student_id, signerName: s.signer_name, signature: s.signature, guardianName: s.guardian_name,
  guardianSignature: s.guardian_signature, signedTitle: s.signed_title, signedBody: s.signed_body, signedAt: s.signed_at,
});

const fromSubmission = (s) => ({
  id: s.id, assignmentId: s.assignment_id, studentId: s.student_id, status: s.status, turnedInAt: s.turned_in_at,
  returnedAt: s.returned_at, gradedAt: s.graded_at, files: s.files, answers: s.answers, checkResults: s.check_results,
  score: s.score == null ? null : Number(s.score), autoScore: s.auto_score == null ? null : Number(s.auto_score),
  feedback: s.feedback, rubricScores: s.rubric_scores, comments: s.comments, extendedTo: s.extended_to || null,
});

export const GUEST_DOMAIN = 'guest.classcode.net';
const dataRequestRow = (r) => ({ id: r.id, userId: r.user_id, requesterName: r.requester_name, kind: r.kind, message: r.message, status: r.status, response: r.response, createdAt: r.created_at, updatedAt: r.updated_at });

export function create(url, anonKey) {
  const sb = supabase.createClient(url, anonKey);

  const ok = ({ data, error }) => {
    if (error) throw new Error(friendly(error.message));
    return data;
  };

  const host = (() => {
    try {
      return new URL(url).host;
    } catch {
      return url;
    }
  })();
  const friendly = (msg) => {
    // the browser couldn't reach Supabase at all (no internet, wrong address in config.js, blocked or paused project)
    if (/failed to fetch|networkerror|load failed|network request failed|fetch failed/i.test(msg)) {
      return `Can't reach the ClassCode server (${host}). Check the internet connection. If it keeps happening, the Supabase project may be paused, or SUPABASE_URL in config.js may be wrong.`;
    }
    if (/materials.*check constraint/i.test(msg)) return 'Check the title (1 to 120 characters), the link (starts with https://) and the size (about 3 MB at most).';
    if (/invalid login credentials/i.test(msg)) return 'Wrong email or password';
    if (/already registered/i.test(msg)) return 'That email already has an account';
    if (/email not confirmed/i.test(msg)) return 'Check your email and confirm your account first';
    return msg;
  };

  const setPasswordUrl = () => new URL('set-password.html', location.href).href.split(/[?#]/)[0];

  const adminCall = async (body) => {
    const { data, error } = await sb.functions.invoke('admin-users', { body });
    if (!error) return data;
    let message = error.message;
    try {
      message = (await error.context.json()).error || message;
    } catch {
      if (error.name === 'FunctionsFetchError' || error.context?.status === 404) {
        message = 'Could not reach the admin-users function. Has it been deployed to Supabase? (see README)';
      }
    }
    throw new Error(message);
  };

  // ✨ AI helper (supabase/functions/ai-helper)
  const aiCall = async (body) => {
    const { data, error } = await sb.functions.invoke('ai-helper', { body });
    if (!error) return data;
    let message = error.message;
    try {
      message = (await error.context.json()).error || message;
    } catch {
      if (error.name === 'FunctionsFetchError' || error.context?.status === 404) message = 'The AI helper is not set up yet. Ask your ClassCode admin.';
    }
    throw new Error(message);
  };

  // 🔗 Mendowa's ticket machine (docs/pos, owners only) to Lumen POS and the CRM (supabase/functions/mendowa-link)
  const mendowaLink = async (body) => {
    const { data, error } = await sb.functions.invoke('mendowa-link', { body });
    if (!error) return data;
    throw Object.assign(new Error('mendowa-link'), { missing: error.context?.status === 404 || (error.name === 'FunctionsFetchError' && navigator.onLine) });
  };

  const profile = async (authUser) => {
    if (!authUser) return null;
    const row = ok(await sb.from('profiles').select('*').eq('id', authUser.id).maybeSingle());
    return row ? { id: row.id, displayName: row.display_name, role: row.role, email: authUser.email, orgId: row.org_id, guestUntil: row.guest_until || null, mustChangePassword: !!row.must_change_password, avatar: row.avatar || null } : null;
  };

  return {
    async init() {
      const { data } = await sb.auth.getSession();
      return profile(data.session?.user);
    },

    // Website sign-ups are always student accounts (enforced in schema.sql).
    async signUp({ email, password, displayName }) {
      const data = ok(await sb.auth.signUp({ email: email.trim(), password, options: { data: { display_name: displayName.trim() } } }));
      if (!data.session) throw new Error('Account created. Check your email to confirm it, then sign in.');
      return profile(data.user);
    },

    // "Continue with Google / Apple": provider is 'google' or 'apple'.
    async signInWith(provider) {
      const label = provider === 'apple' ? 'Apple' : 'Google';
      // Check first that it is turned on in Supabase: otherwise the browser lands on a bare error page.
      let enabled = true;
      try {
        const r = await fetch(`${url}/auth/v1/settings`, { headers: { apikey: anonKey } });
        if (r.ok) enabled = !!(await r.json()).external?.[provider];
      } catch {
        throw new Error(friendly('Failed to fetch'));
      }
      if (!enabled) throw new Error(`${label} sign-in isn't switched on for this school yet. Sign in with your email and password for now, and ask your ClassCode admin to turn on ${label} in Supabase (Authentication → Providers → ${label}).`);
      // come back to the same page (and the same school's link, if signing in from one)
      let back = location.href.split(/[?#]/)[0];
      try {
        const school = sessionStorage.getItem('classcode_school');
        if (school) back += `?school=${encodeURIComponent(school)}`;
      } catch {}
      const options = { redirectTo: back };
      if (provider === 'google') options.queryParams = { prompt: 'select_account' };
      if (provider === 'apple') options.scopes = 'name email';
      ok(await sb.auth.signInWithOAuth({ provider, options }));
    },

    // A word with no "@" is a guest account's name.
    async signIn({ email, password }) {
      const guest = !email.includes('@');
      if (guest) await sb.rpc('purge_expired_guests').then(() => {}, () => {}); // a finished trial can't sign in
      const login = guest ? `${email.trim().toLowerCase()}@${GUEST_DOMAIN}` : email.trim();
      const { data, error } = await sb.auth.signInWithPassword({ email: login, password });
      // 🔐 count a wrong password for the account (nothing is said about whether it exists)
      if (error && !guest && /invalid login/i.test(error.message)) sb.rpc('note_failed_sign_in', { p_email: login }).then(() => {}, () => {});
      if (error && guest && /invalid login/i.test(error.message)) throw new Error('Wrong guest name or password. Guest trials stop working after 48 hours.');
      ok({ data, error });
      return profile(data.user);
    },

    // keepOnDevice: end only this browser's session, so a saved picture sign-in still works
    async signOut({ keepOnDevice = false } = {}) {
      await sb.auth.signOut(keepOnDevice ? { scope: 'local' } : undefined);
    },

    // ---- picture sign-in on a shared device: the session is kept on the device ----
    async deviceSession() {
      const { data } = await sb.auth.getSession();
      const t = data.session;
      return t ? JSON.stringify({ access_token: t.access_token, refresh_token: t.refresh_token }) : null;
    },
    async resumeSession(s) {
      const { data, error } = await sb.auth.setSession(JSON.parse(s || '{}'));
      if (error || !data.session) throw new Error('Your picture sign-in has run out. Sign in with your password once more, then set it up again.');
      return profile(data.session.user);
    },
    watchSession(fn) {
      sb.auth.onAuthStateChange((event, session) => session && (event === 'TOKEN_REFRESHED' || event === 'SIGNED_IN') && fn(session.user.id, JSON.stringify({ access_token: session.access_token, refresh_token: session.refresh_token })));
    },

    // ---- ✨ AI helper: { action: 'status' } -> { limit, used, left }; { action: 'ask', question, history, file, code } -> { reply, limit, used, left } ----
    aiHelper: (body) => aiCall(body),
    mendowaLink,

    // ---- admin: teacher accounts (supabase/functions/admin-users) ----
    async listStaff() {
      return ok(await sb.rpc('admin_list_staff')) || [];
    },

    async inviteStaff({ email, displayName, role, orgId = null }) {
      return adminCall({ action: 'invite', email, displayName, role, orgId, redirectTo: setPasswordUrl() });
    },

    async resendInvite(id) {
      return adminCall({ action: 'resend', id, redirectTo: setPasswordUrl() });
    },

    async removeStaff(id) {
      return adminCall({ action: 'remove', id });
    },

    // ---- admin: guest trial accounts (48 hours) ----
    async listGuests() {
      ok(await sb.rpc('purge_expired_guests'));
      return ok(await sb.rpc('admin_list_guests')) || [];
    },
    async createGuest({ name, password, displayName, role, orgId = null }) {
      return adminCall({ action: 'guest', name, password, displayName, role, orgId });
    },
    async extendGuest(id) {
      return adminCall({ action: 'guest_extend', id });
    },
    async removeGuest(id) {
      return adminCall({ action: 'guest_remove', id });
    },

    // ---- set-password page, opened from an invite or reset email ----
    async invitedUser() {
      const { data } = await sb.auth.getSession();
      const user = data.session?.user;
      if (!user) return null;
      const p = await profile(user);
      return { email: user.email, displayName: p?.displayName || user.email };
    },

    // "Forgot password?": Supabase emails a link to set-password.html
    async requestPasswordReset(email) {
      ok(await sb.auth.resetPasswordForEmail(String(email).trim(), { redirectTo: setPasswordUrl() }));
      return {};
    },

    async setPassword(password) {
      ok(await sb.auth.updateUser({ password }));
    },

    // 🔑 a teacher sets a password for a student in their class; the student chooses their own after signing in
    async setStudentPassword(classId, studentId, password) {
      return adminCall({ action: 'student_password', classId, id: studentId, password });
    },
    // ⚙ settings
    // 🙋 class question bank
    async writeStudentQuestion(classId, kind, text, options, answer) {
      return ok(await sb.rpc('write_student_question', { p_class: classId, p_kind: kind, p_text: text, p_options: options || [], p_answer: answer }));
    },
    async studentQuestions(classId) {
      return ok(await sb.rpc('class_student_questions', { p_class: classId })) || [];
    },
    async reviewStudentQuestion(id, approve, note = '') {
      ok(await sb.rpc('review_student_question', { p_id: id, p_approve: !!approve, p_note: note }));
    },
    async deleteStudentQuestion(id) {
      ok(await sb.rpc('delete_student_question', { p_id: id }));
    },
    async tryStudentQuestion(id, answer) {
      return ok(await sb.rpc('try_student_question', { p_id: id, p_answer: answer }));
    },
    async saveVoiceFeedback(aid, sid, audio, seconds) {
      ok(await sb.rpc('save_voice_feedback', { p_assignment: aid, p_student: sid, p_audio: audio, p_seconds: Math.round(seconds) }));
    },
    async deleteVoiceFeedback(aid, sid) {
      ok(await sb.rpc('delete_voice_feedback', { p_assignment: aid, p_student: sid }));
    },
    async voiceFeedback(aid, sid = null) {
      return ok(await sb.rpc('get_voice_feedback', { p_assignment: aid, p_student: sid }));
    },
    async stageDone(aid, idx, note) {
      ok(await sb.rpc('stage_done', { p_assignment: aid, p_idx: idx, p_note: note || '' }));
    },
    async stageUndo(aid, idx) {
      ok(await sb.rpc('stage_undo', { p_assignment: aid, p_idx: idx }));
    },
    async projectStages(aid) {
      return ok(await sb.rpc('project_stage_list', { p_assignment: aid })) || [];
    },
    async stageFeedback(aid, sid, idx, feedback, checked) {
      ok(await sb.rpc('stage_feedback', { p_assignment: aid, p_student: sid, p_idx: idx, p_feedback: feedback || '', p_checked: !!checked }));
    },
    // 🏆 robot tournaments
    async robotMaps(classId) {
      return ok(await sb.rpc('robot_maps', { p_class: classId })) || [];
    },
    async saveTournament(classId, t) {
      return ok(await sb.rpc('tournament_save', { p_class: classId, p_id: t.id || null, p_title: t.title || '', p_map_key: t.mapKey || '', p_map_name: t.mapName || '', p_map: t.map || null, p_closes_at: t.closesAt || null }));
    },
    async closeTournament(id, close) {
      ok(await sb.rpc('tournament_close', { p_id: id, p_close: !!close }));
    },
    async deleteTournament(id) {
      ok(await sb.rpc('tournament_delete', { p_id: id }));
    },
    async tournaments(classId) {
      return ok(await sb.rpc('tournament_list', { p_class: classId })) || [];
    },
    async tournament(id) {
      return ok(await sb.rpc('tournament_get', { p_id: id }));
    },
    // 📅 booking: help times and parents' meetings
    async bookingList(classId) {
      return ok(await sb.rpc('booking_list', { p_class: classId })) || [];
    },
    async addBookingSlots(classId, x) {
      return ok(await sb.rpc('booking_add', { p_class: classId, p_kind: x.kind, p_starts: x.starts, p_minutes: x.minutes, p_place: x.place || '', p_note: x.note || '' }));
    },
    async deleteBookingSlots(ids) {
      return ok(await sb.rpc('booking_delete', { p_ids: ids }));
    },
    async bookSlot(id, note) {
      ok(await sb.rpc('booking_book', { p_slot: id, p_note: note || '' }));
    },
    async cancelBooking(id) {
      ok(await sb.rpc('booking_cancel', { p_slot: id }));
    },
    // 🔗 a class's parents' meeting link (parents book with their child's name, no sign-in)
    async ptmLink(classId, on = null) {
      return ok(await sb.rpc('ptm_link', { p_class: classId, p_on: on }));
    },
    async ptmPublic(token) {
      return ok(await sb.rpc('ptm_public', { p_token: token }));
    },
    async ptmPublicBook(token, id, child, name, note) {
      const r = ok(await sb.rpc('ptm_public_book', { p_token: token, p_slot: id, p_child: child || '', p_name: name || '', p_note: note || '' }));
      if (r?.error) throw new Error(r.error);
      return r;
    },
    async ptmPublicCancel(token, id, key) {
      ok(await sb.rpc('ptm_public_cancel', { p_token: token, p_slot: id, p_key: key }));
    },
    async familyBookings(token) {
      return ok(await sb.rpc('family_booking_list', { p_token: token }));
    },
    async familyBook(token, id, name, note) {
      ok(await sb.rpc('family_book', { p_token: token, p_slot: id, p_name: name || '', p_note: note || '' }));
    },
    async familyCancel(token, id) {
      ok(await sb.rpc('family_cancel', { p_token: token, p_slot: id }));
    },
    // 🗂 team project boards
    async boardList(classId) {
      return ok(await sb.rpc('board_list', { p_class: classId })) || [];
    },
    async saveBoard(classId, b) {
      return ok(await sb.rpc('board_save', { p_class: classId, p_id: b.id || null, p_title: b.title || '', p_teams: (b.teams || []).map((t) => ({ ...(t.id ? { id: t.id } : {}), name: t.name, members: t.members || [] })) }));
    },
    async deleteBoard(id) {
      ok(await sb.rpc('board_delete', { p_board: id }));
    },
    async boardCards(teamId) {
      return ok(await sb.rpc('board_card_list', { p_team: teamId })) || [];
    },
    async saveBoardCard(teamId, card) {
      return ok(await sb.rpc('board_card_save', { p_team: teamId, p_card: card }));
    },
    async deleteBoardCard(id) {
      ok(await sb.rpc('board_card_delete', { p_card: id }));
    },
    async ptmCreate(orgId, { title, starts, minutes, place = '', classIds }) {
      return ok(await sb.rpc('ptm_create', { p_org: orgId, p_title: title, p_starts: starts, p_minutes: minutes, p_place: place, p_classes: classIds }));
    },
    async ptmList(orgId) {
      return ok(await sb.rpc('ptm_list', { p_org: orgId })) || [];
    },
    async ptmSchedule(id) {
      return ok(await sb.rpc('ptm_schedule', { p_id: id })) || [];
    },
    async ptmDelete(id) {
      ok(await sb.rpc('ptm_delete', { p_id: id }));
    },
    async targets(classId) {
      return ok(await sb.rpc('targets_get', { p_class: classId }));
    },
    async saveTargets(classId, scale, rows) {
      ok(await sb.rpc('targets_save', { p_class: classId, p_scale: scale ?? null, p_rows: rows ?? null }));
    },
    async rewards(classId) {
      return ok(await sb.rpc('reward_list', { p_class: classId })) || [];
    },
    async saveReward(classId, { id = null, title, goal, reward = '' }) {
      return ok(await sb.rpc('reward_save', { p_class: classId, p_id: id, p_title: title, p_goal: goal, p_reward: reward }));
    },
    async addRewardPoints(id, delta, why = '') {
      return ok(await sb.rpc('reward_add', { p_id: id, p_delta: delta, p_why: why }));
    },
    async deleteReward(id) {
      ok(await sb.rpc('reward_delete', { p_id: id }));
    },
    async flashSets(classId) {
      return ok(await sb.rpc('flash_set_list', { p_class: classId })) || [];
    },
    async flashSaveSet(classId, { id = null, title, cards, published = true }) {
      return ok(await sb.rpc('flash_set_save', { p_class: classId, p_id: id, p_title: title, p_cards: cards, p_published: published }));
    },
    async flashDeleteSet(id) {
      ok(await sb.rpc('flash_set_delete', { p_id: id }));
    },
    async puzzleCalMine(from, to) {
      return ok(await sb.rpc('puzzle_mine', { p_from: from, p_to: to })) || [];
    },
    async puzzleCalSolve(day, points, tries) {
      ok(await sb.rpc('puzzle_solve', { p_day: day, p_points: points, p_tries: tries }));
    },
    async puzzleCalBoard(classId, month) {
      return ok(await sb.rpc('puzzle_board', { p_class: classId, p_month: `${month}-01` })) || [];
    },
    async flashSaveProgress(setId, progress) {
      ok(await sb.rpc('flash_progress_save', { p_set: setId, p_progress: progress }));
    },
    async flashClassProgress(setId) {
      return ok(await sb.rpc('flash_set_progress', { p_set: setId })) || [];
    },
    async classWords(classId) {
      return ok(await sb.rpc('class_word_list', { p_class: classId })) || [];
    },
    async saveClassWords(classId, words) {
      return ok(await sb.rpc('save_class_words', { p_class: classId, p_words: words }));
    },
    async deleteClassWord(id) {
      ok(await sb.rpc('delete_class_word', { p_id: id }));
    },
    async reviewCards() {
      return ok(await sb.rpc('my_review_cards')) || [];
    },
    async saveReviewCard(aid, qid, box, due) {
      ok(await sb.rpc('save_review_card', { p_assignment: aid, p_question: qid, p_box: box, p_due: due }));
    },
    async setMyAvatar(avatar) {
      ok(await sb.rpc('set_my_avatar', { p_avatar: avatar || null }));
    },
    async setMyName(name) {
      return ok(await sb.rpc('set_my_name', { p_name: name }));
    },
    async changeMyPassword(current, password) {
      if (String(password).length < 8) throw new Error('Use at least 8 characters');
      const { data } = await sb.auth.getUser();
      // check the current password first, so someone at an unlocked computer can't change it
      const check = await sb.auth.signInWithPassword({ email: data.user.email, password: current });
      if (check.error) throw new Error('Your current password is not right');
      ok(await sb.auth.updateUser({ password }));
    },
    async chooseOwnPassword(password) {
      ok(await sb.auth.updateUser({ password }));
      ok(await sb.rpc('password_changed'));
    },

    async listClasses() {
      return ok(await sb.rpc('my_classes')) || [];
    },

    // 🎒 the classes I am a student in (for a teacher: the ones they joined with a code)
    async learningClasses() {
      return ok(await sb.rpc('learning_classes')) || [];
    },

    async createClass(name, teacherId) {
      return ok(await sb.rpc('create_class', teacherId ? { p_name: name, p_teacher: teacherId } : { p_name: name }));
    },

    async deleteClass(id) {
      ok(await sb.from('classes').delete().eq('id', id));
    },

    async setClassBackdrop(classId, backdrop) {
      ok(await sb.rpc('set_class_backdrop', { p_class: classId, p_backdrop: backdrop }));
    },

    async getRoster(classId) {
      const data = ok(await sb.rpc('class_roster', { p_class: classId }));
      if (!data) throw new Error('Class not found');
      return data;
    },

    // ---- announcements (teacher -> whole class) ----
    async listAnnouncements(classId, limit = 50) {
      return ok(await sb.rpc('class_announcements', { p_class: classId, p_limit: limit })) || [];
    },

    async postAnnouncement(classId, body) {
      const row = ok(await sb.from('announcements').insert({ class_id: classId, body }).select('id, class_id, body, created_at').single());
      return { id: row.id, classId: row.class_id, body: row.body, createdAt: row.created_at };
    },

    async deleteAnnouncement(id) {
      ok(await sb.from('announcements').delete().eq('id', id));
    },

    // ---- learning materials ----
    // ---- 💬 class stream: posts, comments, question posts, private comments ----
    async streamList(classId) {
      return ok(await sb.rpc('stream_list', { p_class: classId })) || { mode: 'none', muted: false, posts: [] };
    },
    async streamPost(classId, { body, kind = 'note', question = null, publishAt = null, pinned = false }) {
      return ok(await sb.rpc('stream_post', { p_class: classId, p_body: body, p_kind: kind, p_question: question, p_publish_at: publishAt, p_pinned: pinned }));
    },
    async streamDelete(postId) {
      ok(await sb.rpc('stream_delete', { p_post: postId }));
    },
    async streamPin(postId, pinned) {
      ok(await sb.rpc('stream_pin', { p_post: postId, p_pinned: pinned }));
    },
    async streamComment(postId, body) {
      ok(await sb.rpc('stream_comment', { p_post: postId, p_body: body }));
    },
    async streamDeleteComment(id) {
      ok(await sb.rpc('stream_delete_comment', { p_id: id }));
    },
    async streamAnswer(postId, answer) {
      ok(await sb.rpc('stream_answer', { p_post: postId, p_answer: answer }));
    },
    async streamSettings(classId, mode) {
      ok(await sb.rpc('stream_settings', { p_class: classId, p_mode: mode }));
    },
    async streamMute(classId, studentId, muted) {
      ok(await sb.rpc('stream_mute', { p_class: classId, p_student: studentId, p_muted: muted }));
    },
    async privateThread(assignmentId, studentId = null) {
      return ok(await sb.rpc('private_thread', { p_assignment: assignmentId, p_student: studentId })) || [];
    },
    async privateComment(assignmentId, body, studentId = null) {
      ok(await sb.rpc('private_comment', { p_assignment: assignmentId, p_body: body, p_student: studentId }));
    },

    async listMaterials(classId) {
      return ok(await sb.rpc('class_materials', { p_class: classId })) || [];
    },

    async materialFile(id) {
      const row = ok(await sb.from('materials').select('body').eq('id', id).maybeSingle());
      if (!row) throw new Error('Material not found');
      return row.body;
    },

    async addMaterial(classId, { kind, title, body, fileName, hidden = false }) {
      const row = ok(
        await sb
          .from('materials')
          .insert({ class_id: classId, kind, title: String(title).trim(), body: String(body ?? ''), file_name: fileName || null, hidden: !!hidden })
          .select('id, class_id, kind, title, file_name, position, created_at, hidden')
          .single(),
      );
      return {
        id: row.id, classId: row.class_id, kind: row.kind, title: row.title, fileName: row.file_name,
        body: kind === 'file' ? null : String(body ?? ''), size: kind === 'file' ? String(body).length : null,
        position: row.position, createdAt: row.created_at, hidden: !!row.hidden,
      };
    },

    async updateMaterial(id, { title, body, position, hidden }) {
      const row = {};
      if (title !== undefined) row.title = String(title).trim();
      if (body !== undefined) row.body = String(body);
      if (position !== undefined) row.position = position;
      if (hidden !== undefined) row.hidden = !!hidden;
      ok(await sb.from('materials').update(row).eq('id', id));
    },

    async deleteMaterial(id) {
      ok(await sb.from('materials').delete().eq('id', id));
    },

    // ---- assignments and grades ----
    async listAssignments(classId) {
      return ok(await sb.rpc('class_assignments', { p_class: classId })) || [];
    },

    async getAssignment(id) {
      const a = ok(await sb.rpc('get_assignment', { p_id: id }));
      if (!a) throw new Error('Assignment not found');
      return a;
    },

    async saveAssignment(classId, a) {
      const row = {
        class_id: classId, title: String(a.title || '').trim(), instructions: a.instructions || '', kind: ['code', 'quiz'].includes(a.kind) ? a.kind : 'code',
        due_at: a.dueAt || null, points: Number(a.points ?? 100), folder: a.folder || null, starter: a.starter || [], tests: a.tests || [],
        test_file: a.testFile || null, quiz: a.quiz || [], rubric: a.rubric || [], published: a.published !== false, settings: a.settings || {},
        topic: String(a.topic || '').trim() || null, assignees: a.assignees?.length ? a.assignees : null, attachments: a.attachments || [],
      };
      if (a.id) row.id = a.id;
      const saved = ok(await sb.from('assignments').upsert(row).select('id').single());
      if (a.key || a.hints) {
        const k = { assignment_id: saved.id };
        if (a.key) k.answers = a.key;
        if (a.hints) k.hints = a.hints.map((x) => String(x || '').trim().slice(0, 2000)).filter(Boolean).slice(0, 5);
        ok(await sb.from('assignment_keys').upsert(k));
      }
      return { id: saved.id };
    },

    // ---- classwork: topics and order, join code ----
    async classTopics(classId) {
      return ok(await sb.rpc('class_topics', { p_class: classId })) || [];
    },

    async setClasswork(classId, topics, order) {
      ok(await sb.rpc('set_classwork', { p_class: classId, p_topics: topics, p_order: order }));
    },

    async classGrading(classId) {
      return ok(await sb.rpc('class_grading', { p_class: classId })) || {};
    },

    async setGrading(classId, g) {
      ok(await sb.rpc('set_grading', { p_class: classId, p_grading: g }));
    },

    async resetJoinCode(classId) {
      return ok(await sb.rpc('reset_join_code', { p_class: classId }));
    },

    async setMeetLink(classId, link) {
      ok(await sb.rpc('set_meet_link', { p_class: classId, p_link: link || null }));
    },

    async setJoinOpen(classId, open) {
      ok(await sb.rpc('set_join_open', { p_class: classId, p_open: !!open }));
    },

    async deleteAssignment(id) {
      ok(await sb.from('assignments').delete().eq('id', id));
    },

    async turnIn(id, { files = [], answers = {}, checks = null } = {}) {
      return ok(await sb.rpc('turn_in', { p_assignment: id, p_files: files, p_answers: answers, p_checks: checks }));
    },

    async saveDraft(id, { files = [], answers = {} } = {}) {
      ok(await sb.rpc('save_draft', { p_assignment: id, p_files: files, p_answers: answers }));
    },

    async revealHint(id, more = false) {
      return ok(await sb.rpc('reveal_hint', { p_assignment: id, p_more: more }));
    },

    async startQuiz(id) {
      return ok(await sb.rpc('start_quiz', { p_assignment: id }));
    },

    // ---- daily challenge ----
    async myDaily(day) {
      return ok(await sb.rpc('my_daily', { p_today: day }));
    },

    async answerDaily(day, item, correct) {
      return ok(await sb.rpc('answer_daily', { p_day: day, p_item: item, p_correct: correct }));
    },

    // ---- coding contest ----
    async startContest(classId, { title, minutes, problems, mode = 'race' }) {
      const mins = Math.max(5, Math.min(180, Math.round(Number(minutes) || 30)));
      const now = Date.now();
      const row = ok(await sb.from('contests').insert({ class_id: classId, title: String(title || 'Coding contest').slice(0, 120), problems, mode: mode === 'golf' ? 'golf' : 'race', starts_at: new Date(now).toISOString(), ends_at: new Date(now + mins * 60000).toISOString() }).select('id').single());
      return { id: row.id };
    },

    async endContest(id) {
      ok(await sb.from('contests').update({ ends_at: new Date().toISOString() }).eq('id', id));
    },

    async currentContest(classId) {
      return ok(await sb.rpc('current_contest', { p_class: classId }));
    },

    async contestAttempt(id, problemId, passed, chars = null) {
      return ok(await sb.rpc('contest_attempt', { p_contest: id, p_problem: problemId, p_passed: passed, p_chars: chars }));
    },

    // ---- ⚔️ code battles: the server compares the outputs and picks the winner ----
    async classBattles(classId) {
      return ok(await sb.rpc('class_battles', { p_class: classId }));
    },
    async battleChallenge(classId, opponentId, problem, tests) {
      return ok(await sb.rpc('battle_challenge', { p_class: classId, p_opponent: opponentId, p_problem: problem, p_tests: tests }));
    },
    async battleRespond(id, action) {
      return ok(await sb.rpc('battle_respond', { p_id: id, p_action: action }));
    },
    async battleSubmit(id, outputs) {
      return ok(await sb.rpc('battle_submit', { p_id: id, p_outputs: outputs }));
    },

    // ---- kudos ----
    async giveKudos(classId, toId, reason) {
      ok(await sb.rpc('give_kudos', { p_class: classId, p_to: toId, p_reason: reason }));
    },

    async classKudos(classId) {
      return ok(await sb.rpc('class_kudos', { p_class: classId }));
    },

    // ---- journal and goals ----
    async listJournal(classId, studentId = null) {
      let q = sb.from('journal_entries').select('*, student:profiles(display_name)').eq('class_id', classId).order('created_at', { ascending: false });
      if (studentId) q = q.eq('student_id', studentId);
      return (ok(await q) || []).map((j) => ({
        id: j.id, classId: j.class_id, studentId: j.student_id, studentName: j.student?.display_name || '', kind: j.kind, body: j.body, mood: j.mood,
        done: j.done, due: j.due, teacherNote: j.teacher_note, createdAt: j.created_at, updatedAt: j.updated_at,
      }));
    },

    async saveJournal(classId, x) {
      const { data } = await sb.auth.getUser();
      const row = { class_id: classId, student_id: data.user.id, kind: x.kind === 'goal' ? 'goal' : 'entry', body: String(x.body || '').trim(), mood: x.mood || null, done: !!x.done, due: x.due || null };
      if (x.id) ok(await sb.from('journal_entries').update(row).eq('id', x.id));
      else ok(await sb.from('journal_entries').insert(row));
    },

    async deleteJournal(id) {
      ok(await sb.from('journal_entries').delete().eq('id', id));
    },

    async journalNote(id, note) {
      ok(await sb.rpc('journal_note', { p_id: id, p_note: note }));
    },

    // ---- spotlight ----
    async setSpotlight(classId, slug, note = '') {
      ok(await sb.rpc('set_spotlight', { p_class: classId, p_slug: slug || null, p_note: note }));
    },

    async classSpotlight(classId) {
      return ok(await sb.rpc('class_spotlight', { p_class: classId }));
    },

    async unsubmit(id) {
      ok(await sb.rpc('unsubmit', { p_assignment: id }));
    },

    async gradebook(classId) {
      const data = ok(await sb.rpc('class_gradebook', { p_class: classId }));
      if (!data) throw new Error('Class not found');
      return data;
    },

    async getSubmission(assignmentId, studentId) {
      const s = ok(await sb.from('submissions').select('*').eq('assignment_id', assignmentId).eq('student_id', studentId).maybeSingle());
      return s && fromSubmission(s);
    },

    async gradeSubmission(assignmentId, studentId, changes) {
      const row = { assignment_id: assignmentId, student_id: studentId };
      const map = { score: 'score', feedback: 'feedback', rubricScores: 'rubric_scores', comments: 'comments', status: 'status' };
      for (const [k, col] of Object.entries(map)) if (changes[k] !== undefined) row[col] = changes[k];
      const now = new Date().toISOString();
      if (changes.score !== undefined || changes.feedback !== undefined) row.graded_at = now;
      if (changes.status === 'returned') row.returned_at = now;
      const { data: a } = await sb.from('assignments').select('class_id').eq('id', assignmentId).single();
      if (a) row.class_id = a.class_id;
      const s = ok(await sb.from('submissions').upsert(row, { onConflict: 'assignment_id,student_id' }).select('*').single());
      return fromSubmission(s);
    },

    // ---- class controls, attendance, students added by email, code history ----
    async classState(classId) {
      return ok(await sb.rpc('class_state', { p_class: classId }));
    },

    async setClassState(classId, changes) {
      return ok(await sb.rpc('set_class_state', { p_class: classId, p_state: changes }));
    },

    async markPresent(workspaceId) {
      const d = new Date();
      const day = new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
      ok(await sb.rpc('mark_present', { p_ws: workspaceId, p_day: day }));
    },

    async attendance(classId, days = 14) {
      return ok(await sb.rpc('class_attendance', { p_class: classId, p_days: days })) || [];
    },

    async listInvites(classId) {
      const rows = ok(await sb.from('class_invites').select('email, name, created_at').eq('class_id', classId).order('created_at'));
      return rows.map((r) => ({ email: r.email, name: r.name, createdAt: r.created_at }));
    },

    async addInvites(classId, people) {
      const rows = people.map((p) => ({ class_id: classId, email: String(p.email || '').trim().toLowerCase(), name: String(p.name || '').slice(0, 60) }));
      const bad = rows.find((r) => !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(r.email));
      if (bad) throw new Error(`Not an email address: ${bad.email}`);
      const data = ok(await sb.from('class_invites').upsert(rows, { onConflict: 'class_id,email', ignoreDuplicates: true }).select('email'));
      return { added: data?.length ?? rows.length };
    },

    async removeInvite(classId, email) {
      ok(await sb.from('class_invites').delete().eq('class_id', classId).eq('email', email));
    },

    async claimInvites() {
      return ok(await sb.rpc('claim_invites')) || 0;
    },

    // ---- 🔒 hidden checks (the server compares; answers never reach students) ----
    async hiddenChecks(id) {
      return ok(await sb.rpc('hidden_checks', { p_assignment: id })) || [];
    },
    async checkHidden(id, outputs) {
      return ok(await sb.rpc('check_hidden', { p_assignment: id, p_outputs: outputs }));
    },
    async challengeBoard(id) {
      return ok(await sb.rpc('challenge_board', { p_assignment: id })) || [];
    },

    async workspaceTimeline(workspaceId) {
      return ok(await sb.rpc('workspace_timeline', { p_ws: workspaceId })) || [];
    },

    async fileHistory(workspaceId, path) {
      return ok(await sb.rpc('file_history', { p_ws: workspaceId, p_path: path })) || [];
    },

    // ---- documents to sign ----
    async listDocuments(classId) {
      return ok(await sb.rpc('class_documents', { p_class: classId })) || [];
    },

    async getDocument(id) {
      const d = ok(await sb.from('documents').select('*').eq('id', id).maybeSingle());
      if (!d) throw new Error('Document not found');
      const { data: session } = await sb.auth.getSession();
      const mine = ok(await sb.from('signatures').select('*').eq('document_id', id).eq('student_id', session.session?.user.id).maybeSingle());
      return {
        id: d.id, classId: d.class_id, title: d.title, body: d.body, requireGuardian: d.require_guardian, dueAt: d.due_at, published: d.published,
        mine: mine && fromSignature(mine),
      };
    },

    async saveDocument(classId, d) {
      const row = {
        class_id: classId, title: String(d.title || '').trim(), body: d.body || '', require_guardian: !!d.requireGuardian,
        due_at: d.dueAt || null, published: d.published !== false, updated_at: new Date().toISOString(),
      };
      if (d.id) row.id = d.id;
      return { id: ok(await sb.from('documents').upsert(row).select('id').single()).id };
    },

    async deleteDocument(id) {
      ok(await sb.from('documents').delete().eq('id', id));
    },

    async signDocument(id, { name, signature, guardianName = null, guardianSignature = null }) {
      return ok(await sb.rpc('sign_document', { p_document: id, p_name: name, p_signature: signature, p_guardian_name: guardianName, p_guardian_signature: guardianSignature }));
    },

    async documentSignatures(id) {
      return (ok(await sb.from('signatures').select('*').eq('document_id', id)) || []).map(fromSignature);
    },

    async resetSignature(documentId, studentId) {
      ok(await sb.from('signatures').delete().eq('document_id', documentId).eq('student_id', studentId));
    },

    // ---- help requests ----
    async askTeacher({ workspaceId, message, filePath = null, line = null }) {
      return ok(await sb.rpc('create_help_request', { p_ws: workspaceId, p_message: message, p_file: filePath, p_line: line }));
    },

    async helpRequests(classId, includeSolved = true) {
      return ok(await sb.rpc('help_requests_for', { p_class: classId, p_include_solved: includeSolved })) || [];
    },

    async replyHelp(requestId, body) {
      ok(await sb.rpc('reply_help_request', { p_request: requestId, p_body: body }));
    },

    async setHelpStatus(requestId, status) {
      ok(await sb.rpc('set_help_status', { p_request: requestId, p_status: status }));
    },

    // ---- starter files (the teacher's model workspace for a class) ----
    async listStarterFiles(classId) {
      return ok(await sb.from('class_files').select('path, content').eq('class_id', classId));
    },

    async saveStarterFile(classId, path, content) {
      ok(await sb.from('class_files').upsert({ class_id: classId, path, content, updated_at: new Date().toISOString() }));
    },

    async deleteStarterFile(classId, path) {
      ok(await sb.from('class_files').delete().eq('class_id', classId).eq('path', path));
    },

    async planAssignments(classId, plan) {
      return ok(await sb.rpc('plan_assignments', { p_class: classId, p_plan: plan }));
    },

    async assignmentInsights(id) {
      return ok(await sb.rpc('assignment_insights', { p_assignment: id }));
    },

    async classCodeSearch(classId, query, matchCase = false) {
      return ok(await sb.rpc('class_code_search', { p_class: classId, p_query: query, p_case: !!matchCase })) || [];
    },

    async pushFileToClass(classId, path, content, replace = false) {
      return ok(await sb.rpc('class_push_file', { p_class: classId, p_path: path, p_content: content, p_replace: !!replace }));
    },

    async copyStarterToStudents(classId) {
      return ok(await sb.rpc('copy_starter_files', { p_class: classId }));
    },

    // ---- co-teachers ----
    async addCoTeacher(classId, teacherId) {
      ok(await sb.rpc('add_co_teacher', { p_class: classId, p_teacher: teacherId }));
    },

    async removeCoTeacher(classId, teacherId) {
      ok(await sb.rpc('remove_co_teacher', { p_class: classId, p_teacher: teacherId }));
    },

    async classTeacherChoices(classId) {
      return ok(await sb.rpc('class_teacher_choices', { p_class: classId })) || [];
    },

    // ---- schools and CCAs (owners) ----
    async listOrgs() {
      return ok(await sb.rpc('list_orgs')) || [];
    },

    async createOrg({ name, kind, slug = null }) {
      return { id: ok(await sb.rpc('save_org', { p_id: null, p_name: name, p_kind: kind, p_slug: slug || null })) };
    },

    async updateOrg(id, { name, kind, slug = null }) {
      ok(await sb.rpc('save_org', { p_id: id, p_name: name, p_kind: kind, p_slug: slug || null }));
    },

    async getOrg(id) {
      const cols = 'id, name, kind, slug, features, logo, safety, color, calendar';
      let res = await sb.from('organizations').select(`${cols}, print`).eq('id', id).maybeSingle();
      // a database not yet updated to version 35 has no letterhead column: still open the school
      if (res.error && /print/.test(res.error.message || '')) res = await sb.from('organizations').select(cols).eq('id', id).maybeSingle();
      const o = ok(res);
      if (!o) throw new Error('School or CCA not found');
      return o;
    },

    // 🎨 themes
    async siteTheme() {
      return ok(await sb.rpc('site_theme')) || { theme: 'off', orgs: [] };
    },
    async setSiteTheme(theme, orgs = []) {
      return ok(await sb.rpc('set_site_theme', { p_theme: theme, p_orgs: orgs }));
    },
    async setOrgTheme(orgId, theme) {
      ok(await sb.rpc('set_org_theme', { p_org: orgId, p_theme: theme }));
    },
    async myTheme(orgId = null) {
      const res = await sb.rpc('my_theme', { p_org: orgId });
      return res.error ? 'off' : res.data || 'off'; // an older database has no themes yet
    },
    // 🏫 Batch CC: new school year, departments, staff notices, sign-in activity, storage
    async moveStudents(from, to) {
      return ok(await sb.rpc('move_students', { p_from: from, p_to: to }));
    },
    async orgDepartments(orgId) {
      return ok(await sb.rpc('org_departments', { p_org: orgId })) || [];
    },
    async saveDepartment(orgId, id, name, members = [], heads = []) {
      return ok(await sb.rpc('save_department', { p_org: orgId, p_id: id || null, p_name: name, p_members: members, p_heads: heads }));
    },
    async deleteDepartment(id) {
      ok(await sb.rpc('delete_department', { p_id: id }));
    },
    async departmentPage(id) {
      return ok(await sb.rpc('department_page', { p_id: id }));
    },
    async addDepartmentLink(id, title, url) {
      ok(await sb.rpc('add_department_link', { p_id: id, p_title: title, p_url: url }));
    },
    async deleteDepartmentLink(linkId) {
      ok(await sb.rpc('delete_department_link', { p_link: linkId }));
    },
    async postStaffNotice(orgId, title, body, pinned = false) {
      return ok(await sb.rpc('post_staff_notice', { p_org: orgId, p_title: title, p_body: body, p_pinned: !!pinned }));
    },
    async deleteStaffNotice(id) {
      ok(await sb.rpc('delete_staff_notice', { p_id: id }));
    },
    async myStaffNotices(orgId = null) {
      const r = await sb.rpc('my_staff_notices', { p_org: orgId });
      return r.error ? [] : r.data || [];
    },
    async markNoticeRead(id) {
      ok(await sb.rpc('mark_notice_read', { p_id: id }));
    },
    async noticeReaders(id) {
      return ok(await sb.rpc('notice_readers', { p_id: id })) || [];
    },
    async signInActivity(orgId) {
      return ok(await sb.rpc('org_sign_in_activity', { p_org: orgId })) || [];
    },
    async requirePasswordChange(userId) {
      ok(await sb.rpc('require_password_change', { p_user: userId }));
    },
    async orgStorage(orgId) {
      return ok(await sb.rpc('org_storage', { p_org: orgId }));
    },
    async adminDeleteFile(workspaceId, path) {
      ok(await sb.rpc('admin_delete_file', { p_workspace: workspaceId, p_path: path }));
    },
    // 🗂 rubric bank
    async rubricBank() {
      return ok(await sb.rpc('rubric_bank_list')) || [];
    },
    async saveRubric(name, rubric, shared = false, id = null) {
      return ok(await sb.rpc('save_rubric', { p_name: name, p_rubric: rubric, p_shared: !!shared, p_id: id }));
    },
    async deleteRubric(id) {
      ok(await sb.rpc('delete_rubric', { p_id: id }));
    },
    // ⏳ ask for more time
    async requestExtension(assignmentId, days, reason) {
      return ok(await sb.rpc('request_extension', { p_assignment: assignmentId, p_days: days, p_reason: reason }));
    },
    async myExtension(assignmentId) {
      const r = await sb.rpc('my_extension', { p_assignment: assignmentId });
      return r.error ? null : r.data; // an older database has no requests yet
    },
    async classExtensions(classId) {
      return ok(await sb.rpc('class_extension_requests', { p_class: classId })) || [];
    },
    async decideExtension(id, approve, days = null, reply = '') {
      ok(await sb.rpc('decide_extension', { p_id: id, p_approve: !!approve, p_days: days, p_reply: reply }));
    },
    // 📊 question analysis
    async quizAnswers(assignmentId) {
      return ok(await sb.rpc('quiz_answers', { p_assignment: assignmentId })) || [];
    },
    // 🧾 second marking
    async setSecondMarkSample(assignmentId, students) {
      ok(await sb.rpc('set_second_mark_sample', { p_assignment: assignmentId, p_students: students }));
    },
    async saveSecondMark(assignmentId, studentId, score, rubricScores = {}, note = '') {
      ok(await sb.rpc('save_second_mark', { p_assignment: assignmentId, p_student: studentId, p_score: score === '' ? null : score, p_rubric: rubricScores, p_note: note }));
    },
    async secondMarks(assignmentId) {
      return ok(await sb.rpc('second_marks_list', { p_assignment: assignmentId })) || [];
    },
    // 📝 lesson log
    async saveLessonLog(classId, title, note, data) {
      return ok(await sb.rpc('save_lesson_log', { p_class: classId, p_title: title, p_note: note, p_data: data }));
    },
    async lessonLogs(classId) {
      return ok(await sb.rpc('class_lesson_logs', { p_class: classId })) || [];
    },
    async deleteLessonLog(id) {
      ok(await sb.rpc('delete_lesson_log', { p_id: id }));
    },
    // 📇 Pokémon card Pokédex (classcode.net/pokemondex): each person's own cards
    async pokedexCards() {
      return ok(await sb.rpc('pokedex_list')) || [];
    },
    async pokedexSave(c) {
      ok(await sb.rpc('pokedex_save', { p_key: c.key, p_name: c.name || '', p_set: c.set || '', p_local: c.localId || '', p_dex: c.dex || [], p_image: c.image || '', p_qty: c.qty }));
    },
    // 🧷 my snippets
    async mySnippets() {
      return ok(await sb.rpc('my_snippet_list')) || [];
    },
    async saveMySnippet(name, lang, code) {
      return ok(await sb.rpc('save_my_snippet', { p_name: name, p_lang: lang, p_code: code }));
    },
    async deleteMySnippet(id) {
      ok(await sb.rpc('delete_my_snippet', { p_id: id }));
    },
    async siteEvents() {
      return ok(await sb.rpc('site_events')) || [];
    },
    async remoteTestCodes() {
      return ok(await sb.rpc('remote_test_codes')) || [];
    },
    async setRemoteTestCodes(codes) {
      return ok(await sb.rpc('set_remote_test_codes', { p_codes: codes })) || [];
    },
    async setSiteEvents(events) {
      return ok(await sb.rpc('set_site_events', { p_events: events }));
    },
    async orgEvents(orgId) {
      return ok(await sb.rpc('org_events', { p_org: orgId })) || [];
    },
    async setOrgEvents(orgId, events) {
      return ok(await sb.rpc('set_org_events', { p_org: orgId, p_events: events }));
    },
    async orgTheme(orgId) {
      const res = await sb.from('organizations').select('theme').eq('id', orgId).maybeSingle();
      return res.error ? '' : res.data?.theme || '';
    },

    async setOrgLogo(orgId, logo) {
      ok(await sb.rpc('set_org_logo', { p_org: orgId, p_logo: logo || null }));
    },

    async setOrgPrint(orgId, print) {
      const res = await sb.rpc('set_org_print', { p_org: orgId, p_print: print });
      if (res.error && /set_org_print|schema cache|does not exist/i.test(res.error.message || '')) throw new Error('Saving the letterhead needs the database update: run supabase/schema.sql again in Supabase (version 35).');
      ok(res);
    },

    async setExtraTime(classId, studentId, pct) {
      ok(await sb.rpc('set_extra_time', { p_class: classId, p_student: studentId, p_pct: pct }));
    },

    // ---- test mode tab log ----
    async logFocus(classId, leftAt, seconds) {
      await sb.rpc('log_focus', { p_class: classId, p_left: leftAt, p_seconds: Math.round(seconds) });
    },
    async focusLog(classId, hours = 12) {
      return ok(await sb.rpc('focus_log', { p_class: classId, p_hours: hours })) || [];
    },

    // ---- 🙋 peer helpers (an offer lasts 3 hours) ----
    async listHelpers(classId) {
      return ok(await sb.rpc('list_helpers', { p_class: classId })) || [];
    },
    async setHelper(classId, topic) {
      const me = (await sb.auth.getUser()).data.user?.id;
      if (topic == null) return ok(await sb.from('class_helpers').delete().eq('class_id', classId).eq('student_id', me));
      ok(await sb.from('class_helpers').upsert({ class_id: classId, student_id: me, topic: String(topic).trim().slice(0, 60), since: new Date().toISOString() }));
    },

    // ---- 🔥 common errors right now ----
    // 🔐 escape rooms and 🐛 bug bounties
    async classPuzzles(classId) {
      return ok(await sb.rpc('class_puzzle_list', { p_class: classId })) || [];
    },
    async savePuzzle(classId, p) {
      return ok(await sb.rpc('save_puzzle', { p_class: classId, p_id: p.id || null, p_kind: p.kind, p_title: p.title, p_body: p.body, p_key: p.key, p_published: !!p.published }));
    },
    async deletePuzzle(id) {
      ok(await sb.rpc('delete_puzzle', { p_id: id }));
    },
    async puzzleTry(id, answer) {
      return ok(await sb.rpc('puzzle_try', { p_id: id, p_answer: answer }));
    },
    async reportBug(id, line, why) {
      return ok(await sb.rpc('report_bug', { p_id: id, p_line: line, p_why: why }));
    },
    async puzzleBoard(id) {
      return ok(await sb.rpc('puzzle_board', { p_id: id })) || [];
    },
    // 🏁 robot map challenges: a student's best run, and the class's race board
    async submitRobotRun(classId, run) {
      return ok(await sb.rpc('submit_robot_run', { p_class: classId, p_map: run.mapKey, p_name: run.mapName, p_seconds: run.seconds, p_hits: run.hits, p_passed: run.passed, p_code: run.code, p_trail: run.trail }));
    },
    async robotBoard(classId, mapKey) {
      return (ok(await sb.rpc('robot_board', { p_class: classId, p_map: mapKey })) || []).map((r) => ({ studentId: r.student_id, name: r.display_name, seconds: Number(r.seconds), hits: r.hits, passed: r.passed, at: r.at, trail: r.trail, code: r.code }));
    },
    async myErrors() {
      return ok(await sb.rpc('my_errors')) || [];
    },
    async setErrorNote(kind, note) {
      ok(await sb.rpc('set_error_note', { p_kind: kind, p_note: note }));
    },
    async quizPractice(id, answers) {
      return ok(await sb.rpc('quiz_practice', { p_assignment: id, p_answers: answers })) || {};
    },
    async logError(classId, kind) {
      await sb.rpc('log_error', { p_class: classId, p_kind: kind });
    },
    async classErrors(classId, minutes = 20) {
      return ok(await sb.rpc('class_errors', { p_class: classId, p_minutes: minutes })) || [];
    },

    // ---- equipment loans ----
    async listLoans(classId) {
      const rows = ok(await sb.from('loans').select('*').eq('class_id', classId).order('out_at', { ascending: false }));
      return rows.map((l) => ({ id: l.id, classId: l.class_id, studentId: l.student_id, item: l.item, note: l.note, outAt: l.out_at, dueAt: l.due_at, backAt: l.back_at }));
    },
    async addLoan(classId, { studentId = null, item, note = '', dueAt = null }) {
      return ok(await sb.from('loans').insert({ class_id: classId, student_id: studentId, item: String(item || '').trim(), note, due_at: dueAt }).select('id').single());
    },
    async returnLoan(id, back = true) {
      ok(await sb.from('loans').update({ back_at: back ? new Date().toISOString() : null }).eq('id', id));
    },
    async deleteLoan(id) {
      ok(await sb.from('loans').delete().eq('id', id));
    },

    // ---- surveys ----
    async saveSurvey(classId, { id = null, title, questions, open = true }) {
      return ok(await sb.rpc('save_survey', { p_class: classId, p_id: id, p_title: title, p_questions: questions, p_open: open }));
    },
    async deleteSurvey(id) {
      ok(await sb.rpc('delete_survey', { p_id: id }));
    },
    async classSurveys(classId) {
      return ok(await sb.rpc('class_surveys', { p_class: classId })) || [];
    },
    async openSurveys(classId) {
      return ok(await sb.rpc('open_surveys', { p_class: classId })) || [];
    },
    async answerSurvey(id, answers) {
      ok(await sb.rpc('answer_survey', { p_survey: id, p_answers: answers }));
    },

    // ---- the school library ----
    async libraryAdd(kind, title, data, tags = []) {
      return ok(await sb.rpc('library_add', { p_kind: kind, p_title: title, p_data: data, p_tags: tags }));
    },
    async libraryList(kind = null) {
      return ok(await sb.rpc('library_list', { p_kind: kind })) || [];
    },
    async libraryDelete(id) {
      ok(await sb.rpc('library_delete', { p_id: id }));
    },

    // ---- cover teacher links ----
    async coverCreate(classId, note = '', hours = 8) {
      return ok(await sb.rpc('cover_create', { p_class: classId, p_note: note, p_hours: hours }));
    },
    async coverList(classId) {
      return ok(await sb.rpc('cover_list', { p_class: classId })) || [];
    },
    async coverDelete(token) {
      ok(await sb.rpc('cover_delete', { p_token: token }));
    },
    async coverView(token) {
      return ok(await sb.rpc('cover_view', { p_token: token }));
    },

    // ---- issued documents ----
    async issueDocuments(classId, kind, items) {
      const res = await sb.rpc('issue_documents', { p_class: classId, p_kind: kind, p_items: items });
      // a database below version 35 can't keep a register yet: still print
      if (res.error && /issue_documents|schema cache|does not exist/i.test(res.error.message || '')) return 0;
      return ok(res);
    },

    async verifyDocument(ref) {
      return ok(await sb.rpc('verify_document', { p_ref: ref }));
    },

    async listIssued({ classId = null, orgId = null } = {}) {
      return ok(await sb.rpc('list_issued', { p_class: classId, p_org: orgId, p_limit: 500 })) || [];
    },

    async revokeDocument(ref, reason = '') {
      ok(await sb.rpc('revoke_document', { p_ref: ref, p_reason: reason }));
    },

    async setOrgFeatures(orgId, features) {
      ok(await sb.rpc('set_org_features', { p_org: orgId, p_features: features }));
    },

    // ---- school admin ----
    async schoolDashboard(orgId) {
      return ok(await sb.rpc('school_dashboard', { p_org: orgId })) || [];
    },

    async schoolAnnounce(orgId, body) {
      return ok(await sb.rpc('school_announce', { p_org: orgId, p_body: body }));
    },

    async setClassesArchived(classIds, archived) {
      return ok(await sb.rpc('set_classes_archived', { p_classes: classIds, p_archived: archived }));
    },

    async activityLog(orgId, limit = 300) {
      return ok(await sb.rpc('activity_log', { p_org: orgId, p_limit: limit })) || [];
    },

    async setOrgLook(orgId, { color = null, calendar = null }) {
      ok(await sb.rpc('set_org_look', { p_org: orgId, p_color: color, p_calendar: calendar }));
    },

    // ---- safety ----
    async setOrgSafety(orgId, safety) {
      ok(await sb.rpc('set_org_safety', { p_org: orgId, p_safety: safety }));
    },

    async reportContent({ classId, kind = 'other', target = null, excerpt = '', reason, note = '' }) {
      return ok(await sb.rpc('report_content', { p_class: classId, p_kind: kind, p_target: target, p_excerpt: excerpt, p_reason: reason, p_note: note }));
    },

    async reports({ classId = null, orgId = null, openOnly = true } = {}) {
      return ok(await sb.rpc('reports_for', { p_class: classId, p_org: orgId, p_open_only: openOnly })) || [];
    },

    async handleReport(id, status, action = '') {
      ok(await sb.rpc('handle_report', { p_id: id, p_status: status, p_action: action }));
    },

    async orgBySlug(slug) {
      return ok(await sb.rpc('org_by_slug', { p_slug: slug }));
    },

    async deleteOrg(id) {
      ok(await sb.rpc('delete_org', { p_id: id }));
    },

    async setUserOrg(userId, orgId) {
      ok(await sb.rpc('set_user_org', { p_user: userId, p_org: orgId || null }));
    },

    // ---- pair programming ----
    async setPairs(classId, pairs) {
      ok(await sb.rpc('set_pairs', { p_class: classId, p_pairs: pairs }));
    },

    async listPairs(classId) {
      return (ok(await sb.from('pairs').select('a, b').eq('class_id', classId)) || []).map((p) => [p.a, p.b]);
    },

    // ---- watch the class & seating ----
    async classSnapshot(classId) {
      return ok(await sb.rpc('class_snapshot', { p_class: classId })) || [];
    },

    async getSeating(classId) {
      const row = ok(await sb.from('class_seating').select('cols, rows, layout').eq('class_id', classId).maybeSingle());
      return row || { cols: 6, rows: 5, layout: {} };
    },

    async saveSeating(classId, { cols, rows, layout }) {
      ok(await sb.from('class_seating').upsert({ class_id: classId, cols, rows, layout, updated_at: new Date().toISOString() }));
    },

    // 📔 class yearbook
    async yearbook(classId) {
      return ok(await sb.rpc('yearbook', { p_class: classId }));
    },
    async yearbookQuote(classId, quote) {
      ok(await sb.rpc('yearbook_quote', { p_class: classId, p_quote: quote }));
    },
    async yearbookClear(classId, studentId) {
      ok(await sb.rpc('yearbook_clear', { p_class: classId, p_student: studentId }));
    },
    // 🎮 live quiz game
    async quizGameSave(classId, { id = null, title, questions }) {
      return ok(await sb.rpc('quiz_game_save', { p_class: classId, p_id: id, p_title: title, p_questions: questions }));
    },
    async quizGameList(classId) {
      return ok(await sb.rpc('quiz_game_list', { p_class: classId })) || [];
    },
    async quizGameDelete(id) {
      ok(await sb.rpc('quiz_game_delete', { p_id: id }));
    },
    async quizGameStep(id, action) {
      ok(await sb.rpc('quiz_game_step', { p_id: id, p_action: action }));
    },
    async quizGameAnswer(id, q, choice) {
      ok(await sb.rpc('quiz_game_answer', { p_id: id, p_q: q, p_choice: choice }));
    },
    async quizGameState(classId, id = null) {
      return ok(await sb.rpc('quiz_game_state', { p_class: classId, p_id: id }));
    },
    async compareClasses(ids) {
      return ok(await sb.rpc('compare_classes', { p_classes: ids })) || [];
    },
    async myActivityDays(days = 189) {
      return ok(await sb.rpc('my_activity_days', { p_days: days })) || [];
    },
    async myPartner(classId) {
      return ok(await sb.rpc('my_partner', { p_class: classId }));
    },

    // ---- family view ----
    // ---- data protection (PDPA) ----
    async myDataExport() {
      return ok(await sb.rpc('my_data_export'));
    },
    async makeDataRequest(kind, message = '') {
      return ok(await sb.rpc('make_data_request', { p_kind: kind, p_message: message }));
    },
    async myDataRequests() {
      const { data: u } = await sb.auth.getUser();
      return (ok(await sb.from('data_requests').select('*').eq('user_id', u.user.id).order('created_at', { ascending: false })) || []).map(dataRequestRow);
    },
    async dataRequests() {
      return (ok(await sb.from('data_requests').select('*').order('created_at', { ascending: false }).limit(500)) || []).map(dataRequestRow);
    },
    async answerDataRequest(id, status, response = '') {
      ok(await sb.rpc('answer_data_request', { p_id: id, p_status: status, p_response: response }));
    },
    async myConsent() {
      const { data: u } = await sb.auth.getUser();
      const c = ok(await sb.from('consents').select('*').eq('user_id', u.user.id).maybeSingle());
      return c && { version: c.version, guardianName: c.guardian_name, guardianRelation: c.guardian_relation, acceptedAt: c.accepted_at };
    },
    async giveConsent(version, guardianName = '', guardianRelation = '') {
      ok(await sb.rpc('give_consent', { p_version: version, p_guardian: guardianName, p_relation: guardianRelation }));
    },
    async withdrawConsent(message = '') {
      ok(await sb.rpc('withdraw_consent', { p_message: message }));
    },
    async consentStatus(orgId) {
      return ok(await sb.rpc('consent_status', { p_org: orgId })) || [];
    },
    async eraseStudent(id) {
      return adminCall({ action: 'erase_student', id });
    },

    async createFamilyLink() {
      return ok(await sb.rpc('create_family_link'));
    },

    async listFamilyLinks() {
      const rows = ok(await sb.from('family_links').select('token, created_at, last_viewed').order('created_at')) || [];
      return rows.map((r) => ({ token: r.token, createdAt: r.created_at, lastViewed: r.last_viewed }));
    },

    async deleteFamilyLink(token) {
      ok(await sb.from('family_links').delete().eq('token', token));
    },

    async familyReport(token) {
      return ok(await sb.rpc('family_report', { p_token: token }));
    },

    // ---- step-by-step lessons ----
    async listLessons(classId) {
      const rows = ok(await sb.from('lessons').select('*').eq('class_id', classId).order('created_at')) || [];
      const prog = rows.length ? ok(await sb.from('lesson_progress').select('lesson_id, done').eq('student_id', (await sb.auth.getUser()).data.user?.id).in('lesson_id', rows.map((r) => r.id))) || [] : [];
      return rows.map((r) => ({ id: r.id, classId: r.class_id, title: r.title, steps: r.steps, published: r.published, createdAt: r.created_at, updatedAt: r.updated_at, done: prog.find((p) => p.lesson_id === r.id)?.done || 0 }));
    },

    async saveLesson(classId, l) {
      const row = { class_id: classId, title: String(l.title || '').trim(), steps: l.steps || [], published: !!l.published, updated_at: new Date().toISOString() };
      if (l.id) row.id = l.id;
      const saved = ok(await sb.from('lessons').upsert(row).select('id').single());
      return { id: saved.id };
    },

    async deleteLesson(id) {
      ok(await sb.from('lessons').delete().eq('id', id));
    },

    async setLessonDone(id, done) {
      return ok(await sb.rpc('set_lesson_done', { p_lesson: id, p_done: done }));
    },

    async lessonProgress(id) {
      return ok(await sb.rpc('lesson_progress_for', { p_lesson: id })) || [];
    },

    // ---- peer review ----
    async startPeerReview(assignmentId, perStudent = 2) {
      ok(await sb.from('peer_review_rounds').upsert({ assignment_id: assignmentId, open: true, per_student: perStudent }));
    },

    async setPeerReviewOpen(assignmentId, open) {
      ok(await sb.from('peer_review_rounds').update({ open: !!open }).eq('assignment_id', assignmentId));
    },

    async myPeerReviews(assignmentId) {
      return ok(await sb.rpc('my_peer_reviews', { p_assignment: assignmentId }));
    },

    async submitPeerReview(id, good, better) {
      ok(await sb.rpc('submit_peer_review', { p_review: id, p_good: good, p_better: better }));
    },

    async peerReviewsFor(assignmentId) {
      return ok(await sb.rpc('peer_reviews_for', { p_assignment: assignmentId })) || [];
    },

    async hidePeerReview(id, hidden) {
      ok(await sb.from('peer_reviews').update({ hidden: !!hidden }).eq('id', id));
    },

    // ---- hackathons ----
    async currentHackathon(classId) {
      return ok(await sb.rpc('class_hackathon', { p_class: classId }));
    },

    async createHackathon(classId, { title, theme = '', startsAt, endsAt }) {
      const row = ok(await sb.from('hackathons').insert({ class_id: classId, title: String(title || '').trim(), theme, starts_at: startsAt || new Date().toISOString(), ends_at: endsAt }).select('id').single());
      return { id: row.id };
    },

    async updateHackathon(id, changes) {
      const map = { title: 'title', theme: 'theme', startsAt: 'starts_at', endsAt: 'ends_at', stage: 'stage' };
      const row = {};
      for (const [k, col] of Object.entries(map)) if (changes[k] !== undefined) row[col] = changes[k];
      ok(await sb.from('hackathons').update(row).eq('id', id));
    },

    async deleteHackathon(id) {
      ok(await sb.from('hackathons').delete().eq('id', id));
    },

    async setHackTeams(hackathonId, teams) {
      const old = ok(await sb.from('hack_teams').select('id').eq('hackathon_id', hackathonId)) || [];
      const keep = new Set(teams.filter((t) => t.id).map((t) => t.id));
      const gone = old.map((t) => t.id).filter((id) => !keep.has(id));
      if (gone.length) ok(await sb.from('hack_teams').delete().in('id', gone));
      for (const t of teams.filter((x) => x.id)) ok(await sb.from('hack_teams').update({ name: t.name, members: t.members }).eq('id', t.id));
      const add = teams.filter((x) => !x.id).map((t) => ({ hackathon_id: hackathonId, name: t.name, members: t.members }));
      if (add.length) ok(await sb.from('hack_teams').insert(add));
    },

    async saveHackEntry(teamId, { title, description = '', link = '' }) {
      ok(await sb.rpc('save_hack_entry', { p_team: teamId, p_title: title, p_description: description, p_link: link }));
    },

    async voteHack(hackathonId, teamId) {
      ok(await sb.rpc('vote_hack', { p_hack: hackathonId, p_team: teamId }));
    },

    // ---- live polls ----
    async startPoll(classId, { question, kind = 'choice', options = [] }) {
      ok(await sb.from('polls').update({ open: false }).eq('class_id', classId).eq('open', true));
      const row = ok(await sb.from('polls').insert({ class_id: classId, question, kind, options: kind === 'exit' ? ['1', '2', '3', '4', '5'] : kind === 'choice' ? options : [] }).select('id').single());
      return { id: row.id };
    },

    async updatePoll(id, { open, resultsShared }) {
      const ch = {};
      if (open !== undefined) ch.open = open;
      if (resultsShared !== undefined) ch.results_shared = resultsShared;
      ok(await sb.from('polls').update(ch).eq('id', id));
    },

    async currentPoll(classId) {
      return ok(await sb.rpc('current_poll', { p_class: classId }));
    },

    async answerPoll(pollId, answer) {
      ok(await sb.rpc('answer_poll', { p_poll: pollId, p_answer: answer }));
    },

    async pollAnswers(pollId) {
      return ok(await sb.rpc('poll_answers_for', { p_poll: pollId })) || [];
    },

    // ---- session calendar ----
    async listSessions(classId) {
      const rows = ok(await sb.from('class_sessions').select('*').eq('class_id', classId).order('starts_at')) || [];
      return rows.map((r) => ({ id: r.id, classId: r.class_id, startsAt: r.starts_at, endsAt: r.ends_at, title: r.title, location: r.location }));
    },

    async saveSessions(classId, list) {
      if (!list.length) return;
      ok(await sb.from('class_sessions').insert(list.map((x) => ({ class_id: classId, starts_at: x.startsAt, ends_at: x.endsAt, title: x.title || '', location: x.location || '' }))));
    },

    async deleteSession(id) {
      ok(await sb.from('class_sessions').delete().eq('id', id));
    },

    // ---- school data export ----
    async schoolCodingReport(orgId, from) {
      return ok(await sb.rpc('school_coding_report', { p_org: orgId || null, p_from: new Date(from).toISOString() })) || [];
    },

    async schoolExport(orgId) {
      return ok(await sb.rpc('school_export', { p_org: orgId || null }));
    },

    // ---- setup checklist (admins) ----
    async publishSite({ workspaceId, slug, title, entry, pages, gallery = true }) {
      return ok(await sb.rpc('publish_site', { p_ws: workspaceId, p_slug: slug, p_title: title, p_entry: entry, p_pages: pages, p_gallery: gallery }));
    },

    async getSite(slug) {
      return ok(await sb.rpc('get_site', { p_slug: slug }));
    },

    async classGallery(classId) {
      return ok(await sb.rpc('class_gallery', { p_class: classId })) || [];
    },

    async unpublishSite(slug) {
      ok(await sb.from('published_sites').delete().eq('slug', slug));
    },

    async usageStats() {
      return ok(await sb.rpc('usage_stats'));
    },

    async classProgress(classId) {
      return ok(await sb.rpc('class_progress', { p_class: classId })) || { showLeaderboard: false, students: [] };
    },

    async setupStatus() {
      const out = { demo: false };
      const v = await sb.rpc('classcode_schema_version');
      out.schemaVersion = v.error ? 0 : Number(v.data) || 0;
      try {
        const r = await adminCall({ action: 'ping' });
        out.adminFunction = r?.version >= 5 ? 'ok' : 'old';
      } catch (e) {
        out.adminFunction = /Unknown action/i.test(e.message) ? 'old' : /deployed|reach/i.test(e.message) ? 'missing' : 'error';
        out.adminFunctionError = e.message;
      }
      try {
        const r = await fetch(`${url}/auth/v1/settings`, { headers: { apikey: anonKey } });
        const s = await r.json();
        out.googleProvider = !!s.external?.google;
        out.emailConfirm = s.mailer_autoconfirm === false;
      } catch {
        out.googleProvider = null;
      }
      return out;
    },

    async setJoinCode(classId, code) {
      return ok(await sb.rpc('admin_set_join_code', { p_class: classId, p_code: code }));
    },

    async setClassTeacher(classId, teacherId) {
      return ok(await sb.rpc('admin_set_class_teacher', { p_class: classId, p_teacher: teacherId }));
    },

    async teacherWorkspace(classId) {
      return ok(await sb.rpc('teacher_workspace', { p_class: classId }));
    },

    async joinClass(code, orgId = null) {
      ok(await sb.rpc('join_class', { p_code: code, p_org: orgId }));
    },

    async removeStudent(workspaceId) {
      ok(await sb.from('enrollments').delete().eq('id', workspaceId));
    },

    async getWorkspace(id) {
      const data = ok(await sb.rpc('workspace_info', { p_ws: id }));
      if (!data) throw new Error('Workspace not found');
      return data;
    },

    async listFiles(workspaceId) {
      return ok(await sb.from('files').select('path, content').eq('workspace_id', workspaceId));
    },

    async saveFile(workspaceId, path, content) {
      ok(await sb.from('files').upsert({ workspace_id: workspaceId, path, content, updated_at: new Date().toISOString() }));
    },

    async deleteFile(workspaceId, path) {
      ok(await sb.from('files').delete().eq('workspace_id', workspaceId).eq('path', path));
    },

    /** An open room that only carries messages its members have locked themselves (docs/pos/room.js). No database rule is asked, so nothing readable goes in. */
    openRoom(name) {
      const ch = sb.channel(name, { config: { private: false, broadcast: { self: false } } });
      const handlers = new Map();
      ch.on('broadcast', { event: '*' }, ({ event, payload }) => handlers.get(event)?.(payload));
      const ready = new Promise((resolve, reject) => {
        ch.subscribe((status, err) => {
          if (status === 'SUBSCRIBED') resolve();
          else if (status !== 'CLOSED') reject(err || new Error('Could not connect to the room'));
        });
      });
      ready.catch(() => {});
      return { ready, on: (event, cb) => handlers.set(event, cb), send: (event, payload) => ch.send({ type: 'broadcast', event, payload }), close: () => sb.removeChannel(ch) };
    },

    channel(name) {
      // private: true -> Supabase checks the realtime rules in schema.sql before
      // letting anyone listen or send on this channel.
      const ch = sb.channel(name, { config: { private: true, broadcast: { self: false } } });
      const handlers = new Map();
      let presenceCb = null;
      ch.on('broadcast', { event: '*' }, ({ event, payload }) => handlers.get(event)?.(payload));
      ch.on('presence', { event: 'sync' }, () => presenceCb?.(Object.values(ch.presenceState()).flat()));
      const ready = (async () => {
        await sb.realtime.setAuth();
        await new Promise((resolve, reject) => {
          ch.subscribe((status, err) => {
            if (status === 'SUBSCRIBED') resolve();
            else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') reject(err || new Error('Could not connect to the live channel'));
          });
        });
      })();
      ready.catch(() => {});
      return {
        ready,
        on: (event, cb) => handlers.set(event, cb),
        send: (event, payload) => ch.send({ type: 'broadcast', event, payload }),
        track: (state) => ch.track(state),
        untrack: () => ch.untrack(),
        onPresence(cb) {
          presenceCb = cb;
          cb(Object.values(ch.presenceState()).flat());
        },
        close: () => sb.removeChannel(ch),
      };
    },
  };
}
