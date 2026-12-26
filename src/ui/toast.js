import { track } from '../analytics.js';

const toastEl = document.getElementById('toast');
let toastTimer = 0;

export function toast(text, ms = 3000) {
  toastEl.classList.remove('intro');
  toastEl.textContent = text;
  toastEl.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toastEl.hidden = true; }, ms);
}

export function hideToast() {
  toastEl.hidden = true;
}

// A short "how to get around" note on first load; it leaves by itself or on the first interaction.
export function showIntro() {
  const touch = matchMedia('(pointer: coarse)').matches;
  const lines = touch
    ? ['Swipe to move between phones', 'Tap a phone to pick it up', 'Drag to turn it · open it to look inside']
    : ['← → or scroll to move between phones', 'Click a phone to pick it up', 'Drag to turn it · open it to look inside'];
  toastEl.classList.add('intro');
  toastEl.innerHTML = `<b>Welcome to the showroom</b>${lines.map((l) => `<span>${l}</span>`).join('')}`;
  toastEl.hidden = false;
  clearTimeout(toastTimer);
  const hide = () => {
    toastEl.hidden = true;
    toastEl.classList.remove('intro');
    removeEventListener('pointerdown', hide, true);
    removeEventListener('keydown', hide, true);
  };
  toastTimer = setTimeout(hide, 9000);
  addEventListener('pointerdown', hide, true);
  addEventListener('keydown', hide, true);
  track('intro_shown', { input: touch ? 'touch' : 'pointer' });
}
