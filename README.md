# 🛒 LxShop - E-Commerce Mobile-First integrado ao WhatsApp

Bem-vindo ao repositório do **LxShop**! Este é um projeto de E-Commerce leve, ultrarrápido e focado na conversão via WhatsApp, ideal para lojistas de DropShipping, Afiliados ou vendedores independentes. 

Diferente de plataformas pesadas como Shopify ou WooCommerce, o LxShop foi construído com a filosofia "Mobile-First" e "Single Page Application (SPA)", garantindo carregamento instantâneo em qualquer smartphone.

## 🚀 Tecnologias Utilizadas

O projeto foi construído utilizando tecnologias modernas e gratuitas:
- **HTML5 / CSS3 / Vanilla JS:** Zero frameworks pesados. O front-end é puro e performático.
- **Firebase Firestore:** Banco de dados NoSQL em tempo real para armazenamento do catálogo de produtos.
- **Firebase Authentication:** Segurança baseada em tokens JWT para proteger o Painel Administrativo.
- **Cloudinary API:** Upload e hospedagem de imagens com otimização global (CDN), evitando sobrecarga no banco de dados.

## 📱 Funcionalidades da Vitrine (Visão do Cliente)
- **Filtros e Buscas:** Categorias dinâmicas e barra de pesquisa funcional.
- **Carrossel de Imagens e Lightbox:** Suporte a múltiplas fotos por produto com galerias amigáveis para toque (swipe).
- **Checkout via WhatsApp:** Redirecionamento instantâneo para o aplicativo de mensagens com texto pré-formatado do pedido.
- **Design Premium:** UI/UX cuidadosamente elaborada com Glassmorphism, Dark Mode nativo e Micro-animações para uma experiência luxuosa.

## ⚙️ Funcionalidades do Painel (Visão do Admin)
O sistema conta com um dashboard restrito (`/admin.html`) que permite gerenciamento completo pelo celular:
- **Autenticação Segura:** Login protegido pelo Firebase.
- **Gestão de Categorias:** Adicionar ou remover departamentos.
- **Gestão de Produtos:** Upload em lote (até 10 fotos simultâneas) diretamente para a nuvem do Cloudinary.
- **Link Secreto de Fornecedor:** (Para Afiliados/Dropshipping) O lojista pode salvar o link de compra do fornecedor atrelado a um produto de forma 100% invisível ao cliente. Quando um pedido chega, basta o lojista clicar no botão "Fornecedor" dentro do painel para recomprar.

## 🛠️ Como Instalar e Rodar Localmente

1. Clone o repositório:
```bash
git clone https://github.com/mgomesmarcelo/lxshop.git
```
2. Crie seus projetos no **Firebase** e no **Cloudinary**.
3. Renomeie o arquivo `assets/js/firebase.example.js` para `firebase.js`.
4. Abra o `firebase.js` e preencha as variáveis do `firebaseConfig` com as chaves do seu Firebase, e o `cloudinaryConfig` com as chaves do seu Cloudinary.
5. Abra `index.html` no seu navegador ou inicie um Live Server.

## 🔒 Segurança
O banco de dados Firestore está protegido por regras de segurança que impedem a escrita ou alteração de dados por usuários não autenticados.

```javascript
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /{document=**} {
      allow read: if true;
      allow write: if request.auth != null;
    }
  }
}
```

---
*Desenvolvido para revolucionar a forma como pequenos lojistas vendem pelo celular.*
