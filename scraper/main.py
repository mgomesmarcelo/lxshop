import os

# Garante que o script sempre rode na pasta onde ele mesmo está salvo
# Isso resolve o problema de encontrar o .env, os logs e o JSON do Firebase
os.chdir(os.path.dirname(os.path.abspath(__file__)))
from dotenv import load_dotenv
load_dotenv()

import re
import asyncio
import logging
from datetime import datetime

from telethon import TelegramClient, events
import cloudinary
import cloudinary.uploader
import firebase_admin
from firebase_admin import credentials, firestore

# Configuração de Logs
import logging.handlers
log_formatter = logging.Formatter('[%(levelname) 5s/%(asctime)s] %(name)s: %(message)s')
logger = logging.getLogger(__name__)
logger.setLevel(logging.INFO)

# Log no console
console_handler = logging.StreamHandler()
console_handler.setFormatter(log_formatter)
logger.addHandler(console_handler)

# Log em arquivo (Gera um arquivo scraper.log na mesma pasta)
file_handler = logging.handlers.RotatingFileHandler('scraper.log', maxBytes=5*1024*1024, backupCount=2, encoding='utf-8')
file_handler.setFormatter(log_formatter)
logger.addHandler(file_handler)

# As variáveis de ambiente agora são carregadas no topo do arquivo

# Credenciais Telegram
API_ID = os.getenv('TELEGRAM_API_ID')
API_HASH = os.getenv('TELEGRAM_API_HASH')
CHANNEL_ID = os.getenv('TELEGRAM_CHANNEL_ID')
if CHANNEL_ID and (CHANNEL_ID.isdigit() or (CHANNEL_ID.startswith('-') and CHANNEL_ID[1:].isdigit())):
    CHANNEL_ID = int(CHANNEL_ID)

# Spread
SPREAD_VALUE = float(os.getenv('SPREAD_VALUE', '4.0'))

# Cloudinary Setup
# O SDK do Cloudinary carrega automaticamente as credenciais da variável CLOUDINARY_URL que já está na memória
CLOUDINARY_PRESET = os.getenv('CLOUDINARY_UPLOAD_PRESET', 'lxshop_unsigned')

# Firebase Setup
try:
    cred = credentials.Certificate("firebase-service-account.json")
    firebase_admin.initialize_app(cred)
    db = firestore.client()
    logger.info("Firebase conectado com sucesso.")
except Exception as e:
    logger.warning(f"Aviso: Não foi possível conectar ao Firebase (verifique o arquivo JSON). Erro: {e}")
    db = None

# Inicializar Client do Telegram
client = TelegramClient('lxshop_scraper', API_ID, API_HASH)

def parse_message(text):
    """
    Tenta extrair o título, o link e o preço da mensagem.
    """
    if not text:
        return None
        
    # Extrair Link
    link_match = re.search(r'(https://c\.onlyaff\.app/[^\s]+)', text)
    if not link_match:
        return None
    link = link_match.group(1)
    
    # Extrair Preço (Procura por números seguidos de €)
    # Pega o menor preço se houver desconto riscado
    prices = re.findall(r'(\d+[.,]?\d*)\s*€', text)
    if not prices:
        return None
        
    # Converte os preços encontrados para float e pega o menor (o preço com desconto)
    try:
        numeric_prices = [float(p.replace(',', '.')) for p in prices]
        base_price = min(numeric_prices)
    except ValueError:
        return None
        
    # Extrair Título (Geralmente a primeira linha, ou a linha antes do preço)
    lines = [line.strip() for line in text.split('\n') if line.strip() and 'onlyaff.app' not in line]
    title = lines[0] if lines else "Produto Hacoo"
    # Limpar título de lixos
    title = re.split(r'—->|->|- >|€', title)[0].strip()
    
    return {
        'title': title,
        'original_price': base_price,
        'final_price': round(base_price + SPREAD_VALUE, 2),
        'affiliate_link': link,
        'currency': '€'
    }

async def process_product_group(messages):
    """Processa um grupo de mensagens do Telegram (Album) que representam 1 único produto."""
    if not messages:
        return
        
    # 1. Encontrar a mensagem que contém o texto da legenda
    text_message = None
    for msg in messages:
        if msg.text:
            text_message = msg
            break
            
    if not text_message:
        logger.debug("Grupo ignorado: Sem legenda (texto).")
        return
        
    data = parse_message(text_message.text)
    if not data:
        logger.debug("Grupo ignorado: Não passou nas regras (sem link ou preço válido).")
        return
        
    # Conta quantas fotos existem no grupo
    photo_count = sum(1 for msg in messages if msg.photo)
    if photo_count == 0:
        logger.debug("Grupo ignorado: Sem fotos.")
        return

    logger.info(f"🟢 Encontrado: {data['title']} | Preço: {data['original_price']}€ -> Venda: {data['final_price']}€ | Imagens: {photo_count}")
    
    # === SISTEMA ANTIDUPLICAÇÃO (Otimizado) ===
    # Checamos o Firebase AGORA para evitar gastar tempo upando fotos se o produto já existir!
    if db:
        try:
            from google.cloud.firestore_v1.base_query import FieldFilter
            existing_docs = db.collection('produtos').where(filter=FieldFilter('linkFornecedor', '==', data['affiliate_link'])).limit(1).get()
            if len(existing_docs) > 0:
                logger.info(f"⏭️ Produto ignorado: Já existe no banco de dados (Link repetido).")
                return
        except Exception as e:
            logger.error(f"Erro ao checar duplicação no Firebase: {e}")

    # 2. Baixar TODAS as fotos e fazer upload
    image_urls = []
    temp_dir = "temp_images"
    os.makedirs(temp_dir, exist_ok=True)
    
    for msg in messages:
        if not msg.photo:
            continue
            
        file_path = await msg.download_media(file=temp_dir)
        if not file_path:
            continue
            
        try:
            logger.info("Fazendo upload de imagem para Cloudinary...")
            upload_result = cloudinary.uploader.unsigned_upload(
                file_path, 
                upload_preset=CLOUDINARY_PRESET
            )
            image_urls.append(upload_result.get('secure_url'))
        except Exception as e:
            logger.error(f"Erro no Cloudinary para uma das imagens: {e}")
        finally:
            # Limpar arquivo local
            if os.path.exists(file_path):
                os.remove(file_path)
                
    if not image_urls:
        logger.warning("Grupo ignorado: Nenhuma foto foi enviada com sucesso para o Cloudinary.")
        return

    logger.info(f"Uploads concluídos. {len(image_urls)} imagem(ns) no array.")
    
    # 3. Salvar no Firebase
    if db:
        try:
            doc_data = {
                'nome': data['title'],
                'preco': data['final_price'],
                'categoria': '',
                'linkFornecedor': data['affiliate_link'],
                'imagens': image_urls, # Aqui fica o array de URLs!
                'createdAt': firestore.SERVER_TIMESTAMP,
                'isTrending': False,
                'estado': 'pendente'  # só vai para a loja depois de aprovado
            }
            db.collection('produtos').add(doc_data)
            logger.info(f"✅ Produto cadastrado no Firebase com sucesso!")
        except Exception as e:
            logger.error(f"Erro ao salvar no Firebase: {e}")
            await client.send_message('me', f"❌ Erro Crítico no Scraper ao salvar produto:\n`{e}`")
    else:
        logger.warning(f"Modo Simulação. Dados: {data} | Imagens: {image_urls}")

# --- Event Listeners para Tempo Real ---

@client.on(events.Album(chats=CHANNEL_ID if CHANNEL_ID else None))
async def handler_album(event):
    logger.info(f"Novo Álbum (Carrossel) recebido! Processando lote de {len(event.messages)} imagens...")
    await process_product_group(event.messages)

@client.on(events.NewMessage(chats=CHANNEL_ID if CHANNEL_ID else None))
async def handler_single(event):
    # Se tiver grouped_id, faz parte de um álbum e já foi capturado pelo handler_album
    if event.grouped_id:
        return
    logger.info(f"Nova postagem única recebida! Processando...")
    await process_product_group([event.message])

# --- Modo Histórico ---

async def run_historic_mode(limit=50, since_start_of_month=False, start_date=None, end_date=None):
    if start_date:
        logger.info(f"Modo Histórico Iniciado. Buscando mensagens de {start_date.date()} até {end_date.date()}...")
    elif since_start_of_month:
        logger.info(f"Modo Histórico Iniciado. Buscando TODAS as mensagens desde o início do mês atual...")
    else:
        logger.info(f"Modo Histórico Iniciado. Buscando últimas {limit} mensagens do Telegram...")
        
    if not CHANNEL_ID:
        logger.error("TELEGRAM_CHANNEL_ID não definido no .env!")
        return
        
    try:
        if start_date:
            from datetime import timedelta
            # O dia final entra inteiro: o limite é a meia-noite do dia seguinte
            limite_fim = end_date + timedelta(days=1)
            messages = []
            async for msg in client.iter_messages(CHANNEL_ID, offset_date=start_date, reverse=True):
                if msg.date >= limite_fim:
                    break
                messages.append(msg)
            messages = list(reversed(messages))
        elif since_start_of_month:
            from datetime import datetime, timezone
            # Pega o 1º dia do mês atual
            start_of_month = datetime.now(timezone.utc).replace(day=1, hour=0, minute=0, second=0, microsecond=0)
            messages = []
            # reverse=True e offset_date faz o Telethon buscar dessa data para o presente (mais antigos primeiro)
            async for msg in client.iter_messages(CHANNEL_ID, offset_date=start_of_month, reverse=True):
                messages.append(msg)
            # Inverte a lista para o agrupamento funcionar no mesmo padrão do get_messages (do mais novo pro mais antigo)
            messages = list(reversed(messages))
        else:
            messages = await client.get_messages(CHANNEL_ID, limit=limit)
        
        # Agrupar mensagens pelo grouped_id para juntar as fotos de um mesmo produto
        from collections import defaultdict
        groups = defaultdict(list)
        
        for msg in messages:
            if msg.grouped_id:
                groups[msg.grouped_id].append(msg)
            else:
                # Mensagens sem agrupamento ficam sozinhas
                groups[f"single_{msg.id}"] = [msg]
                
        logger.info(f"Das {len(messages)} mensagens lidas, foram encontrados {len(groups)} postagens/produtos distintos para processar.")
        
        # Inverter a ordem para processar do mais antigo para o mais novo
        for group_id in reversed(list(groups.keys())):
            await process_product_group(groups[group_id])
            
    except Exception as e:
        logger.error(f"Erro ao buscar histórico: {e}")

async def main():
    print("=======================================")
    print(" LxShop - Telegram Scraper Bot ")
    print("=======================================")
    
    import sys
    
    if len(sys.argv) > 1:
        if sys.argv[1] == 'historico':
            limit = int(sys.argv[2]) if len(sys.argv) > 2 else 5
            await run_historic_mode(limit=limit)
        elif sys.argv[1] == 'mes':
            await run_historic_mode(since_start_of_month=True)
        elif sys.argv[1] == 'desde':
            from datetime import datetime, timezone
            try:
                inicio = datetime.strptime(sys.argv[2], '%Y-%m-%d').replace(tzinfo=timezone.utc)
                fim = datetime.strptime(sys.argv[3], '%Y-%m-%d').replace(tzinfo=timezone.utc) if len(sys.argv) > 3 else datetime.now(timezone.utc)
            except (IndexError, ValueError):
                logger.info("Use: python main.py desde AAAA-MM-DD [AAAA-MM-DD]  (ex.: desde 2026-10-01 2026-10-31)")
                return
            await run_historic_mode(start_date=inicio, end_date=fim)
        else:
            logger.info("Comando inválido. Use 'historico [qtd]', 'mes', 'desde AAAA-MM-DD [AAAA-MM-DD]' ou rode sem nada para tempo real.")
    else:
        logger.info("Iniciando Modo Escuta (Real-time). Pressione Ctrl+C para parar.")
        await client.run_until_disconnected()

if __name__ == '__main__':
    with client:
        client.loop.run_until_complete(main())
