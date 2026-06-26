/* ========================================
   MyWebStore - Main Application Script
   ======================================== */

// ========== Configuration ==========
const CONFIG = {
  API_BASE: '/api',
  SITE_NAME: 'MyWebStore',
};

// ========== State Management ==========
const AppState = {
  user: null,
  token: localStorage.getItem('token') || null,
  sessionId: localStorage.getItem('sessionId') || generateSessionId(),
  cart: { items: [], total: 0 },
  wishlist: [],
  currentPage: null,

  async init() {
    if (this.token) {
      await this.fetchUser().catch(() => {});
    }
    this.updateCartCount();
  },

  setUser(user) {
    this.user = user;
    this.updateNav();
  },

  async logout() {
    this.user = null;
    this.token = null;
    localStorage.removeItem('token');
    try { await fetch(`${CONFIG.API_BASE}/auth/logout`, { method: 'POST' }); } catch {}
    this.updateNav();
    // Reset chat widget
    if (window.chatWidget) window.chatWidget.reset();
    navigate('/');
  },

  async fetchUser() {
    try {
      const res = await apiGet('/auth/me');
      if (res) {
        this.user = res;
        this.updateNav();
      }
    } catch (e) {
      this.token = null;
      localStorage.removeItem('token');
    }
  },

  updateNav() {
    const authLinks = document.getElementById('nav-auth-links');
    const userMenu = document.getElementById('nav-user-menu');
    if (!authLinks || !userMenu) return;

    if (this.user) {
      // Logged in: show user menu, hide auth links
      authLinks.style.display = 'none';
      userMenu.style.display = 'flex';
      const userName = document.getElementById('user-name');
      if (userName) userName.textContent = this.user.firstName || this.user.email;
    } else {
      // Logged out: show auth links, hide user menu
      authLinks.style.display = '';
      userMenu.style.display = 'none';
    }
  },

  async updateCartCount() {
    try {
      const data = await apiCart();
      if (data) {
        this.cart = data;
        const count = data.items.reduce((sum, i) => sum + i.quantity, 0);
        const cartCount = document.querySelector('.nav__cart-count');
        if (cartCount) {
          cartCount.textContent = count;
          cartCount.style.display = count > 0 ? 'flex' : 'none';
        }
      }
    } catch (e) { /* ignore */ }
  },
};

// ========== API Helpers ==========
function generateSessionId() {
  const id = 'sess_' + Math.random().toString(36).substring(2) + Date.now().toString(36);
  localStorage.setItem('sessionId', id);
  return id;
}

async function apiGet(path, params = {}) {
  const url = new URL(`${CONFIG.API_BASE}${path}`, window.location.origin);
  Object.entries(params).forEach(([k, v]) => url.searchParams.set(k, v));
  const headers = { 'X-Session-Id': AppState.sessionId };
  if (AppState.token) headers['Authorization'] = `Bearer ${AppState.token}`;
  const res = await fetch(url, { headers });
  if (!res.ok) {
    if (res.status === 401) { AppState.logout(); }
    return null;
  }
  return res.json();
}

async function apiPost(path, body = {}) {
  const headers = {
    'Content-Type': 'application/json',
    'X-Session-Id': AppState.sessionId,
  };
  if (AppState.token) headers['Authorization'] = `Bearer ${AppState.token}`;
  const res = await fetch(`${CONFIG.API_BASE}${path}`, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  });
  // Try to parse JSON, fallback to text error
  let data;
  try {
    data = await res.json();
  } catch {
    throw new Error(`Server error (${res.status})`);
  }
  if (!res.ok) throw new Error(data.error || data.message || `Request failed (${res.status})`);
  return data;
}

async function apiPut(path, body = {}) {
  const headers = {
    'Content-Type': 'application/json',
    'X-Session-Id': AppState.sessionId,
  };
  if (AppState.token) headers['Authorization'] = `Bearer ${AppState.token}`;
  const res = await fetch(`${CONFIG.API_BASE}${path}`, {
    method: 'PUT',
    headers,
    body: JSON.stringify(body),
  });
  let data;
  try { data = await res.json(); } catch { throw new Error(`Server error (${res.status})`); }
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data;
}

async function apiDelete(path) {
  const headers = { 'X-Session-Id': AppState.sessionId };
  if (AppState.token) headers['Authorization'] = `Bearer ${AppState.token}`;
  const res = await fetch(`${CONFIG.API_BASE}${path}`, { method: 'DELETE', headers });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Request failed');
  return data;
}

async function apiCart() {
  return apiGet('/cart');
}

// ========== Router ==========
function navigate(path, data = {}) {
  history.pushState(data, '', path);
  routePage();
}

function routePage() {
  const path = window.location.pathname;
  AppState.currentPage = path;

  // Hide all pages
  document.querySelectorAll('[data-page]').forEach(el => el.classList.add('hidden'));

  const main = document.getElementById('main-content');

  // Route to correct handler
  const routes = {
    '/': renderHome,
    '/store': renderStore,
    '/iphone': () => renderCategory('iphone'),
    '/mac': () => renderCategory('mac'),
    '/ipad': () => renderCategory('ipad'),
    '/watch': () => renderCategory('watch'),
    '/vision': () => renderCategory('vision'),
    '/airpods': () => renderCategory('airpods'),
    '/tv-home': () => renderCategory('tv-home'),
    '/accessories': () => renderCategory('accessories'),
    '/entertainment': renderEntertainment,
    '/support': renderSupport,
    '/cart': renderCart,
    '/signin': renderSignIn,
    '/signup': renderSignUp,
    '/search': renderSearch,
  };

  // Dynamic product route
  if (path.startsWith('/product/')) {
    const slug = path.replace('/product/', '');
    renderProduct(slug);
    return;
  }

  // Dynamic category pages from nav
  if (routes[path]) {
    routes[path]();
  } else {
    renderNotFound();
  }
}

// ========== Components ==========
function createHero(eyebrow, title, subtitle, price, actions, imageHtml, dark = false, withParticles = false) {
  const particlesHtml = withParticles ? `<div class="hero__particles"><canvas id="hero-canvas"></canvas></div>` : '';
  return `
    <section class="hero ${dark ? 'hero--dark' : 'hero--light'}">
      ${particlesHtml}
      ${eyebrow ? `<p class="hero__eyebrow">${eyebrow}</p>` : ''}
      <h1 class="hero__title">${title}</h1>
      ${subtitle ? `<p class="hero__subtitle">${subtitle}</p>` : ''}
      ${price ? `<p class="hero__price">${price}</p>` : ''}
      ${actions ? `<div class="hero__actions">${actions}</div>` : ''}
      ${imageHtml ? `<div class="hero__image reveal">${imageHtml}</div>` : ''}
    </section>
  `;
}

function createProductCard(product) {
  const colors = product.colorOptions ? JSON.parse(
    typeof product.colorOptions === 'string' ? product.colorOptions : JSON.stringify(product.colorOptions)
  ) : [];
  const colorDots = colors.map(c => `<span class="product-card__color-dot" style="background:${c.hex}" title="${c.name}"></span>`).join('');

  return `
    <div class="product-card" onclick="navigate('/product/${product.slug}')">
      <div class="product-card__image">
        <div class="product-card__image--placeholder">📱</div>
      </div>
      <div class="product-card__body">
        ${colorDots ? `<div class="product-card__colors">${colorDots}</div>` : ''}
        <h3 class="product-card__name">${product.name}</h3>
        <p class="product-card__description">${product.description || ''}</p>
        <span class="product-card__price">¥${Number(product.price).toLocaleString()}</span>
        ${product.comparePrice ? `<span class="product-card__compare-price">¥${Number(product.comparePrice).toLocaleString()}</span>` : ''}
      </div>
    </div>
  `;
}

// ========== Page: Home ==========
async function renderHome() {
  const page = document.getElementById('page-home');
  page.classList.remove('hidden');

  // Load featured products
  let productCards = '';
  try {
    const data = await apiGet('/products', { featured: '1', limit: 8 });
    if (data?.products) {
      productCards = data.products.map(p => createProductCard(p)).join('');
    }
  } catch (e) {
    productCards = '<p class="text-center text-secondary">Loading products...</p>';
  }

  // Load categories
  let categoryTiles = '';
  try {
    const cats = await apiGet('/categories');
    if (cats) {
      categoryTiles = cats.map(c => `
        <a href="/${c.slug}" class="category-tile" onclick="event.preventDefault();navigate('/${c.slug}')">
          <div class="category-tile__icon">${getCategoryIcon(c.slug)}</div>
          <div class="category-tile__name">${c.name}</div>
        </a>
      `).join('');
    }
  } catch (e) { /* ignore */ }

  document.getElementById('content-home').innerHTML = `
    ${createHero(
      null,
      'iPhone 16 Pro',
      'Forged in titanium. Powered by A18 Pro.',
      'From ¥7999',
      `<a href="/product/iphone-16-pro" class="btn btn--primary btn--large" onclick="event.preventDefault();navigate('/product/iphone-16-pro')">Learn more</a>
       <a href="/store" class="btn btn--outline btn--large" onclick="event.preventDefault();navigate('/store')">Shop</a>`,
      `<div style="font-size:200px;line-height:1;opacity:0.1;">📱</div>`,
      false,   // light background, not dark
      true     // with particle canvas
    )}

    <div class="promo-grid reveal">
      <div class="promo-card promo-card--dark" onclick="navigate('/product/macbook-air-15-m3')">
        <h2 class="promo-card__title">MacBook Air</h2>
        <p class="promo-card__subtitle">Lean. Mean. M3 machine.</p>
        <div style="font-size:120px;opacity:0.2;">💻</div>
      </div>
      <div class="promo-card promo-card--light" onclick="navigate('/product/ipad-pro-13-m4')">
        <h2 class="promo-card__title">iPad Pro</h2>
        <p class="promo-card__subtitle">Unbelievably thin. Incredibly powerful.</p>
        <div style="font-size:120px;opacity:0.2;">📋</div>
      </div>
    </div>

    <section class="section section--wide reveal" style="padding-bottom:0">
      <div class="section__header">
        <h2 class="section__title reveal">Shop by Category</h2>
      </div>
      <div class="category-grid">
        ${categoryTiles}
      </div>
    </section>

    <section class="section section--wide">
      <div class="section__header reveal">
        <h2 class="section__title">Latest Products</h2>
      </div>
      <div class="product-grid">
        ${productCards}
      </div>
    </section>

    <div class="promo-grid reveal">
      <div class="promo-card promo-card--dark" onclick="navigate('/product/apple-watch-series-10')">
        <h2 class="promo-card__title">Apple Watch</h2>
        <p class="promo-card__subtitle">Series 10. Thinnovation.</p>
        <div style="font-size:100px;opacity:0.2;">⌚</div>
      </div>
      <div class="promo-card promo-card--light" onclick="navigate('/product/airpods-4-anc')">
        <h2 class="promo-card__title">AirPods 4</h2>
        <p class="promo-card__subtitle">Rebuilt from the sound up.</p>
        <div style="font-size:100px;opacity:0.2;">🎧</div>
      </div>
    </div>
  `;

  // Initialize particle canvas for hero
  setTimeout(() => {
    if (document.getElementById('hero-canvas')) {
      new ParticleNetwork('hero-canvas', {
        particleCount: 70,
        particleColor: 'rgba(0, 113, 227, 0.5)',
        lineColor: 'rgba(0, 113, 227, 0.08)',
        particleSize: 2,
        speed: 0.3,
        connectDistance: 160,
      });
    }
    initScrollReveal();
  }, 100);
}

// ========== Page: Store ==========
async function renderStore() {
  const page = document.getElementById('page-store');
  const content = document.getElementById('content-store');
  page.classList.remove('hidden');

  try {
    const data = await apiGet('/products', { limit: 20 });
    const categories = await apiGet('/categories');

    let catFilters = categories ? categories.map(c =>
      `<button class="btn btn--small btn--outline" onclick="filterStoreByCategory('${c.slug}')">${c.name}</button>`
    ).join('') : '';

    content.innerHTML = `
      <div class="store-layout">
        <h1 style="font-size:var(--font-size-3xl);margin-bottom:var(--spacing-lg)">Store</h1>
        <div class="store-filters">
          <button class="btn btn--small btn--primary" onclick="loadStoreProducts()">All</button>
          ${catFilters}
          <select class="form-input" style="width:auto;margin-left:auto;" onchange="filterStoreBySort(this.value)">
            <option value="newest">Newest</option>
            <option value="price_asc">Price: Low to High</option>
            <option value="price_desc">Price: High to Low</option>
            <option value="name">Name</option>
          </select>
        </div>
        <div class="product-grid" id="store-products">
          ${data?.products ? data.products.map(p => createProductCard(p)).join('') : '<p>Loading...</p>'}
        </div>
      </div>
    `;
  } catch (e) {
    content.innerHTML = '<div class="store-layout"><p>Unable to load store. Please try again.</p></div>';
  }
}

async function filterStoreByCategory(slug) {
  const data = await apiGet('/products', { category: slug, limit: 20 });
  const grid = document.getElementById('store-products');
  if (grid && data?.products) {
    grid.innerHTML = data.products.map(p => createProductCard(p)).join('');
  }
}

async function filterStoreBySort(sort) {
  const data = await apiGet('/products', { sort, limit: 20 });
  const grid = document.getElementById('store-products');
  if (grid && data?.products) {
    grid.innerHTML = data.products.map(p => createProductCard(p)).join('');
  }
}

window.filterStoreByCategory = filterStoreByCategory;
window.filterStoreBySort = filterStoreBySort;
window.loadStoreProducts = renderStore;

// ========== Page: Category ==========
async function renderCategory(slug) {
  const page = document.getElementById('page-category');
  const content = document.getElementById('content-category');
  page.classList.remove('hidden');

  try {
    const data = await apiGet('/products', { category: slug, limit: 20 });
    const catName = slug.charAt(0).toUpperCase() + slug.slice(1).replace('-', ' & ');

    content.innerHTML = `
      <section class="hero hero--light">
        <div class="hero__particles"><canvas id="hero-canvas"></canvas></div>
        <h1 class="hero__title">${catName}</h1>
        <p class="hero__subtitle">Explore the latest ${catName} lineup.</p>
      </section>
      <div class="section section--wide reveal">
        <div class="product-grid">
          ${data?.products?.length ? data.products.map(p => createProductCard(p)).join('') : '<p class="text-center text-secondary">No products found in this category.</p>'}
        </div>
      </div>
    `;
    // Init particles
    setTimeout(() => {
      if (document.getElementById('hero-canvas')) {
        new ParticleNetwork('hero-canvas', { particleCount: 60, particleColor: 'rgba(0, 113, 227, 0.5)', lineColor: 'rgba(0, 113, 227, 0.06)', particleSize: 2, speed: 0.3, connectDistance: 150 });
      }
    }, 100);
  } catch (e) {
    content.innerHTML = '<div class="section"><p>Unable to load category.</p></div>';
  }
}

// ========== Page: Product Detail ==========
async function renderProduct(slug) {
  const page = document.getElementById('page-product');
  const content = document.getElementById('content-product');
  page.classList.remove('hidden');

  try {
    const product = await apiGet(`/products/${slug}`);
    if (!product) {
      content.innerHTML = '<div class="section section--wide"><p>Product not found.</p></div>';
      return;
    }

    const colors = product.colorOptions || [];
    const storages = product.storageOptions || [];
    const specs = product.specs ? Object.entries(product.specs).map(([group, items]) =>
      `<tr><td colspan="2" style="font-weight:700;padding-top:16px">${group}</td></tr>` +
      items.map(s => `<tr><td>${s.key}</td><td>${s.value}</td></tr>`).join('')
    ).join('') : '';

    const colorSwatches = colors.length ? `
      <div class="option-group">
        <p class="option-group__label">Color</p>
        <div class="option-swatches">
          ${colors.map((c, i) => `<div class="option-swatch ${i===0?'option-swatch--active':''}" style="background:${c.hex}" title="${c.name}" onclick="selectColor(this,'${c.name}')"></div>`).join('')}
        </div>
        <p class="form-label" id="selected-color" style="margin-top:8px">${colors[0]?.name || ''}</p>
      </div>
    ` : '';

    const storageButtons = storages.length ? `
      <div class="option-group">
        <p class="option-group__label">Storage</p>
        <div class="option-buttons" id="storage-options">
          ${storages.map((s, i) => `<button class="option-btn ${i===0?'option-btn--active':''}" onclick="selectStorage(this,'${s}')">${s}</button>`).join('')}
        </div>
      </div>
    ` : '';

    content.innerHTML = `
      <div class="product-detail">
        <div class="breadcrumbs">
          <a href="/store" onclick="event.preventDefault();navigate('/store')">Store</a>
          <span>›</span>
          <a href="/${product.categorySlug || 'store'}" onclick="event.preventDefault();navigate('/${product.categorySlug || 'store'}')">${product.categoryName || ''}</a>
          <span>›</span>
          <span>${product.name}</span>
        </div>
        <div class="product-detail__grid">
          <div class="product-detail__image">
            <div style="font-size:180px;opacity:0.2;">📱</div>
          </div>
          <div class="product-detail__info">
            <p class="product-detail__category">${product.categoryName || ''}</p>
            <h1>${product.name}</h1>
            <p style="color:var(--color-text-secondary);margin-top:8px">${product.description || ''}</p>
            <div class="product-detail__price">
              ¥${Number(product.price).toLocaleString()}
              ${product.comparePrice ? `<span class="compare">¥${Number(product.comparePrice).toLocaleString()}</span>` : ''}
            </div>
            ${product.stockQuantity < 10 && product.stockQuantity > 0 ? `<p style="color:var(--color-warning);font-size:14px">Only ${product.stockQuantity} left in stock</p>` : ''}
            ${product.stockQuantity === 0 ? `<p style="color:var(--color-error);font-size:14px">Currently unavailable</p>` : ''}
            <div class="product-detail__options">
              ${colorSwatches}
              ${storageButtons}
            </div>
            <div style="display:flex;gap:12px">
              <button class="btn btn--primary btn--large add-to-cart-btn" data-product-id="${product.id}" data-product-name="${escapeHtml(product.name)}" ${product.stockQuantity === 0 ? 'disabled' : ''}>
                Add to Cart
              </button>
              <button class="btn btn--outline btn--large btn--icon" onclick="toggleWishlist(${product.id})" title="Add to Wishlist">♡</button>
            </div>
            <div class="product-detail__specs">
              <h3 style="font-size:var(--font-size-xl);margin-bottom:var(--spacing-md)">Specifications</h3>
              <table class="specs-table">
                <tbody>${specs}</tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    `;
  } catch (e) {
    content.innerHTML = '<div class="section section--wide"><p>Unable to load product details.</p></div>';
  }
}

// ========== Page: Cart ==========
async function renderCart() {
  const page = document.getElementById('page-cart');
  const content = document.getElementById('content-cart');
  page.classList.remove('hidden');

  try {
    const cart = await apiCart();
    const items = cart?.items || [];

    if (items.length === 0) {
      content.innerHTML = `
        <div class="cart-page">
          <h1>Shopping Cart</h1>
          <div class="cart-empty">
            <div class="cart-empty__icon">🛒</div>
            <h2>Your cart is empty</h2>
            <p style="color:var(--color-text-secondary);margin-bottom:var(--spacing-lg)">Looks like you haven't added anything to your cart yet.</p>
            <a href="/store" class="btn btn--primary btn--large" onclick="event.preventDefault();navigate('/store')">Start Shopping</a>
          </div>
        </div>
      `;
      return;
    }

    const cartItemsHtml = items.map(item => `
      <div class="cart-item" id="cart-item-${item.id}">
        <div class="cart-item__image">📱</div>
        <div>
          <a href="/product/${item.slug}" class="cart-item__name" onclick="event.preventDefault();navigate('/product/${item.slug}')">${item.name}</a>
          ${item.selectedColor ? `<span class="cart-item__variant">${item.selectedColor}</span>` : ''}
          ${item.selectedStorage ? `<span class="cart-item__variant">${item.selectedStorage}</span>` : ''}
          <br>
          <button class="btn btn--ghost btn--small" onclick="removeCartItem(${item.id})" style="color:var(--color-error);margin-top:8px">Remove</button>
        </div>
        <div class="cart-item__quantity">
          <button onclick="updateCartQty(${item.id}, ${item.quantity - 1})">−</button>
          <span>${item.quantity}</span>
          <button onclick="updateCartQty(${item.id}, ${item.quantity + 1})">+</button>
        </div>
        <div class="cart-item__price">¥${(item.price * item.quantity).toLocaleString()}</div>
      </div>
    `).join('');

    content.innerHTML = `
      <div class="cart-page">
        <h1>Shopping Cart</h1>
        ${cartItemsHtml}
        <div class="cart-summary">
          <div class="cart-summary__row"><span>Subtotal</span><span>¥${cart.total.toLocaleString()}</span></div>
          <div class="cart-summary__row"><span>Shipping</span><span>${cart.total >= 5000 ? 'Free' : '¥199'}</span></div>
          <div class="cart-summary__row"><span>Tax</span><span>¥${Math.round(cart.total * 0.13).toLocaleString()}</span></div>
          <div class="cart-summary__total"><span>Total</span><span>¥${Math.round((cart.total >= 5000 ? cart.total * 1.13 : cart.total * 1.13 + 199)).toLocaleString()}</span></div>
          <button class="btn btn--primary btn--large btn--full mt-lg" onclick="checkout()">Checkout</button>
        </div>
      </div>
    `;
  } catch (e) {
    content.innerHTML = '<div class="cart-page"><h1>Shopping Cart</h1><p>Unable to load cart.</p></div>';
  }
}

// ========== HTML escape helper ==========
function escapeHtml(str) {
  return String(str).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/'/g, '&#39;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

// ========== Global add-to-cart lock ==========
let addToCartLocked = false;

async function addToCart(productId, name) {
  if (addToCartLocked) return; // Prevent double clicks
  addToCartLocked = true;

  // Find the button that triggered this (stored via event delegation)
  const btn = document.querySelector(`.add-to-cart-btn[data-product-id="${productId}"]`);
  const originalText = btn?.textContent;
  if (btn) { btn.textContent = 'Adding...'; btn.disabled = true; }

  try {
    // Read selected options from the product detail page (if present)
    const colorEl = document.getElementById('selected-color');
    const storageEl = document.querySelector('#storage-options .option-btn--active');
    const color = colorEl?.textContent?.trim() || null;
    const storage = storageEl?.textContent?.trim() || null;

    const data = await apiPost('/cart/add', { productId, quantity: 1, color, storage });
    await AppState.updateCartCount();
    showToast(`${name} added to cart ✓`, 'success');

    // If we got a sessionId back, save it
    if (data?.sessionId) {
      AppState.sessionId = data.sessionId;
      localStorage.setItem('sessionId', data.sessionId);
    }
  } catch (e) {
    console.error('Add to cart failed:', e);
    showToast(e.message || 'Failed to add to cart', 'error');
  } finally {
    if (btn) { btn.textContent = originalText || 'Add to Cart'; btn.disabled = false; }
    addToCartLocked = false;
  }
}

async function updateCartQty(id, qty) {
  if (qty < 1) { removeCartItem(id); return; }
  await apiPut(`/cart/${id}`, { quantity: qty });
  await AppState.updateCartCount();
  renderCart();
}

async function removeCartItem(id) {
  await apiDelete(`/cart/${id}`);
  await AppState.updateCartCount();
  renderCart();
}

async function checkout() {
  if (!AppState.token) {
    showToast('Please sign in to checkout', 'error');
    navigate('/signin');
    return;
  }
  try {
    const order = await apiPost('/orders', { paymentMethod: 'credit_card' });
    showToast(`Order ${order.order.orderNumber} placed successfully! ✓`, 'success');
    await AppState.updateCartCount();
    navigate('/store');
  } catch (e) {
    showToast(e.message, 'error');
  }
}

// ========== Page: Auth ==========
function renderSignIn() {
  const page = document.getElementById('page-signin');
  page.classList.remove('hidden');
  document.getElementById('content-signin').innerHTML = `
    <div class="auth-page">
      <div class="auth-card">
        <h1 class="auth-card__title">Sign In</h1>
        <p class="auth-card__subtitle">Welcome back to ${CONFIG.SITE_NAME}</p>
        <form onsubmit="handleSignIn(event)">
          <div class="form-group">
            <label class="form-label">Email</label>
            <input type="email" class="form-input" id="signin-email" placeholder="your@email.com" required>
          </div>
          <div class="form-group">
            <label class="form-label">Password</label>
            <input type="password" class="form-input" id="signin-password" placeholder="Your password" required>
          </div>
          <div id="signin-error" class="form-error hidden"></div>
          <button type="submit" class="btn btn--primary btn--large btn--full mt-md">Sign In</button>
        </form>
        <div class="auth-divider"><span>or</span></div>
        <p class="auth-card__footer">
          Don't have an account? <a href="/signup" onclick="event.preventDefault();navigate('/signup')" style="font-weight:600;font-size:16px">Create an account ›</a>
        </p>
        <p style="text-align:center;margin-top:16px;font-size:12px;color:var(--color-text-tertiary)">
          Demo: admin@mywebstore.com / admin123
        </p>
      </div>
    </div>
  `;
}

async function handleSignIn(e) {
  e.preventDefault();
  const email = document.getElementById('signin-email').value;
  const password = document.getElementById('signin-password').value;
  const errorEl = document.getElementById('signin-error');

  try {
    const data = await apiPost('/auth/login', { email, password });
    AppState.token = data.token;
    AppState.setUser(data.user);
    localStorage.setItem('token', data.token);
    await AppState.updateCartCount();
    if (window.chatWidget) window.chatWidget.reset();
    showToast('Signed in successfully!', 'success');
    navigate('/');
  } catch (err) {
    errorEl.textContent = err.message;
    errorEl.classList.remove('hidden');
  }
}

function renderSignUp() {
  const page = document.getElementById('page-signup');
  page.classList.remove('hidden');
  document.getElementById('content-signup').innerHTML = `
    <div class="auth-page">
      <div class="auth-card" style="max-width:500px">
        <h1 class="auth-card__title">Create Account</h1>
        <p class="auth-card__subtitle">Join ${CONFIG.SITE_NAME} today</p>
        <form onsubmit="handleSignUp(event)">
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px">
            <div class="form-group">
              <label class="form-label">First Name</label>
              <input type="text" class="form-input" id="signup-first" placeholder="John" required>
            </div>
            <div class="form-group">
              <label class="form-label">Last Name</label>
              <input type="text" class="form-input" id="signup-last" placeholder="Doe" required>
            </div>
          </div>
          <div class="form-group">
            <label class="form-label">Phone Number</label>
            <input type="tel" class="form-input" id="signup-phone" placeholder="+86 138-0000-0000" required>
          </div>
          <div class="form-group">
            <label class="form-label">Email</label>
            <input type="email" class="form-input" id="signup-email" placeholder="your@email.com" required>
          </div>
          <div class="form-group">
            <label class="form-label">Password</label>
            <input type="password" class="form-input" id="signup-password" placeholder="Min 6 characters" minlength="6" required>
          </div>
          <!-- CAPTCHA -->
          <div class="form-group">
            <label class="form-label">Verification Code</label>
            <div style="display:flex;gap:12px;align-items:stretch">
              <div id="captcha-container" style="flex-shrink:0;border-radius:8px;border:1px solid var(--color-border);overflow:hidden;cursor:pointer;height:50px" onclick="refreshCaptcha()" title="Click to refresh">
                <span style="display:flex;align-items:center;justify-content:center;height:100%;padding:0 12px;color:var(--color-text-tertiary);font-size:12px">Loading...</span>
              </div>
              <button type="button" onclick="refreshCaptcha()" class="btn btn--ghost btn--small" style="white-space:nowrap;flex-shrink:0">Refresh ↻</button>
            </div>
            <input type="text" class="form-input mt-sm" id="signup-captcha" placeholder="Enter the 4-character code" maxlength="4" style="text-transform:uppercase;letter-spacing:6px;font-size:20px;text-align:center;font-weight:700" required autocomplete="off">
          </div>
          <div id="signup-error" class="form-error hidden"></div>
          <button type="submit" class="btn btn--primary btn--large btn--full mt-md">Create Account</button>
        </form>
        <div class="auth-divider"><span>or</span></div>
        <p class="auth-card__footer">
          Already have an account? <a href="/signin" onclick="event.preventDefault();navigate('/signin')" style="font-weight:600">Sign in ›</a>
        </p>
      </div>
    </div>
  `;
  // Auto-load CAPTCHA after render
  setTimeout(() => refreshCaptcha(), 50);
}

async function refreshCaptcha() {
  const container = document.getElementById('captcha-container');
  if (!container) return;
  container.innerHTML = '<span style="display:flex;align-items:center;justify-content:center;height:100%;padding:0 12px;color:var(--color-text-tertiary);font-size:12px">Loading...</span>';
  try {
    const res = await fetch('/api/auth/captcha?' + Date.now());
    const svgText = await res.text();
    container.innerHTML = svgText;
    // Make the SVG fill the container
    const svg = container.querySelector('svg');
    if (svg) {
      svg.setAttribute('width', '100%');
      svg.setAttribute('height', '100%');
      svg.style.display = 'block';
    }
  } catch (e) {
    container.innerHTML = '<span style="display:flex;align-items:center;justify-content:center;height:100%;padding:0 8px;color:var(--color-error);font-size:11px">Failed to load</span>';
  }
}

async function handleSignUp(e) {
  e.preventDefault();
  const errorEl = document.getElementById('signup-error');
  errorEl.classList.add('hidden');

  const captcha = document.getElementById('signup-captcha').value.trim();
  if (!captcha) {
    errorEl.textContent = 'Please enter the verification code';
    errorEl.classList.remove('hidden');
    return;
  }

  const data = {
    firstName: document.getElementById('signup-first').value,
    lastName: document.getElementById('signup-last').value,
    phone: document.getElementById('signup-phone').value,
    email: document.getElementById('signup-email').value,
    password: document.getElementById('signup-password').value,
    captcha: captcha,
  };

  try {
    const result = await apiPost('/auth/register', data);
    AppState.token = result.token;
    AppState.setUser(result.user);
    localStorage.setItem('token', result.token);
    showToast('Account created! Welcome!', 'success');
    navigate('/');
  } catch (err) {
    errorEl.textContent = err.message;
    errorEl.classList.remove('hidden');
    refreshCaptcha(); // Refresh on failure
  }
}

// ========== Page: Search ==========
function renderSearch() {
  // Remove any existing search overlay first
  const existing = document.getElementById('search-overlay');
  if (existing) existing.remove();

  // Append overlay to body, NOT replace main-content (which destroys page containers)
  const overlay = document.createElement('div');
  overlay.id = 'search-overlay';
  overlay.className = 'search-overlay';
  overlay.innerHTML = `
    <input type="text" class="search-overlay__input" id="search-input" placeholder="Search products..." autofocus oninput="handleSearch(this.value)">
    <button style="position:absolute;top:24px;right:24px;font-size:24px;cursor:pointer;background:none;border:none;color:var(--color-text)" onclick="closeSearch()">✕</button>
    <div class="search-overlay__results" id="search-results"></div>
  `;
  document.body.appendChild(overlay);

  // Focus the input
  setTimeout(() => document.getElementById('search-input')?.focus(), 100);
}

function closeSearch() {
  const overlay = document.getElementById('search-overlay');
  if (overlay) overlay.remove();
  // Navigate back to home if we're on search route
  if (window.location.pathname === '/search') {
    history.replaceState({}, '', '/');
  }
}

// Override navigate to close search overlay before navigating
const originalNavigate = navigate;
navigate = function(path, data) {
  closeSearch();
  originalNavigate(path, data);
};

let searchTimer;
async function handleSearch(query) {
  clearTimeout(searchTimer);
  const resultsEl = document.getElementById('search-results');
  if (!query || query.length < 2) {
    resultsEl.innerHTML = '';
    return;
  }
  searchTimer = setTimeout(async () => {
    try {
      const data = await apiGet('/products', { search: query, limit: 8 });
      if (data?.products?.length) {
        resultsEl.innerHTML = data.products.map(p => `
          <div class="search-result-item" onclick="navigate('/product/${p.slug}')">
            <span style="font-size:32px">📱</span>
            <div>
              <div style="font-weight:600">${p.name}</div>
              <div style="font-size:14px;color:var(--color-text-secondary)">${p.description || ''}</div>
              <div style="font-weight:500">¥${Number(p.price).toLocaleString()}</div>
            </div>
          </div>
        `).join('');
      } else {
        resultsEl.innerHTML = '<p class="text-center text-secondary mt-lg">No results found</p>';
      }
    } catch (e) { /* ignore */ }
  }, 300);
}

// ========== Page: Support ==========
function renderSupport() {
  const page = document.getElementById('page-support');
  page.classList.remove('hidden');
  document.getElementById('content-support').innerHTML = `
    <div class="support-hero">
      <h1>Support</h1>
      <div class="support-search">
        <input type="text" placeholder="Search support articles..." onkeyup="if(event.key==='Enter')alert('Search: '+this.value)">
      </div>
    </div>
    <div class="support-grid">
      <a href="#" class="support-card" onclick="event.preventDefault();openSupportForm()">
        <div class="support-card__icon">💬</div>
        <h3>Contact Us</h3>
        <p>Get help from our support team</p>
      </a>
      <a href="#" class="support-card" onclick="event.preventDefault()">
        <div class="support-card__icon">📦</div>
        <h3>Order Status</h3>
        <p>Track your order or start a return</p>
      </a>
      <a href="#" class="support-card" onclick="event.preventDefault()">
        <div class="support-card__icon">📖</div>
        <h3>Guides</h3>
        <p>Browse product manuals and guides</p>
      </a>
    </div>
  `;
}

function openSupportForm() {
  const modal = document.createElement('div');
  modal.className = 'modal-overlay';
  modal.innerHTML = `
    <div class="modal">
      <div class="modal__header">
        <h2 class="modal__title">Contact Support</h2>
        <button onclick="this.closest('.modal-overlay').remove()" style="font-size:24px">✕</button>
      </div>
      <form onsubmit="submitSupport(event, this)">
        <div class="form-group"><input class="form-input" placeholder="Your name" id="support-name" required></div>
        <div class="form-group"><input type="email" class="form-input" placeholder="Your email" id="support-email" required></div>
        <div class="form-group"><input class="form-input" placeholder="Subject" id="support-subject" required></div>
        <div class="form-group"><textarea class="form-input" placeholder="Describe your issue..." id="support-message" required></textarea></div>
        <button type="submit" class="btn btn--primary btn--large btn--full">Submit</button>
      </form>
    </div>
  `;
  document.body.appendChild(modal);
  modal.addEventListener('click', e => { if (e.target === modal) modal.remove(); });
}

async function submitSupport(e, form) {
  e.preventDefault();
  try {
    await apiPost('/support', {
      name: document.getElementById('support-name').value,
      email: document.getElementById('support-email').value,
      subject: document.getElementById('support-subject').value,
      message: document.getElementById('support-message').value,
    });
    form.closest('.modal-overlay').remove();
    showToast('Support request submitted!', 'success');
  } catch (err) {
    showToast(err.message, 'error');
  }
}

// ========== Page: Entertainment ==========
function renderEntertainment() {
  const page = document.getElementById('page-entertainment');
  page.classList.remove('hidden');
  document.getElementById('content-entertainment').innerHTML = `
    ${createHero(null, 'Entertainment', 'Apple TV+, Apple Music, Apple Arcade, and more.', 'All the entertainment you love. All in one place.',
      `<a href="#" class="btn btn--primary btn--large">Try it free</a>
       <a href="#" class="btn btn--outline btn--large">Learn more</a>`,
      `<div style="font-size:160px;opacity:0.1;">🎬</div>`, false, true)}
  `;
}

// ========== Page: 404 ==========
function renderNotFound() {
  const main = document.getElementById('main-content');
  main.innerHTML = `
    <div class="section text-center" style="padding:120px 20px">
      <div style="font-size:100px;opacity:0.2;margin-bottom:24px">🔍</div>
      <h1 style="font-size:var(--font-size-4xl);margin-bottom:16px">Page Not Found</h1>
      <p style="color:var(--color-text-secondary);margin-bottom:32px">The page you're looking for doesn't exist.</p>
      <a href="/" class="btn btn--primary btn--large" onclick="event.preventDefault();navigate('/')">Go Home</a>
    </div>
  `;
}

// ========== Toast ==========
function showToast(message, type = 'success') {
  let container = document.querySelector('.toast-container');
  if (!container) {
    container = document.createElement('div');
    container.className = 'toast-container';
    document.body.appendChild(container);
  }
  const toast = document.createElement('div');
  toast.className = `toast toast--${type}`;
  toast.textContent = message;
  container.appendChild(toast);
  setTimeout(() => toast.remove(), 3000);
}

// ========== Product Selection ==========
function selectColor(el, name) {
  document.querySelectorAll('.option-swatch').forEach(s => s.classList.remove('option-swatch--active'));
  el.classList.add('option-swatch--active');
  const label = document.getElementById('selected-color');
  if (label) label.textContent = name;
}

function selectStorage(el, size) {
  document.querySelectorAll('#storage-options .option-btn').forEach(b => b.classList.remove('option-btn--active'));
  el.classList.add('option-btn--active');
}

// ========== Wishlist ==========
async function toggleWishlist(productId) {
  if (!AppState.token) { showToast('Please sign in', 'error'); return; }
  try {
    await apiPost('/wishlist', { productId });
    showToast('Added to wishlist ♡', 'success');
  } catch (e) {
    try { await apiDelete(`/wishlist/${productId}`); showToast('Removed from wishlist'); } catch { /* ignore */ }
  }
}

// ========== Helpers ==========
function getCategoryIcon(slug) {
  const icons = {
    mac: '💻', ipad: '📋', iphone: '📱', watch: '⌚',
    vision: '🥽', airpods: '🎧', 'tv-home': '📺', accessories: '🔌',
  };
  return icons[slug] || '📦';
}

// ========== Dropdown menu controller (JS-based, no CSS hover bugs) ==========
function initDropdowns() {
  // Get all nav items with dropdowns
  const items = document.querySelectorAll('.nav__item');
  if (items.length === 0) return;

  // First, ensure ALL dropdowns are hidden via inline style (overrides everything)
  items.forEach(item => {
    const dd = item.querySelector('.nav__dropdown');
    if (dd) dd.style.display = 'none';
  });

  let openItem = null;
  let hideTimer = null;

  function closeAll() {
    items.forEach(item => {
      const dd = item.querySelector('.nav__dropdown');
      if (dd) dd.style.display = 'none';
    });
    openItem = null;
  }

  items.forEach(item => {
    const dropdown = item.querySelector('.nav__dropdown');
    if (!dropdown) return;

    item.addEventListener('mouseenter', () => {
      clearTimeout(hideTimer);
      // Close previously open item
      if (openItem && openItem !== item) {
        const prevDD = openItem.querySelector('.nav__dropdown');
        if (prevDD) prevDD.style.display = 'none';
      }
      dropdown.style.display = 'block';
      openItem = item;
    });

    item.addEventListener('mouseleave', () => {
      clearTimeout(hideTimer);
      hideTimer = setTimeout(() => {
        dropdown.style.display = 'none';
        if (openItem === item) openItem = null;
      }, 150);
    });

    // Keep open when hovering dropdown itself
    dropdown.addEventListener('mouseenter', () => {
      clearTimeout(hideTimer);
      dropdown.style.display = 'block';
    });

    dropdown.addEventListener('mouseleave', () => {
      clearTimeout(hideTimer);
      hideTimer = setTimeout(() => {
        dropdown.style.display = 'none';
        if (openItem === item) openItem = null;
      }, 100);
    });
  });

  // Click on a dropdown link closes it
  document.addEventListener('click', (e) => {
    if (e.target.closest('.nav__dropdown a')) {
      // Let the link navigate, then close
      setTimeout(closeAll, 50);
    } else if (!e.target.closest('.nav__item')) {
      closeAll();
    }
  });
}

// ========== Init ==========
window.addEventListener('popstate', routePage);

document.addEventListener('DOMContentLoaded', async () => {
  await AppState.init();
  routePage();
  initDropdowns();

  // Logout button — use event listener (more reliable than inline onclick)
  const logoutBtn = document.getElementById('btn-logout');
  if (logoutBtn) {
    logoutBtn.addEventListener('click', (e) => {
      e.preventDefault();
      AppState.logout();
    });
  }

  // Event delegation for Add to Cart buttons (handles dynamically created elements)
  document.addEventListener('click', (e) => {
    const btn = e.target.closest('.add-to-cart-btn');
    if (btn && !btn.disabled) {
      const productId = parseInt(btn.getAttribute('data-product-id'));
      const productName = btn.getAttribute('data-product-name');
      if (productId && productName) {
        addToCart(productId, productName);
      }
    }
  });
});

// Expose to global scope
window.navigate = navigate;
window.addToCart = addToCart;
window.updateCartQty = updateCartQty;
window.removeCartItem = removeCartItem;
window.checkout = checkout;
window.handleSignIn = handleSignIn;
window.handleSignUp = handleSignUp;
window.refreshCaptcha = refreshCaptcha;
window.selectColor = selectColor;
window.selectStorage = selectStorage;
window.toggleWishlist = toggleWishlist;
window.handleSearch = handleSearch;
window.closeSearch = closeSearch;
window.submitSupport = submitSupport;
window.openSupportForm = openSupportForm;
