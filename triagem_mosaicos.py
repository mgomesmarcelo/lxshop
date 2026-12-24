"""
TRIAGEM - passo 1: gera mosaicos numerados dos produtos PENDENTES.

O que faz (só LÊ o Firebase, não altera nada):
  - busca os produtos com estado 'pendente'
  - monta imagens (mosaicos) com 20 produtos cada: número no canto + preço do Telegram embaixo
  - grava em  triagem/mosaico_01.jpg, mosaico_02.jpg ...
  - grava triagem/mapa.json  (número -> id do produto), usado depois pelo aprovar_lote.py

Uso (na raiz do projeto):   python triagem_mosaicos.py
"""
import os, json, requests
from io import BytesIO
import firebase_admin
from firebase_admin import credentials, firestore
from PIL import Image, ImageDraw

AQUI = os.path.dirname(os.path.abspath(__file__))
SAIDA = os.path.join(AQUI, 'triagem')
POR_MOSAICO, COLUNAS, LADO, FAIXA = 20, 5, 300, 34

os.makedirs(SAIDA, exist_ok=True)
firebase_admin.initialize_app(credentials.Certificate(
    os.path.join(AQUI, 'scraper', 'firebase-service-account.json')))
db = firestore.client()

docs = [d for d in db.collection('produtos').stream() if d.to_dict().get('estado') == 'pendente']
docs.sort(key=lambda d: d.to_dict().get('createdAt') or 0)
print(f"{len(docs)} produtos pendentes.")

mapa, n = {}, 0
for ini in range(0, len(docs), POR_MOSAICO):
    lote = docs[ini:ini + POR_MOSAICO]
    linhas = (len(lote) + COLUNAS - 1) // COLUNAS
    tela = Image.new('RGB', (COLUNAS * LADO, linhas * (LADO + FAIXA)), (255, 255, 255))
    for i, d in enumerate(lote):
        n += 1
        p = d.to_dict()
        mapa[str(n)] = d.id
        x, y = (i % COLUNAS) * LADO, (i // COLUNAS) * (LADO + FAIXA)
        try:
            url = (p.get('imagens') or [None])[0]
            img = Image.open(BytesIO(requests.get(url, timeout=15).content)).convert('RGB')
            img.thumbnail((LADO, LADO))
            tela.paste(img, (x + (LADO - img.width) // 2, y + (LADO - img.height) // 2))
        except Exception:
            pass
        dr = ImageDraw.Draw(tela)
        dr.rectangle((x, y, x + 46, y + 26), fill=(0, 0, 0))
        dr.text((x + 8, y + 7), f"#{n}", fill=(255, 255, 255))
        preco = p.get('preco')
        fotos = len(p.get('imagens') or [])
        dr.text((x + 8, y + LADO + 10), f"site {preco} EUR  |  {fotos} foto(s)", fill=(0, 0, 0))
    arq = os.path.join(SAIDA, f"mosaico_{ini // POR_MOSAICO + 1:02d}.jpg")
    tela.save(arq, quality=85)
    print("criado:", arq)

with open(os.path.join(SAIDA, 'mapa.json'), 'w', encoding='utf-8') as f:
    json.dump(mapa, f, ensure_ascii=False, indent=1)
print("Pronto. Me envie as imagens da pasta 'triagem'.")
