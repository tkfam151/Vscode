// "📲 Install app": installs ClassCode on a phone, iPad or computer where the
// browser allows it; on iPhone/iPad it explains Share → Add to Home Screen.

let deferred = null;
const buttons = new Set();
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferred = e;
  for (const b of buttons) b.hidden = false;
});
window.addEventListener('appinstalled', () => {
  deferred = null;
  for (const b of buttons) b.hidden = true;
});

const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const ios = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

export function installButton() {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'linkish install-btn';
  b.textContent = '📲 Install app';
  b.hidden = standalone() || !(deferred || ios());
  b.onclick = async () => {
    if (deferred) {
      deferred.prompt();
      await deferred.userChoice.catch(() => {});
      deferred = null;
      b.hidden = true;
    } else alert('To install ClassCode on your iPhone or iPad: tap the Share button (the square with an arrow), then "Add to Home Screen".');
  };
  buttons.add(b);
  return b;
}
