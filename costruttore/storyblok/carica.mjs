/* Una volta sola: porta campi, foto e testi nello spazio Storyblok. Si può rilanciare: non crea doppioni.
   Uso: node carica.mjs <spazio> <indirizzo della copia>   La chiave personale sta in ~/.ghiraldini-storyblok e non viene mai stampata.
   I testi già presenti nello spazio non vengono sovrascritti, salvo --riscrivi. */
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { createHash } from 'node:crypto'; import { fileURLToPath } from 'node:url';
const QUI = path.dirname(fileURLToPath(import.meta.url)), SITO = path.resolve(QUI, '../..'), [spazio, copia] = process.argv.slice(2), MAPI = process.env.MAPI || 'https://mapi.storyblok.com';
const CHIAVE = fs.readFileSync(process.env.FILE_CHIAVE || path.join(os.homedir(), '.ghiraldini-storyblok'), 'utf8').trim(); if (!/^[\w-]{20,}$/.test(CHIAVE)) { console.error('La chiave salvata non sembra una chiave di Storyblok'); process.exit(2); }
const json = f => JSON.parse(fs.readFileSync(path.join(SITO, f), 'utf8')), dorme = ms => new Promise(f => setTimeout(f, ms)); let ultima = 0;
async function api(metodo, dove, corpo) { for (let k = 0; ; k++) { const w = 180 - (Date.now() - ultima); if (w > 0) await dorme(w); ultima = Date.now();
  const r = await fetch(`${MAPI}/v1/spaces/${spazio}${dove}`, { method: metodo, headers: { Authorization: CHIAVE, 'Content-Type': 'application/json' }, body: corpo && JSON.stringify(corpo) });
  if (r.status === 429 && k < 6) { await dorme(1200 * (k + 1)); continue; } const t = await r.text(); if (!r.ok) throw Error(`${metodo} ${dove}: ${r.status} ${t.slice(0, 300)}`); try { return JSON.parse(t); } catch { return {}; } } }
const S = (await api('GET', '')).space; if (S.name !== 'Ghiraldini') { console.error(`Mi fermo: lo spazio ${spazio} si chiama «${S.name}», non Ghiraldini`); process.exit(2); }
/* campi */
const ci = Object.fromEntries((await api('GET', '/components')).components.map(c => [c.name, c.id])), COMP = json('costruttore/storyblok/componenti.json');
for (const c of COMP) ci[c.name] ? await api('PUT', `/components/${ci[c.name]}`, { component: c }) : await api('POST', '/components', { component: c }); console.log('campi:', COMP.length, 'blocchi');
/* foto */
const MIS = json('costruttore/misure.json'), ST = json('costruttore/storyblok/storie.json'), NOTE = path.join(QUI, 'caricate.json'), fatte = fs.existsSync(NOTE) ? JSON.parse(fs.readFileSync(NOTE)) : {}, file = new Set();
const cerca = x => { if (x && typeof x === 'object') { if (x['@file']) file.add(x['@file']); Object.values(x).forEach(cerca); } }; cerca(ST);
const cart = (await api('GET', '/asset_folders')).asset_folders || [], cartella = {}; for (const [k, n] of [['foto', 'Foto'], ['partner', 'Loghi']]) cartella[k] = cart.find(c => c.name === n)?.id || (await api('POST', '/asset_folders', { asset_folder: { name: n } })).asset_folder.id;
for (const f of file) { const b = fs.readFileSync(path.join(SITO, f)), sha = createHash('sha1').update(b).digest('hex'), chi = `${spazio}:${f}`; if (fatte[chi]?.sha === sha) continue;
  const q = await api('POST', '/assets', { filename: path.basename(f), size: MIS[f] ? MIS[f].join('x') : '', asset_folder_id: cartella[f.split('/')[0]], validate_upload: 1 }), m = new FormData();
  for (const [k, v] of Object.entries(q.fields)) m.append(k, v); m.append('file', new Blob([b], { type: q.fields['Content-Type'] || '' }), path.basename(f));
  const r = await fetch(q.post_url, { method: 'POST', body: m }); if (!r.ok) throw Error(`foto ${f}: ${r.status} ${(await r.text()).slice(0, 300)}`); await api('GET', `/assets/${q.id}/finish_upload`);
  fatte[chi] = { sha, id: q.id, k: '/' + q.fields.key }; fs.writeFileSync(NOTE, JSON.stringify(fatte, null, 1)); }
console.log('foto:', file.size); const mie = Object.entries(fatte).filter(([k]) => k.startsWith(spazio + ':')); fs.writeFileSync(path.join(SITO, 'costruttore/originali.json'), JSON.stringify(Object.fromEntries(mie.map(([k, v]) => [v.k, k.slice(k.indexOf(':') + 1)])), null, 1));
const metti = x => Array.isArray(x) ? x.map(metti) : x && typeof x === 'object' ? x['@file'] ? (v => ({ id: v.id, alt: '', name: '', focus: x.focus || '', title: '', filename: 'https://a.storyblok.com' + v.k, copyright: '', fieldtype: 'asset' }))(fatte[`${spazio}:${x['@file']}`]) : Object.fromEntries(Object.entries(x).map(([k, v]) => [k, metti(v)])) : x;
/* contenuti: la pagina «Home» creata da Storyblok diventa la nostra */
const storie = (await api('GET', '/stories?per_page=100')).stories; let dir = storie.find(s => s.is_folder && s.slug === 'progetti'); dir ||= (await api('POST', '/stories', { story: { name: 'Progetti', slug: 'progetti', is_folder: true, default_root: 'progetto' } })).story;
for (const s of ST) { const piena = (s.cartella ? s.cartella + '/' : '') + s.slug, c = storie.find(x => x.full_slug === piena) || (s.slug === 'sito' && storie.find(x => x.full_slug === 'home')), corpo = { story: { name: s.name, slug: s.slug, content: metti(s.content), ...(s.cartella ? { parent_id: dir.id } : {}) }, publish: 1 };
  if (c && c.full_slug === piena && !process.argv.includes('--riscrivi')) { console.log('già presente, non tocco:', s.name); continue; } c ? await api('PUT', `/stories/${c.id}`, { ...corpo, force_update: 1 }) : await api('POST', '/stories', corpo); console.log('contenuto:', s.name); }
/* anteprima: la chiave di sola lettura delle bozze resta nelle impostazioni dello spazio */
if (copia) { const k = S.first_token; if (!k) throw Error('lo spazio non riporta la chiave di sola lettura: va messa a mano in Settings > Visual Editor'); await api('PUT', '', { space: { domain: `${copia.replace(/\/$/, '')}/editor.html?token=${k}&storia=` } }); console.log('anteprima collegata a', copia); }
