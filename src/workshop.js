// Sculpting is slow, so it is shared out between several threads while the main one lays down the valley.
// Browsers do not let a page opened from disk share modules with a worker, so the few files it needs are folded
// into one plain script first.
import { person, CAST } from './figures.js';
import { makeDog, makeHen, makeSheep } from './animals.js';
import { tap } from './sculpt.js';

const make = k => CAST[k] ? person(CAST[k]) : k === 'dog' ? makeDog() : k === 'canelo' ? makeDog(true) : k === 'sheep' ? makeSheep() : makeHen(k);
const map = () => { try { return JSON.parse(document.querySelector('script[type=importmap]').textContent).imports; } catch { return {}; } };
const names = (s, flip) => s.split(',').map(x => x.trim()).filter(Boolean).map(x => { const [a, b] = x.split(/\s+as\s+/); return b ? (flip ? `${b}: ${a}` : `${a}: ${b}`) : a; }).join(', ');
async function fold(spec, base, imports, out) {
  const url = imports[spec] ? new URL(imports[spec], document.baseURI).href : new URL(spec, base).href; if (out.has(url)) return out.get(url).id; const me = { id: out.size, code: '' }; out.set(url, me);
  let s = await (await fetch(url)).text(); const ex = [], again = [], jobs = [];
  for (const m of s.matchAll(/^(import|export)\s*(\*\s*as\s+\w+|\{[^}]*\})\s*from\s*['"]([^'"\n]+)['"];?/gm)) jobs.push([m, await fold(m[3], url, imports, out)]);
  for (const [m, id] of jobs.reverse()) { let r = ''; if (m[1] === 'export') again.push(m[2].slice(1, -1).split(',').map(x => x.trim()).filter(Boolean).map(x => { const [a, b] = x.split(/\s+as\s+/); return `${b || a}: M[${id}].${a}`; }).join(', ')); else r = m[2][0] === '*' ? `const ${m[2].split(/\s+/).pop()} = M[${id}];` : `const { ${names(m[2].slice(1, -1))} } = M[${id}];`; s = s.slice(0, m.index) + r + s.slice(m.index + m[0].length); }
  s = s.replace(/^export\s*\{([^}]*)\};?/gm, (_, l) => { ex.push(names(l, true)); return ''; }).replace(/^export\s+(const|let|function\*?|class)\s+(\w+)/gm, (_, k, n) => { ex.push(n); return k + ' ' + n; });
  me.code = `M[${me.id}] = (() => {${s}\nreturn { ${[...ex, ...again].filter(Boolean).join(', ')} }; })();\n`; me.at = out.order++; return me.id;
}
/** starts all the jobs; take(name) waits for one and builds it. Anything a thread could not do is done here. */
export function hire(jobs) {
  const queue = [...jobs], done = {}, tell = {}, crew = []; for (const k of jobs) done[k] = new Promise(r => { tell[k] = r; }); const quit = () => { for (const k of jobs) tell[k](null); crew.forEach(w => w.terminate()); };
  (async () => {
    const m = map(), built = !!m['tle/main.js'], base = built ? document.baseURI : import.meta.url, out = new Map(); out.order = 0; const id = []; for (const n of ['figures.js', 'animals.js', 'sculpt.js']) id.push(await fold((built ? 'tle/' : './') + n, base, m, out));
    const src = `'use strict'; const M = {};\n${[...out.values()].sort((a, b) => a.at - b.at).map(x => x.code).join('')} const { person, CAST } = M[${id[0]}], { makeDog, makeHen, makeSheep } = M[${id[1]}], { tap } = M[${id[2]}], make = ${make}; onmessage = e => { tap.log = []; make(e.data); const r = tap.log; tap.log = null; postMessage({ k: e.data, r }, r.flatMap(q => Object.values(q).map(v => v.buffer))); }; postMessage({});`, u = URL.createObjectURL(new Blob([src], { type: 'text/javascript' }));
    for (let i = 0; i < Math.min(6, Math.max(2, (navigator.hardwareConcurrency || 4) - 1)); i++) { const w = new Worker(u); crew.push(w); w.onerror = quit; w.onmessage = e => { if (e.data.k) tell[e.data.k](e.data.r); const k = queue.shift(); if (k) w.postMessage(k); else w.terminate(); }; }
  })().catch(e => { console.info('threads unavailable: ' + e.message); quit(); });
  return { async take(k) { tap.play = await Promise.race([done[k], new Promise(r => setTimeout(r, 25000, null))]); const r = make(k); tap.play = null; return r; } };
}
