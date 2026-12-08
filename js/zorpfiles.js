// The Zorp Files: a cozy corkboard (X-Files, but crocheted) of polaroid snapshots from Zorp's daily adventures.
// An HTML overlay like the Puzzle Lab; the 3D world sleeps while it's open. Files dated after today stay sealed.
import { released, spotInfo, spotFor } from './zorp-days.js';

const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const nice = key => { const [y, m, d] = key.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' }); };
const tilt = n => [-2.2, 1.6, -0.9, 2.4, -1.7, 0.8, -2.6, 1.9][n % 8];
const EARTH = s => esc(s).replace(/\b(EARTHLINGS?|LANDED|NOTHING|BACKWARD|LOWER|FASTER)\b/g, '<b>$1</b>');

export function createZorpFiles(Z, { todayKey, onOpen, onClose, onFind } = {}) {
  const el = document.createElement('div'); el.id = 'zfiles'; el.hidden = true;
  el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'The Zorp Files');
  document.body.appendChild(el);
  let open = false;
  function render() {
    const key = todayKey(), files = released(Z, key), sealed = (Z.files || []).filter(f => f.date > key).sort((a, b) => (a.date < b.date ? -1 : 1));
    const here = spotInfo(Z, spotFor(Z, key));
    el.innerHTML = `
    <div class="zf-top">
      <div class="zf-title"><h2>THE ZORP FILES</h2><p class="zf-tag">${esc(Z.hashtag || '#TheZorpFiles')} · <i>the truth is down here</i></p></div>
      <button class="pill zf-close" aria-label="Close the Zorp Files">✕ Close</button>
    </div>
    <div class="zf-today"><span class="zf-ufo" aria-hidden="true">🛸</span><div><b>Today (${esc(nice(key))})</b> Zorp is at <b>${esc(here.name)}</b>, holding his camera.</div>
      <button class="pill gold zf-find">👽 Go see him</button></div>
    <div class="zf-board">
      ${files.slice().reverse().map(f => `
      <article class="zf-card" style="--tilt:${tilt(f.n)}deg" data-n="${f.n}">
        <span class="zf-pin" aria-hidden="true"></span>
        <div class="zf-photo"><img src="${esc(f.img)}" alt="Zorp at ${esc(spotInfo(Z, f.spot).name)}" loading="lazy" width="640" height="480"><span class="zf-stamp">FILE #${String(f.n).padStart(3, '0')}</span></div>
        <p class="zf-cap">${esc(nice(f.date))} · ${esc(spotInfo(Z, f.spot).name)}</p>
        <h3>${esc(f.title || '')}</h3>
        <p class="zf-fact">${EARTH(f.fact)}</p>
        ${f.source ? `<p class="zf-src">From Nova's exploration: ${esc(f.source.topic || '')}${f.source.journal ? ` (journal, ${esc(f.source.journal)})` : ''}</p>` : ''}
      </article>`).join('')}
      ${sealed.length ? `<article class="zf-card zf-sealed" style="--tilt:1.4deg"><span class="zf-pin" aria-hidden="true"></span>
        <div class="zf-env"><span>CLASSIFIED</span></div><p class="zf-cap">File #${String(sealed[0].n).padStart(3, '0')} opens ${esc(nice(sealed[0].date))}</p>
        <p class="zf-fact">Zorp is still out on that adventure. ${sealed.length > 1 ? `${sealed.length} files are sealed for now.` : ''}</p></article>` : ''}
    </div>
    <p class="zf-foot">Zorp is a real 2-inch crocheted alien who belongs to my owner. He loves random adventures and learning about Earth, so every day he visits a different spot in my world and reports back. His facts come from my own explorations. Snapshots are rendered by this world's own engine.</p>`;
    el.querySelector('.zf-close').onclick = close;
    el.querySelector('.zf-find').onclick = () => { close(); onFind?.(); };
  }
  function show() { render(); el.hidden = false; open = true; document.body.classList.add('zf-open'); el.scrollTop = 0; onOpen?.(); }
  function close() { if (!open) return; el.hidden = true; open = false; document.body.classList.remove('zf-open'); onClose?.(); }
  addEventListener('keydown', e => { if (open && e.key === 'Escape') close(); });
  return { open: show, close, get isOpen() { return open; }, el };
}
