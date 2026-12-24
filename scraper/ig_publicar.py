"""
Publica um post (foto única ou carrossel) no Instagram da Lx Shop.

  python ig_publicar.py --lista            mostra os posts disponíveis
  python ig_publicar.py post2              SIMULAÇÃO: mostra o que seria publicado (não publica)
  python ig_publicar.py post2 --publicar   publica de verdade (pede confirmação)

Os posts (legenda + links das fotos) estão em ig_posts.json, na mesma pasta
(fica fora do Git; o formato está em ig_posts.example.json).
Lê IG_USER_ID e IG_TOKEN do .env (nunca imprime o token).
"""
import json
import os
import sys
import time
from pathlib import Path

import requests
from dotenv import find_dotenv, load_dotenv

load_dotenv(find_dotenv(usecwd=True))
IG_USER_ID = os.getenv("IG_USER_ID", "").strip()
IG_TOKEN = os.getenv("IG_TOKEN", "").strip()
GRAPH = "https://graph.facebook.com/v23.0"

AQUI = Path(__file__).resolve().parent
FICHEIRO_POSTS = AQUI / "ig_posts.json"
FICHEIRO_FEITOS = AQUI / "ig_publicados.json"   # registo, para não publicar duas vezes


def erro(msg):
    sys.exit("ERRO: " + msg)


def chamar(metodo, caminho, **params):
    params["access_token"] = IG_TOKEN
    try:
        r = requests.request(metodo, f"{GRAPH}/{caminho}",
                             params=params if metodo == "GET" else None,
                             data=params if metodo == "POST" else None, timeout=60)
    except requests.RequestException as e:
        # A mensagem original do requests inclui o endereço pedido, com o token: não a mostramos.
        erro(f"sem ligação à Meta ({type(e).__name__}). Confirma a internet e tenta de novo.")
    try:
        dados = r.json()
    except ValueError:
        erro(f"a Meta respondeu algo inesperado (HTTP {r.status_code}).")
    if r.status_code != 200:
        e = dados.get("error", {})
        erro(f"a Meta recusou ({e.get('code')}): {e.get('message', dados)}")
    return dados


def esperar_pronto(container_id):
    for _ in range(30):
        try:
            estado = chamar("GET", container_id, fields="status_code").get("status_code")
        except SystemExit:
            # Limite de pedidos na consulta de estado: espera e volta a tentar.
            time.sleep(10)
            continue
        if estado == "FINISHED":
            return
        if estado in ("ERROR", "EXPIRED"):
            erro(f"o Instagram não conseguiu processar uma imagem (estado {estado}).")
        time.sleep(3)
    erro("demorou demasiado a processar as imagens. Tenta de novo daqui a pouco.")


def ler_json(caminho, padrao):
    if caminho.exists():
        return json.loads(caminho.read_text(encoding="utf-8"))
    return padrao


def main():
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    publicar = "--publicar" in sys.argv
    posts = ler_json(FICHEIRO_POSTS, {})

    if "--lista" in sys.argv or not args:
        feitos = ler_json(FICHEIRO_FEITOS, {})
        print("Posts disponíveis:")
        for nome, p in posts.items():
            marca = "  (já publicado)" if nome in feitos else ""
            print(f"  {nome}: {p['descricao']} · {len(p['imagens'])} foto(s){marca}")
        return

    nome = args[0]
    if nome not in posts:
        erro(f"não existe '{nome}' em ig_posts.json. Usa --lista para ver os nomes.")
    post = posts[nome]
    imagens, legenda = post["imagens"], post["legenda"]
    if not (1 <= len(imagens) <= 10):
        erro("um post tem de ter entre 1 e 10 fotos.")

    print(f"=== {nome}: {post['descricao']} ===")
    print(f"Fotos ({len(imagens)}):")
    for u in imagens:
        print("  " + u)
    print("\nLegenda:\n" + legenda + "\n")

    if not publicar:
        print("SIMULAÇÃO: nada foi publicado. Para publicar: python ig_publicar.py "
              f"{nome} --publicar")
        return

    if not IG_USER_ID or not IG_TOKEN:
        erro("faltam IG_USER_ID ou IG_TOKEN no .env.")
    feitos = ler_json(FICHEIRO_FEITOS, {})
    if nome in feitos:
        print(f"AVISO: '{nome}' já foi publicado antes ({feitos[nome].get('link')}).")
    if input("Publicar agora no Instagram da Lx Shop? (escreve s para confirmar): ").strip().lower() != "s":
        print("Cancelado. Nada foi publicado.")
        return

    passo = "início"
    try:
        if len(imagens) == 1:
            passo = "criar contentor"
            c = chamar("POST", f"{IG_USER_ID}/media", image_url=imagens[0], caption=legenda)["id"]
            esperar_pronto(c)
        else:
            filhos = []
            for i, url in enumerate(imagens, 1):
                passo = f"enviar foto {i}"
                print(f"A enviar foto {i}/{len(imagens)}...")
                fid = chamar("POST", f"{IG_USER_ID}/media", image_url=url, is_carousel_item="true")["id"]
                filhos.append(fid)
            passo = "processar fotos"
            for fid in filhos:
                esperar_pronto(fid)
            passo = "criar carrossel"
            c = chamar("POST", f"{IG_USER_ID}/media", media_type="CAROUSEL",
                       children=",".join(filhos), caption=legenda)["id"]
            esperar_pronto(c)
        passo = "publicar"
        media_id = chamar("POST", f"{IG_USER_ID}/media_publish", creation_id=c)["id"]
        link = None
    except SystemExit as e:
        # A Meta às vezes publica e mesmo assim devolve erro: confirma no perfil.
        print(f"\nA Meta devolveu erro no passo '{passo}': {e}")
        print("A verificar no perfil se o post foi publicado na mesma...")
        media_id = link = None
        for _ in range(4):
            time.sleep(20)
            try:
                recentes = chamar("GET", f"{IG_USER_ID}/media", fields="id,caption,permalink", limit=5)
            except SystemExit:
                continue
            for m in recentes.get("data", []):
                if (m.get("caption") or "").strip() == legenda.strip():
                    media_id, link = m["id"], m.get("permalink")
            break
        if not media_id:
            erro("não consegui confirmar a publicação. Confirma no Instagram antes de repetir.")
        if media_id in {v.get("id") for v in feitos.values()}:
            erro("o post mais recente com esta legenda já estava registado. Nada novo foi publicado.")
        print("Confirmado: o post está publicado.")

    # Regista logo: o post já está no ar, mesmo que a consulta do link falhe.
    feitos[nome] = {"id": media_id, "link": link}
    FICHEIRO_FEITOS.write_text(json.dumps(feitos, ensure_ascii=False, indent=2), encoding="utf-8")
    print("\nPUBLICADO! (id " + str(media_id) + ")")
    try:
        link = link or chamar("GET", media_id, fields="permalink").get("permalink")
        feitos[nome]["link"] = link
        FICHEIRO_FEITOS.write_text(json.dumps(feitos, ensure_ascii=False, indent=2), encoding="utf-8")
        print(link)
    except SystemExit as e:
        print(f"(Não foi possível obter o link agora: {e}. O post está publicado.)")


if __name__ == "__main__":
    main()
