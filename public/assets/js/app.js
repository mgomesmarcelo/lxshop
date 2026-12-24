document.addEventListener('DOMContentLoaded', () => {
  let allProducts = [];
  let currentShopFiltered = [];
  let visibleLimit = 12;
  const LIMIT_STEP = 12;

  const viewHome = document.getElementById('view-home');
  const viewShop = document.getElementById('view-shop');
  const viewProduct = document.getElementById('view-product');
  const DEFAULT_TITLE = document.title;

  // WhatsApp: o número vem do config.js, que fica fora do Git (modelo em config.example.js).
  // Sem número, os links abrem o WhatsApp para o cliente escolher o contacto.
  const LX_CONFIG = window.LX_CONFIG || {};
  const WA_NUMBER = String(LX_CONFIG.whatsapp || '').replace(/\D/g, '');
  if (!WA_NUMBER) console.warn('Lx Shop: número de WhatsApp em falta. Crie assets/js/config.js a partir de config.example.js.');
  const whatsappHref = (text) => 'https://wa.me/' + WA_NUMBER + (text ? '?text=' + encodeURIComponent(text) : '');
  document.querySelectorAll('a[data-wa]').forEach(a => { a.href = whatsappHref(a.dataset.wa); });
  document.querySelectorAll('[data-wa-label]').forEach(el => {
    if (LX_CONFIG.whatsappLabel) el.textContent = LX_CONFIG.whatsappLabel;
    else if (el.closest('li')) el.closest('li').remove();
  });

  const PLACEHOLDER = 'data:image/svg+xml;utf8,' + encodeURIComponent("<svg xmlns='http://www.w3.org/2000/svg' width='400' height='400'><rect width='400' height='400' fill='#161616'/><text x='200' y='205' fill='#777' font-family='sans-serif' font-size='20' text-anchor='middle'>Sem imagem</text></svg>").replace(/'/g, '%27');
  let shopSnapshot = null; // onde o cliente estava na loja antes de abrir um produto
  const shopGrid = document.getElementById('shop-grid');
  const loadMoreBtn = document.getElementById('load-more-btn');
  const globalSearchInput = document.getElementById('global-search-input');

  // Filtros (vêm do endereço: #loja?cat=...&estilo=...) e menu do telemóvel
  const mobileFilterBtn = document.getElementById('mobile-filter-btn');
  const mobileMenu = document.getElementById('mobile-menu');
  const brandSelect = document.getElementById('brand-select');
  const shopTitleEl = document.getElementById('shop-title');
  const shopClear = document.getElementById('shop-clear');
  const CAT_LABELS = { roupas: 'Roupas', calcados: 'Calçado', acessorios: 'Acessórios' };
  const ESTILO_LABELS = { casual: 'Casual', desportivo: 'Desportivo' };
  let catFilter = 'todos';
  let estiloFilter = 'todos';
  let brandFilter = '';

  function setMobileMenu(open) {
    if (!mobileMenu) return;
    const hd = document.getElementById('main-header');
    if (open && hd) mobileMenu.style.top = hd.offsetHeight + 'px';
    mobileMenu.classList.toggle('open', open);
  }
  if (mobileFilterBtn) mobileFilterBtn.addEventListener('click', () => setMobileMenu(!mobileMenu.classList.contains('open')));
  if (mobileMenu) mobileMenu.addEventListener('click', (e) => { if (e.target.closest('a')) setMobileMenu(false); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') setMobileMenu(false); });

  // Header Scroll Effect
  const header = document.getElementById('main-header');
  window.addEventListener('scroll', () => {
    if (window.scrollY > 50) {
      header.classList.add('scrolled');
    } else {
      header.classList.remove('scrolled');
    }
  });

  function hashString(str) {
    let hash = 5381;
    for (let i = 0; i < str.length; i++) {
      hash = ((hash << 5) + hash) + str.charCodeAt(i);
    }
    return Math.abs(hash);
  }

  async function loadProducts() {
    try {
      // O Cloudinary atualiza o link público via invalidate=True no python.
      // Usa um timestamp como query param para evitar o cache do navegador e pegar a versão mais recente
      const ts = new Date().getTime();
      const response = await fetch(`https://res.cloudinary.com/hgadbcix/raw/upload/produtos.json?v=${ts}`);
      if (!response.ok) throw new Error("Falha ao carregar catálogo.");

      allProducts = await response.json();

      const todayStr = new Date().toDateString();
      const shuffledForToday = [...allProducts].sort((a, b) => {
        const hashA = hashString(todayStr + a.id);
        const hashB = hashString(todayStr + b.id);
        return hashA - hashB;
      });
      const trendingTodayIds = shuffledForToday.slice(0, 20).map(p => p.id);
      allProducts.forEach(p => {
        p.isTrending = trendingTodayIds.includes(p.id);
      });

      handleRoute();
    } catch (error) {
      console.error('Erro:', error);
      shopGrid.innerHTML = '<div class="loader">Ocorreu um erro ao carregar os produtos.</div>';
    }
  }

  // ---------- Produto: endereço, formatação e ajudantes ----------
  function escHtml(t) {
    return String(t == null ? '' : t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }
  function refOf(p) { return String(p.id || '').slice(0, 6); }
  function slugify(t) {
    return String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
      .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60);
  }
  function productHref(p) {
    const slug = slugify(p.nome);
    return '#produto/' + refOf(p).toLowerCase() + (slug ? '/' + slug : '');
  }
  function findByRef(ref) {
    const r = String(ref || '').toLowerCase();
    if (!r) return null;
    return allProducts.find(p => refOf(p).toLowerCase() === r) || allProducts.find(p => String(p.id || '').toLowerCase() === r) || null;
  }
  function priceText(p) {
    const n = parseFloat(p.preco);
    return n ? n.toFixed(2).replace('.', ',') + ' €' : 'Preço sob consulta';
  }
  function imagesOf(p) {
    return (p.imagens && p.imagens.length) ? p.imagens : (p.imagem_principal ? [p.imagem_principal] : []);
  }

  // Router
  let firstRoute = true;
  function handleRoute() {
    let hash = decodeURIComponent(window.location.hash || '#home');

    // Âncoras dentro da página (#faq, #colecoes) não são vistas: o cliente fica onde estava.
    // Só na primeira visita, com o endereço já em #faq, é preciso desenhar a página inicial.
    const isRoute = hash.startsWith('#home') || hash.startsWith('#loja') || hash.startsWith('#produto/');
    if (!isRoute) {
      setMobileMenu(false);
      if (!firstRoute) return;
      hash = '#home';
    }
    firstRoute = false;

    setMobileMenu(false);
    document.title = DEFAULT_TITLE;
    viewProduct.classList.add('hidden');
    viewProduct.classList.remove('active');

    if (hash.startsWith('#home') || hash === '') {
      document.body.classList.remove('is-shop-view');
      viewShop.classList.add('hidden');
      viewShop.classList.remove('active');
      viewHome.classList.remove('hidden');
      viewHome.classList.add('active');
      renderHome();
    } else if (hash.startsWith('#loja')) {
      document.body.classList.add('is-shop-view');
      viewHome.classList.add('hidden');
      viewHome.classList.remove('active');
      viewShop.classList.remove('hidden');
      viewShop.classList.add('active');

      const params = new URLSearchParams(hash.split('?')[1] || '');
      const c = (params.get('cat') || 'todos').toLowerCase();
      const e = (params.get('estilo') || 'todos').toLowerCase();
      catFilter = CAT_LABELS[c] ? c : 'todos';
      estiloFilter = ESTILO_LABELS[e] ? e : 'todos';
      brandFilter = '';

      const snap = (shopSnapshot && shopSnapshot.hash === hash) ? shopSnapshot : null;
      shopSnapshot = null;
      if (snap) {
        brandFilter = snap.brand;
        visibleLimit = snap.limit;
        applyShopFilters();
        requestAnimationFrame(() => window.scrollTo(0, snap.scroll));
      } else {
        visibleLimit = LIMIT_STEP;
        applyShopFilters();
      }
    } else if (hash.startsWith('#produto/')) {
      viewHome.classList.add('hidden');
      viewHome.classList.remove('active');
      viewShop.classList.add('hidden');
      viewShop.classList.remove('active');
      document.body.classList.remove('is-shop-view');
      viewProduct.classList.remove('hidden');
      viewProduct.classList.add('active');
      renderProductPage(findByRef(hash.split('/')[1]));
      window.scrollTo(0, 0);
    }
  }

  window.addEventListener('hashchange', handleRoute);

  // Guarda a posição na loja quando o cliente abre um produto, para voltar ao mesmo sítio
  document.addEventListener('click', (e) => {
    const a = e.target.closest('a[data-product-link]');
    if (!a) return;
    shopSnapshot = {
      hash: decodeURIComponent(window.location.hash || '#home'),
      limit: visibleLimit, brand: brandFilter, scroll: window.scrollY
    };
  });

  // ---------- Página de produto ----------
  function renderProductPage(p) {
    if (!p) {
      document.title = 'Produto não encontrado | Lx Shop';
      viewProduct.innerHTML = `<div class="pp-wrap"><div class="pp-missing"><h2>Este produto já não está disponível</h2>
        <p>Pode ter sido vendido ou retirado da loja. Veja o resto do catálogo.</p>
        <a href="#loja?cat=todos" class="pp-btn pp-btn-primary">Ver a loja</a></div></div>`;
      return;
    }
    const ref = refOf(p);
    const imgs = imagesOf(p);
    const nome = escHtml(p.nome);
    document.title = `${p.nome} | Lx Shop`;
    const url = window.location.origin + window.location.pathname + productHref(p);

    const slides = (imgs.length ? imgs : [PLACEHOLDER]).map((src, i) =>
      `<img src="${escHtml(src)}" alt="${nome}${imgs.length > 1 ? ' - foto ' + (i + 1) : ''}" onclick="openModal(this)" ${i === 0 ? 'fetchpriority="high"' : 'loading="lazy"'} onerror="this.src='${PLACEHOLDER}'">`).join('');
    const multi = imgs.length > 1;
    const thumbs = multi ? `<div class="pp-thumbs">${imgs.map((src, i) =>
      `<button type="button" class="pp-thumb${i === 0 ? ' active' : ''}" data-i="${i}" aria-label="Foto ${i + 1}"><img src="${escHtml(src)}" alt="" loading="lazy"></button>`).join('')}</div>` : '';

    let badges = '';
    if (p.categoria) badges += `<span class="category-badge">${escHtml(p.categoria)}</span> `;
    if (p.estilo) badges += `<span class="category-badge">${escHtml(p.estilo)}</span>`;

    const waText = `Olá! Tenho uma dúvida sobre este artigo: ${p.nome} (Ref: ${ref}) ${url}`;
    const waLink = whatsappHref(waText);

    // Parecidos: mesma categoria, dando prioridade à mesma marca e ao mesmo estilo
    const brand = brandOf(p);
    const related = allProducts
      .filter(x => x.id !== p.id && (x.categoria || '') === (p.categoria || ''))
      .map(x => ({ x, score: (brandOf(x) === brand ? 2 : 0) + ((x.estilo || '') === (p.estilo || '') ? 1 : 0) }))
      .sort((a, b) => b.score - a.score)
      .slice(0, 4).map(o => o.x);

    viewProduct.innerHTML = `
      <div class="pp-wrap">
        <a href="#loja?cat=todos" class="pp-back">&larr; Voltar à loja</a>
        <div class="pp-grid">
          <div class="pp-gallery">
            <div class="pp-main">
              <div class="pp-track" id="pp-track">${slides}</div>
              ${multi ? '<button type="button" class="pp-arrow pp-prev" aria-label="Foto anterior">&#10094;</button><button type="button" class="pp-arrow pp-next" aria-label="Foto seguinte">&#10095;</button><div class="pp-counter" id="pp-counter">1 / ' + imgs.length + '</div>' : ''}
            </div>
            ${thumbs}
          </div>
          <div class="pp-info">
            <div>${badges}</div>
            <h1 class="pp-title">${nome}</h1>
            <p class="pp-price">${priceText(p)}</p>
            <p class="pp-ref">Ref: ${escHtml(ref)}</p>
            ${window.LxCart ? window.LxCart.cardControls(p, { chips: true }) : ''}
            <ul class="pp-trust">
              <li>⏳ Entrega em mão: 10 a 15 dias</li>
              <li>💶 Só paga quando recebe (MB WAY ou numerário)</li>
              <li>📍 Distrito de Lisboa. Outras zonas: envio com pagamento antecipado</li>
            </ul>
            <div class="pp-actions">
              <button type="button" class="pp-btn" id="pp-share">Partilhar</button>
              <a href="${waLink}" target="_blank" rel="noopener noreferrer" class="pp-btn">Perguntar no WhatsApp</a>
            </div>
          </div>
        </div>
        ${related.length ? `<h2 class="pp-related-title">Também pode gostar</h2><div class="products-grid">${buildProductCards(related)}</div>` : ''}
      </div>`;

    // voltar: regressa à loja no mesmo sítio, ou ao catálogo completo se o link veio de fora
    viewProduct.querySelector('.pp-back').addEventListener('click', (e) => {
      e.preventDefault();
      window.location.hash = shopSnapshot ? shopSnapshot.hash : '#loja?cat=todos';
    });

    // galeria: contador, miniaturas e setas
    const track = document.getElementById('pp-track');
    if (multi && track) {
      const counter = document.getElementById('pp-counter');
      const thumbEls = Array.from(viewProduct.querySelectorAll('.pp-thumb'));
      const goTo = (i) => track.scrollTo({ left: i * track.clientWidth, behavior: 'smooth' });
      const current = () => Math.round(track.scrollLeft / Math.max(track.clientWidth, 1));
      track.addEventListener('scroll', () => {
        const i = Math.min(Math.max(current(), 0), imgs.length - 1);
        counter.textContent = (i + 1) + ' / ' + imgs.length;
        thumbEls.forEach((t, k) => t.classList.toggle('active', k === i));
      }, { passive: true });
      thumbEls.forEach(t => t.addEventListener('click', () => goTo(Number(t.dataset.i))));
      viewProduct.querySelector('.pp-prev').addEventListener('click', () => goTo((current() - 1 + imgs.length) % imgs.length));
      viewProduct.querySelector('.pp-next').addEventListener('click', () => goTo((current() + 1) % imgs.length));
    }

    // partilhar: menu nativo do telemóvel, ou copia o link
    const shareBtn = document.getElementById('pp-share');
    shareBtn.addEventListener('click', async () => {
      const original = shareBtn.textContent;
      try {
        if (navigator.share) {
          await navigator.share({ title: p.nome, text: `${p.nome} - ${priceText(p)}`, url });
          return;
        }
        await navigator.clipboard.writeText(url);
        shareBtn.textContent = '✅ Link copiado';
      } catch (err) {
        if (err && err.name === 'AbortError') return;
        const t = document.createElement('textarea');
        t.value = url; t.style.position = 'fixed'; t.style.opacity = '0';
        document.body.appendChild(t); t.select();
        try { document.execCommand('copy'); shareBtn.textContent = '✅ Link copiado'; } catch (_) { shareBtn.textContent = 'Copie o endereço da página'; }
        document.body.removeChild(t);
      }
      setTimeout(() => { shareBtn.textContent = original; }, 1800);
    });
  }

  // Home Rendering
  function renderHome() {
    const calcadosDesp = allProducts.filter(p => ['calcados', 'calçados'].includes((p.categoria || '').toLowerCase()) && (p.estilo || '').toLowerCase() === 'desportivo').slice(0, 8);
    const calcadosCas = allProducts.filter(p => ['calcados', 'calçados'].includes((p.categoria || '').toLowerCase()) && (p.estilo || '').toLowerCase() === 'casual').slice(0, 8);
    const acessorios = allProducts.filter(p => ['acessórios', 'acessorios', 'lifestyle'].includes((p.categoria || '').toLowerCase())).slice(0, 8);

    document.getElementById('carousel-calcados-desportivo').innerHTML = calcadosDesp.length ? buildProductCards(calcadosDesp) : '<p style="color:var(--text-muted); padding:2rem;">Em breve...</p>';
    document.getElementById('carousel-calcados-casual').innerHTML = calcadosCas.length ? buildProductCards(calcadosCas) : '<p style="color:var(--text-muted); padding:2rem;">Em breve...</p>';
    document.getElementById('grid-acessorios').innerHTML = acessorios.length ? buildProductCards(acessorios) : '<p style="color:var(--text-muted); padding:2rem;">Em breve...</p>';
  }

  // Texto sem acentos e em minúsculas, para a busca ("garcons" encontra "Garçons")
  function normText(t) {
    return String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  }

  // Marca: lê as primeiras palavras do nome escritas em maiúsculas (ADIDAS, THE NORTH FACE...)
  const BRAND_ALIASES = [
    [/^POLO R/, 'Polo Ralph Lauren'], [/^ONITSUKA/, 'Onitsuka Tiger'], [/^ASICS/, 'ASICS'],
    [/^CARHARTT/, 'Carhartt'], [/^NEW BALANCE/, 'New Balance'], [/^THE NORTH FACE/, 'The North Face']
  ];
  function brandOf(p) {
    const words = String(p.nome || '').trim().split(/\s+/);
    const lead = [];
    for (const w of words) {
      if (/^[A-ZÀ-Ý]+$/.test(w) && w !== 'X') lead.push(w); else break;
    }
    if (!lead.length) return 'Outras';
    const joined = lead.join(' ');
    for (const [re, label] of BRAND_ALIASES) if (re.test(joined)) return label;
    return joined.toLowerCase().replace(/(^|\s)\S/g, ch => ch.toUpperCase());
  }
  function buildBrandOptions(list) {
    const counts = {};
    list.forEach(p => { const b = brandOf(p); counts[b] = (counts[b] || 0) + 1; });
    if (brandFilter && !counts[brandFilter]) brandFilter = '';
    const names = Object.keys(counts).sort((a, b) => counts[b] - counts[a] || a.localeCompare(b));
    brandSelect.innerHTML = '<option value="">Todas as marcas</option>' +
      names.map(n => `<option value="${escHtml(n)}">${escHtml(n)} (${counts[n]})</option>`).join('');
    brandSelect.value = brandFilter;
  }

  // Shop Filtering
  function applyShopFilters() {
    const searchTerm = normText(globalSearchInput.value);

    const base = allProducts.filter(p => {
      const c = (p.categoria || '').toLowerCase();
      if (catFilter === 'acessorios' && !['acessorios', 'acessórios', 'lifestyle'].includes(c)) return false;
      if (catFilter === 'calcados' && !['calcados', 'calçados'].includes(c)) return false;
      if (catFilter === 'roupas' && c !== 'roupas') return false;
      if (estiloFilter !== 'todos' && (p.estilo || '').toLowerCase() !== estiloFilter) return false;
      if (searchTerm && !normText(p.nome).includes(searchTerm)) return false;
      return true;
    });

    buildBrandOptions(base);
    currentShopFiltered = brandFilter ? base.filter(p => brandOf(p) === brandFilter) : base;

    const parts = [];
    if (catFilter !== 'todos') parts.push(CAT_LABELS[catFilter]);
    if (estiloFilter !== 'todos') parts.push(ESTILO_LABELS[estiloFilter]);
    if (brandFilter) parts.push(brandFilter);
    shopTitleEl.textContent = parts.length ? parts.join(' · ') : 'Todos os Produtos';
    shopClear.classList.toggle('hidden', !(parts.length || searchTerm));

    document.getElementById('shop-count').textContent = `${currentShopFiltered.length} itens`;
    renderShopGrid();
  }

  function renderShopGrid() {
    shopGrid.innerHTML = '';
    if (currentShopFiltered.length === 0) {
      shopGrid.innerHTML = '<div class="loader" style="grid-column: 1 / -1;">Nenhum produto encontrado.</div>';
      loadMoreBtn.classList.add('hidden');
      return;
    }

    const paginated = currentShopFiltered.slice(0, visibleLimit);
    shopGrid.innerHTML = buildProductCards(paginated);

    if (visibleLimit < currentShopFiltered.length) {
      loadMoreBtn.classList.remove('hidden');
    } else {
      loadMoreBtn.classList.add('hidden');
    }
  }

  loadMoreBtn.addEventListener('click', () => {
    visibleLimit += LIMIT_STEP;
    renderShopGrid();
  });

  brandSelect.addEventListener('change', () => {
    brandFilter = brandSelect.value;
    visibleLimit = LIMIT_STEP;
    applyShopFilters();
  });

  shopClear.addEventListener('click', (e) => {
    e.preventDefault();
    globalSearchInput.value = '';
    if (window.location.hash !== '#loja?cat=todos') {
      window.location.hash = '#loja?cat=todos';
    } else {
      catFilter = 'todos'; estiloFilter = 'todos'; brandFilter = '';
      visibleLimit = LIMIT_STEP;
      applyShopFilters();
    }
  });

  globalSearchInput.addEventListener('input', () => {
    if (!window.location.hash.startsWith('#loja')) window.location.hash = '#loja';
    visibleLimit = LIMIT_STEP;
    applyShopFilters();
  });

  // Card Builder
  function buildProductCards(products) {
    let html = '';
    products.forEach(product => {
      const refCode = String(product.id || '').slice(0, 6);

      const imagens = imagesOf(product).length ? imagesOf(product) : [PLACEHOLDER];
      let carouselHTML = '<div class="carousel-container">';
      imagens.forEach((img, i) => {
        carouselHTML += `<img src="${escHtml(img)}" alt="${escHtml(product.nome)}" class="zoomable" onclick="openModal(this)" loading="lazy" onerror="this.src='${PLACEHOLDER}'">`;
      });
      carouselHTML += '</div>';

      let carouselControls = '';
      if (imagens.length > 1) {
        carouselControls = `
          <div class="carousel-nav">
            <button class="carousel-btn prev-btn" aria-label="Anterior" onclick="scrollCarousel(event, -1)">❮</button>
            <button class="carousel-btn next-btn" aria-label="Próximo" onclick="scrollCarousel(event, 1)">❯</button>
          </div>
        `;
      }

      let tagsHtml = '';
      if (product.isTrending) {
        tagsHtml += '<span class="fire-badge">🔥 Em Alta</span>';
      }

      const precoFormatted = priceText(product);
      const cat = product.categoria || '';
      const est = product.estilo || '';
      let badge = '';
      if (cat) badge += `<span class="category-badge">${escHtml(cat)}</span> `;
      if (est) badge += `<span class="category-badge">${escHtml(est)}</span>`;

      html += `
        <div class="product-card">
          ${tagsHtml}
          <div class="card-image-wrapper">
            ${carouselHTML}
            ${carouselControls}
          </div>
          <div class="card-content">
            <div style="margin-bottom:0.5rem;">${badge}</div>
            <h3 class="product-title"><a href="${productHref(product)}" data-product-link class="product-title-link">${escHtml(product.nome)}</a></h3>
            <p class="product-price">${precoFormatted}</p>
            <p style="font-size:0.7rem; color:var(--text-muted); margin:0 0 0.5rem; opacity:0.7;">Ref: ${refCode}</p>
            <a href="${productHref(product)}" data-product-link class="card-more">Ver detalhes &rarr;</a>
            
            <div class="product-extra-info" style="margin-bottom: 1.25rem;">
              <div style="font-size: 0.85rem; color: var(--text-muted); display: flex; align-items: center; gap: 0.4rem;">
                <span>⏳</span> Entrega em mãos: 10 a 15 dias
              </div>
            </div>

            ${window.LxCart ? window.LxCart.cardControls(product) : ''}
          </div>
        </div>
      `;
    });
    return html;
  }

  loadProducts();
});

// Globals for Inline HTML calls (onclicks)
window.scrollCarousel = function (event, direction) {
  event.preventDefault();
  event.stopPropagation();
  const nav = event.currentTarget.parentElement;
  const container = nav.previousElementSibling;
  if (!container || !container.classList.contains('carousel-container')) return;
  const scrollAmount = container.clientWidth;
  container.scrollBy({ left: direction * scrollAmount, behavior: 'smooth' });
};

window.openModal = function (imgElement) {
  const modal = document.getElementById('image-modal');
  const modalImg = document.getElementById('modal-img');

  if (imgElement.src.includes('placeholder') || imgElement.src.startsWith('data:')) return;

  modalImg.src = imgElement.src;
  modal.classList.add('active');
  document.body.style.overflow = 'hidden';

  const container = imgElement.parentElement;
  window.currentCarouselImages = Array.from(container.querySelectorAll('img')).map(img => img.src);
  window.currentImageIndex = window.currentCarouselImages.indexOf(imgElement.src);
};

window.closeModal = function (event) {
  if (event && event.target.id === 'modal-img' || event.target.classList.contains('modal-nav')) return;
  const modal = document.getElementById('image-modal');
  modal.classList.remove('active');
  document.body.style.overflow = 'auto';
  window.currentCarouselImages = null;
};

window.navigateModal = function (event, direction) {
  event.stopPropagation();
  if (!window.currentCarouselImages) return;

  window.currentImageIndex += direction;
  if (window.currentImageIndex >= window.currentCarouselImages.length) {
    window.currentImageIndex = 0;
  } else if (window.currentImageIndex < 0) {
    window.currentImageIndex = window.currentCarouselImages.length - 1;
  }

  const modalImg = document.getElementById('modal-img');
  modalImg.src = window.currentCarouselImages[window.currentImageIndex];
};
// FAQ Toggle
document.addEventListener('DOMContentLoaded', () => {
  document.querySelectorAll('.faq-question').forEach(btn => {
    btn.addEventListener('click', () => {
      const parent = btn.parentElement;
      parent.classList.toggle('open');
    });
  });
});

