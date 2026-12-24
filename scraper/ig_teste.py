"""
Teste SÓ DE LEITURA da ligação ao Instagram (não publica nada, não altera nada).
Lê IG_USER_ID e IG_TOKEN do ficheiro .env e pergunta à Meta: "quem és?".
Uso (na pasta do projeto):  python ig_teste.py
"""
import os
import sys

import requests
from dotenv import find_dotenv, load_dotenv

# Procura o .env na pasta onde corres o script (e nas pastas acima).
load_dotenv(find_dotenv(usecwd=True))

IG_USER_ID = os.getenv("IG_USER_ID", "").strip()
IG_TOKEN = os.getenv("IG_TOKEN", "").strip()
GRAPH = "https://graph.facebook.com/v23.0"

if not IG_USER_ID or not IG_TOKEN:
    sys.exit("Faltam IG_USER_ID ou IG_TOKEN no .env. Confirma os nomes e que gravaste o ficheiro.")

# Nunca mostramos o token, só o tamanho, para saberes que foi lido.
print(f"Token lido ({len(IG_TOKEN)} caracteres). A perguntar à Meta...")

try:
    resp = requests.get(
        f"{GRAPH}/{IG_USER_ID}",
        params={"fields": "username,name,followers_count,media_count", "access_token": IG_TOKEN},
        timeout=30,
    )
except requests.RequestException as e:
    # A mensagem original do requests inclui o endereço pedido, com o token: não a mostramos.
    sys.exit(f"Sem ligação à Meta ({type(e).__name__}). Confirma a internet e tenta de novo.")
try:
    dados = resp.json()
except ValueError:
    sys.exit(f"A Meta respondeu algo inesperado (HTTP {resp.status_code}).")

if resp.status_code != 200:
    erro = dados.get("error", {})
    print("ERRO da Meta:", erro.get("message", dados))
    print("Código:", erro.get("code"), "| Tipo:", erro.get("type"))
    sys.exit(1)

print("Ligação OK!")
print("  Conta:      @" + str(dados.get("username")))
print("  Nome:       " + str(dados.get("name")))
print("  Seguidores: " + str(dados.get("followers_count")))
print("  Posts:      " + str(dados.get("media_count")))
