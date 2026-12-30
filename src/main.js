// Boot, main loop, input.
import * as THREE from 'three';
import { World } from './world.js';
import { buildAll } from './buildings.js';
import { plant } from './flora.js';
import { bakeAlbedo, buildNear, buildMid, buildFar, buildRiver, buildDeposit, Laguna } from './terrain.js';
import { buildOutcrop } from './outcrop.js';
import { Sky } from './sky.js';
import { Post } from './post.js';
import { U } from './materials.js';
import { Steam, Drift, Birds, Campfire, buildShoots, Splash } from './fx.js';
import { Eruption, VENT } from './eruption.js';
import { CAST } from './figures.js';
import { Life } from './life.js';
import { updateDog, updateSheep, updateHen, makeSheep } from './animals.js';
import { hire } from './workshop.js';
import { Player, Rig, keys } from './player.js';
import { UI, h } from './ui.js';
import { Lang, tr, dress } from './lang.js';
import { Notebook as NB, NOTES } from './notebook.js';
import { Sound } from './audio.js';
import { Story } from './story.js';
import { Touch } from './touch.js';
import { Album, showReport } from './report.js';
import { PLACES, PATHS, riverDist, forest } from './layout.js';
import { clamp, lerp, smooth, damp, angDiff } from './util.js';

/** a point on the road out of the valley, s metres above the bus stop */
const roadUp = PATHS[0].line.filter(p => p[1] > 214).reverse();
function roadAt(s) { let i = 0, l; for (; i < roadUp.length - 2; i++) { l = Math.hypot(roadUp[i + 1][0] - roadUp[i][0], roadUp[i + 1][1] - roadUp[i][1]); if (s <= l) break; s -= l; } const [a, b] = [roadUp[i], roadUp[i + 1]]; l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [a[0] + (b[0] - a[0]) * s / l, a[1] + (b[1] - a[1]) * s / l]; }

const $ = s => document.querySelector(s), canvas = $('#view'), V = (x, y, z) => new THREE.Vector3(x, y, z);
const breathe = () => new Promise(r => setTimeout(r, 0));
UI.init();

async function boot() {
  let loading = 'Laying down the valley…', ready = false; dress(); const load = $('#load'), R = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' }); R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFShadowMap; R.setClearColor(0x14110f);
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(52, 1, .25, 6500), post = new Post(R), G = { scene, cam, act: 0 };
  const step = async t => { loading = t; load.textContent = tr(t); await breathe(); await breathe(); };
  const HENS = ['#a0522f', '#d9cdb4', '#3a2f2b', '#c08a4a'], shop = hire([...Object.keys(CAST), 'dog', 'canelo', 'sheep', ...HENS]); await step('Laying down the valley…'); World.build(); await step('Raising the houses…'); G.ctx = buildAll(scene); await step('Planting araucarias, slowly…'); const flora = G.flora = plant(scene); await step('Letting the river find its way…');
  const alb = bakeAlbedo([...flora.occ, ...G.ctx.occ]); plant.albedo = alb.cpu; const near0 = buildNear(scene, alb); alb.cpu.mid = buildMid(scene, near0); await step('Building a volcano, one eruption at a time…'); buildFar(scene); buildRiver(scene); G.laguna = new Laguna(scene); G.outcrop = buildOutcrop(scene, near0); G.deposit = buildDeposit(scene); World.thicken();
  G.sky = new Sky(scene); G.steam = new Steam(scene, 620); G.ctx.vents.forEach(([x, y, z, s]) => G.steam.emit([x, y, z], [.1, 2.1 + s, .1], 6.5, .35 * s, 3.1 * s, .34, Math.round(10 + s * 12), 0, s * .4)); G.ctx.chimneys.forEach((c, i) => G.steam.emit(c, [.15, 1.15, .15], 9, .16, 1.5, .34, 18, 10 + i, .04));
  G.steam.emit([VENT.x, VENT.y + 6, VENT.z], [1.5, 7, 3], 24, 14, 62, .5, 22, 0, 16);
  G.mote = new Drift(scene, 420, 34, .022, [1.25, 1.02, .62], [.3, -.05, .4], false); G.fall = new Drift(scene, 5200, 38, .075, [.36, .345, .34], [.55, -1.5, 1.5], true); G.birds = new Birds(scene); G.erupt = new Eruption(scene); G.fire = new Campfire(scene, G.ctx.fire); G.shoots = buildShoots(scene, -47, 60);
  { const w = G.erupt.lavaTip; for (let i = 0; i < 9; i++) { const p = w(.15 + i * .1); G.steam.emit([p.x, p.y, p.z], [1, 5, 2], 16, 6, 28, .34, 5, 2, 9); } }
  await step('Waking everybody up…'); G.cast = {}; for (const n of Object.keys(CAST)) if (n !== 'player') { const p = await shop.take(n); p.root.visible = false; scene.add(p.root); G.cast[n] = p; }
  const fig = await shop.take('player'); fig.root.visible = false; scene.add(fig.root); const player = G.player = new Player(fig), rig = G.rig = new Rig(cam); G.dog = await shop.take('dog'); G.dog.root.visible = false; scene.add(G.dog.root); G.dog.x = -120; G.dog.z = 210;
  const canelo = G.canelo = await shop.take('canelo'); scene.add(canelo.root); canelo.x = -73; canelo.z = 141; canelo.mode = 'stay'; canelo.goal = V(-73, 0, 141); canelo.next = 8;
  player.dogs = [G.dog, canelo]; G.dog.here = true; for (const D of player.dogs) D.avoid = player.p;
  G.splash = new Splash(scene);
  const birds = []; for (const k of HENS) birds.push(await shop.take(k)); const flock = []; for (let i = 0; i < 6; i++) flock.push(i ? makeSheep() : await shop.take('sheep'));
  const hens = birds.map((q, i) => { q.x = -72 + Math.cos(i * 1.3) * 3; q.z = 148 + Math.sin(i * 1.3) * 3; q.hx = -72; q.hz = 148; scene.add(q.root); return q; }), sheep = [[-3, 165], [-7, 170], [-1, 172], [-9, 163], [-5, 175], [-12, 172]].map(([x, z], i) => { const q = flock[i]; q.x = q.hx = x; q.z = q.hz = z; q.yaw = i * 1.9; q.root.scale.setScalar(.92 + (i * 37 % 10) * .018); scene.add(q.root); q.ring = World.circle(x, z, .42, 1.2); q.rx = x; q.rz = z; return q; });
  const life = G.life = new Life(G), story = G.story = new Story(G); life.begin(0, true);

  // --- sizes and quality
  let scale = 1, qual = 'auto', cssW = 0, cssH = 0; try { qual = localStorage.getItem('tle-quality') || 'auto'; } catch { /* ignore */ }
  const resize = () => { cssW = innerWidth; cssH = innerHeight; const k = Math.min(devicePixelRatio || 1, 1.5) * (qual === 'auto' ? scale : +qual), w = Math.max(320, Math.round(cssW * k)), hh = Math.max(180, Math.round(cssH * k)); R.setPixelRatio(1); R.setSize(w, hh, false); post.size(w, hh); cam.aspect = cssW / cssH; cam.updateProjectionMatrix(); G.fall.u.uPx.value = G.mote.u.uPx.value = hh / (2 * Math.tan(cam.fov * Math.PI / 360)); }; addEventListener('resize', resize); resize();

  // --- photographs: the valley holds still while she looks for the frame
  const photo = { on: false, yaw: 0, pitch: 0, fov: 50, p: V(0, 0, 0), want: V(0, 0, 0), save: false }, px = $('#photo'); let tipT = 0;
  const tip = t => { px.lastElementChild.textContent = t ? tr(t) : ''; clearTimeout(tipT); if (t) tipT = setTimeout(() => { px.lastElementChild.textContent = ''; }, 2600); };
  const shoot = on => {
    if (photo.on === on || on && (mode !== 'play' || paused || UI.talking || UI.busy || story.busy || player.frozen || NB.open)) return; photo.on = on; for (const k in keys) keys[k] = false; $('#ui').classList.toggle('photo', on); px.classList.toggle('bare', false); tip('');
    if (on) { cam.getWorldDirection(dir); photo.p.copy(cam.position); photo.want.copy(cam.position); photo.yaw = Math.atan2(-dir.x, -dir.z); photo.pitch = Math.asin(clamp(dir.y, -1, 1)); photo.fov = cam.fov; fig.body.visible = G.dog.root.visible = true; lock(); if (Touch.on) tip('One thumb moves, the other looks. Two fingers to zoom.'); } else canvas.focus();
  };
  const develop = () => { // drawn once more, larger than the window, and handed over as a file
    const w0 = clamp(cssW * (devicePixelRatio || 1), 1920, 3200), fit = Math.min(1, 2400 / (w0 * cssH / cssW)), w = Math.round(w0 * fit), hh = Math.round(w * cssH / cssW), draw = () => { R.shadowMap.needsUpdate = true; G.laguna.update(R, scene, cam, 'p' + Math.random()); post.render(scene, cam, { sunDir: U.uSunDir.value, shafts: .62 * (1 - G.sky.dark), exp: G.sky.cur.exp, sat: G.sky.cur.sat, fade: 1, time }); };
    R.setSize(w, hh, false); post.size(w, hh); G.fall.u.uPx.value = G.mote.u.uPx.value = hh / (2 * Math.tan(cam.fov * Math.PI / 360)); draw();
    canvas.toBlob(b => { if (!b) { tip('The picture could not be saved.'); return; } const a = document.createElement('a'), d = new Date(), n = q => String(q).padStart(2, '0'); a.href = URL.createObjectURL(b); a.download = `Los Nirres ${d.getFullYear()}-${n(d.getMonth() + 1)}-${n(d.getDate())} ${n(d.getHours())}.${n(d.getMinutes())}.${n(d.getSeconds())}.png`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 20000); story.f.photos = (story.f.photos || 0) + 1; tip('Picture saved in your downloads'); }, 'image/png');
    Album.add(canvas); resize(); draw(); Sound.tick(1500, .04);
  };
  const frameUp = dt => {
    R.shadowMap.needsUpdate = true;
    const k = keys, st = k.stick, sm = st ? Math.min(1.6, st.m) : 0, f = (k.KeyW || k.ArrowUp ? 1 : 0) - (k.KeyS || k.ArrowDown ? 1 : 0) - (st ? st.y * sm : 0), r = (k.KeyD || k.ArrowRight ? 1 : 0) - (k.KeyA || k.ArrowLeft ? 1 : 0) + (st ? st.x * sm : 0), u = (k.Space ? 1 : 0) - (k.KeyC ? 1 : 0), v = (k.ShiftLeft || k.ShiftRight ? 9 : 2.6) * dt, cp = Math.cos(photo.pitch), sy = Math.sin(photo.yaw), cy = Math.cos(photo.yaw);
    dir.set(-sy * cp, Math.sin(photo.pitch), -cy * cp); const q = photo.want.clone().addScaledVector(dir, f * v); q.x += cy * r * v; q.z -= sy * r * v; q.y += u * v; const o = player.p, l = Math.hypot(q.x - o.x, q.z - o.z); if (l > 45) { q.x = o.x + (q.x - o.x) * 45 / l; q.z = o.z + (q.z - o.z) * 45 / l; } q.y = clamp(q.y, World.lowest(q.x, q.z), Math.max(World.lowest(q.x, q.z), o.y + 35));
    if (!World.buried(q.x, q.y, q.z) || World.buried(photo.want.x, photo.want.y, photo.want.z)) photo.want.copy(q); photo.p.lerp(photo.want, 1 - Math.exp(-9 * dt)); cam.position.copy(photo.p); cam.fov = damp(cam.fov, photo.fov, 9, dt); cam.lookAt(photo.p.x + dir.x, photo.p.y + dir.y, photo.p.z + dir.z); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    G.sky.update(0, _p.copy(player.p).addScaledVector(dir, 12)); flora.update(cam.position, dir, dt); G.laguna.update(R, scene, cam, story.stage + (G.sky.t >= 1 ? 'b' : '')); post.render(scene, cam, { sunDir: U.uSunDir.value, shafts: .62 * (1 - G.sky.dark), exp: G.sky.cur.exp, sat: G.sky.cur.sat, fade: 1, time }); if (photo.save) { photo.save = false; develop(); }
  };

  // --- input
  let mode = 'title', paused = false, sens = 1, near = null; const playing = () => mode === 'play' && !paused;
  const lock = () => { if (!playing() || UI.busy || Touch.on) return; try { const p = canvas.requestPointerLock?.(); p?.catch?.(() => {}); } catch { /* dragging still works */ } };
  /** how the walk is going, in per cent: shown in the pause menu */
  const score = () => { const P = Story.progress({ stage: story.stage, f: story.f, notes: NB.notes, samples: NB.samples }), B = $('#score'); B.textContent = ''; B.append(h('div', { class: 'big' }, h('span', { textContent: tr('Performance') }), h('b', { textContent: P.total + ' %' })), h('p', { textContent: tr(P.word) }));
    for (const [t, n, m, v] of P.rows) { const i = h('i', {}); i.style.width = Math.round(v * 100) + '%'; B.append(h('div', { class: 'row' }, h('span', { textContent: tr(t) }), h('span', { class: 'bar' }, i), h('span', { textContent: m ? n + '/' + m : Math.round(v * 100) + ' %' }))); }
    $('#fps').textContent = fps ? `${Math.round(fps)} fps · ${tr('sharpness')} ${Math.round((qual === 'auto' ? scale : +qual) * 100)} %` : '…'; };
  const pause = on => { if (mode !== 'play' || paused === on) return; paused = on; UI.el.pause.classList.toggle('on', on); Sound.suspend(on); for (const k in keys) keys[k] = false; if (on) { score(); document.exitPointerLock?.(); $('#pause button').focus(); } else { canvas.focus(); lock(); } };
  const use = () => { if (near && !story.busy && !UI.busy && !UI.talking) { const n = near; near = null; UI.prompt(null); n.act(); } }, book = () => { if (NB.open || (!UI.talking && !UI.busy && !story.busy)) NB.toggle({ player: player.p, yaw: player.yaw, target: story.targets(), after: World.after }); };
  addEventListener('keydown', e => {
    if (photo.on) { if (e.ctrlKey || e.metaKey || e.altKey) return; e.preventDefault(); if (e.repeat) return; if (e.code === 'Escape' || e.code === 'KeyP') shoot(false); else if (e.code === 'KeyE' || e.code === 'Enter') photo.save = true; else if (e.code === 'KeyH') px.classList.toggle('bare'); else keys[e.code] = true; return; }
    if (e.code === 'KeyP' && !e.repeat && !paused && mode === 'play') { shoot(true); return; }
    if (e.code === 'Escape') { if (NB.open) { NB.close(); return; } if (mode === 'play' && !UI.busy) pause(!paused); return; } if (paused || mode !== 'play') return;
    if (e.code === 'Tab' || e.code === 'KeyN') { e.preventDefault(); if (!e.repeat) book(); return; }
    if (UI.busy) return; if (['Space', 'ArrowUp', 'ArrowDown'].includes(e.code)) e.preventDefault(); if (UI.talking) { if (['KeyE', 'Space', 'Enter'].includes(e.code) && !e.repeat) UI.advance(); return; }
    keys[e.code] = true; if (e.repeat) return; if (e.code === 'Space' && $('#jumpm').checked) player.jumpQ = .14; if (e.code === 'KeyF' && player.dev && !story.busy && !player.frozen) { if (player.fly) player.land(); else player.fly = true; } if (e.code === 'KeyE') use();
  });
  addEventListener('keyup', e => { keys[e.code] = false; }); addEventListener('blur', () => { for (const k in keys) keys[k] = false; });
  let drag = false; canvas.addEventListener('pointerdown', e => { if (!playing()) return; canvas.focus(); if (UI.talking) { UI.advance(); return; } if (e.pointerType === 'touch') return; drag = true; if (document.pointerLockElement !== canvas) lock(); void e; }); addEventListener('pointerup', () => { drag = false; });
  addEventListener('pointermove', e => { if (!playing() || UI.busy || e.pointerType === 'touch') return; if (photo.on) { if (document.pointerLockElement === canvas || drag) { const k = .0022 * sens * photo.fov / 50; photo.yaw -= clamp(e.movementX, -160, 160) * k; photo.pitch = clamp(photo.pitch - clamp(e.movementY, -160, 160) * k, -1.45, 1.45); } return; } if (document.pointerLockElement === canvas || drag) rig.turn(clamp(e.movementX, -160, 160) * sens, clamp(e.movementY, -160, 160) * sens); });
  let had = false; document.addEventListener('pointerlockchange', () => { const on = document.pointerLockElement === canvas; if (had && !on && photo.on) shoot(false); else if (had && !on && playing() && !UI.busy && !UI.talking && !story.busy && document.hasFocus()) pause(true); had = on; });
  canvas.addEventListener('wheel', e => { if (photo.on) photo.fov = clamp(photo.fov * Math.exp(clamp(e.deltaY, -120, 120) * .0012), 14, 85); else if (playing()) rig.zoom(e.deltaY); }, { passive: true }); document.addEventListener('visibilitychange', () => { if (document.hidden && !photo.on && mode === 'play' && !UI.busy && !UI.talking && !story.busy && !G.test) pause(true); });
  $('#pause').addEventListener('click', e => { const a = e.target.dataset?.a; if (a === 'resume') pause(false); if (a === 'photo') { pause(false); shoot(true); if (!photo.on) UI.toast('Photo mode', 'Not in the middle of this. Try again in a moment.'); } if (a === 'title') { if (story.stage < 10) story.save(); location.reload(); } }); $('#sens').oninput = e => { sens = e.target.value / 100; }; { let v = {}; try { v = JSON.parse(localStorage.getItem('tle-vol')) || {}; } catch { /* first time */ } for (const [id, k] of [['#volm', 'music'], ['#vol', 'fx']]) { const e = $(id); if (v[k] >= 0) { Sound.vol[k] = v[k]; e.value = Math.round(v[k] * 100); } e.oninput = () => { Sound.setVol(k, e.value / 100); try { localStorage.setItem('tle-vol', JSON.stringify(Sound.vol)); } catch { /* ignore */ } }; } } const Q = $('#qual'); Q.value = qual; Q.onchange = () => { qual = Q.value; try { localStorage.setItem('tle-quality', qual); } catch { /* ignore */ } resize(); };
  { const J = $('#jumpm'), li = [...document.querySelectorAll('#keys li')].find(q => q.querySelector('kbd')?.textContent === 'Space' || /jump|saltar/.test(q.textContent)), show = () => { if (li) li.style.display = J.checked ? '' : 'none'; }; try { J.checked = localStorage.getItem('tle-jump') !== '0'; } catch { /* first time */ } show(); J.onchange = () => { show(); try { localStorage.setItem('tle-jump', J.checked ? '1' : '0'); } catch { /* ignore */ } }; }
  const turnBy = (dx, dy) => { if (photo.on) { const k = .0022 * sens * photo.fov / 50; photo.yaw -= dx * k; photo.pitch = clamp(photo.pitch - dy * k, -1.45, 1.45); } else rig.turn(dx * sens, dy * sens); }, zoomBy = d => { if (photo.on) photo.fov = clamp(photo.fov * Math.exp(clamp(d, -120, 120) * .0016), 14, 85); else rig.zoom(d); };
  Touch.init({ canvas, playing: () => playing() && !UI.busy, talking: () => UI.talking, turn: turnBy, zoom: zoomBy, act: use, jump: () => { if (!UI.busy && !UI.talking) player.jumpQ = .14; }, pause: () => pause(true), book, photo: () => shoot(!photo.on), shot: () => { photo.save = true; } }); if (Touch.on && qual === 'auto') { scale = .75; resize(); }
  $('#devm').onchange = e => { player.dev = e.target.checked; $('#dev').classList.toggle('on', player.dev); if (player.dev) player.fly = true; else if (player.fly) player.land(); };
  NB.onAdd = () => Sound.page(); NB.onClose = () => { Sound.page(); canvas.focus(); lock(); }; UI.onSpeak = (w, t, o) => { Sound.voice(w, t); life.speak(w, t, o); };

  // --- language: the buttons on the title page and the list in the pause menu do the same thing
  const speak = l => { if (l) Lang.set(l); dress(); if (ready) $('#lang').hidden = false; for (const b of document.querySelectorAll('#touch [aria-label]')) { b.dataset.en ??= b.getAttribute('aria-label'); b.setAttribute('aria-label', tr(b.dataset.en)); } for (const b of document.querySelectorAll('#lang button')) b.setAttribute('aria-pressed', b.dataset.l === Lang.now); $('#langs').value = Lang.now; if (ready && mode === 'title') menu(); };
  $('#lang')?.addEventListener('click', e => { if (e.target.dataset.l) speak(e.target.dataset.l); }); $('#langs').onchange = e => { speak(e.target.value); if (paused) score(); }; speak();
  // --- starting
  const begin = async save => {
    if (mode !== 'title') return; mode = 'intro'; Touch.full(); Sound.init(); canvas.focus();
    if (save) { await UI.fade(true); UI.el.title.classList.add('off'); fig.root.visible = G.dog.root.visible = true; NB.notes = save.notes; NB.samples = save.samples; story.f = save.f; const st = save.stage === 6 ? 5 : save.stage; if (save.stage === 6) { story.f.elba2 = story.f.nico2 = 1; } story.enter(st, true); if (st === 7) player.place(PLACES.loma[0] + 2, PLACES.loma[1] + 3, 2.6); else if (save.stage === 6) player.place(-93, 117, 2.4); else player.place(save.p[0], save.p[1], 0); if (story.f.seismic && story.f.deform && story.f.gas && st === 3) story.enter(4); if (st === 1) story.listObjective(); if (st === 5 && story.f.elba2 && story.f.nico2) UI.objective('Ring the school bell', 'Long, short, long.'); if (st === 7 && story.f.all4) UI.objective('Stay by the fire until morning'); story.f.dog ??= st >= 1 ? 1 : 0; story.dogHome(); if (story.f.dog) { G.dog.x = player.p.x + 1.5; G.dog.z = player.p.z + 1.5; } rig.yaw = player.yaw + Math.PI; mode = 'play'; rig.release(true); player.frozen = false; lock(); await UI.fade(false); return; }
    Story.clear(); Album.clear(); await UI.fade(true); UI.el.title.classList.add('off'); await UI.fade(true, 'Dear geologists: the river is warm and it is the wrong colour. My teacher said to write to somebody. I am eight, and I have a thermometer. Amparo, Los Ñirres School.', 7.2);
    fig.root.visible = G.dog.root.visible = true; story.f.dog = 0; story.enter(0); UI.el.objective.classList.remove('on'); story.busy = true; mode = 'play'; UI.bars(true); player.place(-126.5, 216, 2.2);
    const y = World.ground(-128, 214); rig.shot(V(-112, y + 3.2, 226), V(-131, y + 1.8, 214), { cut: true, fov: 44 }); G.busT = 0; await UI.fade(false); await UI.wait(3600); rig.shot(V(-137, y + 4.6, 228), V(-20, 96, -300), { fov: 48, rate: .8 }); await UI.wait(5200); UI.bars(false); rig.yaw = .72; rig.pitch = .02; rig.release(); await UI.wait(900); player.frozen = false; story.busy = false; UI.objective('Find Amparo at the school', 'The one with the flag. Her letter was signed in red pencil.', 13); story.save(); lock();
  };
  G.credits = nb => { mode = 'credits'; const T = UI.el.title; T.classList.remove('off'); T.querySelector('.over').textContent = tr('the last eruption (so far)'); $('#keys').remove(); $('#tkeys').remove(); $('#turn').remove(); $('#lang').remove(); const m = UI.el.menu; m.textContent = ''; m.style.display = 'block'; m.append(h('p', { textContent: Lang.now === 'es' ? `Volviste a casa con ${nb.notes.length} de ${Object.keys(NOTES).length} notas de terreno y ${nb.samples.length} muestras.` : `You came home with ${nb.notes.length} of ${Object.keys(NOTES).length} field notes and ${nb.samples.length} samples.` }), h('p', { textContent: tr('Performance') + ': ' + Story.progress({ stage: 10, f: story.f, notes: nb.notes, samples: nb.samples }).total + ' %' }), h('p', { textContent: 'Los Ñirres and Volcán Huenucura are imaginary. The way they behave is not.', style: 'margin:.3em 0 1.1em' }), h('button', { textContent: 'Read the report again', onclick: () => { if (!UI.busy) showReport(story.f, nb.notes, nb.samples); } }), ' ', h('button', { textContent: 'Back to the beginning', onclick: () => location.reload() })); UI.bars(false); };
  const menu = () => { const m = UI.el.menu, s = Story.saved(); m.textContent = ''; if (s && s.stage < 10) { m.append(h('button', { textContent: tr('Continue') + ' · ' + Story.progress(s).total + ' %', onclick: () => begin(s) }), h('button', { textContent: 'New walk', onclick: () => begin() })); } else m.append(h('button', { textContent: 'Get off the bus', onclick: () => begin() })); m.firstElementChild.focus(); };

  // --- loop
  const wet = s => s === 'water' ? Math.max(.06, World.waterY(player.p.x, player.p.z) - player.p.y) : 0; let fps = 0;
  let time = 0, last = performance.now(), idle = 0, beat = 0, cap = 1, calmT = 0; const took = []; const hooks = { foot: (s, v) => { const d = wet(s); Sound.foot(s, v, d); if (d) G.splash.step(player.p, player.yaw, d, v); }, jump: () => Sound.jump(), land: (v, s) => { const d = wet(s); if (d) { Sound.plunge(clamp(v / 8) * smooth(0, .35, d)); G.splash.land(player.p, clamp(v / 8, .3, 1.2)); } else Sound.thud(v / 12); Sound.foot(s, 8, d); if (v > 9) rig.trauma = Math.max(rig.trauma, .4); }, bounds: (q, o) => story.bounds(q, o), deep: p => { if (hooks.dw > performance.now() || UI.talking || UI.busy || story.busy) return; hooks.dw = performance.now() + 6000; UI.caption('', riverDist(p.x, p.z) < 16 ? 'Careful, the river is very deep.' : 'Careful, the lagoon is very deep.', 3); }, thunder: () => Sound.thunder(3.1 + Math.random(), .3 + Math.random() * .35) };
  /** leaves against clothes: on the way into a bush, and again for as long as she keeps pushing through it */
  let inB = null, bx = 0, bz = 0; const brush = () => { const p = player.p, b = player.ground && player.speed > .4 ? flora.bushAt(p.x, p.y, p.z) : null; if (b && (b !== inB || Math.hypot(p.x - bx, p.z - bz) > .55)) { Sound.rustle(player.speed, b[4]); bx = p.x; bz = p.z; } inB = b; };
  const _p = V(0, 0, 0), dir = V(0, 0, 0);
  function frame(dt, draw = true) {
    time += dt; U.uTime.value = time; const { sky, erupt, ctx, dog } = G; World.wind = sky.cur.wind;
    if (mode === 'title' || mode === 'intro') { const a = time * .012; cam.fov = 40; cam.position.set(-104 + Math.sin(a) * 14, World.ground(-104, 196) + 9.5, 203); cam.lookAt(-14, 158, -500); cam.updateProjectionMatrix(); cam.updateMatrixWorld(); life.update(dt); life.pose(dt); } else {
      if (player.fly && story.busy) player.land(); player.update(dt, rig, hooks); brush(); rig.update(dt, player); story.update(dt); life.update(dt); life.pose(dt);
      updateDog(dog, dt, dog.mode === 'stay' && story.dogSpot ? story.dogSpot : player.p, player.speed, playing() && !dog.scared && story.stage < 6 ? d => { d.woof = 1; Sound.bark(clamp(1 - Math.hypot(d.x - player.p.x, d.z - player.p.z) / 40) * .6); } : null);
      // what can be reached
      near = null; if (!story.busy && !UI.talking && !UI.busy && !player.frozen && mode === 'play') { let b = 1e9; cam.getWorldDirection(dir); for (const t of story.things) { if (!t.when()) continue; const q = t.p, dx = q.x - player.p.x, dz = q.z - player.p.z, d = Math.hypot(dx, dz); if (d > t.r || Math.abs(q.y - player.p.y) > 4.5) continue; if (t.npc && (1 - World.clear(player.p.x, player.p.y + 1.4, player.p.z, q.x, q.y - .45, q.z)) * d > .5) continue; /* not through a wall */ const f = (dx * dir.x + dz * dir.z) / (d + .01), s = d - f * 1.2 + (t.low ? 2.2 : 0); if ((f > -.1 || d < 1.2) && s < b) { b = s; near = t; } } }
      if (near) { _p.copy(near.p); if (near.npc) _p.y += .22; _p.project(cam); UI.prompt(near.label, clamp((_p.x * .5 + .5) * cssW, 130, cssW - 130), clamp((-_p.y * .5 + .5) * cssH, 60, cssH - 90)); } else UI.prompt(null);
      if (player.speed < .2 && !story.busy && !UI.busy && !UI.talking) { idle += dt; if (idle > 14) { idle = -25; UI.reObjective(); } } else idle = 0;
    }
    if (G.busT !== undefined && ctx.dyn.bus.visible) { G.busT += dt; const t = G.busT, s = 1.4 * Math.max(0, t - 1.6) + .55 * Math.pow(Math.max(0, t - 1.6), 2), [bx, bz] = roadAt(s + .8), [x1, z1] = roadAt(s + 5), y0 = World.gridHeight(bx, bz), y1 = World.gridHeight(x1, z1), B = ctx.dyn.bus; B.position.set((bx + x1) / 2, (y0 + y1) / 2 + .03 + Math.sin(t * 21) * .012, (bz + z1) / 2); B.rotation.set(0, Math.atan2(bz - z1, x1 - bx), Math.atan2(y1 - y0, 4.2), 'YXZ'); if (s > 62) ctx.dyn.bus.visible = false; }
    dog.root.visible = cam.position.distanceToSquared(dog.root.position) > 1.7;
    G.fire.update(dt, story.stage === 7); G.shoots.visible = story.stage === 8; if (G.spring) G.spring.visible = story.stage >= 9;
    if (G.bellSwing > 0) { G.bellSwing = Math.max(0, G.bellSwing - dt * .45); ctx.dyn.bell.rotation.x = Math.sin(time * 6.5) * .75 * G.bellSwing; }
    for (const q of hens) { updateHen(q, dt, player.p, hens); q.root.visible = story.stage < 6 || story.stage >= 8; }
    { // Canelo goes where Don Hernán is, unless there is something to smell first
      const D = canelo, S = story.stage, H = G.cast.don; D.root.visible = S !== 6; if ((D.next -= dt) < 0) { D.next = 14 + Math.random() * 26; const h = H.root.position, a = Math.random() * 6.28, q = S === 7 ? 1.3 : 1.2 + Math.random() * 1.2; if (S >= 2 && S <= 4 && Math.random() < .6) D.goal.set(-66 + Math.random() * 3, 0, 128); else if (Math.random() < .25 && S !== 7) D.goal.set(-72 + Math.cos(a) * 4, 0, 147 + Math.sin(a) * 4); else if (H.root.visible) D.goal.set(h.x + Math.cos(a) * q, 0, h.z + Math.sin(a) * q); if (S === 7 && Math.hypot(D.x - h.x, D.z - h.z) > 30) { D.x = D.goal.x; D.z = D.goal.z; } } D.alert = S >= 2 && S <= 5; D.scared = S === 7; updateDog(D, dt, D.goal, 0, null); }
    for (const s of sheep) updateSheep(s, dt, player.p);
    G.splash.update(dt); G.birds.update(dt, story.stage); erupt.update(dt, hooks); sky.flash = Math.max(erupt.flash * .55, sky.flash - dt * 1.2); G.mote.update(dt); G.fall.update(dt); cam.getWorldDirection(dir); const c = cam.position; sky.update(dt, _p.copy(player.p.lengthSq() && mode !== 'title' && mode !== 'intro' && !rig.cineOn ? player.p : c).addScaledVector(dir, 26)); G.steam.light(sky.cur.hor.map(x => x * (1 - sky.dark * .7)), sky.cur.sun);
    const ash = G.fall.u.uCol.value, L = .55 + .45 * (1 - sky.dark), H = sky.cur.hor; ash.setRGB(H[0] * .55 * L + .08, H[1] * .55 * L + .075, H[2] * .55 * L + .075); flora.sparse = story.stage >= 9 ? .9 : World.after ? .3 : 1; flora.update(c, dir, dt);
    const lp = mode === 'title' || mode === 'intro' ? c : player.p, A = Sound.amb; A.forest = forest(lp.x, lp.z); A.river = riverDist(lp.x, lp.z); A.meadow = clamp(1 - A.forest) * smooth(90, 50, World.ground(lp.x, lp.z)); A.wind = sky.cur.wind * (.7 + smooth(50, 120, lp.y) * .7); A.village = smooth(75, 30, Math.hypot(lp.x + 62, lp.z - 140)) * (story.stage === 6 || story.stage === 7 ? .0 : 1); if (story.stage === 7) A.village = .7; A.steam = Math.hypot(lp.x + 12, lp.z + 212); { const S = story.stage, e = Sound.ear; e.x = lerp(c.x, player.p.x, .6); e.z = lerp(c.z, player.p.z, .6); e.yaw = Math.atan2(-dir.x, -dir.z); Sound.talking = UI.talking; Sound.radioAt = ctx.radio; Sound.radioOn = mode === 'play' && (S < 6 || S >= 8); Sound.crackle = S === 7 ? clamp(1.3 - Math.hypot(player.p.x - ctx.fire[0], player.p.z - ctx.fire[2]) / 14) : 0; if (Math.random() < dt * .22 && (S < 6 || S >= 8)) { const q = hens[Math.random() * hens.length | 0]; Sound.hen(q); } if (Math.random() < dt * .06 && S !== 6 && S !== 7) Sound.sheep(sheep[Math.random() * sheep.length | 0]); } Sound.update(dt);
    R.shadowMap.needsUpdate = player.speed > .3 || rig.cineOn && rig.k < .9 || !(beat++ & 1); // while she stands and talks, shadows are drawn every other frame
    if (draw) G.laguna.update(R, scene, cam, story.stage + (sky.t >= 1 ? 'b' : ''));
    if (draw) post.render(scene, cam, { sunDir: U.uSunDir.value, shafts: .62 * (1 - sky.dark), exp: sky.cur.exp, sat: sky.cur.sat, fade: 1, time });
  }
  function tick(t) {
    requestAnimationFrame(tick); const raw = (t - last) / 1000; last = t; Touch.sync(playing() && !UI.busy && !UI.talking && !story.busy && !player.frozen, near, $('#jumpm').checked, photo.on); if (paused || G.test) return; if (photo.on) { frameUp(Math.min(raw, .05)); return; } frame(Math.min(raw, .05));
    if (raw < .2 && !document.hidden) { took.push(raw * 1000); if (took.length === 60) { // the middle value: one slow frame is no reason to change the sharpness, and changing it costs a slow frame
      const ms = took.sort((a, b) => a - b)[30]; took.length = 0; fps = 1000 / ms; if (qual !== 'auto' || time < 4) return; if (ms > 21 && scale > .51) { cap = Math.max(.5, scale - .05); scale = Math.max(.5, Math.round(Math.min(scale - .1, scale * Math.sqrt(17.5 / ms)) * 20) / 20); calmT = time; resize(); } else if (ms < 12 && scale + .1 <= cap && time - calmT > 60 && !UI.talking) { scale += .1; calmT = time; resize(); } } }
  }
  if (new URLSearchParams(location.search).has('dev')) Object.assign(window, { TLE: { G, story, player, rig, frame, UI, NB, Sound, keys, World, THREE, R, begin, get mode() { return mode; }, set mode(m) { mode = m; }, get scale() { return scale; }, get near() { return near; } } });
  frame(.016); frame(.016);
  { // everything is drawn once, very small, before the walk begins: nothing has to be prepared the first time it is seen
    await step('Polishing the lamps…'); const was = []; scene.traverse(o => { was.push([o, o.visible, o.frustumCulled]); o.visible = true; o.frustumCulled = false; });
    try { R.setRenderTarget(post.main); const p = R.compileAsync(scene, cam); R.setRenderTarget(null); await Promise.race([p, new Promise(r => setTimeout(r, 12000))]); post.size(64, 36); R.shadowMap.needsUpdate = true; post.render(scene, cam, { sunDir: U.uSunDir.value, shafts: 0, exp: 1, sat: 1, fade: 0, time: 0 }); } catch (e) { console.warn(e); } finally { for (const [o, v, f] of was) { o.visible = v; o.frustumCulled = f; } R.setRenderTarget(null); resize(); R.shadowMap.autoUpdate = false; R.shadowMap.needsUpdate = true; } frame(.016);
  }
  ready = true; menu(); speak(); requestAnimationFrame(t => { last = t; tick(t); });
}
boot().catch(e => { console.error(e); const l = $('#load'); if (l) l.textContent = tr('The valley could not be drawn. This game needs a recent browser with WebGL 2.') + ' (' + e.message + ')'; });
