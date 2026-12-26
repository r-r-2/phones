import { specRowsHtml } from '../specs.js';
import { logoSvg } from '../logos.js';
import { track } from '../analytics.js';
import { reduceMotion, isSmallScreen, wrap } from '../app/motion.js';

const $ = (s) => document.querySelector(s);

const ICON = {
  left: '<svg viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M8 2L4 6l4 4"/></svg>',
  right: '<svg viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M4 2l4 4-4 4"/></svg>',
  up: '<svg viewBox="0 0 14 14" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M7 11V3M3.5 6.5L7 3l3.5 3.5"/></svg>',
  reset: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><path d="M3 8a5 5 0 1 0 1.5-3.5M3 2.5v2.5h2.5"/></svg>',
};

function btn(label, attrs = '', cls = '', icon = '', iconAfter = false) {
  return `<button type="button" class="btn ${cls}" ${attrs}>${iconAfter ? '' : icon}<span class="lbl">${label}</span>${iconAfter ? icon : ''}</button>`;
}

const link = (url, text) => `<a href="${url}" target="_blank" rel="noopener">${text}</a>`;

/** Phone list, spec sheet, control bar, hint and footer credit. */
export function createUI({ state, items, enabled, newest, workItems, personal, hasNext, workList, currentItem }) {
  const dirPersonal = $('#dir-personal');
  const dirWork = $('#dir-work');
  const specsEl = $('#specs');
  const controlsEl = $('#controls');
  const hintEl = $('#hint');
  const overheadBtn = $('#overhead-btn');
  const stepsEl = $('#steps');
  const creditEl = $('#credit-text');

  const ring = (d) => enabled[wrap(state.cur + d, enabled.length)];

  /** Replace a list's buttons without dropping keyboard focus back to the top of the page. */
  function redrawList(el, html) {
    const focused = [...el.querySelectorAll('button')].findIndex((b) => b.matches(':focus-visible'));
    el.innerHTML = html;
    el.querySelectorAll('button')[focused]?.focus({ preventScroll: true });
  }

  function renderDirectory() {
    const workActive = state.table === 'work';
    const phones = items.map((it) => {
      const en = enabled.indexOf(it);
      const active = state.table === 'main' && en === state.cur && state.mode !== 'overhead';
      const ph = it.placeholder;
      const soon = ph ? 'empty stand' : en < 0 ? 'soon' : '';
      return `<li class="${ph ? 'next ' : ''}${active ? 'active' : ''}"><button type="button" data-go="${en}" ${en < 0 ? 'disabled' : ''} ${active ? 'aria-current="true"' : ''}>
      <span class="yr">${it.phone.owned.label}</span>
      <span class="pip">${ph ? '<i class="empty"></i>' : `<i style="--c:${it.phone.color.hex}"></i>`}</span>
      <span class="nm">${it.phone.name}${soon ? `<span class="soon">${soon}</span>` : ''}</span>
    </button></li>`;
    }).join('');
    // on phones the list is one horizontal strip, so the work table gets a chip at its end
    const workChip = `<li class="work-chip ${workActive ? 'active' : ''}"><button type="button" data-work="${state.workCur}">Work phones</button></li>`;
    redrawList(dirPersonal, phones + workChip);
    redrawList(dirWork, workItems.map((w, k) => {
      const active = workActive && k === state.workCur;
      return `<li class="${active ? 'active' : ''}"><button type="button" data-work="${k}" ${active ? 'aria-current="true"' : ''}>${w.phone.name}</button></li>`;
    }).join(''));
    // on phones the list is a horizontal strip: keep the current phone in view
    if (isSmallScreen()) {
      const a = dirPersonal.querySelector('.active');
      if (a) dirPersonal.scrollTo({ left: a.offsetLeft - dirPersonal.clientWidth / 2 + a.clientWidth / 2, behavior: 'smooth' });
    }
  }

  let specsCollapsed = isSmallScreen();
  specsEl.addEventListener('click', (e) => {
    if (!e.target.closest('[data-toggle]')) return;
    specsCollapsed = !specsCollapsed;
    specsEl.classList.toggle('collapsed', specsCollapsed);
    const t = specsEl.querySelector('[data-toggle]');
    t.textContent = specsCollapsed ? 'Specs' : 'Hide';
    t.setAttribute('aria-expanded', String(!specsCollapsed));
    if (!specsCollapsed) track('open_specs_mobile');
  });

  function renderCredit() {
    const p = currentItem()?.phone;
    const c = p?.teardown?.photoCredit;
    const m = p?.look?.modelCredit; // CC BY: title, author, source and licence
    creditEl.innerHTML = [
      c && `Interior modelled on iFixit's ${link(c.url, c.title)}`,
      m && `3D model: ${link(m.url, m.title)} by ${m.author}, ${link(m.licenseUrl, m.license)}`,
    ].filter(Boolean).join(' · ');
  }

  const noteHtml = (eyebrow, name, note) => `
        <div class="eyebrow">${eyebrow}</div>
        <h2 class="spec-name">${name}</h2>
        <p class="spec-note">${note}</p>`;

  function phoneSpecsHtml(p, list, eyebrow = '') {
    return `
    <div class="spec-top">
      <span class="maker">${p.logos ? logoSvg(p.logos.maker, { size: 22, label: p.maker }) : ''}<span>${p.maker}</span></span>
      <span class="os">${p.logos ? logoSvg(p.logos.os, { size: 22, label: p.os.name }) : ''}<span>${p.logos?.os === 'ios' ? `<b>${p.os.version}</b>` : `<b>${p.os.name}</b>${p.os.version}`}</span></span>
    </div>
    <div>
      ${eyebrow ? `<div class="eyebrow">${eyebrow}</div>` : ''}
      <h2 class="spec-name">${p.name} <button type="button" class="spec-toggle" data-toggle aria-expanded="${!specsCollapsed}">${specsCollapsed ? 'Specs' : 'Hide'}</button></h2>
      <div class="spec-sub"><span class="swatch" style="--c:${p.color.hex}"></span>${p.color.name}${p.owned ? ` · ${p.owned.range ?? p.owned.label}` : ''} · ${p.screenInches}″</div>
      ${p.tags?.length ? `<div class="tags">${p.tags.map((t) => `<span class="tag">${t}</span>`).join('')}</div>` : ''}
    </div>
    <div class="spec-rows">${specRowsHtml(p, list)}</div>
    <div class="spec-foot">Compared with the ${eyebrow ? 'company phone' : 'phone'} before it · bars to scale</div>
    ${p.details ? `<details class="more"><summary>Full specs${p.source ? ` <span>from ${p.source.name}</span>` : ''}</summary>
      <dl>${p.details.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl>
      ${p.source ? `${link(p.source.url, `View on ${p.source.name} ↗`)}` : ''}
    </details>` : ''}`;
  }

  // animate spec bars from zero
  function animateBars() {
    const bars = specsEl.querySelectorAll('.track b');
    const widths = [...bars].map((b) => b.style.width);
    bars.forEach((b) => { b.style.transition = 'none'; b.style.width = '0'; });
    requestAnimationFrame(() => requestAnimationFrame(() => bars.forEach((b, i) => { b.style.transition = ''; b.style.width = widths[i]; })));
  }

  function specsHtml() {
    if (state.mode === 'overhead') {
      return noteHtml('From above', 'The whole table', `${personal.length} phones at true relative size${hasNext ? ', plus an empty stand for the next one' : ''}.`);
    }
    if (state.table === 'work') return phoneSpecsHtml(workItems[state.workCur].phone, workList, 'Company phone');
    if (enabled[state.cur].placeholder) {
      return noteHtml('Empty stand', 'Next phone', `Kept free for whatever comes after the ${enabled[newest].phone.name}.`);
    }
    return phoneSpecsHtml(enabled[state.cur].phone, personal);
  }

  function renderSpecs() {
    renderCredit();
    specsEl.classList.toggle('collapsed', specsCollapsed); // only the small-screen styles act on it
    specsEl.classList.add('swap');
    setTimeout(() => {
      specsEl.innerHTML = specsHtml();
      animateBars(); // no bars on the note views, so this is a no-op there
      specsEl.classList.remove('swap');
    }, reduceMotion ? 0 : 180);
  }

  function hint(text) {
    hintEl.hidden = !text;
    hintEl.textContent = text;
  }

  let refocus = null; // the control the keyboard was on, kept while the bar is empty mid-move
  function drawControls(html) {
    const focused = controlsEl.querySelector(':focus-visible');
    if (focused) refocus = focused.dataset.act;
    controlsEl.innerHTML = html;
    if (!refocus || !html) return;
    if (document.activeElement === document.body) { // unless focus has moved elsewhere since
      const find = (s) => controlsEl.querySelector(s);
      (find(`[data-act="${refocus}"]`) ?? find('.primary') ?? find('button')).focus();
    }
    refocus = null;
  }

  function renderControls() {
    const m = state.mode;
    const hasBattery = m === 'open' && !!state.held.model.battery;
    const main = state.table === 'main';
    // the top-corner "From above" toggle: available while browsing the main table, pressed while up there
    overheadBtn.hidden = !(main && (m === 'browse' || m === 'overhead' || m === 'moving'));
    overheadBtn.setAttribute('aria-pressed', String(m === 'overhead'));
    let html = '';
    if (m === 'browse' && main) {
      html += btn(ring(-1).phone.name, 'data-act="prev" aria-label="Previous phone"', 'nav', ICON.left);
      if (!enabled[state.cur].placeholder) html += btn('Pick it up', 'data-act="pick"', 'primary', ICON.up, true);
      html += btn(ring(1).phone.name, 'data-act="next" aria-label="Next phone"', 'nav', ICON.right, true);
    } else if (m === 'browse') {
      html += btn('', 'data-act="prev" aria-label="Previous work phone"', 'icon', ICON.left);
      html += btn('Pick it up', 'data-act="pick"', 'primary', ICON.up, true);
      html += btn('', 'data-act="next" aria-label="Next work phone"', 'icon', ICON.right);
      html += btn('My phones', 'data-act="home"', 'ghost');
    } else if (m === 'held') {
      html += btn('Put it back', 'data-act="putback"');
      html += btn('Open it up', 'data-act="open"', 'primary', ICON.up, true);
      html += btn('', 'data-act="reset" aria-label="Reset view"', 'icon', ICON.reset);
    } else if (m === 'open') {
      html += btn('Close it up', 'data-act="close"');
      if (hasBattery) html += btn(state.step === 1 ? 'Lift the battery' : 'Put the battery back', 'data-act="battery"', 'primary');
      html += btn('', 'data-act="reset" aria-label="Face me again"', 'icon', ICON.reset);
    } else if (m === 'overhead') {
      html += btn('Back to the table', 'data-act="down"', 'primary');
      html += btn('Work table', 'data-act="work"', '', ICON.right, true);
    }
    // mid-move the hint is left as it was
    if (m !== 'moving') hint(m === 'held' || m === 'open' ? 'Drag to turn it around' : '');
    drawControls(html);
    stepsEl.hidden = !hasBattery;
    stepsEl.querySelectorAll('li').forEach((li) => {
      const s = +li.dataset.step;
      li.className = s < state.step ? 'done' : s === state.step ? 'now' : '';
    });
  }

  function refresh() {
    renderDirectory();
    renderControls();
    renderSpecs();
  }

  return { refresh, controls: renderControls };
}
