const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const DATA_DIR = path.join(__dirname, '..', 'data');
const STORE_PATH = path.join(DATA_DIR, 'store.json');

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(String(password), salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function createDefaultStore() {
  const now = new Date().toISOString();
  const defaultEmail = process.env.ADMIN_EMAIL || 'admin@lankaloom.com';
  const defaultPassword = process.env.ADMIN_PASSWORD || 'admin123';

  return {
    admin: {
      name: 'Store Owner',
      email: defaultEmail.toLowerCase(),
      passwordHash: hashPassword(defaultPassword),
      updatedAt: now
    },
    settings: {
      brandName: 'LankaLoom',
      tagline: 'Minimalist workspace tools, acoustic audio, and everyday carry essentials crafted for focused work and travel.',
      currencySymbol: '$',
      announcementEnabled: true,
      announcementText: 'Free worldwide shipping on orders over $100 — Use code SAVE10 for 10% off',
      promoCode: 'SAVE10',
      promoDiscountPercent: 10,
      freeShippingThreshold: 100,
      shippingFlatRate: 12,
      hero: {
        eyebrow: '2026 Curated Collection',
        headline: 'Calm, enduring gear for focused work & travel.',
        subtitle: 'Thoughtfully engineered audio, ergonomic desk architecture, and weatherproof carry pieces — stripped of clutter, built to last for years.',
        primaryCtaLabel: 'Explore Collection',
        secondaryCtaLabel: 'Copy SAVE10 Code',
        imageUrl: '/images/hero-setup.jpg',
        imageCaption: 'Featured setup — Studio ANC, Aluminum Riser & Compact 75%',
        stats: [
          { label: 'Customer Rating', value: '4.9 / 5.0' },
          { label: 'Fast Dispatch', value: '24 Hours' },
          { label: 'Hardware Warranty', value: '2 Years' }
        ]
      },
      story: {
        eyebrow: 'Design Philosophy',
        headline: 'Fewer tools, chosen with greater care.',
        body: 'Every piece in the LankaLoom catalog is tested in daily studio workflows across Colombo and remote teams worldwide. We favor anodized aluminum, full-grain textures, repairable joints, and quiet matte finishes over disposable plastic.',
        imageUrl: '/images/story-craft.jpg',
        pillars: [
          {
            title: '2-Year Warranty',
            description: 'Direct repair or replacement coverage on every frame, driver, and switch.'
          },
          {
            title: '24-Hour Dispatch',
            description: 'Orders leave our studio within one business day with tracked global delivery.'
          },
          {
            title: '30-Day Home Trial',
            description: 'Live with your setup. Return anything in original condition for a full refund.'
          }
        ]
      },
      contact: {
        email: 'hello@lankaloom.com',
        phone: '+94 11 234 5678',
        address: '42 Rosmead Place, Colombo 07, Sri Lanka',
        hours: 'Mon – Sat, 9:00 AM – 6:00 PM IST'
      },
      social: {
        instagram: 'https://instagram.com',
        facebook: 'https://facebook.com',
        whatsapp: 'https://wa.me/94112345678',
        twitter: 'https://x.com'
      },
      footer: {
        copyright: '© 2026 LankaLoom Store. All rights reserved.',
        note: 'Crafted for modern creators and remote teams.'
      },
      seo: {
        title: 'LankaLoom — Minimalist Workspace, Audio & Carry Gear',
        description: 'Shop curated minimalist workspace tools, studio ANC headphones, mechanical keyboards, and weatherproof everyday carry essentials.'
      }
    },
    categories: [
      {
        id: 'cat-audio',
        slug: 'audio',
        name: 'Audio',
        description: 'Studio headphones & broadcast microphones'
      },
      {
        id: 'cat-workspace',
        slug: 'workspace',
        name: 'Workspace',
        description: 'Ergonomic risers, keyboards & desk essentials'
      },
      {
        id: 'cat-carry',
        slug: 'carry',
        name: 'Everyday Carry',
        description: 'Weatherproof slings & compact organizers'
      }
    ],
    products: [
      {
        id: 'prod-1',
        name: 'Studio ANC Headphones',
        category: 'audio',
        price: 149,
        compareAtPrice: 179,
        rating: 4.9,
        reviewsCount: 128,
        stock: 18,
        badge: 'Bestseller',
        imageUrl: '/images/anc-headphones.jpg',
        shortDescription: 'Hybrid active noise cancellation with machined aluminum yokes and 40-hour battery life.',
        description: 'Engineered for deep focus in open offices and long-haul flights. Custom 40mm neodymium drivers deliver balanced, fatigue-free studio audio, wrapped in memory-foam lambskin-feel ear cushions and anodized aluminum hinges built for daily travel.',
        specs: ['Hybrid ANC up to -42dB', '40-hour playback (USB-C fast charge)', 'Bluetooth 5.4 multipoint + 3.5mm wired', 'Weight: 268g'],
        featured: true,
        active: true,
        createdAt: '2026-11-10T09:00:00.000Z',
        updatedAt: now
      },
      {
        id: 'prod-2',
        name: 'Aluminum Laptop Riser',
        category: 'workspace',
        price: 59,
        compareAtPrice: null,
        rating: 4.8,
        reviewsCount: 94,
        stock: 32,
        badge: 'Ergonomic',
        imageUrl: '/images/laptop-riser.jpg',
        shortDescription: 'Single-piece CNC silver anodized aluminum stand elevating displays to natural eye level.',
        description: 'Milled from a solid 4mm aluminum sheet with bead-blasted finish to complement modern laptops. The open-back architecture promotes passive airflow during heavy renders while tucking keyboards neatly beneath the base.',
        specs: ['Fits 11" to 17" laptops (up to 6kg)', '6-inch ergonomic screen elevation', 'Non-slip silicone contact pads', 'Pass-through cable management'],
        featured: true,
        active: true,
        createdAt: '2026-11-12T10:30:00.000Z',
        updatedAt: now
      },
      {
        id: 'prod-3',
        name: 'Compact 75% Mechanical Keyboard',
        category: 'workspace',
        price: 119,
        compareAtPrice: 139,
        rating: 4.9,
        reviewsCount: 76,
        stock: 11,
        badge: 'Creator Pick',
        imageUrl: '/images/mech-keyboard.jpg',
        shortDescription: 'Gasket-mounted wireless 75% layout with warm PBT keycaps and hot-swappable tactile switches.',
        description: 'A tactile, quietly dampened mechanical typing experience housed in a low-profile anodized chassis. Features triple-mode wireless connectivity, Mac/Windows legends, and a signature deep forest green escape cap.',
        specs: ['75% compact 81-key layout', 'Hot-swappable 5-pin PCB', 'Tri-mode: 2.4GHz, BT 5.1, USB-C', '4000mAh rechargeable battery'],
        featured: true,
        active: true,
        createdAt: '2026-11-18T14:00:00.000Z',
        updatedAt: now
      },
      {
        id: 'prod-4',
        name: 'Weatherproof Tech Sling',
        category: 'carry',
        price: 79,
        compareAtPrice: null,
        rating: 4.7,
        reviewsCount: 63,
        stock: 22,
        badge: 'Waterproof',
        imageUrl: '/images/tech-sling.jpg',
        shortDescription: 'Recycled ripstop crossbody sling with sealed zips and accordion-style tech organization.',
        description: 'Built for unpredictable commutes and light travel days. Houses an 11-inch tablet, compact camera, charger, and passport without bulk. Finished with aqua-guard zippers, a soft fleece sunglasses pocket, and a vegetable-tanned leather pull.',
        specs: ['4.5L capacity', '420D recycled weatherproof ripstop', 'Padded sleeve fits up to 11" tablet', 'Magnetic quick-release strap'],
        featured: true,
        active: true,
        createdAt: '2026-11-22T08:15:00.000Z',
        updatedAt: now
      },
      {
        id: 'prod-5',
        name: 'USB-C Studio Condenser Mic',
        category: 'audio',
        price: 95,
        compareAtPrice: null,
        rating: 4.8,
        reviewsCount: 54,
        stock: 4,
        badge: 'Low Stock',
        imageUrl: '/images/condenser-mic.jpg',
        shortDescription: 'Broadcast-clarity cardioid microphone with zero-latency monitoring and weighted steel stand.',
        description: 'Plug straight into your laptop or phone for warm, crisp vocal capture during podcasts, client calls, and voiceovers. Includes a capacitive mute touch control, integrated pop filter, and heavy vibration-damping desk yoke.',
        specs: ['24-bit / 96kHz high-res capture', 'Cardioid polar pattern rejects room noise', 'Tap-to-mute & headphone gain dial', 'USB-C plug-and-play (Mac, Win, iPad)'],
        featured: true,
        active: true,
        createdAt: '2026-12-01T11:20:00.000Z',
        updatedAt: now
      },
      {
        id: 'prod-6',
        name: 'Focused Desk Starter Bundle',
        category: 'workspace',
        price: 199,
        compareAtPrice: 238,
        rating: 5.0,
        reviewsCount: 29,
        stock: 7,
        badge: 'Save $39',
        imageUrl: '/images/studio-bundle.jpg',
        shortDescription: 'Curated pairing of our Compact 75% Keyboard and Aluminum Laptop Riser for instant ergonomics.',
        description: 'Upgrade your entire daily posture and typing cadence in one box. Combines our best-selling CNC Aluminum Laptop Riser with the Compact 75% Wireless Mechanical Keyboard at an exclusive studio bundle rate.',
        specs: ['Includes Aluminum Laptop Riser', 'Includes Compact 75% Keyboard', 'Matched braided USB-C cable', 'Ships in recyclable gift packaging'],
        featured: false,
        active: true,
        createdAt: '2026-12-05T16:45:00.000Z',
        updatedAt: now
      }
    ],
    orders: [
      {
        id: 'LL-1042',
        customer: {
          name: 'Kasun Perera',
          email: 'kasun.perera@example.com',
          phone: '+94 77 412 8890',
          address: '18 Barnes Place',
          city: 'Colombo 07'
        },
        paymentMethod: 'Card',
        items: [
          { productId: 'prod-1', name: 'Studio ANC Headphones', price: 149, qty: 1 },
          { productId: 'prod-2', name: 'Aluminum Laptop Riser', price: 59, qty: 1 }
        ],
        promoCode: 'SAVE10',
        subtotal: 208,
        discount: 20.8,
        shipping: 0,
        total: 187.2,
        status: 'Shipped',
        createdAt: '2026-12-23T10:15:00.000Z'
      },
      {
        id: 'LL-1043',
        customer: {
          name: 'Amaya Silva',
          email: 'amaya.silva@example.com',
          phone: '+94 71 902 3341',
          address: '104 Peradeniya Road',
          city: 'Kandy'
        },
        paymentMethod: 'Cash on Delivery',
        items: [
          { productId: 'prod-3', name: 'Compact 75% Mechanical Keyboard', price: 119, qty: 1 }
        ],
        promoCode: null,
        subtotal: 119,
        discount: 0,
        shipping: 0,
        total: 119,
        status: 'Pending',
        createdAt: '2026-12-26T14:40:00.000Z'
      }
    ]
  };
}

function ensureDataDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function readStore() {
  ensureDataDir();
  if (!fs.existsSync(STORE_PATH)) {
    const seeded = createDefaultStore();
    writeStore(seeded);
    return seeded;
  }
  const raw = fs.readFileSync(STORE_PATH, 'utf8');
  return JSON.parse(raw);
}

function writeStore(data) {
  ensureDataDir();
  const tmpPath = `${STORE_PATH}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tmpPath, STORE_PATH);
}

function slugify(input) {
  return String(input || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'category';
}

function safeImageUrl(value, fallback = '') {
  const str = String(value || '').trim();
  if (!str) return fallback;
  if (str.startsWith('/')) return str;
  try {
    const parsed = new URL(str);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') return parsed.toString();
  } catch {
    return fallback;
  }
  return fallback;
}

function safeExternalUrl(value) {
  const str = String(value || '').trim();
  if (!str) return '';
  try {
    const parsed = new URL(str);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') return parsed.toString();
  } catch {
    return '';
  }
  return '';
}

module.exports = {
  DATA_DIR,
  STORE_PATH,
  hashPassword,
  readStore,
  writeStore,
  slugify,
  safeImageUrl,
  safeExternalUrl
};
