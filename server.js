const express = require('express');
const multer = require('multer');
const path = require('node:path');
const fs = require('node:fs');
const crypto = require('node:crypto');

const { readStore, writeStore, slugify, safeImageUrl, safeExternalUrl } = require('./lib/store');
const {
  hashPassword,
  verifyPassword,
  createSession,
  destroySession,
  destroyAllSessions,
  getSessionFromReq,
  setSessionCookie,
  clearSessionCookie,
  requireAdmin
} = require('./lib/auth');

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const PUBLIC_DIR = path.join(__dirname, 'public');
const UPLOADS_DIR = path.join(PUBLIC_DIR, 'uploads');

if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

// Security headers
app.disable('x-powered-by');
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

app.use(express.json({ limit: '2mb' }));

// File upload config for product & page images
const ALLOWED_MIME = {
  'image/jpeg': '.jpg',
  'image/jpg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/gif': '.gif'
};

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, UPLOADS_DIR),
  filename: (req, file, cb) => {
    const ext = ALLOWED_MIME[file.mimetype] || '.jpg';
    const stamp = Date.now();
    const rand = crypto.randomBytes(6).toString('hex');
    cb(null, `upload-${stamp}-${rand}${ext}`);
  }
});

const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (!ALLOWED_MIME[file.mimetype]) {
      return cb(new Error('Only JPG, PNG, WebP, and GIF images are allowed.'));
    }
    cb(null, true);
  }
});

// Helper to safely delete an uploaded image if it's local to /uploads/
function maybeCleanupUpload(imageUrl, store) {
  if (!imageUrl || typeof imageUrl !== 'string' || !imageUrl.startsWith('/uploads/')) return;
  const filename = path.basename(imageUrl);
  const fullPath = path.join(UPLOADS_DIR, filename);
  if (!fullPath.startsWith(UPLOADS_DIR + path.sep)) return;

  // Ensure nothing else still references this file
  const usedByProduct = store.products.some((p) => p.imageUrl === imageUrl);
  const usedBySettings =
    store.settings.hero?.imageUrl === imageUrl || store.settings.story?.imageUrl === imageUrl;
  if (!usedByProduct && !usedBySettings && fs.existsSync(fullPath)) {
    fs.unlink(fullPath, () => {});
  }
}

// =============================================================================
// PUBLIC API
// =============================================================================

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

app.get('/api/storefront', (req, res) => {
  const store = readStore();
  const activeProducts = store.products.filter((p) => p.active !== false);
  res.json({
    settings: store.settings,
    categories: store.categories,
    products: activeProducts
  });
});

app.get('/api/products', (req, res) => {
  const store = readStore();
  let list = store.products.filter((p) => p.active !== false);

  const { category, search, sort, featured } = req.query;
  if (category && category !== 'all') {
    list = list.filter((p) => p.category === String(category));
  }
  if (featured === 'true') {
    list = list.filter((p) => Boolean(p.featured));
  }
  if (search) {
    const q = String(search).trim().toLowerCase();
    list = list.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        (p.shortDescription || '').toLowerCase().includes(q) ||
        (p.badge || '').toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q)
    );
  }

  switch (sort) {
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

  res.json({ products: list });
});

app.get('/api/products/:id', (req, res) => {
  const store = readStore();
  const product = store.products.find((p) => p.id === req.params.id && p.active !== false);
  if (!product) return res.status(404).json({ error: 'Product not found.' });
  res.json({ product });
});

app.post('/api/promo/validate', (req, res) => {
  const store = readStore();
  const submitted = String(req.body?.code || '').trim().toUpperCase();
  const configured = String(store.settings.promoCode || '').trim().toUpperCase();
  const percent = Number(store.settings.promoDiscountPercent) || 0;

  if (!configured || percent <= 0 || submitted !== configured) {
    return res.status(400).json({
      valid: false,
      error: configured
        ? `Invalid promo code. Try ${configured} for ${percent}% off.`
        : 'Promo code is not active.'
    });
  }

  res.json({ valid: true, code: configured, discountPercent: percent });
});

app.post('/api/orders', (req, res) => {
  const store = readStore();
  const { customer, items, promoCode, paymentMethod } = req.body || {};

  if (!customer || !customer.name?.trim() || !customer.email?.trim() || !customer.address?.trim()) {
    return res.status(400).json({ error: 'Please complete all required customer and shipping fields.' });
  }
  if (!Array.isArray(items) || items.length === 0) {
    return res.status(400).json({ error: 'Your cart is empty.' });
  }

  const normalizedItems = [];
  let subtotal = 0;

  for (const entry of items) {
    const qty = Math.floor(Number(entry?.qty));
    const product = store.products.find((p) => p.id === entry?.id && p.active !== false);
    if (!product || !Number.isFinite(qty) || qty <= 0) {
      return res.status(400).json({ error: 'One or more items in your cart are no longer available.' });
    }
    if (product.stock < qty) {
      return res.status(400).json({
        error: `Only ${product.stock} left in stock for "${product.name}".`
      });
    }
    normalizedItems.push({
      productId: product.id,
      name: product.name,
      price: Number(product.price),
      qty
    });
    subtotal += Number(product.price) * qty;
  }

  // Decrement stock
  for (const line of normalizedItems) {
    const product = store.products.find((p) => p.id === line.productId);
    if (product) {
      product.stock = Math.max(0, product.stock - line.qty);
      product.updatedAt = new Date().toISOString();
    }
  }

  // Calculate discount & shipping server-side
  const configuredCode = String(store.settings.promoCode || '').trim().toUpperCase();
  const submittedCode = String(promoCode || '').trim().toUpperCase();
  const discountPercent =
    configuredCode && submittedCode === configuredCode ? Number(store.settings.promoDiscountPercent) || 0 : 0;

  const discount = Number(((subtotal * discountPercent) / 100).toFixed(2));
  const afterDiscount = Math.max(0, subtotal - discount);
  const threshold = Number(store.settings.freeShippingThreshold) || 0;
  const flatRate = Number(store.settings.shippingFlatRate) || 0;
  const shipping = threshold > 0 && afterDiscount >= threshold ? 0 : flatRate;
  const total = Number((afterDiscount + shipping).toFixed(2));

  const nextNum = 1044 + store.orders.length;
  const order = {
    id: `LL-${nextNum}`,
    customer: {
      name: customer.name.trim().slice(0, 120),
      email: customer.email.trim().slice(0, 160),
      phone: String(customer.phone || '').trim().slice(0, 40),
      address: customer.address.trim().slice(0, 240),
      city: String(customer.city || '').trim().slice(0, 100)
    },
    paymentMethod: paymentMethod === 'Card' ? 'Card' : 'Cash on Delivery',
    items: normalizedItems,
    promoCode: discount > 0 ? configuredCode : null,
    subtotal: Number(subtotal.toFixed(2)),
    discount,
    shipping,
    total,
    status: 'Pending',
    createdAt: new Date().toISOString()
  };

  store.orders.unshift(order);
  writeStore(store);

  res.status(201).json({ order });
});

// =============================================================================
// AUTH API
// =============================================================================

app.get('/api/auth/me', (req, res) => {
  const found = getSessionFromReq(req);
  if (!found) return res.json({ authenticated: false });
  const store = readStore();
  res.json({
    authenticated: true,
    admin: {
      name: store.admin.name,
      email: store.admin.email,
      updatedAt: store.admin.updatedAt
    }
  });
});

app.post('/api/auth/login', (req, res) => {
  const email = String(req.body?.email || '').trim().toLowerCase();
  const password = String(req.body?.password || '');
  if (!email || !password) {
    return res.status(400).json({ error: 'Email and password are required.' });
  }

  const store = readStore();
  if (email !== store.admin.email.toLowerCase() || !verifyPassword(password, store.admin.passwordHash)) {
    return res.status(401).json({ error: 'Invalid email or password.' });
  }

  const { token } = createSession(store.admin.email);
  setSessionCookie(res, token);
  res.json({
    authenticated: true,
    admin: { name: store.admin.name, email: store.admin.email }
  });
});

app.post('/api/auth/logout', (req, res) => {
  const found = getSessionFromReq(req);
  if (found) destroySession(found.token);
  clearSessionCookie(res);
  res.json({ ok: true });
});

// =============================================================================
// PROTECTED ADMIN API
// =============================================================================

app.get('/api/admin/overview', requireAdmin, (req, res) => {
  const store = readStore();
  const activeProducts = store.products.filter((p) => p.active !== false);
  const lowStockProducts = store.products.filter((p) => p.stock <= 5);
  const validOrders = store.orders.filter((o) => o.status !== 'Cancelled');
  const totalRevenue = validOrders.reduce((sum, o) => sum + (Number(o.total) || 0), 0);
  const pendingOrders = store.orders.filter((o) => o.status === 'Pending').length;

  res.json({
    stats: {
      totalProducts: store.products.length,
      activeProducts: activeProducts.length,
      lowStockCount: lowStockProducts.length,
      totalCategories: store.categories.length,
      totalOrders: store.orders.length,
      pendingOrders,
      totalRevenue: Number(totalRevenue.toFixed(2))
    },
    currencySymbol: store.settings.currencySymbol || '$',
    recentOrders: store.orders.slice(0, 5),
    lowStockProducts: lowStockProducts.slice(0, 5)
  });
});

// Products CRUD
app.get('/api/admin/products', requireAdmin, (req, res) => {
  const store = readStore();
  res.json({ products: store.products, categories: store.categories });
});

function sanitizeProductPayload(body, categories, existing = null) {
  const name = String(body.name ?? existing?.name ?? '').trim();
  if (!name) return { error: 'Product name is required.' };

  const price = Number(body.price ?? existing?.price);
  if (!Number.isFinite(price) || price < 0) return { error: 'Please enter a valid price.' };

  const rawCompare = body.compareAtPrice;
  let compareAtPrice = existing?.compareAtPrice ?? null;
  if (rawCompare !== undefined) {
    if (rawCompare === null || rawCompare === '') {
      compareAtPrice = null;
    } else {
      const parsedCompare = Number(rawCompare);
      compareAtPrice = Number.isFinite(parsedCompare) && parsedCompare > price ? parsedCompare : null;
    }
  }

  const stockRaw = Number(body.stock ?? existing?.stock ?? 0);
  const stock = Number.isFinite(stockRaw) && stockRaw >= 0 ? Math.floor(stockRaw) : 0;

  const ratingRaw = Number(body.rating ?? existing?.rating ?? 4.8);
  const rating = Number.isFinite(ratingRaw) ? Math.min(5, Math.max(1, Number(ratingRaw.toFixed(1)))) : 4.8;

  const reviewsRaw = Number(body.reviewsCount ?? existing?.reviewsCount ?? 0);
  const reviewsCount = Number.isFinite(reviewsRaw) && reviewsRaw >= 0 ? Math.floor(reviewsRaw) : 0;

  const categorySlug = String(body.category ?? existing?.category ?? categories[0]?.slug ?? 'general').trim();

  let specs = existing?.specs || [];
  if (Array.isArray(body.specs)) {
    specs = body.specs.map((s) => String(s).trim()).filter(Boolean).slice(0, 12);
  } else if (typeof body.specs === 'string') {
    specs = body.specs
      .split(/\r?\n|,/)
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 12);
  }

  const imageUrl = safeImageUrl(
    body.imageUrl !== undefined ? body.imageUrl : existing?.imageUrl,
    '/images/hero-setup.jpg'
  );

  return {
    data: {
      name: name.slice(0, 120),
      category: categorySlug,
      price: Number(price.toFixed(2)),
      compareAtPrice: compareAtPrice !== null ? Number(compareAtPrice.toFixed(2)) : null,
      stock,
      rating,
      reviewsCount,
      badge: String(body.badge ?? existing?.badge ?? '').trim().slice(0, 32),
      imageUrl,
      shortDescription: String(body.shortDescription ?? existing?.shortDescription ?? '').trim().slice(0, 260),
      description: String(body.description ?? existing?.description ?? '').trim().slice(0, 2000),
      specs,
      featured: body.featured !== undefined ? Boolean(body.featured) : Boolean(existing?.featured),
      active: body.active !== undefined ? Boolean(body.active) : existing ? existing.active !== false : true
    }
  };
}

app.post('/api/admin/products', requireAdmin, (req, res) => {
  const store = readStore();
  const parsed = sanitizeProductPayload(req.body || {}, store.categories);
  if (parsed.error) return res.status(400).json({ error: parsed.error });

  const now = new Date().toISOString();
  const product = {
    id: `prod-${crypto.randomBytes(4).toString('hex')}`,
    ...parsed.data,
    createdAt: now,
    updatedAt: now
  };

  store.products.unshift(product);
  writeStore(store);
  res.status(201).json({ product });
});

app.put('/api/admin/products/:id', requireAdmin, (req, res) => {
  const store = readStore();
  const idx = store.products.findIndex((p) => p.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'Product not found.' });

  const existing = store.products[idx];
  const oldImage = existing.imageUrl;
  const parsed = sanitizeProductPayload(req.body || {}, store.categories, existing);
  if (parsed.error) return res.status(400).json({ error: parsed.error });

  const updated = {
    ...existing,
    ...parsed.data,
    updatedAt: new Date().toISOString()
  };

  store.products[idx] = updated;
  writeStore(store);

  if (oldImage !== updated.imageUrl) {
    maybeCleanupUpload(oldImage, store);
  }

  res.json({ product: updated });
});

app.delete('/api/admin/products/:id', requireAdmin, (req, res) => {
  const store = readStore();
  const idx = store.products.findIndex((p) => p.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'Product not found.' });

  const [removed] = store.products.splice(idx, 1);
  writeStore(store);
  maybeCleanupUpload(removed.imageUrl, store);

  res.json({ ok: true, id: removed.id });
});

// Page Settings & Categories Editor
app.get('/api/admin/settings', requireAdmin, (req, res) => {
  const store = readStore();
  res.json({ settings: store.settings, categories: store.categories });
});

app.put('/api/admin/settings', requireAdmin, (req, res) => {
  const store = readStore();
  const body = req.body || {};
  const incoming = body.settings || body;
  const cur = store.settings;

  const oldHeroImg = cur.hero?.imageUrl;
  const oldStoryImg = cur.story?.imageUrl;

  const nextSettings = {
    brandName: String(incoming.brandName ?? cur.brandName).trim().slice(0, 80) || cur.brandName,
    tagline: String(incoming.tagline ?? cur.tagline).trim().slice(0, 320),
    currencySymbol: String(incoming.currencySymbol ?? cur.currencySymbol).trim().slice(0, 8) || '$',
    announcementEnabled:
      incoming.announcementEnabled !== undefined ? Boolean(incoming.announcementEnabled) : cur.announcementEnabled,
    announcementText: String(incoming.announcementText ?? cur.announcementText).trim().slice(0, 220),
    promoCode: String(incoming.promoCode ?? cur.promoCode).trim().toUpperCase().slice(0, 32),
    promoDiscountPercent: Math.min(
      90,
      Math.max(0, Number(incoming.promoDiscountPercent ?? cur.promoDiscountPercent) || 0)
    ),
    freeShippingThreshold: Math.max(0, Number(incoming.freeShippingThreshold ?? cur.freeShippingThreshold) || 0),
    shippingFlatRate: Math.max(0, Number(incoming.shippingFlatRate ?? cur.shippingFlatRate) || 0),
    hero: {
      eyebrow: String(incoming.hero?.eyebrow ?? cur.hero.eyebrow).trim().slice(0, 80),
      headline: String(incoming.hero?.headline ?? cur.hero.headline).trim().slice(0, 160),
      subtitle: String(incoming.hero?.subtitle ?? cur.hero.subtitle).trim().slice(0, 420),
      primaryCtaLabel: String(incoming.hero?.primaryCtaLabel ?? cur.hero.primaryCtaLabel).trim().slice(0, 60),
      secondaryCtaLabel: String(incoming.hero?.secondaryCtaLabel ?? cur.hero.secondaryCtaLabel).trim().slice(0, 60),
      imageUrl: safeImageUrl(incoming.hero?.imageUrl ?? cur.hero.imageUrl, '/images/hero-setup.jpg'),
      imageCaption: String(incoming.hero?.imageCaption ?? cur.hero.imageCaption).trim().slice(0, 140),
      stats: Array.isArray(incoming.hero?.stats)
        ? incoming.hero.stats
            .slice(0, 4)
            .map((s) => ({
              label: String(s?.label || '').trim().slice(0, 50),
              value: String(s?.value || '').trim().slice(0, 40)
            }))
            .filter((s) => s.label && s.value)
        : cur.hero.stats
    },
    story: {
      eyebrow: String(incoming.story?.eyebrow ?? cur.story.eyebrow).trim().slice(0, 80),
      headline: String(incoming.story?.headline ?? cur.story.headline).trim().slice(0, 160),
      body: String(incoming.story?.body ?? cur.story.body).trim().slice(0, 800),
      imageUrl: safeImageUrl(incoming.story?.imageUrl ?? cur.story.imageUrl, '/images/story-craft.jpg'),
      pillars: Array.isArray(incoming.story?.pillars)
        ? incoming.story.pillars
            .slice(0, 4)
            .map((p) => ({
              title: String(p?.title || '').trim().slice(0, 60),
              description: String(p?.description || '').trim().slice(0, 220)
            }))
            .filter((p) => p.title)
        : cur.story.pillars
    },
    contact: {
      email: String(incoming.contact?.email ?? cur.contact.email).trim().slice(0, 120),
      phone: String(incoming.contact?.phone ?? cur.contact.phone).trim().slice(0, 40),
      address: String(incoming.contact?.address ?? cur.contact.address).trim().slice(0, 200),
      hours: String(incoming.contact?.hours ?? cur.contact.hours).trim().slice(0, 100)
    },
    social: {
      instagram: safeExternalUrl(incoming.social?.instagram ?? cur.social.instagram),
      facebook: safeExternalUrl(incoming.social?.facebook ?? cur.social.facebook),
      whatsapp: safeExternalUrl(incoming.social?.whatsapp ?? cur.social.whatsapp),
      twitter: safeExternalUrl(incoming.social?.twitter ?? cur.social.twitter)
    },
    footer: {
      copyright: String(incoming.footer?.copyright ?? cur.footer.copyright).trim().slice(0, 180),
      note: String(incoming.footer?.note ?? cur.footer.note).trim().slice(0, 180)
    },
    seo: {
      title: String(incoming.seo?.title ?? cur.seo.title).trim().slice(0, 120),
      description: String(incoming.seo?.description ?? cur.seo.description).trim().slice(0, 300)
    }
  };

  store.settings = nextSettings;

  // Optionally update categories in the same save payload
  if (Array.isArray(body.categories)) {
    const seen = new Set();
    const cleaned = [];
    for (const c of body.categories) {
      const name = String(c?.name || '').trim().slice(0, 60);
      if (!name) continue;
      let slug = slugify(c?.slug || name);
      if (seen.has(slug)) slug = `${slug}-${cleaned.length + 1}`;
      seen.add(slug);
      cleaned.push({
        id: c?.id ? String(c.id).slice(0, 40) : `cat-${crypto.randomBytes(3).toString('hex')}`,
        slug,
        name,
        description: String(c?.description || '').trim().slice(0, 140)
      });
    }
    if (cleaned.length > 0) {
      store.categories = cleaned;
    }
  }

  writeStore(store);

  if (oldHeroImg !== nextSettings.hero.imageUrl) maybeCleanupUpload(oldHeroImg, store);
  if (oldStoryImg !== nextSettings.story.imageUrl) maybeCleanupUpload(oldStoryImg, store);

  res.json({ settings: store.settings, categories: store.categories });
});

// Orders Management
const VALID_ORDER_STATUSES = ['Pending', 'Processing', 'Shipped', 'Delivered', 'Cancelled'];

app.get('/api/admin/orders', requireAdmin, (req, res) => {
  const store = readStore();
  res.json({ orders: store.orders, currencySymbol: store.settings.currencySymbol || '$' });
});

app.patch('/api/admin/orders/:id', requireAdmin, (req, res) => {
  const store = readStore();
  const order = store.orders.find((o) => o.id === req.params.id);
  if (!order) return res.status(404).json({ error: 'Order not found.' });

  const status = String(req.body?.status || '').trim();
  if (!VALID_ORDER_STATUSES.includes(status)) {
    return res.status(400).json({ error: 'Invalid order status.' });
  }

  order.status = status;
  writeStore(store);
  res.json({ order });
});

// Image Upload
app.post('/api/admin/upload', requireAdmin, (req, res) => {
  upload.single('image')(req, res, (err) => {
    if (err) {
      return res.status(400).json({ error: err.message || 'Image upload failed.' });
    }
    if (!req.file) {
      return res.status(400).json({ error: 'Please select an image file to upload.' });
    }
    res.status(201).json({
      url: `/uploads/${req.file.filename}`,
      filename: req.file.filename,
      size: req.file.size
    });
  });
});

// Admin Account Settings
app.put('/api/admin/account', requireAdmin, (req, res) => {
  const store = readStore();
  const { name, email, currentPassword, newPassword } = req.body || {};

  if (!currentPassword || !verifyPassword(currentPassword, store.admin.passwordHash)) {
    return res.status(400).json({ error: 'Current password is incorrect.' });
  }

  if (name && name.trim()) {
    store.admin.name = name.trim().slice(0, 80);
  }
  if (email && email.trim()) {
    store.admin.email = email.trim().toLowerCase().slice(0, 120);
  }
  let passwordChanged = false;
  if (newPassword) {
    if (String(newPassword).length < 6) {
      return res.status(400).json({ error: 'New password must be at least 6 characters.' });
    }
    store.admin.passwordHash = hashPassword(newPassword);
    passwordChanged = true;
  }

  store.admin.updatedAt = new Date().toISOString();
  writeStore(store);

  if (passwordChanged) {
    destroyAllSessions();
    const { token } = createSession(store.admin.email);
    setSessionCookie(res, token);
  }

  res.json({
    ok: true,
    admin: {
      name: store.admin.name,
      email: store.admin.email,
      updatedAt: store.admin.updatedAt
    }
  });
});

// =============================================================================
// STATIC FILES & CLEAN PAGE ROUTES
// =============================================================================

app.use(express.static(PUBLIC_DIR, { extensions: ['html'] }));

app.get('/admin', (req, res) => {
  res.sendFile(path.join(PUBLIC_DIR, 'admin.html'));
});

app.get('/', (req, res) => {
  res.sendFile(path.join(PUBLIC_DIR, 'index.html'));
});

// Fallback for unknown API routes
app.use('/api', (req, res) => {
  res.status(404).json({ error: 'API endpoint not found.' });
});

// Fallback to storefront for other GET routes
app.use((req, res) => {
  res.sendFile(path.join(PUBLIC_DIR, 'index.html'));
});

// Ensure store exists on startup
readStore();

app.listen(PORT, () => {
  console.log(`LankaLoom server running at http://localhost:${PORT}`);
  console.log(`Admin panel available at http://localhost:${PORT}/admin`);
});
