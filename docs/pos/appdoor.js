// 🔑 classcode.net/pos opened as an app, by someone who isn't signed in there yet: an app on an iPad or a Mac has a
// sign-in of its own, and ClassCode's main page would open outside it. So the sign-in is asked for here, once.
// It is ClassCode's own sign-in (js/backend.js). Whoever isn't an owner goes to classcode.net, like everywhere.
import { backend } from '../js/backend.js';

/** Shows the form. `inside(user)` runs after a sign-in. */
export function appDoor(inside) {
  document.title = 'Sign in';
  document.body.innerHTML = `<style>
    body { margin: 0; min-height: 100vh; display: grid; place-items: center; background: #f7f3ec; color: #1a1714; font: 17px/1.4 "Helvetica Neue", Helvetica, Arial, sans-serif; }
    form { box-sizing: border-box; display: grid; gap: 14px; width: min(400px, calc(100vw - 32px)); padding: 30px 28px; border-radius: 26px; background: #fff; box-shadow: 0 1px 2px #3a2f2014, 0 6px 20px #3a2f2012; }
    h1 { margin: 0; font-size: 24px; } p { margin: 0; color: #655c50; font-size: 15px; } label { display: grid; gap: 5px; font-weight: 600; font-size: 15px; }
    input, button { box-sizing: border-box; width: 100%; min-height: 50px; font: inherit; border-radius: 14px; } input { padding: 0 14px; border: 1px solid #d2c8b8; font-size: 17px; }
    button { border: 0; font-weight: 700; background: #0b7d4b; color: #fff; cursor: pointer; } button.other { background: #f1ebe1; color: #1a1714; } button:disabled { opacity: .55; } .wrong { color: #b4123c; font-weight: 600; }
  </style><form novalidate><h1>Sign in to ClassCode</h1><p>This app needs its own sign-in, once.</p>
    <label>Email<input name="email" type="email" autocomplete="username" autocapitalize="none" spellcheck="false"></label><label>Password<input name="password" type="password" autocomplete="current-password"></label>
    <p class="wrong" role="alert" hidden></p><button>Sign in</button><button type="button" class="other" id="google">Continue with Google</button></form>`;
  const form = document.querySelector('form');
  const wrong = form.querySelector('.wrong');
  const busy = (on) => { for (const b of form.querySelectorAll('button')) b.disabled = on; };
  const go = async (run) => {
    wrong.hidden = true;
    busy(true);
    try { await run(); } catch (e) { wrong.textContent = e?.message || 'That didn’t work. Try again.'; wrong.hidden = false; busy(false); }
  };
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const { email, password } = form.elements;
    if (!email.value.trim() || !password.value) { wrong.textContent = 'Fill in your email and password.'; wrong.hidden = false; return; }
    go(async () => inside(await backend.signIn({ email: email.value, password: password.value })));
  });
  document.getElementById('google').addEventListener('click', () => go(() => backend.signInWith('google')));
}
