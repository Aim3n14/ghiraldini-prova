"""Una volta sola: dalle regole di .pages.yml e dai contenuti attuali ricava regole.json, misure.json e ciò che serve a Storyblok."""
import json, uuid, yaml
from pathlib import Path
from PIL import Image
R = Path(__file__).resolve().parent.parent; C = R / 'costruttore'
conf = yaml.safe_load((R / '.pages.yml').read_text())
FUOCO = ('orizzontale', 'verticale'); ORDINE = ['casa', 'sistemi', 'metodo', 'storia', 'clienti', 'partner', 'cantiere', 'domande', 'contatti', 'azienda', 'google', 'progetti']
def pulisci(f):
    o = {'n': f['name'], 'e': f.get('label') or f['name'], 't': f['type']}
    if f.get('required'): o['obbligo'] = True
    if f.get('description'): o['aiuto'] = f['description']
    if f.get('list'): o['lista'] = {k: f['list'][k] for k in ('min', 'max') if k in f['list']}
    q = f.get('options') or {}
    if 'maxlength' in q: o['max'] = q['maxlength']
    if f['type'] == 'number': o['tra'] = [q.get('min'), q.get('max')]
    if f['type'] == 'select': o['scelte'] = [x if isinstance(x, dict) else {'value': x, 'label': x} for x in q['values']]
    if f['type'] == 'image': o['cartella'] = q['media']
    if 'fields' in f: o['campi'] = [pulisci(x) for x in f['fields']]
    return o
def voci(l):
    for e in l: yield from voci(e['items']) if e.get('type') == 'group' else [e]
REG = sorted(({'n': e['name'], 'e': e['label'], 'campi': [pulisci(f) for f in e['fields']], **({'raccolta': True} if e['type'] == 'collection' else {})} for e in voci(conf['content'])), key=lambda e: ORDINE.index(e['n']))
(C / 'regole.json').write_text(json.dumps(REG, ensure_ascii=False, indent=1))
MIS = {str(p.relative_to(R)): list(Image.open(p).size) for d in ('foto', 'partner') for p in sorted((R / d).iterdir()) if p.suffix in ('.webp', '.png', '.jpg')}
(C / 'misure.json').write_text(json.dumps(MIS, indent=0))
# ---- componenti di Storyblok
COMP = []; ICONA = dict(casa='block-building', azienda='block-shape')
ANTE = ('didascalia', 'titolo', 'nome', 'domanda', 'voce')
def campo(f, base, i):
    s = {'type': {'string': 'text', 'text': 'textarea', 'image': 'asset', 'number': 'number', 'select': 'option', 'boolean': 'boolean', 'object': 'bloks'}[f['t']], 'pos': i, 'display_name': f['e']}
    if f.get('obbligo') or (f['t'] == 'object' and not f.get('lista')): s['required'] = True
    if f.get('aiuto'): s['description'] = f['aiuto']
    if f.get('max'): s['max_length'] = f['max']
    if f['t'] == 'image': s['filetypes'] = ['images']; s['allow_external_url'] = False; s['description'] = (s.get('description', '') + (' Con lo strumento «Focus» scegliete il punto da tenere sempre in vista.' if f['cartella'] == 'foto' else '')).strip()
    if f['t'] == 'number' and f['tra'][0] is not None: s['min_value'], s['max_value'], s['decimals'] = *f['tra'], 0
    if f['t'] == 'select': s['options'] = [{'name': x['label'], 'value': x['value'], '_uid': str(uuid.uuid5(uuid.NAMESPACE_URL, base + x['value']))} for x in f['scelte']]
    if f['t'] == 'object':
        n = f'{base}_{f["n"]}'; comp(n, f['e'] if not f.get('lista') else {'Foto': 'Foto', 'Fasi': 'Fase', 'Sistemi': 'Sistema', 'Passi': 'Passo', 'Gruppi': 'Gruppo', 'Loghi': 'Logo', 'Domande': 'Domanda', 'Capitoli': 'Capitolo', 'Dati': 'Dato'}[f['e']], f['campi'])
        s.update(restrict_type='', restrict_components=True, component_whitelist=[n])
        l = f.get('lista'); s['minimum'], s['maximum'] = (l.get('min', 0), l.get('max', 99)) if l else (1, 1)
    return s
def comp(n, nome, campi, radice=False):
    v = [f for f in campi if f['n'] not in FUOCO and f['n'] != 'visibile']
    sch = {f['n']: campo(f, n, i) for i, f in enumerate(v)}
    p = next((a for a in ANTE if a in sch), None)
    COMP.append({'name': n, 'display_name': nome, 'schema': sch, 'is_root': radice, 'is_nestable': not radice, **({'preview_field': p} if p else {})})
SEZ = [e for e in REG if not e.get('raccolta')]
for e in REG: comp(e['n'] if not e.get('raccolta') else 'progetto', e['e'] if not e.get('raccolta') else 'Progetto', e['campi'], bool(e.get('raccolta')))
nomi = [e['n'] for e in SEZ]
sch = {e['n']: {'type': 'bloks', 'pos': i + 1, 'display_name': e['e'], 'required': True, 'restrict_type': '', 'restrict_components': True, 'component_whitelist': [e['n']], 'minimum': 1, 'maximum': 1} for i, e in enumerate(SEZ)}
sch['tab-dati'] = {'type': 'tab', 'display_name': 'Recapiti e Google', 'pos': 50, 'keys': ['azienda', 'google']}
COMP.append({'name': 'sito', 'display_name': 'Pagina principale', 'schema': sch, 'is_root': True, 'is_nestable': False})
# ---- contenuti di partenza; «@file» diventa la foto caricata
def seme(v, f, base, dove, fratelli):
    if v is None or v == '': return None
    if f['t'] == 'object':
        k = f'{base}_{f["n"]}'; L = v if f.get('lista') else [v]
        return [blocco(x, f['campi'], k, f'{dove}/{f["n"]}/{i}') for i, x in enumerate(L)]
    if f['t'] == 'image':
        w, h = MIS.get(v, (0, 0)); x, y = (fratelli.get(a) for a in FUOCO); o = {'@file': v}
        if x is not None or y is not None: a, b = round(w * (50 if x is None else x) / 100), round(h * (50 if y is None else y) / 100); o['focus'] = f'{a}x{b}:{a + 1}x{b + 1}'
        return o
    return str(v) if f['t'] == 'number' else v
def blocco(d, campi, comp, dove):
    o = {'_uid': str(uuid.uuid5(uuid.NAMESPACE_URL, 'ghiraldini/' + dove)), 'component': comp}
    for f in campi:
        if f['n'] in FUOCO or f['n'] == 'visibile': continue
        x = seme(d.get(f['n']), f, comp, dove, d)
        if x is not None: o[f['n']] = x
    return o
leggi = lambda p: json.loads((R / 'contenuti' / p).read_text())
casa = {'_uid': str(uuid.uuid5(uuid.NAMESPACE_URL, 'ghiraldini/sito')), 'component': 'sito', **{e['n']: [blocco(leggi(e['n'] + '.json'), e['campi'], e['n'], e['n'])] for e in SEZ}}
PR = next(e for e in REG if e.get('raccolta'))
ST = [{'name': 'Pagina principale', 'slug': 'sito', 'content': casa}] + [{'name': leggi(f'progetti/{p.name}')['titolo'], 'slug': p.stem, 'cartella': 'progetti', 'content': blocco(leggi(f'progetti/{p.name}'), PR['campi'], 'progetto', 'progetti/' + p.stem)} for p in sorted((R / 'contenuti/progetti').glob('*.json'))]
(C / 'storyblok').mkdir(exist_ok=True); (C / 'storyblok/componenti.json').write_text(json.dumps(COMP, ensure_ascii=False, indent=1)); (C / 'storyblok/storie.json').write_text(json.dumps(ST, ensure_ascii=False, indent=1))
print(len(COMP), 'componenti,', len(ST), 'storie,', len(MIS), 'immagini'); print(' '.join(c['name'] for c in COMP))
