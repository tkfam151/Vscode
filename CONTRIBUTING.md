# Contributing to ClassCode

Thanks for helping! ClassCode is a free, open-source coding classroom (MIT licence). Teachers, students and developers are all welcome: bug reports, ideas, help-robot answers, translations and code all count.

## Ways to help

- **Report a bug or suggest an idea:** open an issue using the templates.
- **Improve the help robot:** its answers live in [`docs/js/faq.js`](docs/js/faq.js). This is a great first contribution, and you don't need to know much code.
- **Add a document template** (agreements and forms students sign): [`docs/js/doc-templates.js`](docs/js/doc-templates.js).
- **Fix a bug or build a feature:** comment on an issue first so we don't duplicate work.

Security problems: please don't open a public issue. See [SECURITY.md](SECURITY.md).

## Run it on your computer

The website in `docs/` is plain HTML and JavaScript, with no build step.

```bash
git clone <this repository>
cd <repository>
python3 -m http.server 8000      # or any static file server
# open http://localhost:8000/docs/
```

To try it without Supabase, set `SUPABASE_URL = ''` in your local `docs/config.js`. That's **demo mode**: everything is stored in your browser, and the first account you create becomes the admin. Don't commit that change.

The server version (Docker + code-server) is described in [SERVER.md](SERVER.md); its tests run with `npm test` (Node.js 22.13 or newer).

## Making a change

1. Fork the repository and create a branch.
2. Make your change. Keep to the existing style: plain ES modules, no frameworks, and clear, friendly wording in anything students or teachers read.
3. **Database changes** go in [`supabase/schema.sql`](supabase/schema.sql). It must stay safe to run more than once (`create ... if not exists`, `create or replace`, `drop policy if exists`), and every new table needs row-level security.
4. Before committing changes in `docs/`, run:
   ```bash
   node tools/stamp-version.mjs
   ```
   This updates the version tags, so browsers load the new files.
5. Try it in demo mode (and with Supabase if you changed the database), on a laptop *and* a phone-sized screen.
6. Open a pull request describing what changed and how you tested it. Screenshots help.

## Good to know

- Students are often under 18. Never collect more personal data than a feature needs, and make sure students can only ever see their own work.
- Don't add new third-party services or trackers without discussing it in an issue first.
- Libraries are vendored in `docs/vendor/` (see its README). Add a library's licence file when you add or update one.

By contributing, you agree that your contributions are licensed under the [MIT License](LICENSE) and that you'll follow the [Code of Conduct](CODE_OF_CONDUCT.md).
