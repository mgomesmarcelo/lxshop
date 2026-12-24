import os
import json
import firebase_admin
from firebase_admin import credentials, firestore
from datetime import datetime
import cloudinary
import cloudinary.uploader
from dotenv import load_dotenv

# Garante que o script rode na raiz do projeto LxShop
script_dir = os.path.dirname(os.path.abspath(__file__))
os.chdir(script_dir)

# Carrega configurações do scraper (.env)
load_dotenv(os.path.join(script_dir, 'scraper', '.env'))

# Configura o Cloudinary
cloudinary_url = os.environ.get('CLOUDINARY_URL')
if cloudinary_url:
    import re
    match = re.search(r'cloudinary://([^:]+):([^@]+)@(.+)', cloudinary_url)
    if match:
        cloudinary.config(
            api_key=match.group(1),
            api_secret=match.group(2),
            cloud_name=match.group(3)
        )
    else:
        print("AVISO: URL do Cloudinary em formato inválido.")
else:
    print("AVISO: CLOUDINARY_URL não encontrada no .env")

def main():
    print("Iniciando sincronização de produtos...")
    
    # Inicializa Firebase
    cred_path = os.path.join(script_dir, 'scraper', 'firebase-service-account.json')
    if not os.path.exists(cred_path):
        print(f"ERRO: Credenciais não encontradas em {cred_path}")
        return

    try:
        cred = credentials.Certificate(cred_path)
        if not firebase_admin._apps:
            firebase_admin.initialize_app(cred)
        db = firestore.client()
    except Exception as e:
        print(f"Erro ao conectar com Firebase: {e}")
        return

    try:
        print("Verificando Lixeira de Imagens...")
        lixeira_docs = db.collection('imagens_lixeira').get()
        if lixeira_docs:
            print(f"{len(lixeira_docs)} itens encontrados na lixeira. Processando...")
            for l_doc in lixeira_docs:
                l_data = l_doc.to_dict()
                imagens = l_data.get('imagens', [])
                for img_url in imagens:
                    # Extrair public_id da URL do Cloudinary
                    try:
                        parts = img_url.split('/upload/')
                        if len(parts) > 1:
                            path = parts[1]
                            if path.startswith('v') and '/' in path:
                                v_part, rest = path.split('/', 1)
                                if v_part[1:].isdigit():
                                    path = rest
                            public_id = path.rsplit('.', 1)[0]
                            print(f"Apagando imagem {public_id} do Cloudinary...")
                            cloudinary.uploader.destroy(public_id)
                    except Exception as img_e:
                        print(f"Aviso: Não foi possível apagar {img_url} - {img_e}")
                
                # Apaga o documento da lixeira após limpar as imagens
                db.collection('imagens_lixeira').document(l_doc.id).delete()
            print("Lixeira esvaziada com sucesso!")
    except Exception as e:
        print(f"Aviso: Erro ao processar lixeira: {e}")

    try:
        # Recupera as classificações atuais do JSON local para não perdê-las
        public_dir = os.path.join(script_dir, 'public')
        os.makedirs(public_dir, exist_ok=True)
        json_path = os.path.join(public_dir, 'produtos.json')
        
        classificacoes_locais = {}
        if os.path.exists(json_path):
            try:
                with open(json_path, 'r', encoding='utf-8') as f:
                    antigos = json.load(f)
                    for p in antigos:
                        if p.get('_classificado_ia'):
                            classificacoes_locais[p['id']] = {
                                'categoria': p.get('categoria'),
                                'estilo': p.get('estilo'),
                                '_classificado_ia': p.get('_classificado_ia')
                            }
            except Exception as e:
                print(f"Aviso: Não foi possível ler as classificações antigas: {e}")

        # Busca produtos (ordenados por createdAt decrescente)
        print("Baixando produtos do Firebase...")
        docs = db.collection('produtos').order_by('createdAt', direction=firestore.Query.DESCENDING).get()
        
        produtos = []
        for doc in docs:
            p = doc.to_dict()
            p['id'] = doc.id

            # Produtos novos (pendentes) ou descartados não vão para o catálogo público.
            # Produtos antigos, sem o campo 'estado', continuam publicados.
            if p.get('estado') in ('pendente', 'descartado', 'arquivado'):
                continue
            
            # Restaura a classificação local apenas se o Firebase não tiver uma classificação (preserva edições manuais)
            if p['id'] in classificacoes_locais:
                local_data = classificacoes_locais[p['id']]
                if not p.get('categoria'):
                    p['categoria'] = local_data.get('categoria')
                if not p.get('estilo'):
                    p['estilo'] = local_data.get('estilo')
                p['_classificado_ia'] = local_data.get('_classificado_ia', p.get('_classificado_ia'))
            
            # Converte timestamps do Firestore para string (se houver)
            if 'createdAt' in p and p['createdAt']:
                try:
                    p['createdAt'] = p['createdAt'].isoformat()
                except Exception:
                    p['createdAt'] = None
            
            # O link do fornecedor nunca vai para o catálogo público (fica só no Firebase)
            p.pop('linkFornecedor', None)
            p.pop('estado', None)

            produtos.append(p)

        # Salva o arquivo JSON
        with open(json_path, 'w', encoding='utf-8') as f:
            json.dump(produtos, f, ensure_ascii=False, indent=2)
            
        print(f"Sucesso! {len(produtos)} produtos salvos em {json_path}")
        
        print("Fazendo upload para o Cloudinary...")
        response = cloudinary.uploader.upload(
            json_path, 
            resource_type="raw", 
            public_id="produtos.json", 
            overwrite=True,
            invalidate=True
        )
        print(f"Upload concluído! URL Pública: {response['secure_url']}")
        
    except Exception as e:
        print(f"Erro ao processar dados: {e}")

if __name__ == '__main__':
    main()
