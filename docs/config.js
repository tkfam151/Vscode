// ClassCode settings.
//
// Paste your Supabase project's URL and "anon public" key below
// (Supabase dashboard -> Project Settings -> API). Both values are safe to
// publish: access is controlled by the rules in supabase/schema.sql.
//
// While these are empty the site runs in DEMO MODE: everything is stored in
// this browser only, so it is good for trying things out but not for a class.

export const SUPABASE_URL = 'https://fbifmpxkjkcyflxsxxmb.supabase.co';
export const SUPABASE_ANON_KEY = 'sb_publishable_GL-P5TXXJOtkQLOh-kyMzA_pQC7gLnn';

// Google (see "Google sign-in and email" in README.md).
// GOOGLE_SIGN_IN: show "Continue with Google" on the sign-in page. It also
// needs Google turned on under Supabase -> Authentication -> Providers; until
// then the button explains that instead of signing in.
// GOOGLE_CLIENT_ID: the OAuth client ID from Google Cloud (it ends in
// .apps.googleusercontent.com). With it, teachers can send emails to students
// from their own Gmail. It is public, like the keys above; the client SECRET
// goes only into Supabase, never here.
export const GOOGLE_SIGN_IN = true;
// APPLE_SIGN_IN: show "Continue with Apple". It needs Apple turned on under
// Supabase -> Authentication -> Providers (see README.md); until then the
// button explains that instead of signing in.
export const APPLE_SIGN_IN = true;
export const GOOGLE_CLIENT_ID = '860377142836-1aspuku5bfc48jrohsqv3ear7beceoef.apps.googleusercontent.com';

// Shown on the Privacy Policy and Terms of Service pages as the address to
// contact about them. Leave it empty to say "your school's ClassCode admin".
export const CONTACT_EMAIL = '';

// A workspace closes after this many minutes without keyboard or mouse input.
export const IDLE_MINUTES = 60;

// Branding: the logo (a file in the docs folder) and name are shown in every
// page header and on the sign-in screen; SITE_ICON is the browser-tab icon.
// SCHOOL_NAME is used in the terminal prompt (alice@SISB, tonkla@SISBADMIN).
export const APP_NAME = 'ClassCode';
export const SCHOOL_LOGO = 'logo.png';
export const SITE_ICON = 'favicon.png';
export const SCHOOL_NAME = 'SISB';
