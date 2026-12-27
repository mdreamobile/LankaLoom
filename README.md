# LankaLoom — Modern E-Commerce Storefront & Admin Panel

A full-stack, mobile-responsive e-commerce storefront with a warm editorial UX/UI and a dedicated password-protected backend admin panel for managing products, categories, orders, and every page detail on the site.

## Key Features

### Storefront (`/`)
- **Responsive Modern UX/UI:** Crafted with custom Vanilla CSS design tokens, `Fraunces` editorial serif headings paired with `Plus Jakarta Sans`, smooth micro-interactions, and full adaptability from `320px` mobile screens to wide desktops.
- **Live Dynamic Content:** Announcement bar, hero banner, stats, product catalog, categories, brand philosophy/story section, guarantees, contact info, social links, SEO tags, and footer all load directly from the backend API.
- **Search, Filter & Sort:** Synced desktop and mobile live search, dynamic category tabs, and sorting (*Featured*, *Price: Low to High*, *Price: High to Low*, *Highest Rated*, *Newest Arrivals*).
- **Quick View Modal:** Detailed product gallery view, specifications list, stock availability, wishlist toggle, and one-click *Add to Bag*.
- **Shopping Bag & Wishlist Drawers:** Persistent cart & wishlist (`localStorage`), free-shipping progress meter, backend-validated promo code (`SAVE10` = 10% off), and real checkout form saving orders straight to the backend and updating stock counts.

### Backend Admin Panel (`/admin`)
- **Protected Authentication:** Salted `scrypt` password hashing with server-side session tokens stored in `HttpOnly; SameSite=Lax` cookies.
- **Overview Dashboard:** Revenue KPI, order count, pending orders badge, active vs total products, low-stock alerts, and quick actions.
- **Product Management (CRUD):** Add, edit, hide/show, feature/unfeature, search, filter, and delete products with **real image uploads** (`JPG`, `PNG`, `WebP`, `GIF` up to 5MB) or external image URLs.
- **Page Details Editor (CMS):** Live-edit every section of the storefront through organized tabs:
  - *Brand & Promo* (name, tagline, currency symbol, announcement bar, promo code/discount %, shipping rules)
  - *Hero Banner* (eyebrow, headline, subtitle, CTA buttons, hero image, caption, highlight stats)
  - *Story & Guarantees* (eyebrow, headline, body copy, image, value pillars)
  - *Categories* (add, rename, edit slug/description, delete)
  - *Contact, Footer & SEO* (email, phone, address, hours, social links, copyright, SEO title & meta description)
- **Orders Management:** Filter orders by status, inspect shipping details and line items, and update fulfillment status (`Pending` → `Processing` → `Shipped` → `Delivered` / `Cancelled`).
- **Account Settings:** Update admin display name, email, and password.

## Tech Stack
- **Backend:** Node.js 22, Express 5, Multer (file uploads), native `crypto` (`scrypt` + timing-safe compare), atomic file-backed JSON storage (`data/store.json`).
- **Frontend:** Semantic HTML5, Vanilla CSS (custom design system), Vanilla JavaScript, Lucide Icons, Google Fonts.

## Running Locally

```bash
npm install
npm start
```

- **Storefront:** `http://localhost:3000/`
- **Admin Panel:** `http://localhost:3000/admin`

### Admin Configuration
Configure your admin credentials before first startup using environment variables:

```bash
ADMIN_EMAIL=you@yourdomain.com ADMIN_PASSWORD=your-strong-password npm start
```

> You can update your admin name, email, and password anytime inside the **Account** tab after signing in.

## Project Structure

```text
LankaLoom/
├── server.js               # Express 5 API server, uploads & static routing
├── lib/
│   ├── store.js            # Atomic JSON database & default seed data
│   └── auth.js             # Password hashing & cookie session auth
├── data/                   # Runtime store.json & sessions.json (auto-created)
└── public/
    ├── index.html          # Storefront UI
    ├── admin.html          # Admin Panel UI
    ├── css/
    │   ├── tokens.css      # Shared design tokens & primitives
    │   ├── store.css       # Storefront responsive styles
    │   └── admin.css       # Admin panel responsive styles
    ├── js/
    │   ├── store.js        # Storefront client logic
    │   └── admin.js        # Admin panel client logic
    ├── images/             # Studio product & editorial photography
    └── uploads/            # Admin-uploaded product & page images
```
