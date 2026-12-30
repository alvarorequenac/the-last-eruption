// The report: one page made of what the player saw, decided and photographed. Drawn on a canvas so that it can be kept.
import { UI, h } from './ui.js';
import { Lang, tr } from './lang.js';
import { NOTES, SAMPLES } from './notebook.js';
import { cliff } from './monitoring.js';
import { Sound } from './audio.js';

/** the last three photographs, small */
export const Album = {
  list: (() => { try { return JSON.parse(localStorage.getItem('tle-photos')) || []; } catch { return []; } })(),
  add(cv) { const c = document.createElement('canvas'); c.width = 520; c.height = Math.round(Math.min(cv.height / cv.width, 1.2) * 520); const k = Math.max(c.width / cv.width, c.height / cv.height), w = cv.width * k, hh = cv.height * k; c.getContext('2d').drawImage(cv, (c.width - w) / 2, (c.height - hh) / 2, w, hh); this.list = [...this.list, c.toDataURL('image/jpeg', .72)].slice(-3); try { localStorage.setItem('tle-photos', JSON.stringify(this.list)); } catch { /* storage may be full */ } },
  clear() { this.list = []; try { localStorage.removeItem('tle-photos'); } catch { /* ignore */ } },
};
export const saveCanvas = (cv, name, done) => cv.toBlob(b => { if (!b) { done?.(false); return; } const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 20000); done?.(true); }, 'image/png');

const ALERT = { yellow: 'Yellow: unusual, keep watching', orange: 'Orange: eruption likely, get ready', red: 'Red: eruption under way or imminent' };
const BAG = { masks: 'We took the first-aid box and the masks. The photographs and the radio stayed behind.', radio: 'We took the radio and its batteries. The masks and the photographs stayed behind.', photos: 'We took the photographs off the school wall. The masks and the radio stayed behind.' };
const HELP = { tito: 'Tito went up on my back. Nico fetched Segundo from the river road.', segundo: 'Segundo didn’t go back for the boat. Nico carried Tito.', all: 'Rosa, Tito, Segundo and I went up together, at the pace of the slowest.', nico: 'Nico went back down for Rosa, Tito and Segundo.' };
const WAY = { signs: 'We followed the green signs through the ash, one by one.', trees: 'I went straight up through the trees with Nico. The others came round by the signs.', hollow: 'I tried the hollow. It was already full of mud. I went back to the signs.' };
const first = t => { const m = tr(t).match(/^.*?[.!?](?=\s|$)/); return m ? m[0] : tr(t); };

function draw(f, notes, samples, pics) {
  const W = 1240, X = 96, IN = W - X * 2, c = document.createElement('canvas'), g = c.getContext('2d'), INK = '#2e2620', RED = '#b8431f', SER = 'Georgia, "Times New Roman", serif', has = k => notes.includes(k), sk = cliff();
  const page = paint => {
    let y = 118; const text = (t, { s = 25, x = X, w = IN, k = INK, st = '', lh = 1.42, gap = 10 } = {}) => { g.font = `${st} ${s}px ${SER}`; g.fillStyle = k; g.textAlign = 'left'; g.textBaseline = 'alphabetic'; let l = ''; const put = () => { if (paint) g.fillText(l, x, y); y += s * lh; }; for (const q of tr(t).split(' ')) { if (l && g.measureText(l + ' ' + q).width > w) { put(); l = q; } else l = l ? l + ' ' + q : q; } put(); y += gap; };
    const head = t => { y += 26; text(t, { s: 33, st: '600', k: RED, gap: 6 }); if (paint) { g.fillStyle = '#cdbd98'; g.fillRect(X, y - 36, IN, 2); } y += 8; }, li = (t, o = {}) => { if (paint) { g.fillStyle = RED; g.beginPath(); g.arc(X + 8, y - 8, 4.5, 0, 7); g.fill(); } text(t, { x: X + 30, w: IN - 30, gap: 5, ...o }); };
    text('Field report', { s: 62, st: '600', gap: 0, lh: 1.15 }); text('Los Ñirres and Volcán Huenucura, April to November', { s: 27, st: 'italic', k: '#6d5a45', gap: 0 });
    const unknown = () => { head('What we don’t know'); const U = [['strata', NOTES.strata.u], ['fault', NOTES.fault.u], ['forecast', NOTES.forecast.u], ['gas', NOTES.gas.u], ['h_pdc', NOTES.h_pdc.u], ['h_lahar', NOTES.h_lahar.u]].filter(q => has(q[0])); if (U.length) for (const [k, t] of U.slice(0, 5)) li(tr(NOTES[k].t) + '. ' + tr(t)); else li('When the next one will be.'); };
    if (f.rep === 0) unknown(); // Doña Elba asked for it to go first
    head('What we saw'); const O = ['river', 'fumaroles', 'crack', 'seismic', 'deform', 'gas', 'h_ash', 'h_pdc', 'h_lava', 'h_lahar', 'newash', 'spring'].filter(has); if (!O.length) li('Very little was written down.'); for (const k of O) li(tr(NOTES[k].t) + '. ' + first(NOTES[k].o));
    head('What we think'); if (f.read) { const hh = Math.round(IN * 330 / 960 * .62), w = IN * .62; if (paint) { g.drawImage(sk, X, y - 14, w, hh); g.strokeStyle = '#8d7a5a'; g.lineWidth = 2; g.strokeRect(X, y - 14, w, hh); } const y0 = y; y += 14; text('The river cut', { x: X + w + 26, w: IN - w - 26, st: '600', s: 24, gap: 2 }); text(Lang.now === 'es' ? `${f.read.o} de 7 sucesos en orden y ${f.read.e} de 4 explicaciones calzan con la roca.` : `${f.read.o} of 7 events in order and ${f.read.e} of 4 explanations agree with the rock.`, { x: X + w + 26, w: IN - w - 26, s: 23 }); y = Math.max(y, y0 + hh + 22); }
    if (has('forecast')) li(NOTES.forecast.i); if (f.alert) li(tr('We recommended an alert.') + ' ' + tr(ALERT[f.alert]) + '.'); if (has('newash')) li('Thin ash becomes soil. This valley is fertile because of every time this has happened.');
    head('The night we left'); if (f.t5 > 0) { const m = Math.max(1, Math.round(f.t5 / 60)); li(Lang.now === 'es' ? `Del llamado de Carmen a la campana ${m === 1 ? 'pasó cerca de un minuto' : `pasaron unos ${m} minutos`}.` : m === 1 ? 'About a minute went by between Carmen’s call and the bell.' : `About ${m} minutes went by between Carmen’s call and the bell.`); } if (BAG[f.bag]) li(BAG[f.bag]); if (HELP[f.help]) li(HELP[f.help]); if (WAY[f.route]) li(WAY[f.route]); li('Forty-three people went up the hill, and forty-three came down.');
    if (pics.length) { head('Photographs'); const w = (IN - 20 * (pics.length - 1)) / Math.max(2, pics.length), hh = Math.min(330, Math.max(...pics.map(p => p.height / p.width * w))); pics.forEach((p, i) => { if (!paint) return; const x = X + i * (w + 20), k = Math.max(w / p.width, hh / p.height), sw = w / k, sh = hh / k; g.fillStyle = '#fffaf0'; g.fillRect(x - 7, y - 21, w + 14, hh + 14); g.drawImage(p, (p.width - sw) / 2, (p.height - sh) / 2, sw, sh, x, y - 14, w, hh); }); y += hh + 34; }
    if (f.rep !== 0) unknown(); y += 22; text(f.rep === 1 ? 'It was the last eruption (so far).' : 'What we saw, what we think, and what we don’t know.', { s: 30, st: 'italic', k: RED }); text(Lang.now === 'es' ? `${notes.length} de ${Object.keys(NOTES).length} notas de terreno, ${samples.length} de ${Object.keys(SAMPLES).length} muestras.` : `${notes.length} of ${Object.keys(NOTES).length} field notes, ${samples.length} of ${Object.keys(SAMPLES).length} samples.`, { s: 22, k: '#6d5a45' }); return y;
  };
  c.width = W; c.height = 10; const H = Math.ceil(page(false) + 60); c.height = H; g.fillStyle = '#f3e9cf'; g.fillRect(0, 0, W, H); g.strokeStyle = '#cdbd98'; g.lineWidth = 3; g.strokeRect(38, 38, W - 76, H - 76); page(true); return c;
}
const load = src => new Promise(r => { const i = new Image(); i.onload = () => r(i); i.onerror = () => r(null); i.src = src; });
export async function showReport(f, notes, samples) {
  const pics = (await Promise.all(Album.list.map(load))).filter(Boolean), c = draw(f, notes, samples, pics); c.setAttribute('role', 'img'); c.setAttribute('aria-label', tr('Field report'));
  return UI.panel((s, close) => { const fb = h('span', {}), done = h('button', { class: 'pbtn', textContent: 'Close the report', onclick: () => close(true) }); s.append(h('div', { class: 'row end stay' }, fb, h('button', { class: 'o', textContent: 'Save as a picture', onclick: () => saveCanvas(c, tr('Field report') + ' - Los Nirres.png', ok => { fb.textContent = tr(ok ? 'Picture saved in your downloads' : 'The picture could not be saved.'); }) }), done), c); Sound.page(); setTimeout(() => done.focus({ preventScroll: true }), 60); });
}
