(() => {
  'use strict';

  const STORAGE_KEYS = {
    cart: 'lankaloom_cart_v1',
    wishlist: 'lankaloom_wishlist_v1'
  };

  const state = {
    settings: null,
    categories: [],
    products: [],
    activeCategory: 'all',
    searchQuery: '',
    sortMode: 'featured',
    cart: loadJson(STORAGE_KEYS.cart, []),
    wishlist: new Set(loadJson(STORAGE_KEYS.wishlist, [])),
    promo: null // { code, discountPercent }
  };

  function loadJson(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  }

  function saveCart() {
    localStorage.setItem(STORAGE_KEYS.cart, JSON.stringify(state.cart));
  }

  function saveWishlist() {
    localStorage.setItem(STORAGE_KEYS.wishlist, JSON.stringify(Array.from(state.wishlist)));
  }

  function escapeHtml(value) {
    return String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatMoney(amount) {
    const sym = state.settings?.currencySymbol || '$';
    const num = Number(amount) || 0;
    const decimals = num % 1 === 0 ? 0 : 2;
    return `${sym}${num.toFixed(decimals)}`;
  }

  function formatMoneyExact(amount) {
    const sym = state.settings?.currencySymbol || '$';
    return `${sym}${(Number(amount) || 0).toFixed(2)}`;
  }

  function refreshIcons() {
    if (window.lucide && typeof window.lucide.createIcons === 'function') {
      window.lucide.createIcons();
    }
  }

  function showToast(message, type = 'success') {
    const container = document.getElementById('toastContainer');
    const el = document.createElement('div');
    el.className = `toast ${type === 'error' ? 'toast-error' : ''}`;
    el.textContent = message;
    container.appendChild(el);
    setTimeout(() => {
      el.classList.add('toast-out');
      setTimeout(() => el.remove(), 220);
    }, 2800);
  }

  function getCategoryLabel(slug) {
    const found = state.categories.find((c) => c.slug === slug);
    return found ? found.name : slug;
  }

  // Render Site Details from Backend Settings
  function renderSiteDetails() {
    const s = state.settings;
    if (!s) return;

    // SEO
    document.title = s.seo?.title || s.brandName;
    const metaDesc = document.querySelector('meta[name="description"]');
    if (metaDesc && s.seo?.description) {
      metaDesc.setAttribute('content', s.seo.description);
    }

    // Brand name
    ['headerBrandName', 'mobileBrandName', 'footerBrandName'].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.textContent = s.brandName;
    });

    // Announcement bar
    const annBar = document.getElementById('announcementBar');
    const annText = document.getElementById('announcementText');
    if (s.announcementEnabled && s.announcementText) {
      let html = escapeHtml(s.announcementText);
      if (s.promoCode) {
        const code = escapeHtml(s.promoCode);
        html = html.replace(
          new RegExp(code.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g'),
          `<span class="announcement-code">${code}</span>`
        );
      }
      annText.innerHTML = html;
      annBar.classList.remove('hidden');
    } else {
      annBar.classList.add('hidden');
    }

    // Hero
    document.getElementById('heroEyebrow').textContent = s.hero?.eyebrow || '';
    document.getElementById('heroHeadline').textContent = s.hero?.headline || '';
    document.getElementById('heroSubtitle').textContent = s.hero?.subtitle || '';
    document.getElementById('heroPrimaryCtaLabel').textContent = s.hero?.primaryCtaLabel || 'Shop Collection';
    const heroPromoBtn = document.getElementById('heroPromoBtn');
    if (s.promoCode && Number(s.promoDiscountPercent) > 0) {
      heroPromoBtn.classList.remove('hidden');
      document.getElementById('heroSecondaryCtaLabel').textContent =
        s.hero?.secondaryCtaLabel || `Copy ${s.promoCode}`;
    } else {
      heroPromoBtn.classList.add('hidden');
    }

    const heroImg = document.getElementById('heroImage');
    if (s.hero?.imageUrl) {
      heroImg.src = s.hero.imageUrl;
      heroImg.alt = `${s.brandName} featured collection`;
    }

    const capCard = document.getElementById('heroCaptionCard');
    if (s.hero?.imageCaption) {
      document.getElementById('heroImageCaption').textContent = s.hero.imageCaption;
      capCard.classList.remove('hidden');
    } else {
      capCard.classList.add('hidden');
    }

    const statsEl = document.getElementById('heroStats');
    const stats = Array.isArray(s.hero?.stats) ? s.hero.stats : [];
    statsEl.innerHTML = stats
      .map(
        (st) => `
        <div>
          <p class="hero-stat-value">${escapeHtml(st.value)}</p>
          <p class="hero-stat-label">${escapeHtml(st.label)}</p>
        </div>`
      )
      .join('');

    // Story / Philosophy
    document.getElementById('storyEyebrow').textContent = s.story?.eyebrow || '';
    document.getElementById('storyHeadline').textContent = s.story?.headline || '';
    document.getElementById('storyBody').textContent = s.story?.body || '';
    if (s.story?.imageUrl) {
      document.getElementById('storyImage').src = s.story.imageUrl;
    }

    const pillarsEl = document.getElementById('storyPillars');
    const pillars = Array.isArray(s.story?.pillars) ? s.story.pillars : [];
    pillarsEl.innerHTML = pillars
      .map(
        (p) => `
        <div>
          <h3 class="pillar-title">${escapeHtml(p.title)}</h3>
          <p class="pillar-desc">${escapeHtml(p.description)}</p>
        </div>`
      )
      .join('');

    // Footer & Contact
    document.getElementById('footerTagline').textContent = s.tagline || '';
    const emailEl = document.getElementById('footerEmail');
    emailEl.textContent = s.contact?.email || '';
    emailEl.href = s.contact?.email ? `mailto:${s.contact.email}` : '#';
    document.getElementById('footerPhone').textContent = s.contact?.phone || '';
    document.getElementById('footerAddress').textContent = s.contact?.address || '';
    document.getElementById('footerHours').textContent = s.contact?.hours || '';
    document.getElementById('mobileContactEmail').textContent = s.contact?.email || '';
    document.getElementById('mobileContactPhone').textContent = s.contact?.phone || '';
    document.getElementById('footerCopyright').textContent = s.footer?.copyright || '';
    document.getElementById('footerNote').textContent = s.footer?.note || '';

    const socialMap = [
      { key: 'instagram', icon: 'instagram', label: 'Instagram' },
      { key: 'facebook', icon: 'facebook', label: 'Facebook' },
      { key: 'whatsapp', icon: 'message-circle', label: 'WhatsApp' },
      { key: 'twitter', icon: 'twitter', label: 'X / Twitter' }
    ];
    document.getElementById('footerSocials').innerHTML = socialMap
      .filter((item) => s.social?.[item.key])
      .map(
        (item) => `
        <a class="social-chip" href="${escapeHtml(s.social[item.key])}" target="_blank" rel="noopener noreferrer" aria-label="${item.label}">
          <i data-lucide="${item.icon}" width="16" height="16"></i>
        </a>`
      )
      .join('');

    // Footer Categories
    document.getElementById('footerCategories').innerHTML = state.categories
      .map(
        (c) => `<li><a href="#catalog" data-footer-cat="${escapeHtml(c.slug)}">${escapeHtml(c.name)}</a></li>`
      )
      .join('');

    // Promo input hint
    const promoInput = document.getElementById('promoInput');
    promoInput.placeholder = s.promoCode ? `Promo code (try ${s.promoCode})` : 'Promo code';
  }

  function renderCategories() {
    const container = document.getElementById('categoryTabs');
    const tabs = [{ slug: 'all', name: 'All Products' }, ...state.categories];
    container.innerHTML = tabs
      .map(
        (c) => `
        <button type="button" role="tab" aria-selected="${state.activeCategory === c.slug}" data-cat="${escapeHtml(c.slug)}" class="cat-tab ${state.activeCategory === c.slug ? 'active' : ''}">
          ${escapeHtml(c.name)}
        </button>`
      )
      .join('');
  }

  function getFilteredProducts() {
    let list = [...state.products];

    if (state.activeCategory !== 'all') {
      list = list.filter((p) => p.category === state.activeCategory);
    }

    const q = state.searchQuery.trim().toLowerCase();
    if (q) {
      list = list.filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          (p.shortDescription || '').toLowerCase().includes(q) ||
          (p.badge || '').toLowerCase().includes(q) ||
          getCategoryLabel(p.category).toLowerCase().includes(q)
      );
    }

    switch (state.sortMode) {
      case 'low':
        list.sort((a, b) => a.price - b.price);
        break;
      case 'high':
        list.sort((a, b) => b.price - a.price);
        break;
      case 'rating':
        list.sort((a, b) => (b.rating || 0) - (a.rating || 0));
        break;
      case 'newest':
        list.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
        break;
      default:
        list.sort((a, b) => Number(Boolean(b.featured)) - Number(Boolean(a.featured)));
        break;
    }

    return list;
  }

  function renderProducts() {
    const grid = document.getElementById('productGrid');
    const list = getFilteredProducts();
    const meta = document.getElementById('resultsMeta');
    meta.textContent = `${list.length} ${list.length === 1 ? 'item' : 'items'}`;

    if (list.length === 0) {
      grid.innerHTML = `
        <div class="empty-state">
          <i data-lucide="search-x" width="32" height="32" style="color:var(--ink-muted)"></i>
          <h3>No matching items found</h3>
          <p>Try clearing your search query or switching to a different category.</p>
          <button type="button" class="btn btn-outline btn-sm" id="resetFiltersBtn">Reset Filters</button>
        </div>`;
      refreshIcons();
      return;
    }

    grid.innerHTML = list
      .map((p) => {
        const wished = state.wishlist.has(p.id);
        const outOfStock = p.stock <= 0;
        const lowStock = p.stock > 0 && p.stock <= 5;
        const badgeText = outOfStock ? 'Out of Stock' : p.badge;

        return `
        <article class="product-card" data-product-id="${escapeHtml(p.id)}">
          <div class="product-media" data-quickview="${escapeHtml(p.id)}">
            <img src="${escapeHtml(p.imageUrl)}" alt="${escapeHtml(p.name)}" loading="lazy" />
            ${badgeText ? `<span class="product-badge ${outOfStock ? 'is-out' : ''}">${escapeHtml(badgeText)}</span>` : ''}
            <button type="button" class="product-wish-btn ${wished ? 'wished' : ''}" data-wish="${escapeHtml(p.id)}" aria-label="${wished ? 'Remove from saved' : 'Save item'}">
              <i data-lucide="heart" width="17" height="17"></i>
            </button>
            <span class="product-quick-pill">Quick View</span>
          </div>
          <div class="product-body">
            <div class="product-meta-row">
              <span>${escapeHtml(getCategoryLabel(p.category))}</span>
              <span class="product-rating">★ ${Number(p.rating || 4.8).toFixed(1)}</span>
            </div>
            <h3 class="product-title" data-quickview="${escapeHtml(p.id)}">${escapeHtml(p.name)}</h3>
            <p class="product-desc">${escapeHtml(p.shortDescription || '')}</p>
            ${lowStock ? `<p class="stock-note">Only ${p.stock} left in stock</p>` : ''}
            <div class="product-footer">
              <div class="price-group">
                <span class="price-current">${formatMoney(p.price)}</span>
                ${p.compareAtPrice && p.compareAtPrice > p.price ? `<span class="price-compare">${formatMoney(p.compareAtPrice)}</span>` : ''}
              </div>
              <button type="button" class="btn ${outOfStock ? 'btn-outline' : 'btn-dark'} btn-sm" data-add="${escapeHtml(p.id)}" ${outOfStock ? 'disabled' : ''}>
                ${outOfStock ? 'Sold Out' : 'Add to Bag'}
              </button>
            </div>
          </div>
        </article>`;
      })
      .join('');

    refreshIcons();
  }

  function calculateTotals() {
    let subtotal = 0;
    for (const item of state.cart) {
      const product = state.products.find((p) => p.id === item.id);
      if (product) subtotal += Number(product.price) * item.qty;
    }

    const discountPercent = state.promo?.discountPercent || 0;
    const discount = Number(((subtotal * discountPercent) / 100).toFixed(2));
    const afterDiscount = Math.max(0, subtotal - discount);
    const threshold = Number(state.settings?.freeShippingThreshold) || 0;
    const flatRate = Number(state.settings?.shippingFlatRate) || 0;
    const shipping = subtotal === 0 ? 0 : threshold > 0 && afterDiscount >= threshold ? 0 : flatRate;
    const total = Number((afterDiscount + shipping).toFixed(2));

    return { subtotal, discount, shipping, total, threshold, afterDiscount };
  }

  function renderCart() {
    // Prune items no longer active/present
    state.cart = state.cart.filter((entry) => state.products.some((p) => p.id === entry.id));
    saveCart();

    const totalQty = state.cart.reduce((sum, item) => sum + item.qty, 0);
    document.getElementById('cartCount').textContent = totalQty;

    const itemsEl = document.getElementById('cartItems');
    const checkoutBtn = document.getElementById('checkoutOpenBtn');

    if (state.cart.length === 0) {
      itemsEl.innerHTML = `
        <div style="text-align:center;padding:48px 16px;color:var(--ink-muted);">
          <i data-lucide="shopping-bag" width="32" height="32" style="margin-bottom:10px;opacity:0.5;"></i>
          <p style="margin:0;font-weight:600;color:var(--ink);">Your bag is empty</p>
          <p style="margin:6px 0 0;font-size:13.5px;">Add essentials from the collection to begin.</p>
        </div>`;
      checkoutBtn.disabled = true;
    } else {
      checkoutBtn.disabled = false;
      itemsEl.innerHTML = state.cart
        .map((item) => {
          const p = state.products.find((x) => x.id === item.id);
          if (!p) return '';
          return `
          <div class="cart-item">
            <img class="cart-item-img" src="${escapeHtml(p.imageUrl)}" alt="${escapeHtml(p.name)}" />
            <div class="cart-item-info">
              <p class="cart-item-title">${escapeHtml(p.name)}</p>
              <p class="cart-item-price">${formatMoneyExact(p.price)} each</p>
              <div class="cart-item-controls">
                <div class="qty-stepper">
                  <button type="button" data-dec="${escapeHtml(p.id)}" aria-label="Decrease quantity">−</button>
                  <span>${item.qty}</span>
                  <button type="button" data-inc="${escapeHtml(p.id)}" aria-label="Increase quantity">+</button>
                </div>
                <button type="button" class="icon-btn" style="width:30px;height:30px;" data-remove="${escapeHtml(p.id)}" aria-label="Remove item">
                  <i data-lucide="trash-2" width="15" height="15"></i>
                </button>
              </div>
            </div>
          </div>`;
        })
        .join('');
    }

    const totals = calculateTotals();
    document.getElementById('subtotalText').textContent = formatMoneyExact(totals.subtotal);
    const discountRow = document.getElementById('discountRow');
    if (totals.discount > 0 && state.promo) {
      discountRow.classList.remove('hidden');
      document.getElementById('discountLabel').textContent = `Discount (${state.promo.code} -${state.promo.discountPercent}%)`;
      document.getElementById('discountText').textContent = `-${formatMoneyExact(totals.discount)}`;
    } else {
      discountRow.classList.add('hidden');
    }

    document.getElementById('shippingText').textContent =
      totals.subtotal === 0 ? formatMoneyExact(0) : totals.shipping === 0 ? 'Free' : formatMoneyExact(totals.shipping);
    document.getElementById('totalText').textContent = formatMoneyExact(totals.total);
    document.getElementById('checkoutTotalText').textContent = formatMoneyExact(totals.total);

    // Free shipping meter
    const meter = document.getElementById('shippingMeter');
    if (totals.threshold > 0 && state.cart.length > 0) {
      meter.classList.remove('hidden');
      const remaining = Math.max(0, totals.threshold - totals.afterDiscount);
      const pct = Math.min(100, (totals.afterDiscount / totals.threshold) * 100);
      document.getElementById('shippingFill').style.width = `${pct}%`;
      document.getElementById('shippingMeterText').textContent =
        remaining === 0
          ? 'You have unlocked free worldwide shipping!'
          : `Add ${formatMoneyExact(remaining)} more for free shipping`;
    } else {
      meter.classList.add('hidden');
    }

    refreshIcons();
  }

  function renderWishlist() {
    // Keep only valid active product IDs
    const validIds = new Set(state.products.map((p) => p.id));
    for (const id of state.wishlist) {
      if (!validIds.has(id)) state.wishlist.delete(id);
    }
    saveWishlist();

    const countBadge = document.getElementById('wishlistCount');
    countBadge.textContent = state.wishlist.size;
    countBadge.classList.toggle('hidden', state.wishlist.size === 0);

    const listEl = document.getElementById('wishlistItems');
    if (state.wishlist.size === 0) {
      listEl.innerHTML = `
        <div style="text-align:center;padding:48px 16px;color:var(--ink-muted);">
          <i data-lucide="heart" width="32" height="32" style="margin-bottom:10px;opacity:0.5;"></i>
          <p style="margin:0;font-weight:600;color:var(--ink);">No saved items yet</p>
          <p style="margin:6px 0 0;font-size:13.5px;">Tap the heart icon on any piece to keep it here.</p>
        </div>`;
      refreshIcons();
      return;
    }

    listEl.innerHTML = Array.from(state.wishlist)
      .map((id) => {
        const p = state.products.find((x) => x.id === id);
        if (!p) return '';
        return `
        <div class="cart-item">
          <img class="cart-item-img" src="${escapeHtml(p.imageUrl)}" alt="${escapeHtml(p.name)}" />
          <div class="cart-item-info">
            <p class="cart-item-title">${escapeHtml(p.name)}</p>
            <p class="cart-item-price">${formatMoneyExact(p.price)}</p>
            <div class="cart-item-controls">
              <button type="button" class="btn btn-dark btn-sm" data-move-to-cart="${escapeHtml(p.id)}" ${p.stock <= 0 ? 'disabled' : ''}>
                ${p.stock <= 0 ? 'Sold Out' : 'Move to Bag'}
              </button>
              <button type="button" class="icon-btn" style="width:30px;height:30px;" data-unwish="${escapeHtml(p.id)}" aria-label="Remove saved item">
                <i data-lucide="x" width="16" height="16"></i>
              </button>
            </div>
          </div>
        </div>`;
      })
      .join('');

    refreshIcons();
  }

  function addToCart(productId) {
    const product = state.products.find((p) => p.id === productId);
    if (!product || product.stock <= 0) {
      showToast('This item is currently out of stock.', 'error');
      return;
    }
    const existing = state.cart.find((c) => c.id === productId);
    if (existing) {
      if (existing.qty >= product.stock) {
        showToast(`Maximum available stock (${product.stock}) reached.`, 'error');
        return;
      }
      existing.qty += 1;
    } else {
      state.cart.push({ id: productId, qty: 1 });
    }
    renderCart();
    showToast(`Added "${product.name}" to your bag`);
  }

  function toggleWishlist(productId) {
    if (state.wishlist.has(productId)) {
      state.wishlist.delete(productId);
      showToast('Removed from saved items');
    } else {
      state.wishlist.add(productId);
      showToast('Saved to wishlist');
    }
    renderProducts();
    renderWishlist();
  }

  function openLayer(id) {
    const el = document.getElementById(id);
    if (!el) return;
    el.classList.add('open');
    el.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';
  }

  function closeLayer(id) {
    const el = document.getElementById(id);
    if (!el) return;
    el.classList.remove('open');
    el.setAttribute('aria-hidden', 'true');
    const anyOpen = document.querySelector('.drawer-overlay.open, .modal-overlay.open, .mobile-nav-panel.open');
    if (!anyOpen) document.body.style.overflow = '';
  }

  function openQuickView(productId) {
    const p = state.products.find((x) => x.id === productId);
    if (!p) return;
    const wished = state.wishlist.has(p.id);
    const outOfStock = p.stock <= 0;
    const specs = Array.isArray(p.specs) && p.specs.length > 0 ? p.specs : [];

    document.getElementById('quickViewContent').innerHTML = `
      <div class="quickview-media">
        <img src="${escapeHtml(p.imageUrl)}" alt="${escapeHtml(p.name)}" />
      </div>
      <div class="quickview-content">
        <div class="product-meta-row">
          <span>${escapeHtml(getCategoryLabel(p.category))}</span>
          <span class="product-rating">★ ${Number(p.rating || 4.8).toFixed(1)} (${p.reviewsCount || 0})</span>
        </div>
        <h2 id="qvTitle" class="quickview-title">${escapeHtml(p.name)}</h2>
        <div class="price-group">
          <span class="price-current" style="font-size:24px;">${formatMoney(p.price)}</span>
          ${p.compareAtPrice && p.compareAtPrice > p.price ? `<span class="price-compare" style="font-size:15px;">${formatMoney(p.compareAtPrice)}</span>` : ''}
        </div>
        <p class="quickview-desc">${escapeHtml(p.description || p.shortDescription || '')}</p>
        ${
          specs.length
            ? `<ul class="specs-list">${specs.map((sp) => `<li>${escapeHtml(sp)}</li>`).join('')}</ul>`
            : ''
        }
        <p style="margin:0;font-size:12.5px;font-weight:600;color:${outOfStock ? 'var(--danger)' : 'var(--accent)'};">
          ${outOfStock ? 'Currently out of stock' : `In stock — ${p.stock} available`}
        </p>
        <div class="quickview-actions">
          <button type="button" class="btn btn-primary btn-lg" style="flex:1;" data-qv-add="${escapeHtml(p.id)}" ${outOfStock ? 'disabled' : ''}>
            ${outOfStock ? 'Sold Out' : 'Add to Bag'}
          </button>
          <button type="button" class="btn btn-outline btn-lg" data-qv-wish="${escapeHtml(p.id)}" aria-label="Toggle wishlist">
            <i data-lucide="heart" width="18" height="18" ${wished ? 'style="fill:var(--danger);color:var(--danger)"' : ''}></i>
          </button>
        </div>
      </div>`;
    refreshIcons();
    openLayer('quickViewModal');
  }

  async function fetchStorefront() {
    try {
      const res = await fetch('/api/storefront');
      if (!res.ok) throw new Error('Failed to load storefront');
      const data = await res.json();
      state.settings = data.settings;
      state.categories = data.categories || [];
      state.products = data.products || [];

      if (state.activeCategory !== 'all' && !state.categories.some((c) => c.slug === state.activeCategory)) {
        state.activeCategory = 'all';
      }

      renderSiteDetails();
      renderCategories();
      renderProducts();
      renderCart();
      renderWishlist();
    } catch (err) {
      document.getElementById('productGrid').innerHTML = `
        <div class="empty-state">
          <h3>Unable to load catalog</h3>
          <p>Please check that the LankaLoom backend server is running and refresh the page.</p>
          <button type="button" class="btn btn-primary btn-sm" onclick="location.reload()">Retry</button>
        </div>`;
    }
  }

  function bindEvents() {
    // Synced desktop & mobile search
    const dSearch = document.getElementById('desktopSearchInput');
    const mSearch = document.getElementById('mobileSearchInput');
    const handleSearch = (val) => {
      state.searchQuery = val;
      if (dSearch.value !== val) dSearch.value = val;
      if (mSearch.value !== val) mSearch.value = val;
      renderProducts();
    };
    dSearch.addEventListener('input', (e) => handleSearch(e.target.value));
    mSearch.addEventListener('input', (e) => handleSearch(e.target.value));

    // Category tabs
    document.getElementById('categoryTabs').addEventListener('click', (e) => {
      const tab = e.target.closest('[data-cat]');
      if (!tab) return;
      state.activeCategory = tab.getAttribute('data-cat');
      renderCategories();
      renderProducts();
    });

    // Footer category shortcuts
    document.getElementById('footerCategories').addEventListener('click', (e) => {
      const link = e.target.closest('[data-footer-cat]');
      if (!link) return;
      state.activeCategory = link.getAttribute('data-footer-cat');
      renderCategories();
      renderProducts();
    });

    // Sort
    document.getElementById('sortSelect').addEventListener('change', (e) => {
      state.sortMode = e.target.value;
      renderProducts();
    });

    // Product grid delegation
    document.getElementById('productGrid').addEventListener('click', (e) => {
      const resetBtn = e.target.closest('#resetFiltersBtn');
      if (resetBtn) {
        state.activeCategory = 'all';
        handleSearch('');
        renderCategories();
        return;
      }
      const addBtn = e.target.closest('[data-add]');
      if (addBtn) {
        addToCart(addBtn.getAttribute('data-add'));
        return;
      }
      const wishBtn = e.target.closest('[data-wish]');
      if (wishBtn) {
        toggleWishlist(wishBtn.getAttribute('data-wish'));
        return;
      }
      const qvTrigger = e.target.closest('[data-quickview]');
      if (qvTrigger) {
        openQuickView(qvTrigger.getAttribute('data-quickview'));
      }
    });

    // Quick view actions
    document.getElementById('quickViewContent').addEventListener('click', (e) => {
      const addBtn = e.target.closest('[data-qv-add]');
      if (addBtn) {
        addToCart(addBtn.getAttribute('data-qv-add'));
        closeLayer('quickViewModal');
        openLayer('cartDrawer');
        return;
      }
      const wishBtn = e.target.closest('[data-qv-wish]');
      if (wishBtn) {
        const id = wishBtn.getAttribute('data-qv-wish');
        toggleWishlist(id);
        openQuickView(id);
      }
    });

    // Hero promo copy
    document.getElementById('heroPromoBtn').addEventListener('click', () => {
      const code = state.settings?.promoCode;
      if (!code) return;
      if (navigator.clipboard) {
        navigator.clipboard.writeText(code).catch(() => {});
      }
      document.getElementById('promoInput').value = code;
      showToast(`Code ${code} copied to clipboard`);
    });

    // Cart controls
    document.getElementById('cartItems').addEventListener('click', (e) => {
      const inc = e.target.closest('[data-inc]');
      const dec = e.target.closest('[data-dec]');
      const rem = e.target.closest('[data-remove]');
      if (inc) {
        const id = inc.getAttribute('data-inc');
        const item = state.cart.find((c) => c.id === id);
        const prod = state.products.find((p) => p.id === id);
        if (item && prod) {
          if (item.qty >= prod.stock) {
            showToast(`Only ${prod.stock} available in stock.`, 'error');
            return;
          }
          item.qty += 1;
          renderCart();
        }
      } else if (dec) {
        const id = dec.getAttribute('data-dec');
        const idx = state.cart.findIndex((c) => c.id === id);
        if (idx > -1) {
          state.cart[idx].qty -= 1;
          if (state.cart[idx].qty <= 0) state.cart.splice(idx, 1);
          renderCart();
        }
      } else if (rem) {
        const id = rem.getAttribute('data-remove');
        state.cart = state.cart.filter((c) => c.id !== id);
        renderCart();
      }
    });

    // Wishlist drawer controls
    document.getElementById('wishlistItems').addEventListener('click', (e) => {
      const move = e.target.closest('[data-move-to-cart]');
      const unwish = e.target.closest('[data-unwish]');
      if (move) {
        const id = move.getAttribute('data-move-to-cart');
        addToCart(id);
        closeLayer('wishlistDrawer');
        openLayer('cartDrawer');
      } else if (unwish) {
        toggleWishlist(unwish.getAttribute('data-unwish'));
      }
    });

    // Promo apply via backend validation
    document.getElementById('applyPromoBtn').addEventListener('click', async () => {
      const code = document.getElementById('promoInput').value.trim().toUpperCase();
      if (!code) {
        state.promo = null;
        renderCart();
        return;
      }
      try {
        const res = await fetch('/api/promo/validate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ code })
        });
        const data = await res.json();
        if (!res.ok || !data.valid) {
          state.promo = null;
          renderCart();
          showToast(data.error || 'Invalid promo code', 'error');
          return;
        }
        state.promo = { code: data.code, discountPercent: data.discountPercent };
        renderCart();
        showToast(`${data.discountPercent}% discount applied!`);
      } catch {
        showToast('Could not validate promo code.', 'error');
      }
    });

    // Drawer & Modal triggers
    document.getElementById('cartOpenBtn').addEventListener('click', () => openLayer('cartDrawer'));
    document.getElementById('cartCloseBtn').addEventListener('click', () => closeLayer('cartDrawer'));
    document.getElementById('cartBackdrop').addEventListener('click', () => closeLayer('cartDrawer'));

    document.getElementById('wishlistOpenBtn').addEventListener('click', () => openLayer('wishlistDrawer'));
    document.getElementById('wishlistCloseBtn').addEventListener('click', () => closeLayer('wishlistDrawer'));
    document.getElementById('wishlistBackdrop').addEventListener('click', () => closeLayer('wishlistDrawer'));

    document.getElementById('quickViewCloseBtn').addEventListener('click', () => closeLayer('quickViewModal'));
    document.getElementById('quickViewBackdrop').addEventListener('click', () => closeLayer('quickViewModal'));

    document.getElementById('mobileMenuOpenBtn').addEventListener('click', () => openLayer('mobileNavPanel'));
    document.getElementById('mobileMenuCloseBtn').addEventListener('click', () => closeLayer('mobileNavPanel'));
    document.getElementById('mobileNavBackdrop').addEventListener('click', () => closeLayer('mobileNavPanel'));
    document.querySelectorAll('[data-mobile-nav]').forEach((a) => {
      a.addEventListener('click', () => closeLayer('mobileNavPanel'));
    });

    // Checkout modal
    document.getElementById('checkoutOpenBtn').addEventListener('click', () => {
      document.getElementById('checkoutFormView').classList.remove('hidden');
      document.getElementById('checkoutSuccessView').classList.add('hidden');
      closeLayer('cartDrawer');
      openLayer('checkoutModal');
    });
    document.getElementById('checkoutCloseBtn').addEventListener('click', () => closeLayer('checkoutModal'));
    document.getElementById('checkoutBackdrop').addEventListener('click', () => closeLayer('checkoutModal'));

    document.getElementById('checkoutForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const form = e.currentTarget;
      const submitBtn = document.getElementById('checkoutSubmitBtn');
      const formData = new FormData(form);
      const payload = {
        customer: {
          name: formData.get('name'),
          email: formData.get('email'),
          phone: formData.get('phone'),
          city: formData.get('city'),
          address: formData.get('address')
        },
        paymentMethod: formData.get('paymentMethod'),
        promoCode: state.promo?.code || null,
        items: state.cart.map((c) => ({ id: c.id, qty: c.qty }))
      };

      submitBtn.disabled = true;
      submitBtn.textContent = 'Placing order...';
      try {
        const res = await fetch('/api/orders', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        const data = await res.json();
        if (!res.ok) {
          showToast(data.error || 'Could not place order.', 'error');
          return;
        }

        const order = data.order;
        state.cart = [];
        state.promo = null;
        document.getElementById('promoInput').value = '';
        form.reset();

        document.getElementById('checkoutFormView').classList.add('hidden');
        const successEl = document.getElementById('checkoutSuccessView');
        successEl.innerHTML = `
          <div class="confirm-circle">
            <i data-lucide="check" width="28" height="28"></i>
          </div>
          <h2 style="margin:0;font-family:var(--font-serif);font-size:28px;font-weight:500;">Thank you, ${escapeHtml(order.customer.name)}</h2>
          <p style="margin:8px 0 0;font-size:14px;color:var(--ink-secondary);">Your order has been received and saved in the store admin panel.</p>
          <div class="confirm-order-id">Order #${escapeHtml(order.id)} · ${formatMoneyExact(order.total)}</div>
          <div>
            <button type="button" class="btn btn-primary" id="doneOrderBtn">Continue Shopping</button>
          </div>`;
        successEl.classList.remove('hidden');
        document.getElementById('doneOrderBtn').addEventListener('click', () => closeLayer('checkoutModal'));
        refreshIcons();

        // Reload live stock counts from backend
        await fetchStorefront();
        showToast(`Order ${order.id} placed!`);
      } catch {
        showToast('Network error while placing order.', 'error');
      } finally {
        submitBtn.disabled = false;
        submitBtn.textContent = 'Place Order';
      }
    });

    // Escape closes active overlays
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        ['checkoutModal', 'quickViewModal', 'cartDrawer', 'wishlistDrawer', 'mobileNavPanel'].forEach(closeLayer);
      }
    });
  }

  document.addEventListener('DOMContentLoaded', () => {
    refreshIcons();
    bindEvents();
    fetchStorefront();
  });
})();
