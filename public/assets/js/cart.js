/* Lx Shop - Tamanho + pedido (carrinho) por WhatsApp.
   Guarda o pedido no telemóvel do cliente (localStorage). Não usa servidor. */
(function () {
  // Número de WhatsApp: vem do config.js, que fica fora do Git (modelo em config.example.js)
  var WA = String((window.LX_CONFIG || {}).whatsapp || '').replace(/\D/g, '');
  var KEY = 'lx_cart_v1';
  var known = {}; // id -> dados do produto vistos nos cartões

  var SIZES_SHOES = ['36', '37', '38', '39', '40', '41', '42', '43', '44', '45'];
  var SIZES_CLOTHES = ['S', 'M', 'L', 'XL', 'XXL'];

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function money(n) { return (Number(n) || 0).toFixed(2).replace('.', ',') + ' €'; }

  function load() {
    try {
      var a = JSON.parse(localStorage.getItem(KEY) || '[]');
      return Array.isArray(a) ? a : [];
    } catch (e) { return []; }
  }
  function save(items) { try { localStorage.setItem(KEY, JSON.stringify(items)); } catch (e) {} }
  var items = load();

  function sizesFor(product) {
    var c = String(product.categoria || '').toLowerCase();
    if (c === 'calçados' || c === 'calcados') return SIZES_SHOES;
    if (c === 'roupas') return SIZES_CLOTHES;
    return [];
  }

  function imageOf(p) {
    return (p.imagens && p.imagens[0]) || p.imagem_principal || '';
  }

  /* HTML dos controlos que entram no fim de cada cartão de produto */
  // opts.chips = true: mostra os tamanhos em quadrados (página do produto); senão, lista (cartões)
  function cardControls(product, opts) {
    var chips = !!(opts && opts.chips);
    var id = String(product.id || '');
    known[id] = {
      id: id,
      nome: product.nome || 'Produto',
      preco: parseFloat(product.preco) || 0,
      ref: id.slice(0, 6),
      img: imageOf(product),
      tamanhos: sizesFor(product)
    };
    var sizes = known[id].tamanhos;
    var select = '';
    if (sizes.length && chips) {
      select = '<div class="size-label">Tamanho <span class="size-picked"></span></div>' +
        '<select class="size-select size-select-hidden" aria-label="Tamanho" tabindex="-1">' +
        '<option value="">Escolher tamanho</option>' +
        sizes.map(function (s) { return '<option value="' + esc(s) + '">' + esc(s) + '</option>'; }).join('') +
        '</select>' +
        '<div class="size-chips" role="radiogroup" aria-label="Tamanho">' +
        sizes.map(function (s) { return '<button type="button" class="size-chip" role="radio" aria-checked="false" data-size="' + esc(s) + '">' + esc(s) + '</button>'; }).join('') +
        '</div>';
    } else if (sizes.length) {
      select = '<label class="size-label">Tamanho</label>' +
        '<select class="size-select" aria-label="Tamanho">' +
        '<option value="">Escolher tamanho</option>' +
        sizes.map(function (s) { return '<option value="' + esc(s) + '">' + esc(s) + '</option>'; }).join('') +
        '</select>';
    }
    return '<div class="cart-controls" data-id="' + esc(id) + '">' + select +
      '<button type="button" class="btn-add-cart">Adicionar ao pedido</button>' +
      '<div class="cart-note">Tamanho e stock confirmados por WhatsApp antes de encomendar.</div></div>';
  }

  function count() { return items.reduce(function (n, i) { return n + i.qty; }, 0); }
  function total() { return items.reduce(function (n, i) { return n + i.qty * i.preco; }, 0); }

  /* ---------- Dados do cliente (guardados só neste telemóvel, se ele quiser) ---------- */
  var CUST_KEY = 'lx_cust_v1';
  function loadCust() {
    try { var o = JSON.parse(localStorage.getItem(CUST_KEY) || 'null'); return o && typeof o === 'object' ? o : null; } catch (e) { return null; }
  }
  function saveCust(f) { try { localStorage.setItem(CUST_KEY, JSON.stringify(f)); } catch (e) {} }
  function forgetCust() { try { localStorage.removeItem(CUST_KEY); } catch (e) {} }

  var view = 'cart';   // 'cart' | 'form' | 'done'
  var errors = {};
  var lastHref = '';
  var saved = loadCust();
  var form = {
    nome: '', metodo: 'encontro', zona: '', dia: '', rua: '', andar: '', cp: '', local: '', tel: '', obs: '',
    guardar: true
  };
  if (saved) { Object.keys(saved).forEach(function (k) { if (k in form && k !== 'obs') form[k] = saved[k]; }); }

  function validate() {
    var e = {};
    var tel = String(form.tel || '').replace(/[\s.-]/g, '').replace(/^(\+|00)351(?=\d{9}$)/, '').replace(/^\+/, '');
    if (!form.nome.trim()) e.nome = 'Indique o seu nome.';
    if (form.metodo === 'encontro') {
      if (!form.zona.trim()) e.zona = 'Indique a zona ou o ponto de encontro.';
    } else {
      if (!form.rua.trim()) e.rua = 'Indique a morada.';
      if (!/^\d{4}-\d{3}$/.test(form.cp.trim())) e.cp = 'Código postal no formato 1000-001.';
      if (!form.local.trim()) e.local = 'Indique a localidade.';
      if (!/^\d{9,15}$/.test(tel)) e.tel = 'Indique um telemóvel válido (só números).';
    }
    return e;
  }

  function buildMessage() {
    var body = 'Olá! Gostaria de encomendar:\n\n';
    items.forEach(function (i, idx) {
      body += (idx + 1) + ') ' + i.nome + (i.tamanho ? ' | Tam: ' + i.tamanho : '') +
        ' | ' + i.qty + 'x ' + money(i.preco) + ' (Ref: ' + i.ref + ')\n';
    });
    body += '\nTotal: ' + money(total()) + ' (envio grátis)\n\n';
    body += 'Nome: ' + form.nome.trim() + '\n';
    if (form.metodo === 'encontro') {
      body += 'Entrega: encontro em Lisboa (pago na entrega)\n';
      body += 'Zona: ' + form.zona.trim() + '\n';
      if (form.dia.trim()) body += 'Melhor dia/hora: ' + form.dia.trim() + '\n';
    } else {
      body += 'Entrega: em casa (pagamento antecipado)\n';
      body += 'Morada: ' + form.rua.trim() + (form.andar.trim() ? ', ' + form.andar.trim() : '') + '\n';
      body += 'Código postal: ' + form.cp.trim() + ' ' + form.local.trim() + '\n';
      body += 'Telemóvel: ' + form.tel.trim() + '\n';
    }
    if (form.obs.trim()) body += 'Observações: ' + form.obs.trim() + '\n';
    body += '\nPodem confirmar tamanhos e disponibilidade? Obrigado!';
    return 'https://wa.me/' + WA + '?text=' + encodeURIComponent(body);
  }

  /* ---------- UI ---------- */
  var fab, panel, backdrop, toast, toastTimer;

  function build() {
    fab = document.createElement('button');
    fab.type = 'button';
    fab.className = 'cart-fab hidden';
    fab.setAttribute('aria-label', 'Ver o meu pedido');
    fab.innerHTML = '<span class="cart-fab-icon">&#128722;</span> Pedido <span class="cart-fab-count">0</span>';
    fab.addEventListener('click', openPanel);

    backdrop = document.createElement('div');
    backdrop.className = 'cart-backdrop';
    backdrop.addEventListener('click', closePanel);

    panel = document.createElement('aside');
    panel.className = 'cart-panel';
    panel.setAttribute('aria-label', 'O meu pedido');
    panel.addEventListener('click', onPanelClick);
    panel.addEventListener('input', onPanelInput);

    toast = document.createElement('div');
    toast.className = 'cart-toast';
    toast.addEventListener('click', function (e) {
      if (e.target.closest('.cart-toast-btn')) { hideToast(); openPanel(); }
    });

    document.body.appendChild(fab);
    document.body.appendChild(backdrop);
    document.body.appendChild(panel);
    document.body.appendChild(toast);
    refresh();
  }

  function refresh() {
    if (!fab) return;
    var n = count();
    fab.querySelector('.cart-fab-count').textContent = n;
    fab.classList.toggle('hidden', n === 0);
    renderPanel();
  }

  function head(title, back) {
    return '<div class="cart-head">' +
      (back ? '<button type="button" class="cart-back" data-act="back" aria-label="Voltar">&larr;</button>' : '') +
      '<h3>' + title + '</h3><button type="button" class="cart-close" data-act="close" aria-label="Fechar">&times;</button></div>';
  }

  function field(id, label, opts) {
    opts = opts || {};
    var err = errors[id] ? '<div class="ck-err">' + esc(errors[id]) + '</div>' : '';
    var attrs = ' id="ck-' + id + '" data-f="' + id + '"' + (opts.type ? ' type="' + opts.type + '"' : ' type="text"') +
      (opts.auto ? ' autocomplete="' + opts.auto + '"' : '') + (opts.mode ? ' inputmode="' + opts.mode + '"' : '') +
      (opts.ph ? ' placeholder="' + esc(opts.ph) + '"' : '') + (opts.max ? ' maxlength="' + opts.max + '"' : '') + ' value="' + esc(form[id]) + '"';
    return '<div class="ck-field' + (errors[id] ? ' has-error' : '') + '"><label for="ck-' + id + '">' + label +
      (opts.optional ? ' <span class="ck-opt">(opcional)</span>' : '') + '</label><input' + attrs + '>' + err + '</div>';
  }

  function renderPanel() {
    if (!panel) return;
    if (view === 'form' && items.length) return renderForm();
    if (view === 'done') return renderDone();
    view = 'cart';
    var rows = items.map(function (i, idx) {
      return '<div class="cart-row">' +
        (i.img ? '<img src="' + esc(i.img) + '" alt="" class="cart-row-img">' : '<div class="cart-row-img"></div>') +
        '<div class="cart-row-info"><div class="cart-row-name">' + esc(i.nome) + '</div>' +
        '<div class="cart-row-meta">' + (i.tamanho ? 'Tam: ' + esc(i.tamanho) + ' &middot; ' : '') + money(i.preco) + '</div>' +
        '<div class="cart-qty"><button type="button" data-act="dec" data-i="' + idx + '" aria-label="Menos">&minus;</button>' +
        '<span>' + i.qty + '</span>' +
        '<button type="button" data-act="inc" data-i="' + idx + '" aria-label="Mais">+</button></div></div>' +
        '<button type="button" class="cart-remove" data-act="rm" data-i="' + idx + '" aria-label="Remover">&times;</button>' +
        '</div>';
    }).join('');
    panel.innerHTML = head('O meu pedido') +
      '<div class="cart-list">' + (rows || '<p class="cart-empty">Ainda não adicionou nada.</p>') + '</div>' +
      '<div class="cart-foot">' +
      '<div class="cart-total"><span>Total</span><strong>' + money(total()) + '</strong></div>' +
      '<div class="cart-ship">Envio grátis</div>' +
      '<button type="button" class="cart-send" data-act="next"' + (items.length ? '' : ' disabled') + '>Continuar</button>' +
      '<div class="cart-note">Tamanhos e stock confirmados por WhatsApp antes de encomendar.</div>' +
      '<button type="button" class="cart-clear" data-act="clear">Limpar pedido</button>' +
      '</div>';
  }

  function renderForm() {
    var enc = form.metodo === 'encontro';
    var fields = field('nome', 'Nome', { max: 60, auto: 'name' }) +
      '<div class="ck-label">Como quer receber?</div>' +
      '<div class="ck-methods" role="radiogroup">' +
      '<button type="button" class="ck-method' + (enc ? ' selected' : '') + '" role="radio" aria-checked="' + enc + '" data-act="metodo" data-m="encontro"><strong>Encontro em Lisboa</strong><span>Paga só na entrega, por MB WAY ou numerário</span></button>' +
      '<button type="button" class="ck-method' + (!enc ? ' selected' : '') + '" role="radio" aria-checked="' + (!enc) + '" data-act="metodo" data-m="casa"><strong>Receber em casa</strong><span>Envio grátis, com pagamento antecipado</span></button>' +
      '</div>';
    if (enc) {
      fields += field('zona', 'Zona ou ponto de encontro', { max: 60, ph: 'Ex.: Oriente, Saldanha, Colombo' }) +
        field('dia', 'Melhor dia e hora', { max: 40, optional: true, ph: 'Ex.: sábados à tarde' });
    } else {
      fields += '<div class="ck-info">O pagamento é feito antes do envio, por MB WAY ou transferência. Depois de confirmarmos o tamanho e a disponibilidade, enviamos os dados por WhatsApp.</div>' +
        field('rua', 'Morada', { max: 120, ph: 'Ex.: Rua das Flores, 25', auto: 'address-line1' }) +
        field('andar', 'Andar / porta', { max: 30, optional: true, auto: 'address-line2' }) +
        '<div class="ck-row">' + field('cp', 'Código postal', { max: 8, auto: 'postal-code', mode: 'numeric', ph: '1000-001' }) +
        field('local', 'Localidade', { max: 40, auto: 'address-level2' }) + '</div>' +
        field('tel', 'Telemóvel', { max: 16, type: 'tel', auto: 'tel', mode: 'tel', ph: '912 345 678' });
    }
    fields += '<div class="ck-field"><label for="ck-obs">Observações <span class="ck-opt">(opcional)</span></label>' +
      '<textarea id="ck-obs" data-f="obs" rows="2" maxlength="300">' + esc(form.obs) + '</textarea></div>' +
      '<label class="ck-check"><input type="checkbox" data-f="guardar"' + (form.guardar ? ' checked' : '') + '> Guardar os meus dados neste telemóvel para a próxima vez</label>';
    panel.innerHTML = head('Finalizar pedido', true) +
      '<div class="cart-list ck-form">' +
      '<div class="ck-summary">' + count() + (count() === 1 ? ' artigo' : ' artigos') + ' &middot; <strong>' + money(total()) + '</strong> &middot; envio grátis</div>' +
      fields + '</div>' +
      '<div class="cart-foot">' +
      '<button type="button" class="cart-send" data-act="send">Enviar pedido por WhatsApp</button>' +
      '<div class="cart-note">Vai abrir o WhatsApp com o pedido escrito. Só tem de carregar em enviar. Os seus dados não ficam guardados no site.</div></div>';
  }

  function renderDone() {
    panel.innerHTML = head('Pedido preparado') +
      '<div class="cart-list ck-done">' +
      '<div class="ck-done-icon">&#10003;</div>' +
      '<h4>Falta só enviar no WhatsApp</h4>' +
      '<p>Abrimos o WhatsApp com o seu pedido escrito. Carregue em enviar. Assim que o recebermos, confirmamos o tamanho e a disponibilidade e respondemos por lá.</p>' +
      '<a class="cart-send ck-open" target="_blank" rel="noopener noreferrer" href="' + esc(lastHref) + '">Abrir o WhatsApp outra vez</a>' +
      '</div>' +
      '<div class="cart-foot"><button type="button" class="cart-clear" data-act="finish">Já enviei: limpar o pedido</button>' +
      '<button type="button" class="cart-clear" data-act="close">Fechar e continuar a ver</button></div>';
  }

  function openPanel() { hideToast(); if (view === 'done') view = 'cart'; renderPanel(); panel.classList.add('open'); backdrop.classList.add('open'); document.body.style.overflow = 'hidden'; }
  function closePanel() { panel.classList.remove('open'); backdrop.classList.remove('open'); document.body.style.overflow = ''; }

  function onPanelInput(e) {
    var t = e.target;
    var f = t.getAttribute && t.getAttribute('data-f');
    if (!f) return;
    if (f === 'tel') {
      var v = t.value.replace(/[^\d+\s]/g, '').replace(/(?!^)\+/g, '');
      if (v !== t.value) t.value = v;
    } else if (f === 'cp') {
      var d = t.value.replace(/\D/g, '').slice(0, 7);
      var c = d.length > 4 ? d.slice(0, 4) + '-' + d.slice(4) : d;
      if (c !== t.value) t.value = c;
    }
    form[f] = t.type === 'checkbox' ? t.checked : t.value;
    if (errors[f]) {
      delete errors[f];
      var wrap = t.closest('.ck-field');
      if (wrap) { wrap.classList.remove('has-error'); var er = wrap.querySelector('.ck-err'); if (er) er.remove(); }
    }
  }

  function onPanelClick(e) {
    var b = e.target.closest('[data-act]');
    if (!b) return;
    var act = b.getAttribute('data-act');
    var i = Number(b.getAttribute('data-i'));
    if (act === 'close') return closePanel();
    if (act === 'next') { if (!items.length) return; view = 'form'; errors = {}; renderPanel(); var l = panel.querySelector('.cart-list'); if (l) l.scrollTop = 0; return; }
    if (act === 'back') { view = 'cart'; renderPanel(); return; }
    if (act === 'metodo') { form.metodo = b.getAttribute('data-m'); errors = {}; renderPanel(); return; }
    if (act === 'send') {
      errors = validate();
      var keys = Object.keys(errors);
      if (keys.length) {
        renderPanel();
        var first = panel.querySelector('.has-error input');
        if (first) { first.scrollIntoView({ block: 'center' }); first.focus(); }
        return;
      }
      if (form.guardar) saveCust(form); else forgetCust();
      lastHref = buildMessage();
      window.open(lastHref, '_blank', 'noopener');
      view = 'done';
      renderPanel();
      return;
    }
    if (act === 'finish') { items = []; save(items); view = 'cart'; form.obs = ''; refresh(); closePanel(); return; }
    if (act === 'inc' && items[i]) items[i].qty = Math.min(9, items[i].qty + 1);
    if (act === 'dec' && items[i]) { items[i].qty -= 1; if (items[i].qty <= 0) items.splice(i, 1); }
    if (act === 'rm') items.splice(i, 1);
    if (act === 'clear') items = [];
    save(items);
    refresh();
    if (!items.length) closePanel();
  }

  function showToast() {
    toast.innerHTML = 'Adicionado ao pedido <button type="button" class="cart-toast-btn">Ver pedido</button>';
    toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(hideToast, 3500);
  }
  function hideToast() { toast.classList.remove('show'); }

  function add(id, size) {
    var p = known[id];
    if (!p) return;
    for (var k = 0; k < items.length; k++) {
      if (items[k].id === id && items[k].tamanho === size) {
        items[k].qty = Math.min(9, items[k].qty + 1);
        save(items); refresh(); showToast(); return;
      }
    }
    items.push({ id: id, nome: p.nome, preco: p.preco, ref: p.ref, img: p.img, tamanho: size, qty: 1 });
    save(items); refresh(); showToast();
  }

  /* clique em "Adicionar ao pedido" (delegação: funciona em cartões criados depois) */
  document.addEventListener('click', function (e) {
    var btn = e.target.closest('.btn-add-cart');
    if (!btn) return;
    var box = btn.closest('.cart-controls');
    var id = box.getAttribute('data-id');
    var sel = box.querySelector('.size-select');
    var size = '';
    if (sel) {
      size = sel.value;
      if (!size) {
        var grp = box.querySelector('.size-chips');
        var target = grp || sel;
        target.classList.remove('shake'); void target.offsetWidth; target.classList.add('shake', 'error');
        var first = grp ? grp.querySelector('.size-chip') : sel;
        if (first && first.focus) first.focus();
        return;
      }
    }
    add(id, size);
    btn.classList.add('added');
    setTimeout(function () { btn.classList.remove('added'); }, 900);
  });
  document.addEventListener('click', function (e) {
    var chip = e.target.closest('.size-chip');
    if (!chip) return;
    var box = chip.closest('.cart-controls');
    var sel = box.querySelector('.size-select');
    var val = chip.getAttribute('data-size');
    sel.value = val;
    box.querySelectorAll('.size-chip').forEach(function (b) {
      var on = b === chip;
      b.classList.toggle('selected', on);
      b.setAttribute('aria-checked', on ? 'true' : 'false');
    });
    var grp = box.querySelector('.size-chips');
    grp.classList.remove('error', 'shake');
    var picked = box.querySelector('.size-picked');
    if (picked) picked.textContent = '· ' + val;
    box.classList.add('ready');
  });
  document.addEventListener('change', function (e) {
    var sel = e.target.closest && e.target.closest('.size-select');
    if (!sel) return;
    sel.classList.remove('error', 'shake');
    var box = sel.closest('.cart-controls');
    if (box) box.classList.toggle('ready', !!sel.value);
  });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closePanel(); });

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', build);
  else build();

  window.LxCart = { cardControls: cardControls };
})();
