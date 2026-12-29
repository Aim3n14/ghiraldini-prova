/* Scrivere direttamente sul sito, dentro l'editor: un clic sulla frase e si scrive lì; un clic sulla foto e compare «Cambia foto».
   La modifica passa a Storyblok, che la mette nel campo giusto: si salva e si pubblica come sempre. */
const TESTI = ['text', 'textarea'];
export function leggi(n) { const g = n => [...n.childNodes].map(k => k.nodeType === 3 ? k.data : k.nodeType !== 1 ? '' : k.tagName === 'BR' ? '\n' : k.tagName === 'P' ? g(k) + '\n\n' : g(k)).join(''); return g(n).replace(/[ \t]*\n[ \t]*/g, '\n').replace(/\n{3,}/g, '\n\n').trim(); }
export function scrittura({ ponte, campi, rimetti, chiuso }) {
  let ora = null, timer = 0, spia = 0, accettata = false, rifiutata = false;
  const s = document.createElement('style');
  s.textContent = `[data-blok-f]{cursor:text}img[data-blok-f]{cursor:pointer}[data-blok-f]:not(img):hover{outline:1.5px dashed #5b8cff;outline-offset:5px;border-radius:3px}
    [data-scrivo]{outline:2px solid #2f6bff!important;outline-offset:5px;border-radius:3px;white-space:pre-wrap;user-select:text;-webkit-user-select:text;caret-color:#5b8cff;min-width:1ch;min-height:1em}
    .elenco button{pointer-events:auto!important}
    #ed-nota,#ed-foto{position:fixed;z-index:2147483000;font:600 13px/1.2 system-ui;border-radius:99px;padding:8px 13px;box-shadow:0 6px 22px #0005;letter-spacing:0}
    #ed-nota{background:#101623;color:#fff;pointer-events:none;left:50%;bottom:20px;transform:translateX(-50%);white-space:nowrap}#ed-nota.no{background:#b3261e}#ed-foto{background:#2f6bff;color:#fff;border:0;cursor:pointer}#ed-foto:hover{background:#1f57e0}`; document.head.append(s);
  const nota = Object.assign(document.createElement('div'), { id: 'ed-nota', hidden: true }), fb = Object.assign(document.createElement('button'), { id: 'ed-foto', type: 'button', hidden: true, textContent: 'Cambia foto' }); document.body.append(nota, fb);
  const chi = e => { const f = e.closest?.('[data-blok-f]'), c = f?.closest('[data-blok-c]'); if (!c) return null; const b = JSON.parse(c.dataset.blokC), k = campi[b.name]?.[f.dataset.blokF]; return k ? { e: f, b, f: f.dataset.blokF, k } : null; };
  /* le foto hanno spesso una sfumatura sopra: si cerca la prima visibile sotto il puntatore */
  const vista = e => { for (let k = e; k; k = k.parentElement) if (+getComputedStyle(k).opacity < .5) return false; return true; };
  const sotto = ev => { const x = chi(ev.target); if (x || ev.target.closest('a,button,summary,input,label,textarea')) return x; const i = document.elementsFromPoint(ev.clientX, ev.clientY).find(q => q.matches('img[data-blok-f]') && vista(q)); return i ? chi(i) : null; };
  const vicino = (el, r, su = true) => { el.hidden = false; const h = el.offsetHeight, w = el.offsetWidth; el.style.left = Math.max(8, Math.min(innerWidth - w - 8, r.left)) + 'px'; el.style.top = Math.max(8, Math.min(innerHeight - h - 8, su && r.top - h - 12 > 8 ? r.top - h - 12 : su ? r.bottom + 12 : r.top)) + 'px'; };
  function conta() { const n = [...leggi(ora.e)].length, m = ora.k.max; nota.className = m && n > m ? 'no' : ''; nota.textContent = m && n > m ? `${n - m} caratteri di troppo` : ora.k.obbligo && !n ? 'Non può restare vuoto' : m ? `${ora.k.nome}: ancora ${m - n} caratteri` : ora.k.nome; nota.hidden = false; }
  function invia() { clearTimeout(timer); timer = 0; if (!ora || rifiutata) return; let v = leggi(ora.e); if (ora.k.t === 'text') v = v.replace(/\n+/g, ' '); if (v === ora.mandato) return; ora.mandato = v;
    ponte.sendDataToEditor({ action: 'fieldChange', fieldData: { blok: ora.b, fieldName: ora.f, updatedText: v } });
    if (!accettata && !spia) spia = setTimeout(() => { if (accettata) return; rifiutata = true; nota.className = 'no'; nota.textContent = 'Qui non si può ancora scrivere: usa la colonna a destra'; nota.hidden = false; fine(true); nota.hidden = false; setTimeout(() => { nota.hidden = true; }, 5000); }, 2500); }
  function inizia(x) { if (ora?.e === x.e) return; fine(); if (rifiutata) return; ora = { ...x, mandato: leggi(x.e), prima: leggi(x.e) }; x.e.setAttribute('contenteditable', 'plaintext-only'); x.e.setAttribute('data-scrivo', ''); conta(); }
  function fine(senza) { if (!ora) return; const o = ora; if (!senza) invia(); ora = null; o.e.removeAttribute('contenteditable'); o.e.removeAttribute('data-scrivo'); nota.hidden = true; if (o.e.contains(document.activeElement)) document.activeElement.blur(); rimetti(o.e); chiuso(); }
  const fuori = e => !ora || !ora.e.contains(e.target);
  document.addEventListener('mousedown', e => { if (e.button || fb.contains(e.target)) return; fb.hidden = true; const x = chi(e.target); if (!x || !TESTI.includes(x.k.t)) return fine(); inizia(x); }, true);
  document.addEventListener('click', e => { if (fb.contains(e.target)) return; const x = sotto(e); if (ora && !fuori(e)) { if (document.activeElement !== ora.e) ora.e.focus({ preventScroll: true }); if (e.target.closest('summary,a,button,label')) e.preventDefault(); return; }
    if (x?.k.t === 'asset') { const r = x.e.getBoundingClientRect(); fb.textContent = /logo/.test(x.f) ? 'Cambia logo' : 'Cambia foto'; fb.onclick = ev => { ev.stopPropagation(); fb.hidden = true; ponte.sendDataToEditor({ action: 'fieldAction', fieldData: { blok: x.b, fieldName: x.f, fieldType: 'asset', command: 'replace' } }); }; vicino(fb, { left: e.clientX + 14, top: e.clientY - 16, bottom: e.clientY }, false); } });
  document.addEventListener('input', e => { if (fuori(e)) return; e.stopPropagation(); conta(); clearTimeout(timer); timer = setTimeout(invia, 250); }, true);
  /* i tasti restano nel testo: niente scorciatoie del sito, spazio compreso */
  for (const t of ['keydown', 'keyup', 'keypress']) window.addEventListener(t, e => { if (fuori(e)) return; e.stopImmediatePropagation(); if (t === 'keyup' && e.key === ' ') e.preventDefault(); if (t !== 'keydown') return;
    if (e.key === ' ' && ora.e.closest('button,summary')) { e.preventDefault(); document.execCommand('insertText', false, ' '); }
    if (e.key === 'Escape') { const v = ora.prima; if (leggi(ora.e) !== v) { ora.e.textContent = v; invia(); } fine(); } else if (e.key === 'Tab' || (e.key === 'Enter' && !e.isComposing && ora.k.t === 'text')) { e.preventDefault(); fine(); } }, true);
  document.addEventListener('dblclick', e => { if (ora && !fuori(e)) e.stopPropagation(); }, true); /* niente secondo riquadro sopra il nostro */
  document.addEventListener('focusout', e => { if (!fuori(e) && !ora.e.contains(e.relatedTarget)) setTimeout(() => { if (ora && document.activeElement !== ora.e && document.hasFocus()) fine(); }, 0); });
  addEventListener('scroll', () => { fb.hidden = true; }, { passive: true, capture: true }); addEventListener('blur', () => { if (timer) invia(); });
  return { attivo: () => ora?.e || null, arrivata(storia) { if (accettata || !ora && !spia) return; clearTimeout(spia); spia = 0; accettata = true; } };
}
