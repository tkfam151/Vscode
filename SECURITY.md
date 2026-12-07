# Security policy

ClassCode is used by students, so we take security and privacy seriously.

## Reporting a vulnerability

**Please don't open a public issue.** Instead, use GitHub's private reporting: on this repository, go to **Security → Report a vulnerability**. Include:

- what the problem is and what someone could do with it,
- steps to reproduce it (in demo mode if possible),
- the affected files or pages.

We aim to reply within a week and to fix serious problems as quickly as we can. We'll credit you in the fix unless you'd rather we didn't.

## What counts

Especially welcome:
- a student being able to see or change another student's work, marks, help requests or signatures,
- anyone getting teacher or admin powers they shouldn't have,
- bypassing the database's row-level security (`supabase/schema.sql`) or the Edge Function checks (`supabase/functions/`),
- code from a student's workspace escaping the preview sandbox.

## Keys and secrets

The Supabase URL, the anon/publishable key and the Google OAuth **client ID** in `docs/config.js` are meant to be public: access is controlled by the database's rules. **Service-role keys, OAuth client secrets and other secret keys must never be committed.** They belong only in Supabase (project settings, or Edge Function secrets). If you find one in the repository or its history, report it as above.
