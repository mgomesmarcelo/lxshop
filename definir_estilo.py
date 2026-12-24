"""
Define o campo 'estilo' (casual / desportivo) nos produtos PUBLICADOS que ainda não têm estilo.
O site usa esse campo para preencher as secções "Desportivo" e "Casual" dos calçados na home.

Por padrão é SIMULAÇÃO (mostra cada produto e o estilo escolhido). Para gravar:
    python definir_estilo.py --aplicar
Regra: calçados com nome de modelo de corrida/performance = desportivo; os restantes calçados
e todas as roupas/acessórios = casual. Depois rode: python atualizar_catalogo.py
"""
import os, sys
import firebase_admin
from firebase_admin import credentials, firestore

AQUI = os.path.dirname(os.path.abspath(__file__))
APLICAR = '--aplicar' in sys.argv

DESPORTIVO = ['air max', 'pegasus', 'vomero', 'shox', 'tn ', 'vapormax', 'runner', 'running',
              'zoom', 'react', 'ultraboost', 'boost', 'asics', 'gel-', 'gel ', 'kayano',
              'new balance 9', 'nb 9', 'trail', 'hoka', 'on cloud', 'basket', 'jordan 4',
              'jordan 1', 'jordan 3', 'jordan 5', 'jordan 6', 'jordan 11', 'kobe', 'lebron',
              'dunk low sp', 'rnr', 'omni', '1906', 'abzorb', 'p6000', 'future', 'sport', 'training']

firebase_admin.initialize_app(credentials.Certificate(
    os.path.join(AQUI, 'scraper', 'firebase-service-account.json')))
db = firestore.client()

n = 0
for d in db.collection('produtos').where('estado', '==', 'publicado').stream():
    p = d.to_dict()
    if p.get('estilo'):
        continue
    nome = (p.get('nome') or '').lower()
    cat = (p.get('categoria') or '').lower()
    estilo = 'casual'
    if cat in ('calçados', 'calcados') and any(k in nome for k in DESPORTIVO):
        estilo = 'desportivo'
    print(f"{estilo:10} | {cat:10} | {p.get('nome')}")
    if APLICAR:
        d.reference.update({'estilo': estilo})
    n += 1
print(f"\n{n} produtos {'atualizados' if APLICAR else '(simulação, nada gravado)'}.")
