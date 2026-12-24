"""
Procura possiveis DUPLICADOS entre os produtos PENDENTES criados hoje e os produtos que estao na loja
(estado 'publicado' ou sem campo estado). SO LE o Firebase, nao grava nada.

Criterios:  nome  -> nome normalizado com difflib ratio >= 0.85
            foto  -> hash medio 8x8 da 1a imagem, distancia de Hamming <= 6
Saida: triagem/duplicados.txt  (uma linha por par; pares com nome+foto primeiro)
Uso (na raiz):  python triagem\\duplicados.py
"""
import os, re, json, unicodedata, difflib, requests
from io import BytesIO
from datetime import datetime, timezone
from concurrent.futures import ThreadPoolExecutor
import firebase_admin
from firebase_admin import credentials, firestore
from PIL import Image

AQUI = os.path.dirname(os.path.abspath(__file__))
RAIZ = os.path.dirname(AQUI)
HOJE = datetime(2026, 11, 15, tzinfo=timezone.utc).date()

firebase_admin.initialize_app(credentials.Certificate(
    os.path.join(RAIZ, 'scraper', 'firebase-service-account.json')))
db = firestore.client()

mapa = json.load(open(os.path.join(AQUI, 'mapa.json'), encoding='utf-8'))
num_por_id = {v: k for k, v in mapa.items()}


def norm(s):
    s = unicodedata.normalize('NFKD', s or '').encode('ascii', 'ignore').decode().lower()
    return re.sub(r'\s+', ' ', re.sub(r'[^a-z0-9 ]', ' ', s)).strip()


def ahash(url):
    try:
        img = Image.open(BytesIO(requests.get(url, timeout=20).content)).convert('L').resize((8, 8))
        px = list(img.getdata())
        media = sum(px) / 64
        return sum(1 << i for i, v in enumerate(px) if v >= media)
    except Exception:
        return None


novos, loja = [], []
for d in db.collection('produtos').stream():
    p = d.to_dict()
    est = p.get('estado')
    if est == 'pendente':
        c = p.get('createdAt')
        if c and c.astimezone(timezone.utc).date() == HOJE:
            novos.append((d.id, p))
    elif est == 'publicado' or est is None:
        loja.append((d.id, p))
print(f"{len(novos)} pendentes criados hoje | {len(loja)} produtos na loja")

todos = novos + loja
with ThreadPoolExecutor(16) as ex:
    hashes = dict(zip([i for i, _ in todos],
                      ex.map(lambda t: ahash((t[1].get('imagens') or [None])[0]), todos)))
print(f"hashes: {sum(1 for h in hashes.values() if h is not None)}/{len(hashes)} ok")

pares = []
for nid, np_ in novos:
    nn = norm(np_.get('nome'))
    for lid, lp in loja:
        motivos = []
        if nn and difflib.SequenceMatcher(None, nn, norm(lp.get('nome'))).ratio() >= 0.85:
            motivos.append('nome')
        h1, h2 = hashes.get(nid), hashes.get(lid)
        if h1 is not None and h2 is not None and bin(h1 ^ h2).count('1') <= 6:
            motivos.append(f"foto(dist {bin(h1 ^ h2).count('1')})")
        if motivos:
            pares.append((len(motivos), num_por_id.get(nid, '?'), nid, lid, np_, lp, '+'.join(motivos)))

pares.sort(key=lambda t: (-t[0], int(t[1]) if str(t[1]).isdigit() else 9999))
with open(os.path.join(AQUI, 'duplicados.txt'), 'w', encoding='utf-8') as f:
    f.write("# num_pendente | id_pendente | id_loja | nome_pendente | nome_loja | preco_pendente | preco_loja | motivo\n")
    for _, num, nid, lid, np_, lp, mot in pares:
        f.write(f"#{num} | {nid} | {lid} | {np_.get('nome')} | {lp.get('nome')} | "
                f"{np_.get('preco')} | {lp.get('preco')} | {mot}\n")
fortes = sum(1 for t in pares if t[0] == 2)
print(f"{len(pares)} pares ({fortes} com nome+foto). Gravado em triagem/duplicados.txt")
