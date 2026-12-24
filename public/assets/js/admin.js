import { db, auth, cloudinaryConfig } from "./firebase.js";
// Lógica das Abas
    // Funciona tanto no clique como quando é chamada pelo código (ex.: depois de cadastrar)
    window.switchTab = function (tabId) {
      document.querySelectorAll('.tab-content').forEach(tab => tab.classList.toggle('active', tab.id === tabId));
      document.querySelectorAll('.tab-btn[data-tab]').forEach(btn => btn.classList.toggle('active', btn.dataset.tab === tabId));
    };

    import { getFirestore, collection, addDoc, getDocs, doc, getDoc, deleteDoc, updateDoc, query, orderBy, serverTimestamp, limit, startAfter, where } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
    import { getAuth, signInWithEmailAndPassword, onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";



    // Texto vindo do Firebase (ex.: nomes copiados do Telegram) entra no HTML sempre escapado
    function escHtml(s) {
      return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    }
    const isHttpLink = (s) => /^https?:\/\//i.test(String(s || ''));

    const msgDiv = document.getElementById('message');
    function showMsg(text, isError = false) {
      msgDiv.textContent = text;
      msgDiv.className = isError ? "error" : "success";
      setTimeout(() => msgDiv.textContent = "", 4000);
    }

    // Variável global para armazenar categorias no formato HTML para facilitar nos selects
    let categoriesHtmlOptions = '<option value="">Selecione uma categoria...</option>';
    let currentEditImages = []; // Armazena as imagens do produto sendo editado

    // -- AUTENTICAÇÃO --
    onAuthStateChanged(auth, (user) => {
      if (user) {
        document.getElementById('login-overlay').classList.add('hidden');
        document.getElementById('navbar').style.display = 'flex';
        document.getElementById('main-content').style.display = 'block';
        window.loadInitialData();
      } else {
        document.getElementById('login-overlay').classList.remove('hidden');
        document.getElementById('navbar').style.display = 'none';
        document.getElementById('main-content').style.display = 'none';
      }
    });

    window.checkPassword = async function () {
      const email = document.getElementById('email').value.trim();
      const senha = document.getElementById('senha').value;
      const btn = document.getElementById('login-btn');
      if (!email || !senha) return;

      btn.disabled = true;
      btn.textContent = 'Verificando...';

      try {
        await signInWithEmailAndPassword(auth, email, senha);
        document.getElementById('senha').value = '';
      } catch (error) {
        alert("Senha incorreta ou acesso negado!");
      } finally {
        btn.disabled = false;
        btn.textContent = 'Entrar';
      }
    };

    window.logout = async function() {
      await signOut(auth);
    };

    window.loadInitialData = async function () {
      await loadCategories();
      await loadProducts();
    };

    // -- CLOUDINARY UPLOAD --
    async function uploadFilesToCloudinary(files) {
      const urls = [];
      for (let i = 0; i < files.length; i++) {
        const formData = new FormData();
        formData.append('file', files[i]);
        formData.append('upload_preset', cloudinaryConfig.uploadPreset);

        const cloudinaryResponse = await fetch(`https://api.cloudinary.com/v1_1/${cloudinaryConfig.cloudName}/image/upload`, {
          method: 'POST',
          body: formData
        });

        if (cloudinaryResponse.ok) {
          const data = await cloudinaryResponse.json();
          urls.push(data.secure_url);
        }
      }
      return urls;
    }    // -- CATEGORIAS FIXAS --
    async function loadCategories() {
      const selectEl = document.getElementById('categoria-select');
      const editSelectEl = document.getElementById('edit-categoria-select');
      const filterSelect = document.getElementById('filter-category');

      const fixedCategories = ['Roupas', 'Calçados', 'Acessórios', 'Lifestyle'];

      categoriesHtmlOptions = '<option value="">-- Categoria? --</option>';
      fixedCategories.forEach(cat => {
        categoriesHtmlOptions += `<option value="${cat}">${cat}</option>`;
      });

      if (selectEl) selectEl.innerHTML = categoriesHtmlOptions;
      if (editSelectEl) editSelectEl.innerHTML = categoriesHtmlOptions;
      
      if (filterSelect) {
          filterSelect.innerHTML = `<option value="all">Todos os Produtos</option><option value="empty">⚠️ Sem Categoria</option>` + categoriesHtmlOptions.replace('<option value="">-- Categoria? --</option>', '');
      }
    }

    window.submitCategory = async function () {
      const input = document.getElementById('nova-categoria');
      const btn = document.getElementById('cat-submit-btn');
      const nome = input.value.trim();
      if (!nome) return;
      btn.disabled = true;

      try {
        await addDoc(collection(db, "categorias"), { nome: nome });
        input.value = '';
        showMsg("Categoria adicionada!");
        await loadCategories();
      } catch (e) {
        showMsg("Erro ao adicionar categoria.", true);
      } finally {
        btn.disabled = false;
      }
    };

    window.deleteCategory = async function (id) {
      if (!confirm("Tem certeza que deseja apagar esta categoria?")) return;
      try {
        await deleteDoc(doc(db, "categorias", id));
        showMsg("Categoria removida.");
        await loadCategories();
      } catch (e) {
        showMsg("Erro ao remover.", true);
      }
    };

    // -- PRODUTOS --
    window.allProducts = [];
    let lastVisibleDoc = null;
    const PAGE_LIMIT = 50;

    let adminAllProductsCache = null;
    window.loadProducts = async function(isLoadMore = false) {
      const listEl = document.getElementById('products-list');
      const filterVal = document.getElementById('filter-category').value;
      const searchInput = document.getElementById('admin-search');
      const searchVal = searchInput ? searchInput.value.trim().toLowerCase() : '';
      let loadMoreBtn = document.getElementById('load-more-admin-btn');
      
      if (!isLoadMore) {
         window.allProducts = [];
         lastVisibleDoc = null;
         listEl.innerHTML = '<div class="loader">Carregando seus produtos...</div>';
      } else {
         if (loadMoreBtn) loadMoreBtn.textContent = 'Carregando...';
      }

      try {
        // Se houver busca, usamos um cache em memória para busca full-text rápida
        if (searchVal.length > 0) {
            if (!adminAllProductsCache) {
                listEl.innerHTML = '<div class="loader">Baixando catálogo para busca rápida...</div>';
                // Lê do Firebase (e não do catálogo público) para manter o link do fornecedor
                const snapAll = await getDocs(collection(db, "produtos"));
                adminAllProductsCache = snapAll.docs.map(d => ({ id: d.id, ...d.data() }));
            }
            
            listEl.innerHTML = '';
            const filtered = adminAllProductsCache.filter(p => {
                const matchesSearch = (p.nome && p.nome.toLowerCase().includes(searchVal)) || String(p.id).toLowerCase().startsWith(searchVal);
                let matchesFilter = true;
                if (filterVal === 'empty') matchesFilter = !p.categoria;
                else if (filterVal === 'pendente') matchesFilter = (p.estado === 'pendente');
                else if (filterVal !== 'all') matchesFilter = (p.categoria === filterVal);
                return matchesSearch && matchesFilter;
            });

            window.allProducts = filtered;
            window.renderProducts(filtered);
            if (loadMoreBtn) loadMoreBtn.style.display = 'none';
            return;
        }

        let constraints = [];
        if (filterVal === 'empty') {
            constraints.push(where('categoria', 'in', [null, '']));
        } else if (filterVal === 'pendente') {
            constraints.push(where('estado', '==', 'pendente'));
        } else if (filterVal !== 'all') {
            constraints.push(where('categoria', '==', filterVal));
        } else {
            constraints.push(orderBy("createdAt", "desc"));
        }
        constraints.push(limit(PAGE_LIMIT));
        
        if (lastVisibleDoc) {
            constraints.push(startAfter(lastVisibleDoc));
        }

        const q = query(collection(db, "produtos"), ...constraints);
        const snapshot = await getDocs(q);

        if (!isLoadMore) {
            listEl.innerHTML = '';
        }

        if (snapshot.empty) {
            if (!isLoadMore) {
                listEl.innerHTML = '<p style="color:var(--text-muted)">Nenhum produto encontrado neste filtro.</p>';
            }
            if (loadMoreBtn) loadMoreBtn.style.display = 'none';
            return;
        }

        lastVisibleDoc = snapshot.docs[snapshot.docs.length - 1];

        const newProducts = [];
        snapshot.forEach(docSnap => {
          const p = { id: docSnap.id, ...docSnap.data() };
          window.allProducts.push(p);
          newProducts.push(p);
        });

        window.renderProducts(newProducts);
        
        if (snapshot.docs.length < PAGE_LIMIT) {
            if (loadMoreBtn) loadMoreBtn.style.display = 'none';
        } else {
            if (!loadMoreBtn) {
                loadMoreBtn = document.createElement('button');
                loadMoreBtn.id = 'load-more-admin-btn';
                loadMoreBtn.className = 'btn';
                loadMoreBtn.style.marginTop = '1rem';
                loadMoreBtn.textContent = 'Carregar mais';
                loadMoreBtn.onclick = () => window.loadProducts(true);
                listEl.parentNode.appendChild(loadMoreBtn);
            } else {
                loadMoreBtn.style.display = 'block';
                loadMoreBtn.textContent = 'Carregar mais';
            }
        }
      } catch (e) {
        if (!isLoadMore) listEl.innerHTML = '<p class="error">Erro ao carregar produtos.</p>';
        console.error(e);
      }
    }

    window.filterProducts = function() {
        window.loadProducts(false);
    }

    window.quickUpdateCategory = async function(id, val, selectElement) {
        selectElement.disabled = true;
        
        try {
            await updateDoc(doc(db, "produtos", id), { categoria: val });
            
            const prod = window.allProducts.find(p => p.id === id);
            if(prod) prod.categoria = val;
            
            selectElement.style.borderColor = "#28a745"; 
            selectElement.style.borderWidth = "2px";
            selectElement.style.backgroundColor = "#e8f5e9";
            
            setTimeout(() => { 
                selectElement.style.borderColor = "var(--border)"; 
                selectElement.style.borderWidth = "1px"; 
                selectElement.style.backgroundColor = "transparent";
            }, 1000);
            
        } catch(e) {
            alert("Erro ao alterar categoria rapidamente!");
        } finally {
            selectElement.disabled = false;
        }
    }

    window.quickUpdateEstilo = async function(id, val, selectElement) {
        selectElement.disabled = true;
        try {
            await updateDoc(doc(db, "produtos", id), { estilo: val });
            const prod = window.allProducts.find(p => p.id === id);
            if(prod) prod.estilo = val;
            selectElement.style.borderColor = "#28a745"; 
            selectElement.style.borderWidth = "2px";
            selectElement.style.backgroundColor = "#e8f5e9";
            setTimeout(() => { 
                selectElement.style.borderColor = "var(--border)"; 
                selectElement.style.borderWidth = "1px"; 
                selectElement.style.backgroundColor = "transparent";
            }, 1000);
        } catch(e) {
            alert("Erro ao alterar estilo rapidamente!");
        } finally {
            selectElement.disabled = false;
        }
    }

    window.renderProducts = function(productsToRender) {
      const listEl = document.getElementById('products-list');
      
      const optionsClean = categoriesHtmlOptions.replace('<option value="">-- Categoria? --</option>', '');
      
      let htmlString = '';

      const estilosHtml = `
            <option value="">-- Estilo? --</option>
            <option value="casual">Casual</option>
            <option value="desportivo">Desportivo</option>
            <option value="formal">Formal</option>
            <option value="uso diario">Uso Diário / Casa</option>
      `;

      productsToRender.forEach(p => {
        const imgUrl = (p.imagens && p.imagens.length > 0) ? p.imagens[0] : 'https://via.placeholder.com/50';
        const qtyImgs = (p.imagens) ? p.imagens.length : 0;
        const supplierBtn = isHttpLink(p.linkFornecedor) ? `<div style="display:flex; gap:0.4rem;"><a href="${escHtml(p.linkFornecedor)}" target="_blank" rel="noopener" class="btn btn-info" style="text-decoration:none; display:flex; align-items:center; justify-content:center; flex:1;">🔗 Abrir</a><button type="button" class="btn btn-info" style="flex:1;" data-link="${escHtml(p.linkFornecedor)}" onclick="window.copiarLink(this)">📋 Copiar</button></div>` : '';

        const isEmptyCat = (!p.categoria || p.categoria.trim() === '');
        
        let finalOptions = optionsClean;
        if (p.categoria) {
            const val = p.categoria;
            finalOptions = finalOptions.replace(`value="${val}"`, `value="${val}" selected`);
        }
        
        let finalEstilo = estilosHtml;
        if (p.estilo) {
            const val = p.estilo.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
            finalEstilo = finalEstilo.replace(`value="${val}"`, `value="${val}" selected`);
        }

        const selectHtml = `
            <select class="quick-cat-select" onchange="window.quickUpdateCategory('${p.id}', this.value, this)" 
                style="padding: 0.2rem; border-radius:4px; font-weight:600; cursor:pointer; border:1px solid ${isEmptyCat ? '#dc3545' : 'var(--border)'};">
                <option value="">-- Categoria? --</option>
                ${finalOptions}
            </select>
            <select class="quick-cat-select" onchange="window.quickUpdateEstilo('${p.id}', this.value, this)" 
                style="padding: 0.2rem; border-radius:4px; font-weight:600; cursor:pointer; border:1px solid var(--border); margin-left: 0.5rem;">
                ${finalEstilo}
            </select>
        `;

        htmlString += `
          <div class="list-item">
            <div class="product-info">
              <img src="${escHtml(imgUrl)}" class="product-img">
              <div class="product-details">
                <h3 style="margin-bottom:0.3rem;">${escHtml(p.nome)} <span style="font-weight:400; font-size:0.8rem; color:var(--text-muted);">Ref: ${escHtml(String(p.id).slice(0, 6))}</span></h3>
                <div style="display:flex; gap:0.8rem; align-items:center;">
                    ${selectHtml}
                    <span style="color:var(--text-muted);">| ${escHtml(p.preco)} € | ${qtyImgs} foto(s)</span>
                </div>
              </div>
            </div>
            <div class="action-btns">
              ${supplierBtn}
              <button class="btn btn-info" onclick="openEditModal('${p.id}')">Editar Completo</button>
              <button class="btn btn-danger" onclick="deleteProduct('${p.id}')">Excluir</button>
            </div>
          </div>
        `;
      });
      
      listEl.insertAdjacentHTML('beforeend', htmlString);
    }

    window.submitProduct = async function () {
      const nome = document.getElementById('nome').value;
      const categoria = document.getElementById('categoria-select').value;
      const estilo = document.getElementById('estilo-select').value;
      const preco = document.getElementById('preco').value;
      const linkFornecedor = document.getElementById('link-fornecedor').value.trim();
      const files = document.getElementById('imagem').files;

      if (files.length === 0 || !categoria) {
        showMsg("Preencha todos os campos e selecione uma ou mais imagens e categoria.", true);
        return;
      }

      if (files.length > 10) {
        showMsg("Por favor, selecione no máximo 10 fotos.", true);
        return;
      }

      const btn = document.getElementById('submit-btn');
      btn.disabled = true;
      btn.textContent = `A enviar ${files.length} foto(s)...`;

      try {
        const downloadURLs = await uploadFilesToCloudinary(files);
        if (downloadURLs.length === 0) throw new Error("Falha no upload");

        btn.textContent = "A salvar no banco...";

        await addDoc(collection(db, "produtos"), {
          nome: nome,
          categoria: categoria,
          estilo: estilo,
          preco: parseFloat(preco),
          linkFornecedor: linkFornecedor,
          imagens: downloadURLs,
          createdAt: serverTimestamp()
        });

        document.getElementById('product-form').reset();
        showMsg("Produto cadastrado com sucesso!");
        await loadProducts();
        window.switchTab('tab-produtos');

      } catch (error) {
        showMsg("Erro ao cadastrar produto.", true);
      } finally {
        btn.disabled = false;
        btn.textContent = "Cadastrar Produto";
      }
    };

    window.deleteProduct = async function (id) {
      if (!confirm("CUIDADO: Tem certeza que deseja excluir permanentemente este produto? A foto sumirá da loja.")) return;
      try {
        const prod = window.allProducts.find(p => p.id === id);
        if (prod && prod.imagens && prod.imagens.length > 0) {
            await addDoc(collection(db, "imagens_lixeira"), {
                imagens: prod.imagens,
                deletedAt: serverTimestamp()
            });
        }
        await deleteDoc(doc(db, "produtos", id));
        showMsg("Produto excluído.");
        await loadProducts();
      } catch (e) {
        showMsg("Erro ao excluir produto.", true);
      }
    };

    // -- EDIÇÃO DE PRODUTOS --
    // Marca no <select> a opção igual ao valor guardado, sem ligar a maiúsculas nem acentos
    // ("Calçados" e "calçados" são a mesma categoria; "Uso Diário" é a opção "uso diario")
    function selectMatching(selectEl, value) {
      const norm = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
      const opt = Array.from(selectEl.options).find(o => o.value && norm(o.value) === norm(value));
      selectEl.value = opt ? opt.value : '';
    }

    window.openEditModal = async function (id) {
      const overlay = document.getElementById('edit-overlay');
      const msg = document.getElementById('edit-message');
      msg.textContent = 'Carregando dados...';
      overlay.classList.remove('hidden');

      try {
        const docSnap = await getDoc(doc(db, "produtos", id));
        if (docSnap.exists()) {
          const p = docSnap.data();
          document.getElementById('edit-id').value = id;
          document.getElementById('edit-nome').value = p.nome;
          selectMatching(document.getElementById('edit-categoria-select'), p.categoria);
          selectMatching(document.getElementById('edit-estilo-select'), p.estilo);
          document.getElementById('edit-preco').value = p.preco;
          document.getElementById('edit-link-fornecedor').value = p.linkFornecedor || '';

          currentEditImages = p.imagens || [];
          renderEditGallery();
          msg.textContent = '';
        } else {
          msg.textContent = 'Produto não encontrado.';
        }
      } catch (error) {
        msg.textContent = 'Erro ao buscar dados do produto.';
      }
    }

    function renderEditGallery() {
      const gallery = document.getElementById('edit-gallery');
      gallery.innerHTML = '';
      currentEditImages.forEach((url, index) => {
        gallery.innerHTML += `
          <div class="edit-gallery-item">
            <img src="${escHtml(url)}" alt="Foto ${index}">
            <button type="button" class="remove-btn" onclick="removeEditImage(${index})">X</button>
          </div>
        `;
      });
    }

    window.removeEditImage = function (index) {
      currentEditImages.splice(index, 1);
      renderEditGallery();
    }

    window.submitEditProduct = async function () {
      const id = document.getElementById('edit-id').value;
      const nome = document.getElementById('edit-nome').value;
      const categoria = document.getElementById('edit-categoria-select').value;
      const estilo = document.getElementById('edit-estilo-select').value;
      const preco = document.getElementById('edit-preco').value;
      const linkFornecedor = document.getElementById('edit-link-fornecedor').value.trim();
      const newFiles = document.getElementById('edit-imagem').files;

      if (!categoria) {
        alert("Selecione uma categoria.");
        return;
      }

      if (currentEditImages.length + newFiles.length > 10) {
        alert(`Você não pode ter mais de 10 fotos no total. (Atualmente: ${currentEditImages.length}, Tentando adicionar: ${newFiles.length})`);
        return;
      }

      if (currentEditImages.length === 0 && newFiles.length === 0) {
        alert("O produto deve ter pelo menos uma foto.");
        return;
      }

      const btn = document.getElementById('edit-submit-btn');
      const msg = document.getElementById('edit-message');
      btn.disabled = true;
      msg.textContent = newFiles.length > 0 ? `A enviar ${newFiles.length} foto(s)...` : 'Salvando...';

      try {
        let uploadedUrls = [];
        if (newFiles.length > 0) {
          uploadedUrls = await uploadFilesToCloudinary(newFiles);
        }

        const finalImagesArray = [...currentEditImages, ...uploadedUrls];

        await updateDoc(doc(db, "produtos", id), {
          nome: nome,
          categoria: categoria,
          estilo: estilo,
          preco: parseFloat(preco),
          linkFornecedor: linkFornecedor,
          imagens: finalImagesArray
        });

        document.getElementById('edit-form').reset();
        document.getElementById('edit-overlay').classList.add('hidden');
        msg.textContent = '';
        showMsg("Produto atualizado com sucesso!");
        await loadProducts();
      } catch (error) {
        // fica visível no formulário, que continua aberto para tentar de novo
        msg.textContent = "Erro ao atualizar produto.";
      } finally {
        btn.disabled = false;
      }
    };

    // ===== Aba "Pedido": cola a mensagem do cliente e lista cada Ref com o link do fornecedor =====
    window.buscarPedido = async function () {
      const out = document.getElementById('pedido-resultado');
      const texto = document.getElementById('pedido-texto').value;
      const esc = escHtml;

      // 1) Refs marcadas como "Ref: abc123"; 2) se não houver, qualquer palavra de 6 letras/números
      let refs = [...texto.matchAll(/Ref:\s*([A-Za-z0-9]{6})/gi)].map(m => m[1]);
      const marcadas = refs.length > 0;
      if (!marcadas) refs = (texto.match(/\b[A-Za-z0-9]{6}\b/g) || []);
      refs = [...new Set(refs.map(r => r.toLowerCase()))];
      if (refs.length === 0) { out.innerHTML = '<p>Não encontrei nenhuma Ref no texto.</p>'; return; }

      out.innerHTML = '<div class="loader">A procurar...</div>';
      try {
        if (!adminAllProductsCache) {
          const snapAll = await getDocs(collection(db, "produtos"));
          adminAllProductsCache = snapAll.docs.map(d => ({ id: d.id, ...d.data() }));
        }
        const linhas = texto.split(/\r?\n/);
        let html = '';
        let semResultado = [];
        refs.forEach(ref => {
          const p = adminAllProductsCache.find(x => String(x.id).slice(0, 6).toLowerCase() === ref);
          if (!p) { if (marcadas) semResultado.push(ref); return; }
          const linha = linhas.find(l => l.toLowerCase().includes(ref)) || '';
          const tam = (linha.match(/Tam:\s*([^|]+)/i) || [])[1];
          const qtd = (linha.match(/(\d+)x\b/i) || [])[1];
          const link = String(p.linkFornecedor || '');
          const btn = isHttpLink(link)
            ? `<div style="display:flex; gap:0.5rem; flex-wrap:wrap;"><a href="${esc(link)}" target="_blank" rel="noopener" class="btn btn-info" style="text-decoration:none; display:inline-block;">🔗 Abrir</a><button type="button" class="btn btn-info" data-link="${esc(link)}" onclick="window.copiarLink(this)">📋 Copiar link</button></div>`
            : '<span style="color:var(--danger);">Sem link do fornecedor</span>';
          html += `<div class="card" style="margin-bottom:0.6rem;"><strong>${esc(p.nome)}</strong>
            <div style="color:var(--text-muted); font-size:0.85rem; margin:0.2rem 0 0.5rem;">Ref: ${esc(ref)}${tam ? ' · Tam: ' + esc(tam.trim()) : ''}${qtd ? ' · Qtd: ' + esc(qtd) : ''}${p.preco ? ' · ' + esc(p.preco) + ' €' : ''}</div>
            ${btn}</div>`;
        });
        if (semResultado.length) html += `<p style="color:var(--danger);">Não encontrei: ${semResultado.map(esc).join(', ')}</p>`;
        out.innerHTML = html || '<p>Nenhum produto encontrado.</p>';
      } catch (e) {
        out.innerHTML = '<p style="color:var(--danger);">Erro ao buscar. Confirme que fez login.</p>';
      }
    };

    // Copia o link do fornecedor (botão "Copiar")
    window.copiarLink = async function (btn) {
      const link = btn.getAttribute('data-link') || '';
      const original = btn.textContent;
      try {
        await navigator.clipboard.writeText(link);
      } catch (e) {
        // plano B para navegadores que bloqueiam a área de transferência
        const t = document.createElement('textarea');
        t.value = link; t.style.position = 'fixed'; t.style.opacity = '0';
        document.body.appendChild(t); t.select();
        try { document.execCommand('copy'); } catch (_) {}
        document.body.removeChild(t);
      }
      btn.textContent = '✅ Copiado';
      setTimeout(() => { btn.textContent = original; }, 1500);
    };
