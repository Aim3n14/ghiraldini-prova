/* Costruisce le pagine dai contenuti. Lo stesso file lavora nel browser (anteprima dentro Storyblok) e in Node (pubblicazione):
   ciò che si vede nell'editor è ciò che va online. */
const SISTEMI = ['bitume', 'sintetico', 'terrazze', 'fondazioni'], FASI = { bitume: 5, sintetico: 3, terrazze: 4, fondazioni: 3 };
const FRECCIA = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12h15M13 6l6 6-6 6"/></svg>';
const GIORNI = { 'Da lunedì a venerdì': 5, 'Da lunedì a sabato': 6, 'Tutti i giorni': 7 };

/* ---------- testi ---------- */
const pulito = s => (s == null || s === false ? '' : String(s)).normalize('NFC').replace(/\r/g, '').trim().replace(/(?<=[\p{L}\p{N}_])'/gu, '’');
const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const t = s => esc(pulito(s)).replace(/\u00a0/g, '&nbsp;');
const r = s => t(s).replace(/\n+/g, '<br>');
const a = s => esc(pulito(s).replace(/\s+/g, ' ')).replace(/"/g, '&quot;').replace(/'/g, '&#x27;');
const par = s => pulito(s).split(/\n\s*\n/).filter(x => x.trim()).map(x => `<p>${r(x)}</p>`).join('');
const collega = s => t(s).replace(/\[([^\]]+)\]\((https:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>');
export const slug = s => s.normalize('NFKD').replace(/[^\x00-\x7f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

/* ---------- controlli: le regole sono in regole.json ---------- */
export function controlla(D, REG) {
  const E = [], dice = (d, x) => E.push(d.join(' › ') + ': ' + x);
  const uno = (v, c, dove) => {
    const n = [...dove, c.e];
    if (c.lista) { v = v || []; const { min = 0, max = 999 } = c.lista;
      if (v.length < min) dice(n, `servono almeno ${min} elementi, ce ne sono ${v.length}`); if (v.length > max) dice(n, `al massimo ${max} elementi, ce ne sono ${v.length}`);
      return v.forEach((x, i) => uno(x, { ...c, lista: null, e: `${c.e} ${i + 1}` }, dove)); }
    if (v == null || v === '') { if (c.obbligo) dice(n, 'manca'); return; }
    if (c.t === 'object') return c.campi.forEach(f => uno(v[f.n], f, n));
    if (c.t === 'number') { if (typeof v !== 'number' || isNaN(v)) return dice(n, 'deve essere un numero'); const [x, y] = c.tra || []; if ((x != null && v < x) || (y != null && v > y)) dice(n, `deve stare tra ${x} e ${y}`); return; }
    if (c.t === 'select') { if (!c.scelte.some(x => x.value === v)) dice(n, 'scelta non valida'); return; }
    if (c.t === 'image') { if (!/\.(jpe?g|png|webp|svg)$/i.test(v.src || v)) dice(n, 'usa un’immagine JPG, PNG o WebP'); return; }
    if (typeof v === 'string' && c.max && [...v.trim()].length > c.max) dice(n, `è lungo ${[...v.trim()].length} caratteri, al massimo ${c.max}`);
  };
  for (const e of REG) for (const [d, chi] of e.raccolta ? (D[e.n] || []).map(p => [p, [e.e, p.titolo || p._file]]) : [[D[e.n] || {}, [e.e]]]) e.campi.forEach(f => uno(d[f.n], f, chi));
  for (const g of SISTEMI) { const f = D.casa?.[g]?.fasi || []; if (f.length !== FASI[g]) dice(['La casa', D.casa?.[g]?.titolo || g, 'Fasi'], `devono restare ${FASI[g]}, come le immagini della casa`); }
  if (!(D.progetti || []).some(p => p.visibile)) dice(['Progetti'], 'serve almeno un progetto visibile');
  const A = D.azienda || {}; for (const k of ['mattina', 'pomeriggio']) if (A[k] && !/^\d{1,2}:\d\d-\d{1,2}:\d\d$/.test(A[k])) dice(['Recapiti e orari', k === 'mattina' ? 'Orario' : 'Secondo orario'], 'va scritto così: 8:00-12:00');
  return E;
}

/* ---------- da Storyblok ai nostri contenuti ---------- */
export function daStoryblok(storie, REG, originali = {}) {
  const immagine = v => { const f = v && v.filename; if (!f) return null; const k = f.replace(/^https?:\/\/[^/]+/, ''), d = /\/f\/\d+\/(\d+)x(\d+)\//.exec(f); return { src: originali[k] || f, misura: d && +d[1] ? [+d[1], +d[2]] : null, fuoco: v.focus || '' }; };
  const oggetto = (b, campi) => {
    b = b || {}; const o = { _b: b._uid ? { name: b.component, uid: b._uid } : null };
    for (const c of campi) { const v = b[c.n];
      if (c.t === 'object') { const l = (Array.isArray(v) ? v : []).map(x => oggetto(x, c.campi)); if (c.lista) o[c.n] = l; else o[c.n] = l[0] || oggetto(null, c.campi); }
      else if (c.t === 'image') { const m = immagine(v); if (m) { o[c.n] = m; const q = /^(\d+)x(\d+):/.exec(m.fuoco); if (q && m.misura) { o.orizzontale = Math.round(q[1] / m.misura[0] * 100); o.verticale = Math.round(q[2] / m.misura[1] * 100); } } }
      else if (c.n === 'orizzontale' || c.n === 'verticale') continue;
      else if (c.t === 'number') { if (v !== '' && v != null) o[c.n] = Number(v); }
      else if (v != null) o[c.n] = v; }
    return o;
  };
  const sito = storie.find(s => s.slug === 'sito'), D = {};
  for (const e of REG) if (!e.raccolta) D[e.n] = oggetto((sito?.content?.[e.n] || [])[0], e.campi); else D[e.n] = storie.filter(s => s.content?.component === 'progetto').map(s => { const o = oggetto(s.content, e.campi); o._file = s.slug; o._storia = s.id; o.visibile = true; const chi = x => { if (x && typeof x === 'object') { if (x._b) x._b.id = s.id; Object.values(x).forEach(chi); } }; chi(o); return o; });
  return D;
}

/* ---------- pagine ---------- */
export function pagine(D, { online, modelli, impronte, foto: prepara, misura, segna, solo }) {
  /* segna: soltanto nell'anteprima, collega ogni pezzo di pagina al suo blocco nell'editor */
  const B = o => segna && o?._b ? segna(o._b) : '', F = n => segna ? ` data-blok-f="${n}"` : '';
  const A = D.azienda, C = D.casa, G = D.google, base = online.indirizzo, nascosto = online.nascosto_a_google; let SU = '';
  const VUOTA = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 9"><path fill="#c9ced6" d="M0 0h16v9H0z"/></svg>');
  const foto = (d, { classe = '', su = '', alt = null, sizes = '100vw' } = {}) => {
    const p = d.foto ? prepara(d.foto) : { g: VUOTA, w: 1600, m: VUOTA }, { orizzontale: x, verticale: y } = d, u = /^(https?:|data:)/.test(p.g) ? '' : su;
    const stile = x == null && y == null ? '' : ` style="object-position:${x ?? 50}% ${y ?? 50}%"`;
    return `<img${classe} src="${u}${a(p.g)}" srcset="${u}${a(p.m)} 1280w, ${u}${a(p.g)} ${p.w}w" sizes="${sizes}" alt="${a(alt == null ? d.descrizione : alt)}" loading="lazy"${stile}${F('foto')}>`;
  };
  const via = (v, su = '') => { const s = v ? prepara(v, true).g : VUOTA; return (/^(https?:|data:)/.test(s) ? '' : su) + a(s); };
  const logo = (v, nome, su = '', f = 'logo') => { const s = v && misura(v); return `<img src="${via(v, su)}"${s ? ` width="${s[0]}" height="${s[1]}"` : ''} alt="${a(nome)}" loading="lazy"${F(f)}>`; };
  const casa = () => {
    const b = (g, h, x = '') => `<div class="blocco alto" data-g="${g}"${B(C[g])}><${h}${F('titolo')}>${r(C[g].titolo)}</${h}><p${F('testo')}>${r(C[g].testo)}</p>${x}</div>`;
    let o = b('inizio', 'h1', C.inizio.nota ? `<p class="dono"${F('nota')}>${t(C.inizio.nota)}</p>` : '') + b('dove', 'h2') + b('problema', 'h2') + b('risultato', 'h2');
    for (const g of SISTEMI) { const s = C[g], fasi = s.fasi.map((f, i) => `<li data-i="${i}"${B(f)}><button type="button"><b>${i + 1}</b>${t(f.nome)}</button><div><p${F('testo')}>${r(f.testo)}</p></div></li>`).join('');
      o += `<div class="blocco lato${FASI[g] === 3 ? ' tre' : ''}" data-g="${g}"${B(s)}><h2${F('titolo')}>${r(s.titolo)}</h2><p${F('testo')}>${r(s.testo)}</p><ol class="fasi">${fasi}</ol><div class="fatti"><div><b${F('vantaggio')}>${t(s.vantaggio)}</b></div><div${F('uso')}>${t(s.uso)}</div></div>`;
      if (s.marchio_logo) o += `<div class="marca"><span${F('marchio_testo')}>${t(s.marchio_testo)}</span>${logo(s.marchio_logo, s.marchio_nome, '', 'marchio_logo')}</div>`;
      o += '</div>'; }
    return o;
  };
  const punti = () => SISTEMI.map((g, i) => `<div class="punto ${i ? 'dx' : 'su'}"><i>${i + 1}</i><a href="#${g}" data-vai="${g}" data-n="${i + 1}">${t(C[g].etichetta)}<small>${t(C[g].materiale)}</small></a></div>`).join('');
  const sistemi = S => S.sistemi.map((s, i) => { const g = s.fasi, v = SISTEMI.includes(g) ? `<a class="va" href="#${g}" data-vai="${g}">Le fasi di posa</a>` : '';
    return `<article${i ? '' : ' class=on'}${B(s)}><button type="button" aria-expanded="${i ? 'false' : 'true'}"><h3${F('nome')}>${t(s.nome)}</h3></button><div><p${F('testo')}>${r(s.testo)}</p>${v}</div><figure>${foto(s)}</figure></article>`; }).join('');
  const giostra = L => { const o = L.map((f, i) => `<figure${i ? '' : ' class=on'}${B(f)}>${foto(f, { su: SU })}<figcaption${F('didascalia')}>${t(f.didascalia)}</figcaption></figure>`).join('');
    const pal = L.map((f, i) => `<button type="button" aria-label="Foto ${i + 1} di ${L.length}: ${a(f.didascalia)}"${i ? '' : ' aria-current=true'}></button>`).join('');
    return `<div class="giostra" id="giostra">${o}<div class="pallini"${L.length < 2 ? ' hidden' : ''}><button type="button" class="pausa" id="pausa" aria-label="Ferma le foto" aria-pressed="false"><svg viewBox="0 0 24 24" aria-hidden="true"><path class="p1" d="M9 6v12M15 6v12"/><path class="p2" d="M9 6l9 6-9 6z"/></svg></button>${pal}</div></div>`; };
  const progetto = (p, sfoglia = true, h = 'h2') => {
    const k = h === 'h2' ? 'h3' : 'h2', L = p.foto?.length ? p.foto : [{}]; let c = '';
    let o = `  <div class="apre"${B(p)}><img src="${via(A.logo, SU)}" alt="" width="50" height="56"><${h} id="titolo-progetti"${F('titolo')}>${r(p.titolo)}</${h}><p${F('presentazione')}>${r(p.presentazione)}</p></div>\n`;
    if (sfoglia) o += '  ' + giostra(L) + '\n';
    else o += `  <figure class="prima-foto"${B(L[0])}>` + foto(L[0], { su: SU }).replace(' loading="lazy"', '') + (L[0].didascalia ? `<figcaption${F('didascalia')}>${t(L[0].didascalia)}</figcaption>` : '') + '</figure>\n';
    if (p.intro_titolo || p.intro_testo) o += `  <div class="duo"${B(p)}><${k}${F('intro_titolo')}>${r(p.intro_titolo)}</${k}><div${F('intro_testo')}>${par(p.intro_testo)}</div></div>\n`;
    for (const x of p.capitoli || []) {
      const dati = (x.dati || []).map(y => `<div${B(y)}><dt${F('voce')}>${t(y.voce)}</dt><dd${F('valore')}>${t(y.valore)}</dd></div>`).join('');
      const fig = x.foto ? `<figure${B(x)}>${foto(x, { su: SU })}<figcaption${F('didascalia')}>${t(x.didascalia)}</figcaption></figure>` : '';
      c += `<article${B(x)}>${fig}<${k}${F('titolo')}>${r(x.titolo)}</${k}>${par(x.testo)}${dati ? `<dl>${dati}</dl>` : ''}</article>`;
    }
    o += `  <div class="racconto" id="racconto"${c ? '' : ' hidden'}><div class="colonna">${c}</div>` + (sfoglia ? '<div class="cornice" id="cornice" aria-hidden="true"></div>' : '') + '</div>\n';
    if (!sfoglia && L.length > 1) o += '  <div class="altre-foto">' + L.slice(1).map(f => `<figure${B(f)}>${foto(f, { su: SU })}<figcaption${F('didascalia')}>${t(f.didascalia)}</figcaption></figure>`).join('') + '</div>\n';
    return o;
  };
  const luogo = p => [p.luogo, p.anno].filter(Boolean).map(t).join(', ');
  const altri = P => P.length ? '  <div class="altri"><h3>Altri progetti</h3><ul>' + P.map(p => `<li${B(p)}><a href="${SU}progetti/${p._slug}.html">${foto({ ...(p.foto?.[0] || {}), descrizione: '' }, { su: SU, sizes: '(max-width:760px) 100vw, 50vw' })}<strong>${t(p.titolo)}</strong><span>${luogo(p)}</span></a></li>`).join('') + '</ul></div>\n' : '';

  const P = (D.progetti || []).filter(p => p.visibile).sort((x, y) => (x.posizione || 99) - (y.posizione || 99) || (x._file < y._file ? -1 : 1)); P.forEach(p => { p._slug = slug(p._file) || 'progetto'; });
  const tel = '+39' + String(A.telefono || '').replace(/\D/g, ''), indir = `${A.via}, ${A.cap} ${A.comune} ${A.provincia}`, cita = s => encodeURIComponent(s).replace(/[!'()*]/g, c => '%' + c.charCodeAt(0).toString(16).toUpperCase());
  const orari = A.mattina + (A.pomeriggio ? ` e ${A.pomeriggio}` : ''), ora = x => { const [h, m] = x.split(':'); return h.padStart(2, '0') + ':' + m; };
  const dati = { '@context': 'https://schema.org', '@type': 'RoofingContractor', name: A.nome, url: base, image: base + 'img/anteprima.jpg', telephone: '+39 ' + A.telefono, email: A.email, foundingDate: String(A.anno), vatID: 'IT' + A.partita_iva, address: { '@type': 'PostalAddress', streetAddress: A.via, postalCode: A.cap, addressLocality: A.comune, addressRegion: A.provincia, addressCountry: 'IT' }, ...(online.sede.via === indir ? { geo: { '@type': 'GeoCoordinates', latitude: online.sede.lat, longitude: online.sede.lon } } : {}), areaServed: ['Mantova', 'Brescia', 'Verona'], openingHoursSpecification: [A.mattina, A.pomeriggio].filter(x => /-/.test(x || '')).map(x => ({ '@type': 'OpeningHoursSpecification', dayOfWeek: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'].slice(0, GIORNI[A.giorni]), opens: ora(x.split('-')[0]), closes: ora(x.split('-')[1]) })) };
  const S = D.sistemi, M = D.metodo, T = D.storia, K = D.contatti, segni = {}; /* {{b_…}} e {{f_…}} */
  for (const [n, o] of Object.entries({ contatti_pagina: K.pagina, contatti_invito: K.invito, contatti_sede: K.sede, azienda: A, sistemi: S, sistemi_apertura: S.apertura, metodo: M, storia: T, storia_ieri: T.ieri, storia_oggi: T.oggi, clienti: D.clienti, partner: D.partner, cantiere: D.cantiere, domande: D.domande })) segni['b_' + n] = B(o);
  for (const n of ['titolo', 'testo', 'zone', 'frase_finale']) segni['f_' + n] = F(n);
  const comuni = { ...segni, nome: t(A.nome), nome_a: a(A.nome), breve: t(A.nome_breve), breve_a: a(A.nome_breve), tel, telefono: t(A.telefono), email: a(A.email), via: t(A.via), cap: t(A.cap), comune: t(A.comune), provincia: t(A.provincia), giorni: t(A.giorni), orari: t(orari), piva: t(A.partita_iva), anno: t(A.anno), mappa: cita(indir), frase_finale: t(A.frase_finale), robots: nascosto ? '<meta name="robots" content="noindex">\n' : '', v_stile: impronte['stile.css'], v_sito: impronte['sito.js'], freccia: FRECCIA, indirizzo: base };
  const riempi = (m, su, v) => { v = { ...comuni, su, logo: via(A.logo, su), menu_sistemi: SISTEMI.map(g => `<a href="${su && su + 'index.html'}#${g}" data-vai="${g}">${t(C[g].titolo)}</a>`).join(''), ...v }; return modelli[m].replace(/\{\{(\w+)\}\}/g, (q, n) => { if (!(n in v)) throw Error(`nel modello c’è ${q} ma nessuno lo riempie`); return String(v[n]); }); };
  const X = {}, crediti = p => p.crediti ? `  <p class="crediti"${B(p)}${F('crediti')}>${collega(p.crediti)}</p>\n` : '', nome = p => [p.titolo, p.luogo].filter(Boolean).join(', '), P0 = P[0] || { foto: [] };
  X['index.html'] = riempi('modello.html', '', { titolo: t(G.titolo), descrizione: a(G.descrizione), social: a(G.descrizione_social), dati: JSON.stringify(dati).replace(/</g, '\\u003c'), canonico: nascosto ? '' : `<link rel="canonical" href="${base}">\n`,
    contatti_titolo: r(K.pagina.titolo), contatti_testo: r(K.pagina.testo), invito_titolo: r(K.invito.titolo), invito_testo: r(K.invito.testo), sede_titolo: t(K.sede.titolo),
    progetto_titolo: a(nome(P0)), progetto: progetto(P0), altri: altri(P.slice(1)), crediti: crediti(P0),
    casa: casa(), punti: punti(), apertura: foto(S.apertura), apertura_titolo: r(S.apertura.titolo).replace(/<br>/g, ' <br>'), apertura_testo: r(S.apertura.testo), sistemi_titolo: r(S.titolo), sistemi: sistemi(S),
    metodo_titolo: r(M.titolo), quadri: M.passi.map(x => `<figure${B(x)}>${foto(x, { alt: '' })}</figure>`).join(''), passi: M.passi.map((x, i) => `<li${B(x)}><b>${i + 1}</b><h3${F('nome')}>${t(x.nome)}</h3><p${F('testo')}>${r(x.testo)}</p>${foto(x, { alt: '' })}</li>`).join(''),
    storia_foto: foto(T.ieri, { classe: B(T.ieri) }) + foto(T.oggi, { classe: ' class="dopo"' + B(T.oggi) }), storia_titolo: r(T.titolo), ieri: r(T.ieri.testo), oggi: r(T.oggi.testo),
    clienti_titolo: r(D.clienti.titolo), clienti: D.clienti.gruppi.map(x => `<li${B(x)}>${foto(x)}<div><strong${F('nome')}>${t(x.nome)}</strong><p${F('testo')}>${r(x.testo)}</p></div></li>`).join(''), zone: t(D.clienti.zone),
    partner_titolo: r(D.partner.titolo), partner: D.partner.loghi.map(x => `<li${B(x)}>${logo(x.logo, x.nome)}</li>`).join(''),
    cantiere_titolo: r(D.cantiere.titolo), cantiere: D.cantiere.foto.map(x => `<figure${B(x)}>` + foto(x, { alt: '', sizes: '(max-width:760px) 90vw, 70vw' }) + `<figcaption><b${F('titolo')}>${t(x.titolo)}</b> ${segna ? `<span${F('testo')}>${t(x.testo)}</span>` : t(x.testo)}</figcaption></figure>`).join(''),
    domande_titolo: r(D.domande.titolo), domande: D.domande.domande.map((x, i) => `<details name="d"${i ? '' : ' open'}${B(x)}><summary${F('domanda')}>${t(x.domanda)}</summary>${segna ? par(x.risposta).replace('<p>', `<p${/\n\s*\n/.test(pulito(x.risposta)) ? '' : F('risposta')}>`) : par(x.risposta)}</details>`).join('') });
  if (!solo) X['privacy.html'] = riempi('modello-privacy.html', '', {});
  for (const p of P.slice(1)) { if (solo && solo !== p._storia) continue; SU = '../';
    X[`progetti/${p._slug}.html`] = riempi('modello-progetto.html', SU, { titolo: t(nome(p)), descrizione: a(p.presentazione).slice(0, 300), canonico: nascosto ? '' : `<link rel="canonical" href="${base}progetti/${p._slug}.html">\n`, immagine: p.foto?.[0]?.foto ? (/^https?:/.test(prepara(p.foto[0].foto).g) ? '' : base) + prepara(p.foto[0].foto).g : '', pagina: `progetti/${p._slug}.html`, luogo: luogo(p), progetto: progetto(p, false, 'h1'), crediti: crediti(p), contatti_titolo: r(K.pagina.titolo) }); }
  if (!nascosto && !solo) { X['robots.txt'] = `User-agent: *\nAllow: /\nSitemap: ${base}sitemap.xml\n`;
    X['sitemap.xml'] = '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' + Object.keys(X).filter(x => x.endsWith('.html') && x !== 'privacy.html').map(x => `  <url><loc>${base}${x === 'index.html' ? '' : x}</loc></url>\n`).join('') + '</urlset>\n'; }
  return X;
}
