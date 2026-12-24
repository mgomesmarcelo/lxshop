<p align="center"><img src="LxShop.png" alt="Logotipo da Lx Shop" width="110"></p>

# Lx Shop

Loja online de streetwear e sneakers com entrega em mão no distrito de Lisboa. O cliente monta o pedido no site, envia por WhatsApp e só paga na entrega. A loja está em funcionamento.

> **In English:** Lx Shop is a mobile-first storefront for a small streetwear and sneaker resale business in Lisbon. Customers browse a static catalogue served from a CDN, pick sizes and send the order through WhatsApp; payment happens on delivery. Behind the storefront there is a small pipeline: a Telegram bot collects supplier posts into Firebase as pending items, Python scripts help triage them (numbered photo mosaics, duplicate detection), and a publishing script exports the approved catalogue to Cloudinary as a JSON file with no supplier data. An admin panel and an Instagram publisher complete the setup. The code was written by AI coding assistants following my instructions; I decide what to build, test every change and run the shop. The rest of this page is in Portuguese.

## Sobre o desenvolvimento

O código deste projeto foi escrito por assistentes de IA, a partir das minhas instruções. O meu trabalho é decidir o que a loja precisa, definir as regras do negócio (triagem, preços, entrega), pedir e acompanhar cada mudança, testar tudo antes de publicar e operar a loja no dia a dia.

## Capturas de tela

| Página inicial | Página de produto | Finalizar pedido |
|:---:|:---:|:---:|
| <img src="docs/img/loja-inicio.jpg" width="230" alt="Página inicial no celular"> | <img src="docs/img/loja-produto.jpg" width="230" alt="Página de produto com escolha de tamanho"> | <img src="docs/img/loja-pedido.jpg" width="230" alt="Formulário de entrega do pedido"> |

<img src="docs/img/loja-catalogo.jpg" alt="Catálogo no computador, filtrado por calçado">

Painel de administração, aba "Pedido", com dados de exemplo: cola-se a mensagem do cliente e o painel encontra cada produto e o link do fornecedor.

<img src="docs/img/painel-pedido.jpg" alt="Painel: aba Pedido com dados de exemplo">

## Funcionalidades

**Loja (`public/index.html`)**
- Catálogo com filtros por categoria, estilo e marca, e pesquisa que ignora acentos ("garcons" encontra "Garçons").
- Página própria para cada produto, com galeria, botão de partilhar e sugestões parecidas.
- Pedido com vários artigos e tamanhos, guardado no próprio celular do cliente (`localStorage`). No fim, o site abre o WhatsApp com a mensagem do pedido já escrita.
- Duas formas de entrega: encontro em Lisboa (paga na entrega) ou envio para casa (pagamento antecipado, com validação de morada, código postal e telefone).
- Sem contas e sem pagamentos online. Os dados de entrega só ficam guardados no celular do cliente, se ele quiser; o site não os envia para nenhum servidor.

**Painel (`public/admin.html`)**
- Login com Firebase Authentication.
- Cadastro e edição de produtos com até 10 fotos, enviadas direto para o Cloudinary.
- Lista com troca rápida de categoria e estilo, busca por nome ou Ref e filtro de produtos pendentes.
- Aba "Pedido": a partir da mensagem do cliente, mostra cada Ref com tamanho, quantidade e link do fornecedor.

**Automação (Python)**
- `scraper/main.py`: robô do Telegram que lê as postagens do canal do fornecedor (em tempo real ou por intervalo de datas), envia as fotos para o Cloudinary, aplica a margem configurada e grava o produto no Firestore como pendente. Ignora produtos repetidos.
- Triagem antes de publicar:
  - `triagem_mosaicos.py` monta imagens com 20 pendentes numerados, para decidir vários produtos de uma vez;
  - `triagem/duplicados.py` procura repetidos por nome e por foto parecida;
  - `arquivar_trocas.py`, `arquivar_antigos.py` e `definir_estilo.py` fazem ajustes em lote.
  - A aprovação em lote, que aplica a tabela de preços, fica fora do repositório.
- `atualizar_catalogo.py`: gera o catálogo público a partir do Firestore, sem links de fornecedor nem produtos pendentes, e publica no Cloudinary. Também apaga do Cloudinary as fotos de produtos excluídos.
- `scraper/ig_publicar.py`: publica posts e carrosséis no Instagram pela API da Meta, com simulação antes de publicar e um registro que avisa quando um post já foi publicado.

Os ajustes em lote e o publicador do Instagram começam em simulação e só gravam com `--aplicar` (ou `--publicar`, no Instagram).

## Arquitetura

```mermaid
flowchart LR
    TG["Canal do fornecedor<br/>no Telegram"] -->|"scraper/main.py"| FS[("Firestore<br/>produtos e links<br/>de fornecedor")]
    TRI["Triagem e aprovação<br/>(scripts Python)"] <--> FS
    ADM["Painel<br/>admin.html"] <-->|"login Firebase"| FS
    FS -->|"atualizar_catalogo.py<br/>sem dados internos"| CDN["produtos.json<br/>no Cloudinary (CDN)"]
    CDN --> LOJA["Loja<br/>index.html"]
    LOJA -->|"pedido já escrito"| WA["WhatsApp<br/>da loja"]
    POSTS["ig_posts.json"] -->|"ig_publicar.py"| IG["Instagram"]
```

Decisões principais:
- **Catálogo estático.** A loja não consulta a base de dados: lê um único arquivo JSON servido pelo CDN do Cloudinary. A página carrega rápido, nenhuma visita gera leituras na base de dados, e os dados internos (links de fornecedor, estado da triagem) nunca chegam ao navegador do cliente.
- **Sem framework.** HTML, CSS e JavaScript puros, servidos como arquivos estáticos.
- **Pedido por WhatsApp.** Combina com a venda sob encomenda e com o pagamento na entrega, e dispensa guardar dados pessoais no site.

## Estrutura

```
public/                    site (arquivos estáticos)
  index.html, admin.html   loja e painel
  assets/js/app.js         catálogo, filtros e página de produto
  assets/js/cart.js        pedido e mensagem de WhatsApp
  assets/js/admin.js       painel (Firebase e Cloudinary)
  assets/js/*.example.js   modelos de configuração
scraper/                   robô do Telegram e publicador do Instagram
triagem_mosaicos.py ...    scripts de triagem (na raiz e em triagem/)
atualizar_catalogo.py      gera e publica o catálogo
firestore.rules            regras recomendadas para o Firestore
docs/img/                  capturas de tela
```

## Como rodar localmente

**Loja**
1. Copie `public/assets/js/config.example.js` para `config.js` na mesma pasta e preencha o número de WhatsApp.
2. Sirva a pasta `public`: `cd public && python -m http.server 8000` (no Windows, `iniciar_loja.bat` faz o mesmo).
3. Abra `http://localhost:8000`. A loja lê o catálogo publicado no Cloudinary; o endereço está em `loadProducts()`, no `app.js`.

**Painel**
1. Crie um projeto no Firebase (Authentication com e-mail e senha, e Firestore) e um *upload preset* sem assinatura no Cloudinary.
2. Copie `public/assets/js/firebase.example.js` para `firebase.js` e preencha as chaves.
3. Abra `http://localhost:8000/admin.html`.

**Scripts Python** (Python 3.10)
1. `pip install -r scraper/requirements.txt`
2. Copie `scraper/.env.example` para `scraper/.env` e preencha. Coloque a chave da conta de serviço do Firebase em `scraper/firebase-service-account.json`.
3. Exemplos:
   - `python scraper/main.py`: escuta o canal em tempo real;
   - `python scraper/main.py desde 2026-10-01 2026-10-31`: lê um intervalo de datas;
   - `python atualizar_catalogo.py`: publica o catálogo.

## Segurança e privacidade

- Chaves, sessões e dados de operação ficam fora do Git (`.gitignore`): `.env`, conta de serviço, sessão do Telegram, `firebase.js`, `config.js` e o catálogo gerado.
- O catálogo público é gerado sem links de fornecedor nem estado interno.
- Textos vindos do Telegram são escapados antes de entrarem no HTML do painel.
- O token do Instagram é lido do `.env` e não aparece nas mensagens de erro.
- `firestore.rules` traz as regras recomendadas: como a loja não usa o Firestore, só a conta de administrador lê e grava. Os scripts Python usam a conta de serviço, que não passa por essas regras.

## Tecnologias

HTML, CSS e JavaScript · Firebase Authentication e Firestore · Cloudinary (imagens e catálogo) · Python com Telethon, firebase-admin, Pillow e requests · API do Instagram (Meta Graph API)
