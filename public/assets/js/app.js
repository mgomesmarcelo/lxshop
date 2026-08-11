import { db, auth } from "./firebase.js";


import { getFirestore, collection, getDocs, query, orderBy } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";



document.addEventListener('DOMContentLoaded', () => {
  const grid = document.getElementById('grid');
  let filterBtns = [];
  const loadMoreBtn = document.getElementById('load-more-btn');
  const filtersSection = document.getElementById('filters-section');

  let allProducts = [];
  let currentFilter = 'todos';
  let visibleLimit = 12;
  const LIMIT_STEP = 12;

  // Header Scroll Effect
  const header = document.getElementById('main-header');
  window.addEventListener('scroll', () => {
    if (window.scrollY > 50) {
      header.classList.add('scrolled');
    } else {
      header.classList.remove('scrolled');
    }
  });

  // Load categories from Firebase
  async function loadCategories() {
    try {
      const q = query(collection(db, "categorias"), orderBy("nome"));
      const snapshot = await getDocs(q);

      snapshot.forEach(docSnap => {
        const cat = docSnap.data();
        const btn = document.createElement('button');
        btn.className = 'filter-btn';
        btn.setAttribute('data-filter', cat.nome.toLowerCase());
        btn.textContent = cat.nome;
        filtersSection.appendChild(btn);
      });

      // Reattach event listeners to all filter buttons (including new ones)
      attachFilterEvents();
    } catch (e) {
      console.error("Erro ao carregar categorias", e);
    }
  }

  function hashString(str) {
    let hash = 5381;
    for (let i = 0; i < str.length; i++) {
      hash = ((hash << 5) + hash) + str.charCodeAt(i);
    }
    return Math.abs(hash);
  }

  // Load products from local JSON cache
  async function loadProducts() {
    try {
      // Usar a versão dinâmica na rota (v + timestamp) força a CDN do Cloudinary a entregar o arquivo mais recente
      const response = await fetch('https://res.cloudinary.com/hgadbcix/raw/upload/v' + new Date().getTime() + '/produtos.json');
      if (!response.ok) throw new Error("Falha ao carregar catálogo.");
      
      const products = await response.json();

      allProducts = products;

      // Define os produtos em alta diários
      const todayStr = new Date().toDateString();
      const shuffledForToday = [...allProducts].sort((a, b) => {
        const hashA = hashString(todayStr + a.id);
        const hashB = hashString(todayStr + b.id);
        return hashA - hashB;
      });
      const trendingTodayIds = shuffledForToday.slice(0, 12).map(p => p.id);
      allProducts.forEach(p => {
        p.isTrending = trendingTodayIds.includes(p.id);
      });

      applyFilters();
    } catch (error) {
      console.error('Erro:', error);
      grid.innerHTML = '<div class="loader">Ocorreu um erro ao carregar os produtos.</div>';
    }
  }

  loadCategories();
  loadProducts();

  const searchInput = document.getElementById('search-input');
  searchInput.addEventListener('input', () => {
    visibleLimit = LIMIT_STEP; // reset pagination when searching
    applyFilters();
  });

  function applyFilters() {
    let filtered = allProducts;
    const searchTerm = searchInput.value.toLowerCase().trim();

    if (currentFilter === 'alta') {
      filtered = filtered.filter(p => p.isTrending);
    } else if (currentFilter !== 'todos') {
      filtered = filtered.filter(p => {
        let cat = (p.categoria || 'outros').toLowerCase();
        return cat === currentFilter;
      });
    }

    if (searchTerm) {
      filtered = filtered.filter(p => p.nome.toLowerCase().includes(searchTerm));
    }

    renderProducts(filtered);
  }

  function renderProducts(productsToRender) {
    grid.innerHTML = '';

    if (!productsToRender || productsToRender.length === 0) {
      grid.innerHTML = '<div class="loader">Nenhum produto disponível no momento.</div>';
      loadMoreBtn.classList.add('hidden');
      return;
    }

    // Cortar array de acordo com o limite visível
    const paginatedProducts = productsToRender.slice(0, visibleLimit);

    paginatedProducts.forEach((product, index) => {
      let filterCategory = (product.categoria || 'outros').toLowerCase();

      const productNameEncoded = encodeURIComponent(product.nome);
      const waLink = `https://wa.me/351923306857?text=Olá!%20Gostaria%20de%20consultar%20os%20tamanhos%20disponíveis%20para%20o%20produto%20${productNameEncoded}`;

      const imagens = product.imagens && product.imagens.length > 0 ? product.imagens : [product.imagem_principal];
      let carouselHTML = '<div class="carousel-container">';
      imagens.forEach((img, i) => {
        carouselHTML += `<img src="${img}" alt="${product.nome} - Foto ${i + 1}" class="zoomable" onclick="openModal(this)" loading="lazy" onerror="this.src='https://via.placeholder.com/400x400/111/444?text=Sem+Imagem'">`;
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

      const card = document.createElement('article');
      card.className = 'product-card';
      card.setAttribute('data-category', filterCategory);

      let displayPrice = 'Sob consulta';
      if (product.preco) {
        displayPrice = String(product.preco).includes('€') ? product.preco : product.preco + ' €';
      }

      card.innerHTML = `
            <div class="card-image-wrapper">
              ${carouselHTML}
              ${carouselControls}
            </div>
            <div class="card-content">
              <span class="category-badge">${product.categoria}</span>
              <h2 class="product-name">${product.nome}</h2>
              <div class="price">${displayPrice}</div>
              
              <div class="product-extra-info" style="margin-bottom: 1.25rem;">
                <div style="font-size: 0.85rem; color: var(--text-muted); display: flex; align-items: center; gap: 0.4rem;">
                  <span>⏳</span> Entrega em mãos: 10 a 15 dias
                </div>
              </div>

              <a href="${waLink}" target="_blank" rel="noopener noreferrer" class="btn-buy">
                Consultar e Comprar 
                <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                  <path d="M5 12h14M12 5l7 7-7 7" />
                </svg>
              </a>
              <div style="text-align: center; font-size: 0.75rem; color: var(--text-muted); margin-top: 0.6rem; opacity: 0.7;">
                * Sujeito à verificação de tamanho e stock.
              </div>
            </div>
          `;

      // Apenas fazer a animação para os itens recém carregados na página
      // Isso evita que os itens iniciais pisquem ao apertar "Ver mais"
      const animationDelay = (index % LIMIT_STEP) * 0.05;
      card.style.animation = `fadeInUp 0.6s cubic-bezier(0.16, 1, 0.3, 1) forwards ${animationDelay}s`;

      grid.appendChild(card);
    });

    // Exibir ou ocultar o botão "Ver mais"
    if (productsToRender.length > visibleLimit) {
      loadMoreBtn.classList.remove('hidden');
      loadMoreBtn.textContent = 'Ver mais produtos';
    } else {
      loadMoreBtn.classList.add('hidden');
    }
  }

  // Handle "Ver Mais"
  loadMoreBtn.addEventListener('click', () => {
    visibleLimit += LIMIT_STEP;
    applyFilters();
  });

  // Handle FAQ Dropdowns
  const faqQuestions = document.querySelectorAll('.faq-question');
  faqQuestions.forEach(q => {
    q.addEventListener('click', () => {
      const item = q.closest('.faq-item');

      // Opcional: fechar outros itens abertos
      document.querySelectorAll('.faq-item').forEach(other => {
        if (other !== item) other.classList.remove('open');
      });

      item.classList.toggle('open');
    });
  });

  // Handle filters
  function attachFilterEvents() {
    filterBtns = document.querySelectorAll('.filter-btn');
    filterBtns.forEach(btn => {
      // Remover event listener antigo para evitar duplo clique se chamado novamente
      const newBtn = btn.cloneNode(true);
      btn.parentNode.replaceChild(newBtn, btn);

      newBtn.addEventListener('click', () => {
        document.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
        newBtn.classList.add('active');

        currentFilter = newBtn.getAttribute('data-filter');
        visibleLimit = LIMIT_STEP;
        applyFilters();
      });
    });
  }

  // Initial attach for hardcoded buttons (Todos, Em Alta)
  attachFilterEvents();
});

// Helper function for carousel scrolling
function scrollCarousel(event, direction) {
  event.preventDefault();
  event.stopPropagation();

  const btn = event.currentTarget;
  const wrapper = btn.closest('.card-image-wrapper');
  const container = wrapper.querySelector('.carousel-container');

  const itemWidth = container.clientWidth;
  container.scrollBy({ left: direction * itemWidth, behavior: 'smooth' });
}

// Lightbox functions
window.currentModalImages = [];
window.currentModalIndex = 0;

function openModal(imgElement) {
  const container = imgElement.closest('.carousel-container');
  const allImages = Array.from(container.querySelectorAll('img'));

  window.currentModalImages = allImages.map(img => img.src);
  window.currentModalIndex = allImages.indexOf(imgElement);

  updateModalImage();

  const modal = document.getElementById('image-modal');
  modal.classList.add('active');
  document.body.style.overflow = 'hidden'; // Evita scroll da pagina atras
}

function updateModalImage() {
  const modalImg = document.getElementById('modal-img');
  modalImg.src = window.currentModalImages[window.currentModalIndex];

  const prevBtn = document.querySelector('.modal-nav.prev-nav');
  const nextBtn = document.querySelector('.modal-nav.next-nav');

  if (window.currentModalImages.length > 1) {
    prevBtn.classList.remove('hidden');
    nextBtn.classList.remove('hidden');
  } else {
    prevBtn.classList.add('hidden');
    nextBtn.classList.add('hidden');
  }
}

function navigateModal(event, direction) {
  event.stopPropagation();
  window.currentModalIndex += direction;

  if (window.currentModalIndex < 0) {
    window.currentModalIndex = window.currentModalImages.length - 1;
  } else if (window.currentModalIndex >= window.currentModalImages.length) {
    window.currentModalIndex = 0;
  }

  updateModalImage();
}

function closeModal(event) {
  if (event && (event.target.id === 'modal-img' || event.target.closest('.modal-nav'))) return;
  const modal = document.getElementById('image-modal');
  modal.classList.remove('active');
  document.body.style.overflow = ''; // Restaura scroll
}

// Expose functions to global window object since this is now a module
window.scrollCarousel = scrollCarousel;
window.openModal = openModal;
window.navigateModal = navigateModal;
window.closeModal = closeModal;