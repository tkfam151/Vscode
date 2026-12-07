# Running ClassCode for a school

This guide covers what to check before a school starts, how many students one
Supabase project can carry, how to keep backups, and what to do when something
goes wrong. The setup steps themselves are in [README.md](README.md#setup).

## 1. After every update: a 15-minute smoke test

Run this on the real site after you re-run `supabase/schema.sql` or publish a
change. Use a test teacher account and a test student account (a second
browser profile, or a private window, for the student).

1. **Version:** sign in as the owner and open **Setup**. It should say
   "Database is up to date".
2. **Teacher:** create a class, note its join code, add one assignment with a
   hint and a timed quiz.
3. **Student:** sign up, agree to the privacy notice (with a parent's name),
   join with the code, open the workspace, run `print("hi")`, and type
   `input()` to check typing into a program works.
4. **Saving:** edit a file, wait two seconds, reload the page. The edit must
   still be there.
5. **Live:** as the teacher, lock screens, start a poll, and open **Watch the
   class**. The student's screen should follow within a few seconds.
6. **Work:** the student hands in the assignment; the teacher marks it; the
   student sees the mark.
7. **Privacy:** the student opens **My data & privacy** and downloads their
   data. The file should open and contain their work.
8. **Clean up:** remove the test student from the class (**Students** tab),
   then delete the test class.

If any step fails, see section 5.

## 2. How many students one project can carry

`tools/load-test/run.sh` builds a pretend school (50 teachers, 2,000 students,
50 classes of 40, 16,000 files, 24,000 submissions, 60,000 attendance days)
in a throwaway database. It then runs what open ClassCode pages do, all at
once, as real signed-in users, so every security rule and trigger runs:
saving files, checking for polls, attendance, and the teacher's Watch,
Progress and Gradebook pages.

Result on the test machine, with 40 connections at once:

| Request | Per second | Average time |
| --- | --- | --- |
| Everything together | about 1,900 | 21 ms |
| Saving a file (with history and limits) | about 1,500 | 22 ms |
| Checking for a live poll | about 250 | 11 ms |
| Watch the class (40 students) | about 50 | 22 ms |
| Class progress (40 students) | about 25 | 39 ms |
| Gradebook (40 students × 20 assignments) | about 25 | 70 ms |

No request failed. For comparison, 2,000 students all typing at the same
moment make roughly 400 saves a second (each open file saves at most once
every 0.7 s while typing, and not at all while idle).

What this does **not** measure, and what to check on your plan in the
Supabase dashboard:

- **The project's own computer size.** A hosted project, especially on the
  free plan, has less CPU than the test machine. Supabase's **Reports** page
  shows CPU and database load. If CPU stays high in class time, move to a
  larger compute size.
- **Live connections (Realtime).** Each open workspace and teacher page holds
  one live connection. Your plan has a limit on how many can be open at once.
  Compare it with the largest number of students who will be online at the
  same time, not with the number of accounts.
- **Database size.** Every file keeps up to 60 older versions (at most one a
  minute), for **History** (in the workspace). Plan for about 5 MB per active student over a
  term. **Database → Usage** shows the size. Archiving and deleting old
  classes at the end of a term frees space.

Re-run the test after big changes: `tools/load-test/run.sh 30 40` (seconds,
connections). It needs Docker. It refuses to run on a database that has real
accounts.

## 3. Backups

All school data is in the Supabase database: accounts, classes, files, work,
marks and consent records. Nothing is kept on the website itself.

**What Supabase does for you:** paid plans take a daily backup that you can
restore from **Database → Backups** in the dashboard. The free plan does not
give you downloadable backups. Check what your plan includes before a school
depends on it. Point-in-time recovery is an add-on if a school needs it.

**Your own copy (recommended weekly, and before every schema update):**

```bash
# The connection string is in the dashboard: Connect → Session pooler.
# Use a computer you trust. The file holds personal data.
pg_dump "postgresql://postgres.<project>:<password>@<host>:5432/postgres" \
  --schema=public --schema=auth -Fc -f classcode-$(date +%F).dump
```

- Encrypt the file, or keep it only on an encrypted disk. It contains
  students' personal data, so the PDPA rules on security and keeping data
  only as long as needed apply to it as well.
- Keep the last four weekly copies and delete older ones.
- **Test a restore once a term.** Restore into a new, empty Supabase project
  (never the live one) with `pg_restore --clean --if-exists -d "<new project
  connection string>" classcode-YYYY-MM-DD.dump`. Then point a local copy of
  the site at it and sign in. A backup you have never restored is a guess.

**Before every `schema.sql` update:** take a copy first. The schema is written
to be re-run safely, but a copy costs one minute.

## 4. Pilot checklist for a new school

**Before the first class**

- [ ] Agreement with the school, including a data processing agreement (see
      **Data protection → Data processing agreement**): the school decides
      what student data is used for, and ClassCode processes it for them
      under the PDPA.
- [ ] The school's privacy contact is known, and the privacy notice
      (`privacy.html`) has been read by the school.
- [ ] The school's network allows `classcode.net`, `*.supabase.co`,
      `cdn.jsdelivr.net`, `pypi.org` and `files.pythonhosted.org`. Test from a
      student computer on the school Wi-Fi: open a workspace, run
      `import numpy`, and run `pip install cowsay`.
- [ ] Student computers have Chrome or Edge (needed for `input()`).
- [ ] The school is created under **Schools & CCAs**, with a school admin.
- [ ] Teachers are invited and have signed in once.
- [ ] The school admin has switched off features the school doesn't need
      (**School settings**), so students see only what the course uses.
- [ ] Parents of students under 20 know the class uses ClassCode, since a
      parent or guardian's name is asked for at sign-up.
- [ ] A backup is taken (section 3), and the smoke test passes (section 1).

**First lesson**

- [ ] Give the join code in class. Students sign up with their school email
      where possible.
- [ ] Watch for students stuck at the privacy step (a parent's name is needed
      for students under 20).
- [ ] Try **Lock screens** and a 1-question poll in the first ten minutes, so
      students know what they look like.

**First two weeks**

- [ ] Ask teachers each week: what got in the way, and what did students like?
- [ ] Check the dashboard's **Reports**: CPU, database size, live
      connections.
- [ ] Check **Safety** for reports and filtered messages.
- [ ] Check **Data protection** for data requests (the PDPA gives 30 days to
      answer).

**End of term**

- [ ] Teachers **Archive** their classes (students keep read-only access to
      their work).
- [ ] Take a backup, then use **Data protection → 🧹 Old accounts** to clean
      up accounts that are no longer needed.

## 5. When something goes wrong

| What you see | First thing to check |
| --- | --- |
| Everyone sees "Can't reach the ClassCode server" | The Supabase status page, and whether the project is paused (free projects pause after a week without use). |
| One school can't connect, others can | The school's firewall or web filter (the addresses in section 4). |
| **Setup** says "Database needs updating" | Re-run `supabase/schema.sql` in the SQL editor. |
| Saves say "waiting to upload" | The student's internet. Work is kept on their device and uploads by itself when the connection returns. Ask them not to clear browser data until it does. |
| Live features (lock, polls, watch) are slow or missing | The Realtime connection limit for your plan (section 2). |
| Teachers can't be invited | The email setup (README, step 3) and the `admin-users` function deployment (step 4). |

**A data breach** (someone saw data they shouldn't have, or a lost backup
file): under the PDPA, the school must be told without delay, and the
regulator within 72 hours if there is a risk to people. Write down what
happened and when, change the Supabase database password and API keys, and
contact the school's privacy contact first.

**Security problems in the code:** see [SECURITY.md](SECURITY.md).
