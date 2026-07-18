import { db, auth, cloudinaryConfig } from "./firebase.js";
// Lógica das Abas
    window.switchTab = function (tabId) {
      document.querySelectorAll('.tab-content').forEach(tab => tab.classList.remove('active'));
      document.querySelectorAll('.tab-btn').forEach(btn => btn.classList.remove('active'));
      document.getElementById(tabId).classList.add('active');
      event.currentTarget.classList.add('active');
    };

    import { getFirestore, collection, addDoc, getDocs, doc, getDoc, deleteDoc, updateDoc, query, orderBy, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
    import { getAuth, signInWithEmailAndPassword, onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";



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
    }

    // -- CATEGORIAS --
    async function loadCategories() {
      const listEl = document.getElementById('categories-list');
      const selectEl = document.getElementById('categoria-select');
      const editSelectEl = document.getElementById('edit-categoria-select');

      try {
        const q = query(collection(db, "categorias"), orderBy("nome"));
        const snapshot = await getDocs(q);

        listEl.innerHTML = '';
        categoriesHtmlOptions = '<option value="">Selecione uma categoria...</option>';

        if (snapshot.empty) {
          listEl.innerHTML = '<p style="color:var(--text-muted)">Nenhuma categoria cadastrada.</p>';
        } else {
          snapshot.forEach(docSnap => {
            const cat = docSnap.data();
            const id = docSnap.id;

            categoriesHtmlOptions += `<option value="${cat.nome.toLowerCase()}">${cat.nome}</option>`;

            listEl.innerHTML += `
              <div class="list-item">
                <span style="font-weight:600">${cat.nome}</span>
                <button class="btn btn-danger" onclick="deleteCategory('${id}')">Remover</button>
              </div>
            `;
          });
        }

        selectEl.innerHTML = categoriesHtmlOptions;
        editSelectEl.innerHTML = categoriesHtmlOptions;

      } catch (e) {
        listEl.innerHTML = '<p class="error">Erro ao carregar categorias.</p>';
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
    async function loadProducts() {
      const listEl = document.getElementById('products-list');
      try {
        const q = query(collection(db, "produtos"), orderBy("createdAt", "desc"));
        const snapshot = await getDocs(q);

        listEl.innerHTML = '';
        if (snapshot.empty) {
          listEl.innerHTML = '<p style="color:var(--text-muted)">Nenhum produto cadastrado.</p>';
          return;
        }

        snapshot.forEach(docSnap => {
          const p = docSnap.data();
          const id = docSnap.id;
          const imgUrl = (p.imagens && p.imagens.length > 0) ? p.imagens[0] : 'https://via.placeholder.com/50';
          const qtyImgs = (p.imagens) ? p.imagens.length : 0;
          const trendingBadge = p.isTrending ? '🔥' : '';
          const supplierBtn = p.linkFornecedor ? `<a href="${p.linkFornecedor}" target="_blank" class="btn btn-info" style="text-decoration:none; display:flex; align-items:center; justify-content:center;">🔗 Fornecedor</a>` : '';

          listEl.innerHTML += `
            <div class="list-item">
              <div class="product-info">
                <img src="${imgUrl}" class="product-img">
                <div class="product-details">
                  <h3>${p.nome} ${trendingBadge}</h3>
                  <p>${p.categoria.toUpperCase()} | ${p.preco} € | ${qtyImgs} foto(s)</p>
                </div>
              </div>
              <div class="action-btns">
                ${supplierBtn}
                <button class="btn btn-info" onclick="openEditModal('${id}')">Editar</button>
                <button class="btn btn-danger" onclick="deleteProduct('${id}')">Excluir</button>
              </div>
            </div>
          `;
        });
      } catch (e) {
        listEl.innerHTML = '<p class="error">Erro ao carregar produtos.</p>';
      }
    }

    window.submitProduct = async function () {
      const nome = document.getElementById('nome').value;
      const categoria = document.getElementById('categoria-select').value;
      const preco = document.getElementById('preco').value;
      const linkFornecedor = document.getElementById('link-fornecedor').value.trim();
      const isTrending = document.getElementById('is-trending').checked;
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
          preco: parseFloat(preco),
          linkFornecedor: linkFornecedor,
          imagens: downloadURLs,
          isTrending: isTrending,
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
        await deleteDoc(doc(db, "produtos", id));
        showMsg("Produto excluído.");
        await loadProducts();
      } catch (e) {
        showMsg("Erro ao excluir produto.", true);
      }
    };

    // -- EDIÇÃO DE PRODUTOS --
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
          document.getElementById('edit-categoria-select').value = p.categoria.toLowerCase();
          document.getElementById('edit-preco').value = p.preco;
          document.getElementById('edit-link-fornecedor').value = p.linkFornecedor || '';
          document.getElementById('edit-is-trending').checked = p.isTrending || false;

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
            <img src="${url}" alt="Foto ${index}">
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
      const preco = document.getElementById('edit-preco').value;
      const linkFornecedor = document.getElementById('edit-link-fornecedor').value.trim();
      const isTrending = document.getElementById('edit-is-trending').checked;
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
          preco: parseFloat(preco),
          linkFornecedor: linkFornecedor,
          imagens: finalImagesArray,
          isTrending: isTrending
        });

        document.getElementById('edit-form').reset();
        document.getElementById('edit-overlay').classList.add('hidden');
        showMsg("Produto atualizado com sucesso!");
        await loadProducts();
      } catch (error) {
        msg.textContent = "Erro ao atualizar produto.";
      } finally {
        btn.disabled = false;
        msg.textContent = '';
      }
    };