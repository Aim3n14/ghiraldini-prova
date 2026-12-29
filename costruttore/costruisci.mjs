#!/usr/bin/env node
/* Pubblicazione: prende i contenuti (da Storyblok, o dai file in contenuti/ con --file), li controlla e scrive il sito in _sito/.
   Se qualcosa non va si ferma: online resta la versione di prima.   Uso: STORYBLOK_TOKEN=… node costruttore/costruisci.mjs [--file] [--in cartella] */
import { createHash } from 'node:crypto'; import fs from 'node:fs/promises'; import { existsSync, readFileSync, readdirSync } from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { controlla, daStoryblok, pagine, slug } from './pagine.mjs';
const QUI = path.dirname(fileURLToPath(import.meta.url)), SITO = path.dirname(QUI), arg = n => { const i = process.argv.indexOf(n); return i < 0 ? null : process.argv[i + 1]; };
const USCITA = path.resolve(arg('--in') || path.join(SITO, '_sito')), leggi = f => readFileSync(path.join(SITO, f), 'utf8'), json = f => JSON.parse(leggi(f)), sha = b => createHash('sha1').update(b).digest('hex').slice(0, 8);
const REG = json('costruttore/regole.json'), MIS = json('costruttore/misure.json'), ORIG = existsSync(path.join(QUI, 'originali.json')) ? json('costruttore/originali.json') : {};
let D;
if (process.argv.includes('--file')) { D = {}; for (const e of REG) D[e.n] = e.raccolta ? readdirSync(path.join(SITO, 'contenuti', e.n)).filter(f => f.endsWith('.json')).sort().map(f => ({ ...json(`contenuti/${e.n}/${f}`), _file: f.slice(0, -5) })) : json(`contenuti/${e.n}.json`); }
else {
  const tk = process.env.STORYBLOK_TOKEN; if (!tk) { console.error('Manca STORYBLOK_TOKEN'); process.exit(2); }
  const storie = []; for (let p = 1; ; p++) { const q = await fetch(`https://api.storyblok.com/v2/cdn/stories?version=${process.env.STORYBLOK_VERSIONE || 'published'}&per_page=100&page=${p}&cv=${Date.now()}&token=${tk}`); if (!q.ok) { console.error('Storyblok non risponde:', q.status); process.exit(2); } const l = (await q.json()).stories; storie.push(...l); if (l.length < 100) break; }
  D = daStoryblok(storie, REG, ORIG);
}
const errori = controlla(D, REG); if (errori.length) { console.error('Il sito non è stato aggiornato: resta online la versione di prima. Da correggere:\n' + errori.map(x => '  - ' + x).join('\n')); process.exit(1); }
/* foto: quelle di partenza restano com'erano; quelle caricate da Storyblok si scaricano già rimpicciolite e senza dati di posizione */
const SCARICA = new Map(), PICCOLE = {};
const foto = (v, grezza) => { const s = v.src || v;
  if (!/^https:/.test(s)) return { g: s, w: (MIS[s] || [0])[0], m: 'foto-piccole/' + path.basename(s) };
  const est = path.extname(s).toLowerCase(), n = `${slug(path.basename(s, est)).slice(0, 40) || 'foto'}-${sha(s)}`, W = v.misura?.[0] || 1600;
  if (est === '.svg' || grezza) { const g = `foto-web/${n}${est}`; SCARICA.set(g, s); return { g, w: W, m: g }; }
  const w = Math.min(2800, W), g = `foto-web/${n}.webp`, m = `foto-web/${n}-m.webp`; SCARICA.set(g, `${s}/m/${w}x0/filters:quality(82):format(webp)`); SCARICA.set(m, `${s}/m/${Math.min(1280, W)}x0/filters:quality(78):format(webp)`); return { g, w, m }; };
const X = pagine(D, { online: json('costruttore/online.json'), modelli: Object.fromEntries(['modello.html', 'modello-progetto.html', 'modello-privacy.html'].map(f => [f, leggi('costruttore/' + f)])), impronte: { 'stile.css': sha(readFileSync(path.join(SITO, 'stile.css'))), 'sito.js': sha(readFileSync(path.join(SITO, 'sito.js'))) }, foto, misura: v => { const s = v.src || v; return /\.svg$/i.test(s) ? null : MIS[s] || v.misura || null; } });
for (const x of ['font', 'foto', 'foto-piccole', 'img', 'partner']) await fs.cp(path.join(SITO, x), path.join(USCITA, x), { recursive: true });
for (const x of ['sito.js', 'stile.css']) await fs.copyFile(path.join(SITO, x), path.join(USCITA, x));
await Promise.all([...SCARICA].map(async ([f, u]) => { const d = path.join(USCITA, f); if (existsSync(d)) return; const q = await fetch(u); if (!q.ok) throw Error(`foto non scaricata (${q.status}): ${u}`); await fs.mkdir(path.dirname(d), { recursive: true }); await fs.writeFile(d, Buffer.from(await q.arrayBuffer())); }));
await fs.rm(path.join(USCITA, 'progetti'), { recursive: true, force: true });
for (const [f, h] of Object.entries(X)) { const d = path.join(USCITA, f); await fs.mkdir(path.dirname(d), { recursive: true }); await fs.writeFile(d, h); }
console.log('Sito costruito:', Object.keys(X).length, 'pagine,', SCARICA.size, 'foto da Storyblok');
