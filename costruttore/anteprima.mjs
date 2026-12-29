/* Anteprima dentro l'editor di Storyblok: mostra la bozza con il sito vero e la aggiorna mentre si scrive.
   Si apre da editor.html, che riceve la chiave di sola lettura dall'indirizzo impostato nello spazio. I visitatori non passano mai di qui. */
const { controlla, daStoryblok, pagine } = await import('./pagine.mjs' + new URL(import.meta.url).search); /* stessa versione dell'anteprima, mai una vecchia in memoria */
const { scrittura } = await import('./scrivi.mjs' + new URL(import.meta.url).search);
const INDIRIZZO = location.href, Q = new URLSearchParams(location.search), CHIAVE = 'bozza-ghiraldini', RADICE = new URL('../', import.meta.url).href;
const memoria = JSON.parse(sessionStorage.getItem(CHIAVE) || 'null'); sessionStorage.removeItem(CHIAVE);
const LOCALE = /^(localhost|127\.0\.0\.1)$/.test(location.hostname), DENTRO = /^https:\/\/app\.storyblok\.com/.test(location.ancestorOrigins?.[0] || document.referrer);
const API = LOCALE && Q.get('api') || 'https://api.storyblok.com', BRIDGE = 'https://app.storyblok.com/f/storyblok-v2-latest.js';
const prendi = async (f, come = 'text') => { const x = await fetch(new URL(f, RADICE), { cache: 'no-store' }); if (!x.ok) throw Error(f + ' ' + x.status); return x[come](); };
const dorme = ms => new Promise(f => setTimeout(f, ms));
let STORIE, REG, ORIG, BASE, MIS, vecchia, attuale, timer = 0, penna = null, attesa = false;

const foto = v => { const s = v.src || v; if (!/^https:/.test(s)) return { g: s, w: (MIS[s] || [1600])[0], m: 'foto-piccole/' + s.split('/').pop() }; if (/\.svg$/i.test(s)) return { g: s, w: 1600, m: s };
  const W = v.misura?.[0] || 1600, w = Math.min(2800, W); return { g: `${s}/m/${w}x0/filters:quality(82):format(webp)`, w, m: `${s}/m/${Math.min(1280, W)}x0/filters:quality(78):format(webp)` }; };
const misura = v => { const s = v.src || v; return /\.svg$/i.test(s) ? null : MIS[s] || v.misura || null; };
const sicuro = s => s.replace(/&/g, '&amp;').replace(/'/g, '&#39;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
const segna = b => { const id = b.id || attuale.sito; return ` data-blok-c='${sicuro(JSON.stringify({ name: b.name, space: String(attuale.spazio), uid: b.uid, id: String(id) }))}' data-blok-uid="${sicuro(id + '-' + b.uid)}"`; };

function disegna() { /* → { html, errori, nome } della pagina che si sta modificando */
  const D = daStoryblok(STORIE, REG, ORIG), errori = controlla(D, REG), qui = D.progetti.find(p => p._storia === attuale.id);
  const X = pagine(D, { ...BASE, foto: (v, grezza) => grezza ? { g: v.src || v } : foto(v), misura, segna, solo: qui ? qui._storia : -1 });
  const f = Object.keys(X).find(x => x.startsWith('progetti/')) || 'index.html';
  return { html: X[f], errori, f, progetto: !!qui && f === 'index.html' };
}
let conta = 0; const leggi = html => new DOMParser().parseFromString(html, 'text/html'), numera = e => { e.querySelectorAll('*').forEach(x => x.setAttribute('data-n', ++conta)); return e; };

/* ---------- differenze: si toccano solo i pezzi cambiati, così il sito non riparte a ogni lettera ---------- */
const TESTO = new Set(['BR', 'P', 'A']), vivi = n => document.querySelectorAll(`[data-n="${n}"]`);
function confronta(v, n, esiti) { /* false: è cambiata la struttura, la pagina va ridisegnata */
  if (v.hasAttribute('data-n')) n.setAttribute('data-n', v.getAttribute('data-n'));
  for (const x of n.attributes) if (x.name !== 'data-n' && v.getAttribute(x.name) !== x.value) { if (x.name === 'class') return false; esiti.push([v, 'attr', x.name, x.value]); }
  for (const x of v.attributes) if (!n.hasAttribute(x.name)) esiti.push([v, 'attr', x.name, null]);
  const A = [...v.children], B = [...n.children];
  if (A.length !== B.length || A.some((e, i) => e.tagName !== B[i].tagName)) { if ([...A, ...B].every(e => TESTO.has(e.tagName) && [...e.children].every(k => TESTO.has(k.tagName)))) { numera(n); esiti.push([v, 'dentro', n]); return true; } return false; }
  const ta = [...v.childNodes].filter(x => x.nodeType === 3), tb = [...n.childNodes].filter(x => x.nodeType === 3);
  if (!A.length) { if (v.textContent !== n.textContent) esiti.push([v, 'testo', n.textContent]); return true; }
  if (ta.length !== tb.length) return false;
  ta.forEach((x, i) => { if (x.data !== tb[i].data) esiti.push([v, 'pezzo', x.data, tb[i].data]); });
  return A.every((e, i) => confronta(e, B[i], esiti));
}
function applica(esiti) { let primo = null;
  for (const [v, che, x, y] of esiti) { if (!v.hasAttribute('data-n')) continue;
    for (const e of vivi(v.dataset.n)) { const w = penna?.attivo(); if (w && (e.contains(w) || w.contains(e)) && che !== 'attr') continue; primo ||= e;
      if (che === 'attr') y === null ? e.removeAttribute(x) : e.setAttribute(x, y);
      else if (che === 'testo') { if (e.textContent !== x) e.textContent = x; }
      else if (che === 'dentro') e.innerHTML = x.innerHTML;
      else { const k = [...e.childNodes].find(q => q.nodeType === 3 && q.data === x); if (k) k.data = y; } } }
  return primo; }
function mostra(e) { /* porta in vista ciò che è appena cambiato */
  const b = e.closest('.blocco'); if (b) { if (!b.classList.contains('on')) document.querySelector(`[data-vai="${b.dataset.g}"]`)?.click(); return; }
  if (e.closest('#menu, header')) return; const pag = e.closest('.pagina'), su = document.querySelector('.pagina.su');
  if (pag && !pag.classList.contains('su')) { document.querySelector(`a[href="#${pag.id === 'pagina' ? 'contatti' : pag.id}"]`)?.click(); return; } if (!pag && su) dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
  const r = e.getBoundingClientRect(); if (r.bottom < 40 || r.top > innerHeight - 40) e.scrollIntoView({ block: 'center' }); }

function avvisa(errori) { let b = document.getElementById('da-sistemare'); if (!errori.length) return b?.remove();
  if (!b) { b = document.createElement('div'); b.id = 'da-sistemare'; b.setAttribute('role', 'status'); b.style.cssText = 'position:fixed;left:16px;bottom:16px;z-index:99999;max-width:min(460px,calc(100vw - 32px));padding:14px 18px;border-radius:14px;background:#fff;color:#141821;font:500 14px/1.45 system-ui;box-shadow:0 12px 40px #0006'; document.body.append(b); }
  b.replaceChildren(Object.assign(document.createElement('b'), { textContent: 'Da sistemare prima di pubblicare' }), ...errori.slice(0, 4).map(x => Object.assign(document.createElement('div'), { textContent: x })), ...(errori.length > 4 ? [Object.assign(document.createElement('div'), { textContent: `e altri ${errori.length - 4}` })] : [])); }

function riparti(conBozza) { /* ridisegna tutto restando nello stesso punto */
  const p = document.querySelector('.pagina.su');
  sessionStorage.setItem(CHIAVE, JSON.stringify({ storia: attuale.id, y: scrollY, yp: p?.scrollTop || 0, hash: location.hash, bozza: conBozza ? STORIE.find(s => s.id === attuale.id) : null }));
  history.replaceState(null, '', INDIRIZZO); location.reload(); }

function aggiorna(storia) {
  const i = STORIE.findIndex(s => s.id === storia.id); i < 0 ? STORIE.push(storia) : STORIE[i] = { ...STORIE[i], ...storia };
  let q; try { q = disegna(); } catch (e) { return avvisa(['L’anteprima non si aggiorna: ' + e.message]); }
  avvisa(q.errori); if (q.errori.some(x => /Fasi|Passi/.test(x) && /elementi|restare/.test(x))) return;
  const nuova = leggi(q.html), esiti = []; clearTimeout(timer);
  if (!confronta(vecchia.body, nuova.body, esiti)) { if (penna?.attivo()) attesa = true; else timer = setTimeout(() => riparti(true), 350); return; }
  const testa = nuova.querySelector('title').textContent; if (document.title && testa !== vecchia.querySelector('title').textContent) document.title = testa;
  vecchia = nuova; if (!esiti.length) return; const e = applica(esiti); if (e && !penna?.attivo()) mostra(e); }
function rimetti(e) { const v = vecchia.querySelector(`[data-n="${e.dataset.n}"]`); if (v) for (const x of vivi(e.dataset.n)) x.innerHTML = v.innerHTML; } /* finito di scrivere: il testo torna com'è composto sul sito */
const campiDa = C => Object.fromEntries(C.map(c => [c.name, Object.fromEntries(Object.entries(c.schema).map(([k, v]) => [k, { t: v.type, nome: v.display_name, max: v.max_length, obbligo: v.required }]))]));

async function via() {
  if (!LOCALE && !DENTRO) throw Error('si apre soltanto dall’editor di Storyblok');
  const tk = Q.get('token'); if (!tk) throw Error('manca la chiave nell’indirizzo dell’anteprima');
  const carica = async () => { const l = []; for (let p = 1; ; p++) { const x = await fetch(`${API}/v2/cdn/stories?version=draft&per_page=100&page=${p}&cv=${Date.now()}&token=${encodeURIComponent(tk)}`); if (!x.ok) throw Error('Storyblok risponde ' + x.status); const s = (await x.json()).stories; l.push(...s); if (s.length < 100) return l; } };
  let modelli = ['modello.html', 'modello-progetto.html'], testi, v;
  [STORIE, REG, ORIG, MIS, v, ...testi] = await Promise.all([carica(), prendi('costruttore/regole.json', 'json'), prendi('costruttore/originali.json', 'json').catch(() => ({})), prendi('costruttore/misure.json', 'json'), prendi('costruttore/online.json', 'json'), ...modelli.map(m => prendi('costruttore/' + m))]);
  BASE = { online: v, modelli: Object.fromEntries(modelli.map((m, i) => [m, testi[i]])), impronte: { 'stile.css': Date.now(), 'sito.js': Date.now() } };
  const id = +(Q.get('_storyblok') || 0), slug = Q.get('storia'), sito = STORIE.find(s => s.slug === 'sito'); if (!sito) throw Error('non trovo la storia «sito»');
  const qui = STORIE.find(s => s.id === id) || STORIE.find(s => s.slug === slug) || sito; attuale = { id: qui.id, sito: sito.id, spazio: Q.get('_storyblok_tk[space_id]') || Q.get('spazio') || '' };
  const ripresa = memoria && memoria.storia === qui.id ? memoria : null; if (ripresa?.bozza) STORIE = STORIE.map(s => s.id === qui.id ? { ...s, ...ripresa.bozza } : s);
  const q = disegna(); vecchia = leggi(q.html); numera(vecchia.body); const d = vecchia.cloneNode(true);
  const b = d.createElement('base'); b.href = q.f.startsWith('progetti/') ? RADICE + 'progetti/' : RADICE; d.head.prepend(b);
  const s = d.createElement('style'); s.textContent = '.storyblok__outline *{cursor:pointer}.casi .on figure{pointer-events:auto}@media(min-width:761px){#passi li:not(.ora){pointer-events:none}}.quadri figure:not(.on),.giostra figure:not(.on),.mantova .fissa:not(.dice)>.dopo{pointer-events:none}'; d.head.append(s);
  document.open(); document.write('<!doctype html>' + d.documentElement.outerHTML); document.close();
  await new Promise(f => document.readyState === 'complete' ? f() : addEventListener('load', f, { once: true }));
  const quale = ripresa ? ripresa.hash : q.progetto ? '#progetti' : '';
  if (/^#(progetti|contatti)$/.test(quale)) { document.querySelector(`a[href="${quale}"]`)?.click(); await dorme(60); const p = document.querySelector(quale); if (ripresa && p) p.scrollTop = ripresa.yp; }
  if (ripresa) { scrollTo(0, ripresa.y); await dorme(120); scrollTo(0, ripresa.y); }
  document.addEventListener('click', e => { const l = e.target.closest('a[href]'); if (l && !l.getAttribute('href').startsWith('#')) e.preventDefault(); }, true);
  avvisa(q.errori);
  await new Promise((f, no) => { const j = document.createElement('script'); j.src = BRIDGE; j.onload = f; j.onerror = no; document.head.append(j); });
  const ponte = new window.StoryblokBridge(LOCALE ? { customParent: location.origin } : {});
  /* scrivere direttamente sul sito: si accende da sola quando Storyblok comunica i campi modificabili (funzione annunciata per il 5 gennaio 2027); fino ad allora il clic apre la scheda a destra */
  const campi = prendi('costruttore/storyblok/componenti.json', 'json').then(campiDa); let accesa = false;
  const accendi = async e => { if (accesa || !e?.fieldSchemas || !Object.keys(e.fieldSchemas).length) return; accesa = true; penna = scrittura({ ponte: { sendDataToEditor: m => window.parent.postMessage(m, LOCALE ? location.origin : 'https://app.storyblok.com') }, campi: await campi, rimetti, chiuso: () => { if (attesa) { attesa = false; timer = setTimeout(() => riparti(true), 500); } } }); };
  ponte.on(['enterEditmode', 'fieldSchemasUpdated'], accendi);
  ponte.on('input', e => { if (e?.story) { penna?.arrivata(e.story); aggiorna(e.story); } }); ponte.on(['change', 'published', 'unpublished'], e => { if (!e?.slugChanged) riparti(false); });
  window.__anteprima = { aggiorna, storie: () => STORIE, errori: () => disegna().errori, attuale }; document.documentElement.dataset.anteprima = 'pronta';
}
via().catch(e => { const p = document.getElementById('stato'); if (p) p.textContent = 'Anteprima non disponibile: ' + e.message; console.error(e); });
