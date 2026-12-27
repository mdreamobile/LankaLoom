(() => {
  'use strict';

  const ORDER_STATUSES = ['Pending', 'Processing', 'Shipped', 'Delivered', 'Cancelled'];

  const state = {
    authenticated: false,
    admin: null,
    section: 'overview',
    pageTab: 'brand',
    products: [],
    categories: [],
    settings: null,
    settingsDraft: null,
    categoriesDraft: [],
    settingsDirty: false,
    orders: [],
    orderStatusFilter: 'all',
    overview: null,
    productSearch: '',
    productCategoryFilter: 'all',
    productStatusFilter: 'all',
    deleteTargetId: null
  };

  function escapeHtml(value) {
    return String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function deepClone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function money(amount) {
    const sym = state.settings?.currencySymbol || state.overview?.currencySymbol || '$';
    const n = Number(amount) || 0;
    return `${sym}${n.toFixed(n % 1 === 0 ? 0 : 2)}`;
  }

  function moneyExact(amount) {
    const sym = state.settings?.currencySymbol || state.overview?.currencySymbol || '$';
    return `${sym}${(Number(amount) || 0).toFixed(2)}`;
  }

  function formatDate(iso) {
    if (!iso) return '';
    try {
      return new Date(iso).toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric'
      });
    } catch {
      return iso;
    }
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

  async function api(url, options = {}) {
    const headers = { ...(options.headers || {}) };
    if (options.body && !(options.body instanceof FormData)) {
      headers['Content-Type'] = 'application/json';
    }
    const res = await fetch(url, {
      credentials: 'same-origin',
      ...options,
      headers
    });
    if (res.status === 401 && url !== '/api/auth/login') {
      showLogin();
      throw new Error('Session expired. Please sign in again.');
    }
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || `Request failed (${res.status})`);
    }
    return data;
  }

  async function uploadImageFile(file) {
    const form = new FormData();
    form.append('image', file);
    const data = await api('/api/admin/upload', { method: 'POST', body: form });
    return data.url;
  }

  function getCategoryName(slug) {
    return state.categories.find((c) => c.slug === slug)?.name || slug;
  }

  function updateSidebarBadges() {
    document.getElementById('navProductsCount').textContent = state.products.length;
    const pending = state.orders.filter((o) => o.status === 'Pending').length;
    const ordBadge = document.getElementById('navOrdersCount');
    ordBadge.textContent = pending;
    ordBadge.classList.toggle('hidden', pending === 0);
  }

  function setDirty(flag) {
    state.settingsDirty = flag;
    const show = flag && state.section === 'pages';
    document.getElementById('stickySaveBar').classList.toggle('hidden', !show);
  }

  // ===========================================================================
  // AUTH & BOOT
  // ===========================================================================

  function showLogin() {
    state.authenticated = false;
    document.getElementById('loginView').classList.remove('hidden');
    document.getElementById('adminApp').classList.add('hidden');
    document.getElementById('stickySaveBar').classList.add('hidden');
    refreshIcons();
  }

  function showApp() {
    state.authenticated = true;
    document.getElementById('loginView').classList.add('hidden');
    document.getElementById('adminApp').classList.remove('hidden');
    document.getElementById('sidebarAdminName').textContent = state.admin?.name || 'Store Owner';
    document.getElementById('sidebarAdminEmail').textContent = state.admin?.email || '';
    refreshIcons();
  }

  async function loadAllData() {
    const [overviewRes, productsRes, settingsRes, ordersRes] = await Promise.all([
      api('/api/admin/overview'),
      api('/api/admin/products'),
      api('/api/admin/settings'),
      api('/api/admin/orders')
    ]);
    state.overview = overviewRes;
    state.products = productsRes.products || [];
    state.categories = settingsRes.categories || productsRes.categories || [];
    state.settings = settingsRes.settings;
    state.orders = ordersRes.orders || [];

    if (!state.settingsDirty) {
      state.settingsDraft = deepClone(state.settings);
      state.categoriesDraft = deepClone(state.categories);
    }

    document.getElementById('sidebarBrandName').textContent = state.settings?.brandName || 'LankaLoom';
    updateSidebarBadges();
    renderCurrentSection();
  }

  async function checkSession() {
    try {
      const me = await api('/api/auth/me');
      if (me.authenticated) {
        state.admin = me.admin;
        showApp();
        await loadAllData();
      } else {
        showLogin();
      }
    } catch {
      showLogin();
    }
  }

  // ===========================================================================
  // NAVIGATION
  // ===========================================================================

  const SECTION_TITLES = {
    overview: 'Overview',
    products: 'Products',
    pages: 'Page Details',
    orders: 'Orders',
    account: 'Account Settings'
  };

  function closeSidebar() {
    document.getElementById('adminSidebar').classList.remove('open');
    document.getElementById('sidebarBackdrop').classList.remove('open');
  }

  function switchSection(section) {
    state.section = section;
    document.getElementById('topbarTitle').textContent = SECTION_TITLES[section] || 'Admin';
    document.querySelectorAll('.sidebar-item[data-section]').forEach((btn) => {
      btn.classList.toggle('active', btn.getAttribute('data-section') === section);
    });
    ['overview', 'products', 'pages', 'orders', 'account'].forEach((id) => {
      document.getElementById(`section-${id}`).classList.toggle('hidden', id !== section);
    });
    document.getElementById('stickySaveBar').classList.toggle('hidden', !(state.settingsDirty && section === 'pages'));
    closeSidebar();
    renderCurrentSection();
  }

  function renderCurrentSection() {
    switch (state.section) {
      case 'overview':
        renderOverview();
        break;
      case 'products':
        renderProductsSection();
        break;
      case 'pages':
        renderPagesSection();
        break;
      case 'orders':
        renderOrdersSection();
        break;
      case 'account':
        renderAccountSection();
        break;
    }
    refreshIcons();
  }

  // ===========================================================================
  // OVERVIEW
  // ===========================================================================

  function renderOverview() {
    const el = document.getElementById('section-overview');
    const ov = state.overview;
    if (!ov) return;
    const s = ov.stats;

    el.innerHTML = `
      <div class="kpi-grid">
        <div class="kpi-card">
          <p class="kpi-label">Total Revenue</p>
          <p class="kpi-value">${moneyExact(s.totalRevenue)}</p>
          <p class="kpi-sub">From non-cancelled orders</p>
        </div>
        <div class="kpi-card">
          <p class="kpi-label">Total Orders</p>
          <p class="kpi-value">${s.totalOrders}</p>
          <p class="kpi-sub">${s.pendingOrders} pending review</p>
        </div>
        <div class="kpi-card">
          <p class="kpi-label">Active Products</p>
          <p class="kpi-value">${s.activeProducts} <span style="font-size:14px;color:var(--ink-muted);font-weight:500;">/ ${s.totalProducts}</span></p>
          <p class="kpi-sub">Across ${s.totalCategories} categories</p>
        </div>
        <div class="kpi-card">
          <p class="kpi-label">Low Stock Alerts</p>
          <p class="kpi-value" style="color:${s.lowStockCount > 0 ? 'var(--warning)' : 'var(--success)'};">${s.lowStockCount}</p>
          <p class="kpi-sub">5 or fewer units left</p>
        </div>
      </div>

      <div class="quick-actions-row">
        <button type="button" class="btn btn-primary" data-ov-action="add-product">
          <i data-lucide="plus" width="16" height="16"></i>
          Add New Product
        </button>
        <button type="button" class="btn btn-outline" data-ov-action="edit-pages">
          <i data-lucide="file-pen-line" width="16" height="16"></i>
          Edit Storefront Details
        </button>
        <button type="button" class="btn btn-outline" data-ov-action="view-orders">
          <i data-lucide="shopping-cart" width="16" height="16"></i>
          Manage Orders
        </button>
      </div>

      <div class="overview-grid">
        <div class="panel">
          <div class="panel-header">
            <h2 class="panel-title">Recent Orders</h2>
            <button type="button" class="btn btn-ghost btn-sm" data-ov-action="view-orders">View all</button>
          </div>
          <div class="panel-body" style="padding:8px 20px;">
            ${
              ov.recentOrders.length === 0
                ? `<p style="color:var(--ink-muted);font-size:13.5px;padding:16px 0;">No orders yet.</p>`
                : ov.recentOrders
                    .map(
                      (o) => `
                  <div class="list-row">
                    <div>
                      <p class="list-row-title">${escapeHtml(o.id)} · ${escapeHtml(o.customer.name)}</p>
                      <p class="list-row-sub">${formatDate(o.createdAt)} · ${o.items.length} item${o.items.length === 1 ? '' : 's'}</p>
                    </div>
                    <div style="text-align:right;">
                      <strong style="font-size:14px;">${moneyExact(o.total)}</strong><br/>
                      <span class="status-badge status-${escapeHtml(o.status.toLowerCase())}">${escapeHtml(o.status)}</span>
                    </div>
                  </div>`
                    )
                    .join('')
            }
          </div>
        </div>

        <div class="panel">
          <div class="panel-header">
            <h2 class="panel-title">Low Stock Products</h2>
            <button type="button" class="btn btn-ghost btn-sm" data-ov-action="view-products">Manage</button>
          </div>
          <div class="panel-body" style="padding:8px 20px;">
            ${
              ov.lowStockProducts.length === 0
                ? `<p style="color:var(--ink-muted);font-size:13.5px;padding:16px 0;">All products are well stocked.</p>`
                : ov.lowStockProducts
                    .map(
                      (p) => `
                  <div class="list-row">
                    <div style="display:flex;align-items:center;gap:10px;min-width:0;">
                      <img src="${escapeHtml(p.imageUrl)}" alt="" class="product-thumb" style="width:44px;height:36px;" />
                      <div style="min-width:0;">
                        <p class="list-row-title" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(p.name)}</p>
                        <p class="list-row-sub">${p.stock === 0 ? 'Out of stock' : `${p.stock} left in stock`}</p>
                      </div>
                    </div>
                    <button type="button" class="btn btn-outline btn-sm" data-edit-product="${escapeHtml(p.id)}">Restock</button>
                  </div>`
                    )
                    .join('')
            }
          </div>
        </div>
      </div>`;

    el.querySelectorAll('[data-ov-action]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const action = btn.getAttribute('data-ov-action');
        if (action === 'add-product') openProductModal(null);
        if (action === 'edit-pages') switchSection('pages');
        if (action === 'view-orders') switchSection('orders');
        if (action === 'view-products') switchSection('products');
      });
    });

    el.querySelectorAll('[data-edit-product]').forEach((btn) => {
      btn.addEventListener('click', () => openProductModal(btn.getAttribute('data-edit-product')));
    });
  }

  // ===========================================================================
  // PRODUCTS MANAGEMENT
  // ===========================================================================

  function getFilteredAdminProducts() {
    return state.products.filter((p) => {
      const q = state.productSearch.trim().toLowerCase();
      const matchSearch =
        !q ||
        p.name.toLowerCase().includes(q) ||
        (p.badge || '').toLowerCase().includes(q) ||
        getCategoryName(p.category).toLowerCase().includes(q);
      const matchCat = state.productCategoryFilter === 'all' || p.category === state.productCategoryFilter;
      let matchStatus = true;
      if (state.productStatusFilter === 'active') matchStatus = p.active !== false;
      if (state.productStatusFilter === 'hidden') matchStatus = p.active === false;
      if (state.productStatusFilter === 'low') matchStatus = p.stock <= 5;
      return matchSearch && matchCat && matchStatus;
    });
  }

  function renderStockBadge(stock) {
    if (stock <= 0) return `<span class="status-badge status-out">Out of stock</span>`;
    if (stock <= 5) return `<span class="status-badge status-low">${stock} low</span>`;
    return `<span style="font-weight:600;">${stock}</span>`;
  }

  function renderProductsSection() {
    const el = document.getElementById('section-products');
    const list = getFilteredAdminProducts();

    el.innerHTML = `
      <div class="panel">
        <div class="table-toolbar">
          <div class="toolbar-filters">
            <div class="search-field">
              <i data-lucide="search"></i>
              <input id="adminProdSearch" type="search" class="input" placeholder="Search products..." value="${escapeHtml(state.productSearch)}" />
            </div>
            <select id="adminProdCatFilter" class="select">
              <option value="all">All Categories</option>
              ${state.categories
                .map(
                  (c) =>
                    `<option value="${escapeHtml(c.slug)}" ${state.productCategoryFilter === c.slug ? 'selected' : ''}>${escapeHtml(c.name)}</option>`
                )
                .join('')}
            </select>
            <select id="adminProdStatusFilter" class="select">
              <option value="all" ${state.productStatusFilter === 'all' ? 'selected' : ''}>All Statuses</option>
              <option value="active" ${state.productStatusFilter === 'active' ? 'selected' : ''}>Active Only</option>
              <option value="hidden" ${state.productStatusFilter === 'hidden' ? 'selected' : ''}>Hidden</option>
              <option value="low" ${state.productStatusFilter === 'low' ? 'selected' : ''}>Low Stock (≤5)</option>
            </select>
          </div>
          <span style="font-size:13px;color:var(--ink-muted);white-space:nowrap;">${list.length} product${list.length === 1 ? '' : 's'}</span>
        </div>

        ${
          list.length === 0
            ? `<div style="padding:48px 20px;text-align:center;">
                 <p style="margin:0 0 12px;color:var(--ink-muted);font-size:14px;">No products match your filters.</p>
                 <button type="button" class="btn btn-primary btn-sm" id="emptyAddProdBtn">Add First Product</button>
               </div>`
            : `
            <div class="data-table-wrap desktop-table-only">
              <table class="data-table">
                <thead>
                  <tr>
                    <th>Product</th>
                    <th>Category</th>
                    <th>Price</th>
                    <th>Stock</th>
                    <th>Status</th>
                    <th>Featured</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  ${list
                    .map(
                      (p) => `
                    <tr>
                      <td>
                        <div class="product-cell">
                          <img src="${escapeHtml(p.imageUrl)}" alt="${escapeHtml(p.name)}" class="product-thumb" />
                          <div>
                            <span class="product-cell-name">${escapeHtml(p.name)}</span>
                            <span class="product-cell-sub">${escapeHtml(p.badge || 'Standard')} · ★ ${Number(p.rating || 4.8).toFixed(1)}</span>
                          </div>
                        </div>
                      </td>
                      <td>${escapeHtml(getCategoryName(p.category))}</td>
                      <td>
                        <strong>${money(p.price)}</strong>
                        ${p.compareAtPrice ? `<span style="display:block;font-size:11.5px;color:var(--ink-muted);text-decoration:line-through;">${money(p.compareAtPrice)}</span>` : ''}
                      </td>
                      <td>${renderStockBadge(p.stock)}</td>
                      <td>
                        <button type="button" class="status-badge ${p.active !== false ? 'status-active' : 'status-hidden'}" style="border:none;cursor:pointer;" data-toggle-active="${escapeHtml(p.id)}" title="Click to toggle visibility">
                          ${p.active !== false ? 'Active' : 'Hidden'}
                        </button>
                      </td>
                      <td>
                        <button type="button" class="star-btn ${p.featured ? 'featured' : ''}" data-toggle-featured="${escapeHtml(p.id)}" title="Toggle featured">
                          <i data-lucide="star" width="15" height="15"></i>
                        </button>
                      </td>
                      <td>
                        <div class="row-actions">
                          <button type="button" class="btn btn-outline btn-sm" data-edit-prod="${escapeHtml(p.id)}">Edit</button>
                          <button type="button" class="btn btn-danger-soft btn-sm" data-delete-prod="${escapeHtml(p.id)}" aria-label="Delete ${escapeHtml(p.name)}">
                            <i data-lucide="trash-2" width="14" height="14"></i>
                          </button>
                        </div>
                      </td>
                    </tr>`
                    )
                    .join('')}
                </tbody>
              </table>
            </div>

            <div class="mobile-product-cards mobile-cards-only">
              ${list
                .map(
                  (p) => `
                <article class="mobile-prod-card">
                  <div class="mobile-prod-top">
                    <img src="${escapeHtml(p.imageUrl)}" alt="${escapeHtml(p.name)}" class="product-thumb" style="width:68px;height:54px;" />
                    <div style="flex:1;min-width:0;">
                      <strong style="display:block;font-size:14.5px;">${escapeHtml(p.name)}</strong>
                      <span style="font-size:12.5px;color:var(--ink-muted);">${escapeHtml(getCategoryName(p.category))} · <strong>${money(p.price)}</strong></span>
                      <div class="mobile-prod-meta" style="margin-top:6px;">
                        <button type="button" class="status-badge ${p.active !== false ? 'status-active' : 'status-hidden'}" style="border:none;" data-toggle-active="${escapeHtml(p.id)}">
                          ${p.active !== false ? 'Active' : 'Hidden'}
                        </button>
                        ${renderStockBadge(p.stock)}
                      </div>
                    </div>
                  </div>
                  <div class="mobile-prod-actions">
                    <button type="button" class="btn btn-outline btn-sm" style="flex:1;" data-edit-prod="${escapeHtml(p.id)}">Edit</button>
                    <button type="button" class="star-btn ${p.featured ? 'featured' : ''}" data-toggle-featured="${escapeHtml(p.id)}" aria-label="Toggle featured">
                      <i data-lucide="star" width="15" height="15"></i>
                    </button>
                    <button type="button" class="btn btn-danger-soft btn-sm" data-delete-prod="${escapeHtml(p.id)}" aria-label="Delete product">
                      <i data-lucide="trash-2" width="14" height="14"></i>
                    </button>
                  </div>
                </article>`
                )
                .join('')}
            </div>`
        }
      </div>`;

    const searchInput = document.getElementById('adminProdSearch');
    searchInput.addEventListener('input', (e) => {
      state.productSearch = e.target.value;
      const pos = e.target.selectionStart;
      renderProductsSection();
      const restored = document.getElementById('adminProdSearch');
      restored.focus();
      try {
        restored.setSelectionRange(pos, pos);
      } catch {}
    });

    document.getElementById('adminProdCatFilter').addEventListener('change', (e) => {
      state.productCategoryFilter = e.target.value;
      renderProductsSection();
    });

    document.getElementById('adminProdStatusFilter').addEventListener('change', (e) => {
      state.productStatusFilter = e.target.value;
      renderProductsSection();
    });

    const emptyAdd = document.getElementById('emptyAddProdBtn');
    if (emptyAdd) emptyAdd.addEventListener('click', () => openProductModal(null));

    el.querySelectorAll('[data-edit-prod]').forEach((btn) => {
      btn.addEventListener('click', () => openProductModal(btn.getAttribute('data-edit-prod')));
    });

    el.querySelectorAll('[data-delete-prod]').forEach((btn) => {
      btn.addEventListener('click', () => openDeleteModal(btn.getAttribute('data-delete-prod')));
    });

    el.querySelectorAll('[data-toggle-active]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = btn.getAttribute('data-toggle-active');
        const prod = state.products.find((p) => p.id === id);
        if (!prod) return;
        try {
          await api(`/api/admin/products/${id}`, {
            method: 'PUT',
            body: JSON.stringify({ active: prod.active === false })
          });
          await loadAllData();
          showToast(prod.active === false ? 'Product is now visible on store' : 'Product hidden from store');
        } catch (err) {
          showToast(err.message, 'error');
        }
      });
    });

    el.querySelectorAll('[data-toggle-featured]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = btn.getAttribute('data-toggle-featured');
        const prod = state.products.find((p) => p.id === id);
        if (!prod) return;
        try {
          await api(`/api/admin/products/${id}`, {
            method: 'PUT',
            body: JSON.stringify({ featured: !prod.featured })
          });
          await loadAllData();
          showToast(!prod.featured ? 'Marked as featured' : 'Removed from featured');
        } catch (err) {
          showToast(err.message, 'error');
        }
      });
    });
  }

  // Product Modal
  function openProductModal(productId) {
    const isEdit = Boolean(productId);
    const p = isEdit ? state.products.find((x) => x.id === productId) : null;

    document.getElementById('productModalTitle').textContent = isEdit ? 'Edit Product' : 'Add Product';
    document.getElementById('prodCategory').innerHTML = state.categories
      .map((c) => `<option value="${escapeHtml(c.slug)}">${escapeHtml(c.name)}</option>`)
      .join('');

    document.getElementById('prodId').value = p?.id || '';
    document.getElementById('prodName').value = p?.name || '';
    document.getElementById('prodCategory').value = p?.category || state.categories[0]?.slug || '';
    document.getElementById('prodPrice').value = p?.price ?? '';
    document.getElementById('prodComparePrice').value = p?.compareAtPrice ?? '';
    document.getElementById('prodStock').value = p?.stock ?? 10;
    document.getElementById('prodBadge').value = p?.badge || '';
    document.getElementById('prodRating').value = p?.rating ?? 4.8;
    document.getElementById('prodReviews').value = p?.reviewsCount ?? 0;
    document.getElementById('prodShortDesc').value = p?.shortDescription || '';
    document.getElementById('prodDesc').value = p?.description || '';
    document.getElementById('prodSpecs').value = Array.isArray(p?.specs) ? p.specs.join('\n') : '';
    document.getElementById('prodActive').checked = p ? p.active !== false : true;
    document.getElementById('prodFeatured').checked = Boolean(p?.featured);

    const imgUrl = p?.imageUrl || '/images/hero-setup.jpg';
    document.getElementById('prodImageUrl').value = imgUrl;
    document.getElementById('prodImagePreview').src = imgUrl;
    document.getElementById('prodUploadStatus').textContent = 'JPG, PNG, WebP or GIF (max 5MB)';

    document.getElementById('productModal').classList.add('open');
    document.getElementById('productModal').setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';
  }

  function closeProductModal() {
    document.getElementById('productModal').classList.remove('open');
    document.getElementById('productModal').setAttribute('aria-hidden', 'true');
    document.body.style.overflow = '';
  }

  function openDeleteModal(productId) {
    const p = state.products.find((x) => x.id === productId);
    if (!p) return;
    state.deleteTargetId = p.id;
    document.getElementById('deleteProductName').textContent = p.name;
    document.getElementById('deleteModal').classList.add('open');
    document.getElementById('deleteModal').setAttribute('aria-hidden', 'false');
  }

  function closeDeleteModal() {
    state.deleteTargetId = null;
    document.getElementById('deleteModal').classList.remove('open');
    document.getElementById('deleteModal').setAttribute('aria-hidden', 'true');
  }

  // ===========================================================================
  // PAGE DETAILS (CMS EDITOR)
  // ===========================================================================

  function renderPagesSection() {
    const el = document.getElementById('section-pages');
    if (!state.settingsDraft) return;
    const d = state.settingsDraft;

    const tabs = [
      { id: 'brand', label: 'Brand & Promo' },
      { id: 'hero', label: 'Hero Banner' },
      { id: 'story', label: 'Story & Guarantees' },
      { id: 'categories', label: 'Categories' },
      { id: 'footer', label: 'Contact, Footer & SEO' }
    ];

    let tabBody = '';

    if (state.pageTab === 'brand') {
      tabBody = `
        <div class="form-section-stack">
          <div class="form-grid-2">
            <label class="field">
              <span class="field-label">Store / Brand Name</span>
              <input class="input" data-bind="brandName" value="${escapeHtml(d.brandName)}" />
            </label>
            <label class="field">
              <span class="field-label">Currency Symbol</span>
              <input class="input" data-bind="currencySymbol" value="${escapeHtml(d.currencySymbol)}" placeholder="$ or LKR " />
            </label>
          </div>
          <label class="field">
            <span class="field-label">Brand Tagline (shown in Footer)</span>
            <textarea class="textarea" rows="2" data-bind="tagline">${escapeHtml(d.tagline)}</textarea>
          </label>
          <hr class="divider" />
          <div class="toggle-row">
            <div>
              <p class="toggle-title">Announcement Bar</p>
              <p class="toggle-desc">Show the promo strip at the very top of the storefront</p>
            </div>
            <label class="switch">
              <input type="checkbox" data-bind-bool="announcementEnabled" ${d.announcementEnabled ? 'checked' : ''} />
              <span class="switch-track"></span>
            </label>
          </div>
          <label class="field">
            <span class="field-label">Announcement Text</span>
            <input class="input" data-bind="announcementText" value="${escapeHtml(d.announcementText)}" />
          </label>
          <div class="form-grid-2">
            <label class="field">
              <span class="field-label">Promo Code</span>
              <input class="input" data-bind="promoCode" value="${escapeHtml(d.promoCode)}" style="text-transform:uppercase;" />
            </label>
            <label class="field">
              <span class="field-label">Promo Discount (%)</span>
              <input class="input" type="number" min="0" max="90" data-bind-num="promoDiscountPercent" value="${escapeHtml(d.promoDiscountPercent)}" />
            </label>
          </div>
          <div class="form-grid-2">
            <label class="field">
              <span class="field-label">Free Shipping Threshold (0 to disable)</span>
              <input class="input" type="number" min="0" step="1" data-bind-num="freeShippingThreshold" value="${escapeHtml(d.freeShippingThreshold)}" />
            </label>
            <label class="field">
              <span class="field-label">Standard Shipping Fee</span>
              <input class="input" type="number" min="0" step="0.01" data-bind-num="shippingFlatRate" value="${escapeHtml(d.shippingFlatRate)}" />
            </label>
          </div>
        </div>`;
    } else if (state.pageTab === 'hero') {
      const stats = Array.isArray(d.hero.stats) ? d.hero.stats : [];
      tabBody = `
        <div class="form-section-stack">
          <div class="image-uploader">
            <img id="heroPreviewImg" class="upload-preview" src="${escapeHtml(d.hero.imageUrl)}" alt="Hero preview" />
            <div class="upload-controls">
              <div class="upload-btn-row">
                <input id="heroUploadInput" type="file" accept="image/jpeg,image/png,image/webp,image/gif" class="hidden" />
                <button type="button" id="heroUploadBtn" class="btn btn-outline btn-sm">
                  <i data-lucide="upload" width="15" height="15"></i>
                  Upload Hero Image
                </button>
              </div>
              <label class="field">
                <span class="field-label">Hero Image URL</span>
                <input class="input" data-bind="hero.imageUrl" id="heroImgUrlInput" value="${escapeHtml(d.hero.imageUrl)}" />
              </label>
            </div>
          </div>

          <div class="form-grid-2">
            <label class="field">
              <span class="field-label">Eyebrow Label</span>
              <input class="input" data-bind="hero.eyebrow" value="${escapeHtml(d.hero.eyebrow)}" />
            </label>
            <label class="field">
              <span class="field-label">Floating Image Caption</span>
              <input class="input" data-bind="hero.imageCaption" value="${escapeHtml(d.hero.imageCaption)}" />
            </label>
          </div>
          <label class="field">
            <span class="field-label">Main Headline (H1)</span>
            <input class="input" data-bind="hero.headline" value="${escapeHtml(d.hero.headline)}" />
          </label>
          <label class="field">
            <span class="field-label">Subtitle</span>
            <textarea class="textarea" rows="2" data-bind="hero.subtitle">${escapeHtml(d.hero.subtitle)}</textarea>
          </label>
          <div class="form-grid-2">
            <label class="field">
              <span class="field-label">Primary Button Label</span>
              <input class="input" data-bind="hero.primaryCtaLabel" value="${escapeHtml(d.hero.primaryCtaLabel)}" />
            </label>
            <label class="field">
              <span class="field-label">Secondary Button Label</span>
              <input class="input" data-bind="hero.secondaryCtaLabel" value="${escapeHtml(d.hero.secondaryCtaLabel)}" />
            </label>
          </div>

          <hr class="divider" />
          <div style="display:flex;align-items:center;justify-content:space-between;">
            <span class="field-label" style="font-size:13.5px;color:var(--ink);">Hero Highlight Stats</span>
            <button type="button" class="btn btn-outline btn-sm" id="addStatBtn" ${stats.length >= 4 ? 'disabled' : ''}>+ Add Stat</button>
          </div>
          <div class="editor-list">
            ${stats
              .map(
                (st, idx) => `
              <div class="editor-list-item">
                <div class="editor-list-fields cols-2">
                  <input class="input" placeholder="Value (e.g. 4.9 / 5.0)" data-stat-field="value" data-stat-idx="${idx}" value="${escapeHtml(st.value)}" />
                  <input class="input" placeholder="Label (e.g. Customer Rating)" data-stat-field="label" data-stat-idx="${idx}" value="${escapeHtml(st.label)}" />
                </div>
                <button type="button" class="icon-btn" data-remove-stat="${idx}" aria-label="Remove stat">
                  <i data-lucide="trash-2" width="16" height="16"></i>
                </button>
              </div>`
              )
              .join('')}
          </div>
        </div>`;
    } else if (state.pageTab === 'story') {
      const pillars = Array.isArray(d.story.pillars) ? d.story.pillars : [];
      tabBody = `
        <div class="form-section-stack">
          <div class="image-uploader">
            <img id="storyPreviewImg" class="upload-preview" src="${escapeHtml(d.story.imageUrl)}" alt="Story preview" />
            <div class="upload-controls">
              <div class="upload-btn-row">
                <input id="storyUploadInput" type="file" accept="image/jpeg,image/png,image/webp,image/gif" class="hidden" />
                <button type="button" id="storyUploadBtn" class="btn btn-outline btn-sm">
                  <i data-lucide="upload" width="15" height="15"></i>
                  Upload Story Image
                </button>
              </div>
              <label class="field">
                <span class="field-label">Story Image URL</span>
                <input class="input" data-bind="story.imageUrl" id="storyImgUrlInput" value="${escapeHtml(d.story.imageUrl)}" />
              </label>
            </div>
          </div>

          <div class="form-grid-2">
            <label class="field">
              <span class="field-label">Section Eyebrow</span>
              <input class="input" data-bind="story.eyebrow" value="${escapeHtml(d.story.eyebrow)}" />
            </label>
            <label class="field">
              <span class="field-label">Section Headline</span>
              <input class="input" data-bind="story.headline" value="${escapeHtml(d.story.headline)}" />
            </label>
          </div>
          <label class="field">
            <span class="field-label">Brand Story Paragraph</span>
            <textarea class="textarea" rows="3" data-bind="story.body">${escapeHtml(d.story.body)}</textarea>
          </label>

          <hr class="divider" />
          <div style="display:flex;align-items:center;justify-content:space-between;">
            <span class="field-label" style="font-size:13.5px;color:var(--ink);">Value Guarantees</span>
            <button type="button" class="btn btn-outline btn-sm" id="addPillarBtn" ${pillars.length >= 4 ? 'disabled' : ''}>+ Add Pillar</button>
          </div>
          <div class="editor-list">
            ${pillars
              .map(
                (p, idx) => `
              <div class="editor-list-item">
                <div class="editor-list-fields cols-2">
                  <input class="input" placeholder="Title (e.g. 2-Year Warranty)" data-pillar-field="title" data-pillar-idx="${idx}" value="${escapeHtml(p.title)}" />
                  <input class="input" placeholder="Short description" data-pillar-field="description" data-pillar-idx="${idx}" value="${escapeHtml(p.description)}" />
                </div>
                <button type="button" class="icon-btn" data-remove-pillar="${idx}" aria-label="Remove pillar">
                  <i data-lucide="trash-2" width="16" height="16"></i>
                </button>
              </div>`
              )
              .join('')}
          </div>
        </div>`;
    } else if (state.pageTab === 'categories') {
      tabBody = `
        <div class="form-section-stack">
          <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px;">
            <p style="margin:0;font-size:13.5px;color:var(--ink-secondary);">Categories appear as filter tabs on the storefront and in the product editor dropdown.</p>
            <button type="button" class="btn btn-outline btn-sm" id="addCategoryBtn">+ Add Category</button>
          </div>
          <div class="editor-list">
            ${state.categoriesDraft
              .map(
                (c, idx) => `
              <div class="editor-list-item">
                <div class="editor-list-fields cols-3">
                  <label class="field">
                    <span class="field-label">Display Name</span>
                    <input class="input" data-cat-field="name" data-cat-idx="${idx}" value="${escapeHtml(c.name)}" />
                  </label>
                  <label class="field">
                    <span class="field-label">Slug (ID)</span>
                    <input class="input" data-cat-field="slug" data-cat-idx="${idx}" value="${escapeHtml(c.slug)}" />
                  </label>
                  <label class="field">
                    <span class="field-label">Short Description</span>
                    <input class="input" data-cat-field="description" data-cat-idx="${idx}" value="${escapeHtml(c.description || '')}" />
                  </label>
                </div>
                <button type="button" class="icon-btn" data-remove-cat="${idx}" ${state.categoriesDraft.length <= 1 ? 'disabled' : ''} aria-label="Remove category">
                  <i data-lucide="trash-2" width="16" height="16"></i>
                </button>
              </div>`
              )
              .join('')}
          </div>
        </div>`;
    } else if (state.pageTab === 'footer') {
      tabBody = `
        <div class="form-section-stack">
          <div class="form-grid-2">
            <label class="field">
              <span class="field-label">Contact Email</span>
              <input class="input" type="email" data-bind="contact.email" value="${escapeHtml(d.contact.email)}" />
            </label>
            <label class="field">
              <span class="field-label">Phone Number</span>
              <input class="input" data-bind="contact.phone" value="${escapeHtml(d.contact.phone)}" />
            </label>
          </div>
          <div class="form-grid-2">
            <label class="field">
              <span class="field-label">Address / Location</span>
              <input class="input" data-bind="contact.address" value="${escapeHtml(d.contact.address)}" />
            </label>
            <label class="field">
              <span class="field-label">Business Hours</span>
              <input class="input" data-bind="contact.hours" value="${escapeHtml(d.contact.hours)}" />
            </label>
          </div>
          <hr class="divider" />
          <p class="field-label" style="font-size:13.5px;color:var(--ink);margin:0;">Social Media URLs (leave blank to hide)</p>
          <div class="form-grid-2">
            <label class="field">
              <span class="field-label">Instagram</span>
              <input class="input" type="url" data-bind="social.instagram" value="${escapeHtml(d.social.instagram || '')}" placeholder="https://instagram.com/..." />
            </label>
            <label class="field">
              <span class="field-label">Facebook</span>
              <input class="input" type="url" data-bind="social.facebook" value="${escapeHtml(d.social.facebook || '')}" placeholder="https://facebook.com/..." />
            </label>
            <label class="field">
              <span class="field-label">WhatsApp Link</span>
              <input class="input" type="url" data-bind="social.whatsapp" value="${escapeHtml(d.social.whatsapp || '')}" placeholder="https://wa.me/9477..." />
            </label>
            <label class="field">
              <span class="field-label">X / Twitter</span>
              <input class="input" type="url" data-bind="social.twitter" value="${escapeHtml(d.social.twitter || '')}" placeholder="https://x.com/..." />
            </label>
          </div>
          <hr class="divider" />
          <div class="form-grid-2">
            <label class="field">
              <span class="field-label">Footer Copyright</span>
              <input class="input" data-bind="footer.copyright" value="${escapeHtml(d.footer.copyright)}" />
            </label>
            <label class="field">
              <span class="field-label">Footer Right Note</span>
              <input class="input" data-bind="footer.note" value="${escapeHtml(d.footer.note)}" />
            </label>
          </div>
          <hr class="divider" />
          <label class="field">
            <span class="field-label">SEO Page Title</span>
            <input class="input" data-bind="seo.title" value="${escapeHtml(d.seo.title)}" />
          </label>
          <label class="field">
            <span class="field-label">SEO Meta Description</span>
            <textarea class="textarea" rows="2" data-bind="seo.description">${escapeHtml(d.seo.description)}</textarea>
          </label>
        </div>`;
    }

    el.innerHTML = `
      <div class="subtabs-bar" role="tablist">
        ${tabs
          .map(
            (t) => `<button type="button" class="subtab-btn ${state.pageTab === t.id ? 'active' : ''}" data-page-tab="${t.id}">${t.label}</button>`
          )
          .join('')}
      </div>
      <div class="panel">
        <div class="panel-header">
          <h2 class="panel-title">${tabs.find((t) => t.id === state.pageTab)?.label}</h2>
          <button type="button" class="btn btn-primary btn-sm" id="saveSettingsTopBtn">
            <i data-lucide="save" width="15" height="15"></i>
            Save Page Details
          </button>
        </div>
        <div class="panel-body">${tabBody}</div>
      </div>`;

    bindPagesEvents(el);
  }

  function setNestedValue(obj, pathStr, value) {
    const keys = pathStr.split('.');
    let target = obj;
    for (let i = 0; i < keys.length - 1; i++) {
      target = target[keys[i]];
    }
    target[keys[keys.length - 1]] = value;
  }

  function bindPagesEvents(el) {
    el.querySelectorAll('[data-page-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.pageTab = btn.getAttribute('data-page-tab');
        renderPagesSection();
      });
    });

    document.getElementById('saveSettingsTopBtn').addEventListener('click', savePageSettings);

    el.querySelectorAll('[data-bind]').forEach((input) => {
      input.addEventListener('input', (e) => {
        const key = input.getAttribute('data-bind');
        setNestedValue(state.settingsDraft, key, e.target.value);
        if (key === 'hero.imageUrl') {
          const prev = document.getElementById('heroPreviewImg');
          if (prev) prev.src = e.target.value;
        }
        if (key === 'story.imageUrl') {
          const prev = document.getElementById('storyPreviewImg');
          if (prev) prev.src = e.target.value;
        }
        setDirty(true);
      });
    });

    el.querySelectorAll('[data-bind-num]').forEach((input) => {
      input.addEventListener('input', (e) => {
        setNestedValue(state.settingsDraft, input.getAttribute('data-bind-num'), Number(e.target.value) || 0);
        setDirty(true);
      });
    });

    el.querySelectorAll('[data-bind-bool]').forEach((input) => {
      input.addEventListener('change', (e) => {
        setNestedValue(state.settingsDraft, input.getAttribute('data-bind-bool'), e.target.checked);
        setDirty(true);
      });
    });

    // Hero & Story image uploads
    const wireUploader = (btnId, inputId, pathStr, previewId, urlInputId) => {
      const btn = document.getElementById(btnId);
      const fileInput = document.getElementById(inputId);
      if (!btn || !fileInput) return;
      btn.addEventListener('click', () => fileInput.click());
      fileInput.addEventListener('change', async () => {
        const file = fileInput.files?.[0];
        if (!file) return;
        btn.disabled = true;
        try {
          const url = await uploadImageFile(file);
          setNestedValue(state.settingsDraft, pathStr, url);
          document.getElementById(previewId).src = url;
          document.getElementById(urlInputId).value = url;
          setDirty(true);
          showToast('Image uploaded! Click Save Changes to publish.');
        } catch (err) {
          showToast(err.message, 'error');
        } finally {
          btn.disabled = false;
          fileInput.value = '';
        }
      });
    };

    wireUploader('heroUploadBtn', 'heroUploadInput', 'hero.imageUrl', 'heroPreviewImg', 'heroImgUrlInput');
    wireUploader('storyUploadBtn', 'storyUploadInput', 'story.imageUrl', 'storyPreviewImg', 'storyImgUrlInput');

    // Stats list
    el.querySelectorAll('[data-stat-field]').forEach((input) => {
      input.addEventListener('input', () => {
        const idx = Number(input.getAttribute('data-stat-idx'));
        const field = input.getAttribute('data-stat-field');
        state.settingsDraft.hero.stats[idx][field] = input.value;
        setDirty(true);
      });
    });
    const addStatBtn = document.getElementById('addStatBtn');
    if (addStatBtn) {
      addStatBtn.addEventListener('click', () => {
        state.settingsDraft.hero.stats.push({ value: '100%', label: 'Quality Checked' });
        setDirty(true);
        renderPagesSection();
      });
    }
    el.querySelectorAll('[data-remove-stat]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.settingsDraft.hero.stats.splice(Number(btn.getAttribute('data-remove-stat')), 1);
        setDirty(true);
        renderPagesSection();
      });
    });

    // Pillars list
    el.querySelectorAll('[data-pillar-field]').forEach((input) => {
      input.addEventListener('input', () => {
        const idx = Number(input.getAttribute('data-pillar-idx'));
        const field = input.getAttribute('data-pillar-field');
        state.settingsDraft.story.pillars[idx][field] = input.value;
        setDirty(true);
      });
    });
    const addPillarBtn = document.getElementById('addPillarBtn');
    if (addPillarBtn) {
      addPillarBtn.addEventListener('click', () => {
        state.settingsDraft.story.pillars.push({ title: 'Dedicated Support', description: 'Direct assistance from our studio team.' });
        setDirty(true);
        renderPagesSection();
      });
    }
    el.querySelectorAll('[data-remove-pillar]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.settingsDraft.story.pillars.splice(Number(btn.getAttribute('data-remove-pillar')), 1);
        setDirty(true);
        renderPagesSection();
      });
    });

    // Categories list
    el.querySelectorAll('[data-cat-field]').forEach((input) => {
      input.addEventListener('input', () => {
        const idx = Number(input.getAttribute('data-cat-idx'));
        const field = input.getAttribute('data-cat-field');
        state.categoriesDraft[idx][field] = input.value;
        setDirty(true);
      });
    });
    const addCatBtn = document.getElementById('addCategoryBtn');
    if (addCatBtn) {
      addCatBtn.addEventListener('click', () => {
        state.categoriesDraft.push({
          name: 'Accessories',
          slug: `accessories-${state.categoriesDraft.length + 1}`,
          description: 'Everyday cables, pouches & add-ons'
        });
        setDirty(true);
        renderPagesSection();
      });
    }
    el.querySelectorAll('[data-remove-cat]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.categoriesDraft.splice(Number(btn.getAttribute('data-remove-cat')), 1);
        setDirty(true);
        renderPagesSection();
      });
    });
  }

  async function savePageSettings() {
    const saveBtns = [
      document.getElementById('saveSettingsTopBtn'),
      document.getElementById('saveSettingsBarBtn')
    ].filter(Boolean);
    saveBtns.forEach((b) => (b.disabled = true));
    try {
      const data = await api('/api/admin/settings', {
        method: 'PUT',
        body: JSON.stringify({
          settings: state.settingsDraft,
          categories: state.categoriesDraft
        })
      });
      state.settings = data.settings;
      state.categories = data.categories;
      state.settingsDraft = deepClone(data.settings);
      state.categoriesDraft = deepClone(data.categories);
      setDirty(false);
      document.getElementById('sidebarBrandName').textContent = state.settings.brandName;
      showToast('Storefront details saved and live!');
      renderPagesSection();
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      saveBtns.forEach((b) => (b.disabled = false));
    }
  }

  // ===========================================================================
  // ORDERS
  // ===========================================================================

  function renderOrdersSection() {
    const el = document.getElementById('section-orders');
    const filtered =
      state.orderStatusFilter === 'all'
        ? state.orders
        : state.orders.filter((o) => o.status === state.orderStatusFilter);

    el.innerHTML = `
      <div class="subtabs-bar">
        ${['all', ...ORDER_STATUSES]
          .map(
            (st) =>
              `<button type="button" class="subtab-btn ${state.orderStatusFilter === st ? 'active' : ''}" data-ord-filter="${st}">
                ${st === 'all' ? `All (${state.orders.length})` : st}
              </button>`
          )
          .join('')}
      </div>

      ${
        filtered.length === 0
          ? `<div class="panel"><div class="panel-body" style="text-align:center;color:var(--ink-muted);padding:44px;">No orders in this status.</div></div>`
          : `<div class="orders-list">
              ${filtered
                .map(
                  (o) => `
                <article class="order-card">
                  <div class="order-card-top">
                    <div>
                      <span class="order-id">${escapeHtml(o.id)}</span>
                      <span class="order-date"> · ${formatDate(o.createdAt)} · ${escapeHtml(o.paymentMethod || 'COD')}</span>
                    </div>
                    <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
                      <strong style="font-size:16px;">${moneyExact(o.total)}</strong>
                      <select class="select" style="width:auto;padding:7px 10px;font-size:13px;font-weight:600;" data-order-status="${escapeHtml(o.id)}">
                        ${ORDER_STATUSES.map(
                          (st) => `<option value="${st}" ${o.status === st ? 'selected' : ''}>${st}</option>`
                        ).join('')}
                      </select>
                    </div>
                  </div>
                  <div class="order-details-grid">
                    <div>
                      <span class="field-label">Customer &amp; Shipping</span>
                      <p style="margin:6px 0 0;font-size:13.5px;line-height:1.55;">
                        <strong>${escapeHtml(o.customer.name)}</strong><br/>
                        ${escapeHtml(o.customer.email)}${o.customer.phone ? ` · ${escapeHtml(o.customer.phone)}` : ''}<br/>
                        ${escapeHtml(o.customer.address)}${o.customer.city ? `, ${escapeHtml(o.customer.city)}` : ''}
                      </p>
                    </div>
                    <div>
                      <span class="field-label">Items (${o.items.reduce((sum, i) => sum + i.qty, 0)})</span>
                      <ul class="order-items-ul">
                        ${o.items
                          .map(
                            (it) =>
                              `<li>${it.qty}× ${escapeHtml(it.name)} — <strong>${moneyExact(it.price * it.qty)}</strong></li>`
                          )
                          .join('')}
                        ${o.discount > 0 ? `<li style="color:var(--accent);">Promo (${escapeHtml(o.promoCode)}): -${moneyExact(o.discount)}</li>` : ''}
                        <li>Shipping: ${o.shipping === 0 ? 'Free' : moneyExact(o.shipping)}</li>
                      </ul>
                    </div>
                  </div>
                </article>`
                )
                .join('')}
            </div>`
      }`;

    el.querySelectorAll('[data-ord-filter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.orderStatusFilter = btn.getAttribute('data-ord-filter');
        renderOrdersSection();
      });
    });

    el.querySelectorAll('[data-order-status]').forEach((sel) => {
      sel.addEventListener('change', async () => {
        const id = sel.getAttribute('data-order-status');
        try {
          await api(`/api/admin/orders/${id}`, {
            method: 'PATCH',
            body: JSON.stringify({ status: sel.value })
          });
          await loadAllData();
          showToast(`Order ${id} updated to ${sel.value}`);
        } catch (err) {
          showToast(err.message, 'error');
        }
      });
    });
  }

  // ===========================================================================
  // ACCOUNT
  // ===========================================================================

  function renderAccountSection() {
    const el = document.getElementById('section-account');
    el.innerHTML = `
      <div class="panel" style="max-width:620px;">
        <div class="panel-header">
          <h2 class="panel-title">Admin Credentials</h2>
        </div>
        <form id="accountForm" class="panel-body form-section-stack">
          <div class="form-grid-2">
            <label class="field">
              <span class="field-label">Display Name</span>
              <input name="name" class="input" required value="${escapeHtml(state.admin?.name || 'Store Owner')}" />
            </label>
            <label class="field">
              <span class="field-label">Admin Email</span>
              <input name="email" type="email" class="input" required value="${escapeHtml(state.admin?.email || '')}" />
            </label>
          </div>
          <hr class="divider" />
          <label class="field">
            <span class="field-label">Current Password *</span>
            <input name="currentPassword" type="password" class="input" required placeholder="Required to confirm changes" />
          </label>
          <label class="field">
            <span class="field-label">New Password (optional)</span>
            <input name="newPassword" type="password" minlength="6" class="input" placeholder="Leave blank to keep current password" />
          </label>
          <div>
            <button type="submit" class="btn btn-primary">Update Account</button>
          </div>
        </form>
      </div>`;

    document.getElementById('accountForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const form = e.currentTarget;
      const fd = new FormData(form);
      try {
        const res = await api('/api/admin/account', {
          method: 'PUT',
          body: JSON.stringify({
            name: fd.get('name'),
            email: fd.get('email'),
            currentPassword: fd.get('currentPassword'),
            newPassword: fd.get('newPassword') || undefined
          })
        });
        state.admin = res.admin;
        document.getElementById('sidebarAdminName').textContent = res.admin.name;
        document.getElementById('sidebarAdminEmail').textContent = res.admin.email;
        form.reset();
        renderAccountSection();
        showToast('Account settings updated successfully.');
      } catch (err) {
        showToast(err.message, 'error');
      }
    });
  }

  // ===========================================================================
  // GLOBAL EVENT BINDINGS
  // ===========================================================================

  function bindGlobalEvents() {
    // Login form
    document.getElementById('toggleLoginPw').addEventListener('click', () => {
      const input = document.getElementById('loginPassword');
      input.type = input.type === 'password' ? 'text' : 'password';
    });

    document.getElementById('loginForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const errBox = document.getElementById('loginError');
      const btn = document.getElementById('loginSubmitBtn');
      errBox.classList.add('hidden');
      btn.disabled = true;
      btn.textContent = 'Signing in...';
      try {
        const res = await api('/api/auth/login', {
          method: 'POST',
          body: JSON.stringify({
            email: document.getElementById('loginEmail').value,
            password: document.getElementById('loginPassword').value
          })
        });
        state.admin = res.admin;
        showApp();
        await loadAllData();
        showToast('Welcome back!');
      } catch (err) {
        errBox.textContent = err.message;
        errBox.classList.remove('hidden');
      } finally {
        btn.disabled = false;
        btn.textContent = 'Sign In';
      }
    });

    // Logout
    document.getElementById('logoutBtn').addEventListener('click', async () => {
      await fetch('/api/auth/logout', { method: 'POST', credentials: 'same-origin' }).catch(() => {});
      state.settingsDirty = false;
      showLogin();
      showToast('Signed out');
    });

    // Sidebar navigation
    document.querySelectorAll('.sidebar-item[data-section]').forEach((btn) => {
      btn.addEventListener('click', () => switchSection(btn.getAttribute('data-section')));
    });

    document.getElementById('mobileSidebarOpenBtn').addEventListener('click', () => {
      document.getElementById('adminSidebar').classList.add('open');
      document.getElementById('sidebarBackdrop').classList.add('open');
    });
    document.getElementById('sidebarCloseBtn').addEventListener('click', closeSidebar);
    document.getElementById('sidebarBackdrop').addEventListener('click', closeSidebar);

    // Topbar add product
    document.getElementById('topbarAddProductBtn').addEventListener('click', () => openProductModal(null));

    // Product modal controls
    document.getElementById('productModalCloseBtn').addEventListener('click', closeProductModal);
    document.getElementById('productModalCancelBtn').addEventListener('click', closeProductModal);
    document.getElementById('productModalBackdrop').addEventListener('click', closeProductModal);

    document.getElementById('prodImageUrl').addEventListener('input', (e) => {
      if (e.target.value.trim()) {
        document.getElementById('prodImagePreview').src = e.target.value.trim();
      }
    });

    document.getElementById('prodUploadTriggerBtn').addEventListener('click', () => {
      document.getElementById('prodImageFile').click();
    });

    document.getElementById('prodImageFile').addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const status = document.getElementById('prodUploadStatus');
      status.textContent = 'Uploading...';
      try {
        const url = await uploadImageFile(file);
        document.getElementById('prodImageUrl').value = url;
        document.getElementById('prodImagePreview').src = url;
        status.textContent = 'Uploaded successfully!';
      } catch (err) {
        status.textContent = err.message;
        showToast(err.message, 'error');
      } finally {
        e.target.value = '';
      }
    });

    document.getElementById('productForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const saveBtn = document.getElementById('productSaveBtn');
      const id = document.getElementById('prodId').value.trim();
      const payload = {
        name: document.getElementById('prodName').value.trim(),
        category: document.getElementById('prodCategory').value,
        price: Number(document.getElementById('prodPrice').value),
        compareAtPrice: document.getElementById('prodComparePrice').value === '' ? null : Number(document.getElementById('prodComparePrice').value),
        stock: Number(document.getElementById('prodStock').value),
        badge: document.getElementById('prodBadge').value.trim(),
        rating: Number(document.getElementById('prodRating').value) || 4.8,
        reviewsCount: Number(document.getElementById('prodReviews').value) || 0,
        imageUrl: document.getElementById('prodImageUrl').value.trim(),
        shortDescription: document.getElementById('prodShortDesc').value.trim(),
        description: document.getElementById('prodDesc').value.trim(),
        specs: document.getElementById('prodSpecs').value,
        active: document.getElementById('prodActive').checked,
        featured: document.getElementById('prodFeatured').checked
      };

      saveBtn.disabled = true;
      saveBtn.textContent = 'Saving...';
      try {
        if (id) {
          await api(`/api/admin/products/${id}`, { method: 'PUT', body: JSON.stringify(payload) });
          showToast('Product updated!');
        } else {
          await api('/api/admin/products', { method: 'POST', body: JSON.stringify(payload) });
          showToast('Product added to catalog!');
        }
        closeProductModal();
        await loadAllData();
      } catch (err) {
        showToast(err.message, 'error');
      } finally {
        saveBtn.disabled = false;
        saveBtn.textContent = 'Save Product';
      }
    });

    // Delete modal controls
    document.getElementById('deleteModalCloseBtn').addEventListener('click', closeDeleteModal);
    document.getElementById('deleteCancelBtn').addEventListener('click', closeDeleteModal);
    document.getElementById('deleteModalBackdrop').addEventListener('click', closeDeleteModal);
    document.getElementById('deleteConfirmBtn').addEventListener('click', async () => {
      if (!state.deleteTargetId) return;
      try {
        await api(`/api/admin/products/${state.deleteTargetId}`, { method: 'DELETE' });
        closeDeleteModal();
        await loadAllData();
        showToast('Product deleted.');
      } catch (err) {
        showToast(err.message, 'error');
      }
    });

    // Sticky Save Bar
    document.getElementById('saveSettingsBarBtn').addEventListener('click', savePageSettings);
    document.getElementById('discardSettingsBtn').addEventListener('click', () => {
      state.settingsDraft = deepClone(state.settings);
      state.categoriesDraft = deepClone(state.categories);
      setDirty(false);
      renderPagesSection();
      showToast('Changes discarded.');
    });

    // Escape closes modals
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        closeProductModal();
        closeDeleteModal();
        closeSidebar();
      }
    });
  }

  document.addEventListener('DOMContentLoaded', () => {
    refreshIcons();
    bindGlobalEvents();
    checkSession();
  });
})();
