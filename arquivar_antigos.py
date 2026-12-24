"""
Esconde da loja os produtos ANTIGOS (os 948 de jul/ago, que não têm o campo 'estado').

Não apaga nada: só grava estado = 'arquivado'. O atualizar_catalogo.py não exporta produtos arquivados.
Para desfazer: troque estado de volta (ou me peça um script de reversão) — os dados continuam no Firebase.

Por padrão é SIMULAÇÃO (só conta). Para gravar:   python arquivar_antigos.py --aplicar
"""
import os, sys
import firebase_admin
from firebase_admin import credentials, firestore

AQUI = os.path.dirname(os.path.abspath(__file__))
APLICAR = '--aplicar' in sys.argv
firebase_admin.initialize_app(credentials.Certificate(
    os.path.join(AQUI, 'scraper', 'firebase-service-account.json')))
db = firestore.client()

antigos = [d for d in db.collection('produtos').stream() if 'estado' not in d.to_dict()]
print(f"{len(antigos)} produtos antigos (sem campo estado).")
if APLICAR:
    lote = db.batch(); n = 0
    for d in antigos:
        lote.update(d.reference, {'estado': 'arquivado'}); n += 1
        if n % 400 == 0:
            lote.commit(); lote = db.batch()
    lote.commit()
    print(f"{n} produtos marcados como 'arquivado'. Agora rode atualizar_catalogo.py")
else:
    print("SIMULAÇÃO - nada foi gravado. Use --aplicar.")
