/**
 * Seed the SQLite database with initial data
 * Uses sql.js — produces standard .db file for Navicat
 */
const initSqlJs = require('sql.js');
const bcrypt = require('bcryptjs');
const path = require('path');
const fs = require('fs');

const DB_PATH = path.join(__dirname, 'mywebstore.db');

(async () => {
  const SQL = await initSqlJs();
  let db;

  // Remove old database (with retry)
  if (fs.existsSync(DB_PATH)) {
    try { fs.unlinkSync(DB_PATH); } catch { console.log('DB locked, creating fresh in-memory DB'); }
  }
  db = new SQL.Database();

  // Enable foreign keys
  db.run('PRAGMA foreign_keys = ON');

  // Load and execute schema
  const schema = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf-8');
  db.run(schema);
  console.log('Schema created.');

  const now = new Date().toISOString().replace('T', ' ').split('.')[0];

  // ========== Users ==========
  db.run(`INSERT INTO users (id, email, password_hash, first_name, last_name, phone, is_admin, created_at, updated_at)
    VALUES (1, 'admin@mywebstore.com', ?, 'Admin', 'User', '+86-138-0000-0001', 1, ?, ?)`, [bcrypt.hashSync('admin123', 10), now, now]);
  db.run(`INSERT INTO users (id, email, password_hash, first_name, last_name, phone, is_admin, created_at, updated_at)
    VALUES (2, 'john@example.com', ?, 'John', 'Doe', '+86-138-0000-0002', 0, ?, ?)`, [bcrypt.hashSync('user123', 10), now, now]);
  db.run(`INSERT INTO users (id, email, password_hash, first_name, last_name, phone, is_admin, created_at, updated_at)
    VALUES (3, 'jane@example.com', ?, 'Jane', 'Smith', '+86-138-0000-0003', 0, ?, ?)`, [bcrypt.hashSync('user123', 10), now, now]);
  console.log('Users seeded.');

  // ========== Categories ==========
  const categories = [
    [1, 'Mac', 'mac', 'Mac — MacBook Air, MacBook Pro, iMac, Mac mini, Mac Studio, Mac Pro', '/images/categories/mac.png', null, 1],
    [2, 'iPad', 'ipad', 'iPad — iPad Pro, iPad Air, iPad, iPad mini', '/images/categories/ipad.png', null, 2],
    [3, 'iPhone', 'iphone', 'iPhone — iPhone 16 Pro, iPhone 16, iPhone 15', '/images/categories/iphone.png', null, 3],
    [4, 'Watch', 'watch', 'Apple Watch — Series 10, Ultra 3, SE', '/images/categories/watch.png', null, 4],
    [5, 'Vision', 'vision', 'Apple Vision Pro — Spatial computing', '/images/categories/vision.png', null, 5],
    [6, 'AirPods', 'airpods', 'AirPods — AirPods 4, AirPods Pro 3, AirPods Max', '/images/categories/airpods.png', null, 6],
    [7, 'TV & Home', 'tv-home', 'Apple TV 4K, HomePod, Home app', '/images/categories/tv-home.png', null, 7],
    [8, 'Accessories', 'accessories', 'Cases, bands, chargers, and more', '/images/categories/accessories.png', null, 8],
  ];
  const insCat = 'INSERT INTO categories (id, name, slug, description, image_url, parent_id, sort_order, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)';
  for (const c of categories) db.run(insCat, [...c, now]);
  console.log('Categories seeded.');

  // ========== Products ==========
  const products = [
    [1, 'IP16P-128-SG', 'iPhone 16 Pro', 'iphone-16-pro', 'A18 Pro chip. Camera Control. 4K 120 fps Dolby Vision.', null, 7999, null, 3, '/images/products/iphone-16-pro.png', '[]', 500, 1, 1, JSON.stringify([{name:'Desert Titanium',hex:'#C4A265'},{name:'Natural Titanium',hex:'#D4CABC'},{name:'White Titanium',hex:'#F5F5F0'},{name:'Black Titanium',hex:'#3A3A3C'}]), JSON.stringify(['128GB','256GB','512GB','1TB'])],
    [2, 'IP16-128-BL', 'iPhone 16', 'iphone-16', 'A18 chip. Camera Control. 48MP Fusion camera.', null, 5999, null, 3, '/images/products/iphone-16.png', '[]', 800, 1, 1, JSON.stringify([{name:'Ultramarine',hex:'#4169E1'},{name:'Teal',hex:'#008080'},{name:'Pink',hex:'#FFC0CB'},{name:'White',hex:'#FFFFFF'},{name:'Black',hex:'#000000'}]), JSON.stringify(['128GB','256GB','512GB'])],
    [3, 'MBA15-M3-256', 'MacBook Air 15" (M3)', 'macbook-air-15-m3', 'Impossibly thin. Incredibly powerful. M3 chip.', null, 10499, 11499, 1, '/images/products/macbook-air-15.png', '[]', 300, 1, 1, JSON.stringify([{name:'Midnight',hex:'#1D252D'},{name:'Starlight',hex:'#F5EEDD'},{name:'Space Gray',hex:'#505150'},{name:'Silver',hex:'#E3E3E4'}]), JSON.stringify(['256GB','512GB','1TB','2TB'])],
    [4, 'MBP16-M3P-512', 'MacBook Pro 16" (M3 Pro)', 'macbook-pro-16-m3-pro', 'Mind-blowing. Head-turning. M3 Pro chip.', null, 19999, null, 1, '/images/products/macbook-pro-16.png', '[]', 150, 1, 1, JSON.stringify([{name:'Space Black',hex:'#1C1C1E'},{name:'Silver',hex:'#E3E3E4'}]), JSON.stringify(['512GB','1TB','2TB','4TB'])],
    [5, 'IPP13-M4-256', 'iPad Pro 13" (M4)', 'ipad-pro-13-m4', 'The ultimate iPad experience. M4 chip.', null, 9299, null, 2, '/images/products/ipad-pro-13.png', '[]', 200, 1, 1, JSON.stringify([{name:'Space Black',hex:'#1C1C1E'},{name:'Silver',hex:'#E3E3E4'}]), JSON.stringify(['256GB','512GB','1TB','2TB'])],
    [6, 'AW10-46-AL', 'Apple Watch Series 10', 'apple-watch-series-10', 'Thinnovation.', null, 2999, null, 4, '/images/products/watch-series-10.png', '[]', 600, 1, 1, JSON.stringify([{name:'Jet Black',hex:'#1C1C1E'},{name:'Rose Gold',hex:'#B76E79'},{name:'Silver',hex:'#D4D4D4'}]), null],
    [7, 'AVP-256', 'Apple Vision Pro', 'apple-vision-pro', 'Welcome to the era of spatial computing.', null, 29999, null, 5, '/images/products/vision-pro.png', '[]', 50, 1, 1, null, JSON.stringify(['256GB','512GB','1TB'])],
    [8, 'AP4-ANC', 'AirPods 4 (ANC)', 'airpods-4-anc', 'Rebuilt from the sound up. Active Noise Cancellation.', null, 1399, null, 6, '/images/products/airpods-4.png', '[]', 1000, 0, 1, null, null],
    [9, 'APM2-USB', 'AirPods Max (USB-C)', 'airpods-max-usbc', 'Symphonic. High-fidelity audio.', null, 4399, null, 6, '/images/products/airpods-max.png', '[]', 200, 0, 1, JSON.stringify([{name:'Midnight',hex:'#1D252D'},{name:'Starlight',hex:'#F5EEDD'},{name:'Blue',hex:'#2E4A7A'},{name:'Orange',hex:'#D2691E'},{name:'Purple',hex:'#6B3FA0'}]), null],
    [10, 'ATV4K-128', 'Apple TV 4K (128GB)', 'apple-tv-4k-128', 'The ultimate cinematic experience. A15 Bionic chip.', null, 999, null, 7, '/images/products/apple-tv-4k.png', '[]', 400, 0, 1, null, JSON.stringify(['64GB','128GB'])],
    [11, 'HP2-MN', 'HomePod (2nd Gen)', 'homepod-2nd-gen', 'Immersive, high-fidelity audio.', null, 2299, null, 7, '/images/products/homepod-2.png', '[]', 300, 0, 1, JSON.stringify([{name:'Midnight',hex:'#1D252D'},{name:'White',hex:'#FFFFFF'}]), null],
    [12, 'IMAC24-M4-256', 'iMac 24" (M4)', 'imac-24-m4', 'Brilliant. In every sense. M4 chip.', null, 10999, null, 1, '/images/products/imac-24.png', '[]', 100, 0, 1, JSON.stringify([{name:'Blue',hex:'#2E4A7A'},{name:'Green',hex:'#4A7C59'},{name:'Pink',hex:'#D4878E'},{name:'Silver',hex:'#D4D4D4'},{name:'Yellow',hex:'#E8C547'},{name:'Orange',hex:'#D2691E'},{name:'Purple',hex:'#6B3FA0'}]), JSON.stringify(['256GB','512GB','1TB','2TB'])],
  ];
  const insProd = `INSERT INTO products (id, sku, name, slug, description, long_description, price, compare_price, category_id, image_url, gallery_urls, stock_quantity, is_featured, is_active, color_options, storage_options, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`;
  for (const p of products) db.run(insProd, [...p, now, now]);
  console.log('Products seeded.');

  // ========== Product Specs ==========
  const specs = [
    [1,1,'Display','Size','6.3" Super Retina XDR',1],[2,1,'Display','Resolution','2622x1206',2],
    [3,1,'Chip','Processor','A18 Pro',1],[4,1,'Camera','Main','48MP Fusion',1],
    [5,1,'Battery','Video','Up to 27 hours',1],
    [6,2,'Display','Size','6.1" Super Retina XDR',1],[7,2,'Chip','Processor','A18',1],
    [8,2,'Camera','Main','48MP Fusion',1],[9,2,'Battery','Video','Up to 22 hours',1],
    [10,3,'Chip','Processor','Apple M3',1],[11,3,'Display','Size','15.3" Liquid Retina',1],
    [12,3,'Memory','RAM','8GB/16GB/24GB unified',1],[13,3,'Battery','Runtime','Up to 18 hours',1],
    [14,4,'Chip','Processor','Apple M3 Pro',1],[15,4,'Display','Size','16.2" Liquid Retina XDR',1],
    [16,4,'Memory','RAM','18GB/36GB unified',1],[17,4,'Battery','Runtime','Up to 22 hours',1],
    [18,5,'Chip','Processor','Apple M4',1],[19,5,'Display','Size','13" Ultra Retina XDR',1],
    [20,5,'Battery','Runtime','Up to 10 hours',1],
    [21,6,'Display','Size','42mm/46mm',1],[22,6,'Chip','Processor','S10 SiP',1],
    [23,6,'Battery','Runtime','Up to 18 hours',1],
    [24,7,'Display','Type','micro-OLED, 23M pixels',1],[25,7,'Chip','Processor','M2 + R1',1],
    [26,8,'Audio','Chip','H2',1],[27,8,'Battery','Listening','Up to 5 hours',1],
    [28,9,'Audio','Driver','Apple-designed dynamic driver',1],[29,9,'Battery','Runtime','Up to 20 hours',1],
    [30,10,'Chip','Processor','A15 Bionic',1],[31,10,'Video','Resolution','4K HDR10+ / Dolby Vision',1],
    [32,11,'Audio','Woofer','High-excursion, 20mm',1],[33,11,'Connect','Wireless','Wi-Fi 6, Bluetooth 5.0',1],
    [34,12,'Chip','Processor','Apple M4',1],[35,12,'Display','Size','24" 4.5K Retina',1],
  ];
  const insSpec = 'INSERT INTO product_specs (id, product_id, spec_group, spec_key, spec_value, sort_order) VALUES (?, ?, ?, ?, ?, ?)';
  for (const s of specs) db.run(insSpec, s);
  console.log('Specs seeded.');

  // ========== Site Settings ==========
  const settings = [
    ['site_name', 'MyWebStore'], ['site_description', 'Your premium technology store'],
    ['currency', 'CNY'], ['tax_rate', '0.13'], ['free_shipping_threshold', '5000'],
    ['contact_email', 'support@mywebstore.com'], ['contact_phone', '400-123-4567'],
  ];
  for (const s of settings) db.run('INSERT INTO site_settings (setting_key, setting_value, updated_at) VALUES (?, ?, ?)', [s[0], s[1], now]);
  console.log('Settings seeded.');

  // Save to disk (with retry)
  const data = db.export();
  try { fs.writeFileSync(DB_PATH, Buffer.from(data)); }
  catch (e) { console.log('Save failed:', e.message); process.exit(1); }
  db.close();

  const sizeKB = (fs.statSync(DB_PATH).size / 1024).toFixed(1);
  console.log(`\n✓ Database saved: ${DB_PATH} (${sizeKB} KB)`);
  console.log('  Admin: admin@mywebstore.com / admin123');
  console.log('  User:  john@example.com / user123');
  console.log('\n  💡 Open this .db file in Navicat:');
  console.log('     Connection → SQLite → Select database file');
  console.log(`     File: ${DB_PATH}`);
})();
