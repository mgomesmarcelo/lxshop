"""
TROCAS: esconde da loja o item ANTIGO que foi substituído por uma postagem nova do mesmo produto.

Arquivo de trocas (triagem/trocas_onda4.txt), uma linha por par:
    NUMERO_NOVO  ID_DO_ITEM_ANTIGO_NA_LOJA
    464  eFc2eoNvYvkKwQjpIc2J
O número novo é convertido em id pelo triagem/mapa.json.

Não apaga nada: só grava estado = 'arquivado' no item ANTIGO (o novo é publicado pelo aprovar_lote.py).
Para desfazer: volte o estado do antigo para 'publicado'.

Por padrão é SIMULAÇÃO (mostra nome/preço do antigo e do novo). Para gravar:
    python arquivar_trocas.py --aplicar
Outro arquivo:  python arquivar_trocas.py trocas_onda5.txt [--aplicar]
NÃO atualiza a loja: depois rode  python atualizar_catalogo.py
"""
import os, sys, json
import firebase_admin
from firebase_admin import credentials, firestore

AQUI = os.path.dirname(os.path.abspath(__file__))
PASTA = os.path.join(AQUI, 'triagem')
APLICAR = '--aplicar' in sys.argv
ARQ = next((a for a in sys.argv[1:] if not a.startswith('--')), 'trocas_onda4.txt')

mapa = json.load(open(os.path.join(PASTA, 'mapa.json'), encoding='utf-8'))
firebase_admin.initialize_app(credentials.Certificate(
    os.path.join(AQUI, 'scraper', 'firebase-service-account.json')))
db = firestore.client()

ok = 0
for num_linha, linha in enumerate(open(os.path.join(PASTA, ARQ), encoding='utf-8'), 1):
    linha = linha.strip()
    if not linha or linha.startswith('#'):
        continue
    partes = linha.split()
    num = partes[0].lstrip('#') if partes else ''
    if len(partes) < 2 or num not in mapa:
        print(f"linha {num_linha} ignorada (não entendi): {linha}")
        continue
    novo_snap = db.collection('produtos').document(mapa[num]).get()
    antigo_ref = db.collection('produtos').document(partes[1])
    antigo_snap = antigo_ref.get()
    if not antigo_snap.exists:
        print(f"linha {num_linha}: item antigo {partes[1]} NÃO existe no Firebase - ignorado")
        continue
    n, a = novo_snap.to_dict() or {}, antigo_snap.to_dict()
    est = a.get('estado') or 'publicado (sem campo)'
    print(f"#{num} NOVO  {n.get('nome')!s:<40} {n.get('preco')} EUR  [{n.get('estado')}]\n"
          f"      ANTIGO {a.get('nome')!s:<40} {a.get('preco')} EUR  [{est}]  id {partes[1]}  -> arquivado")
    if APLICAR:
        antigo_ref.update({'estado': 'arquivado'})
    ok += 1

print(f"\n{ok} itens antigos a arquivar.",
      "GRAVADO no Firebase." if APLICAR else "SIMULAÇÃO - nada foi gravado. Use --aplicar.")
