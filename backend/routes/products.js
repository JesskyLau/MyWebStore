const express = require('express');
const db = require('../config/database');
const router = express.Router();

function formatProduct(p) {
  return {
    id: p.id, sku: p.sku, name: p.name, slug: p.slug,
    description: p.description, longDescription: p.long_description,
    price: p.price, comparePrice: p.compare_price,
    categoryId: p.category_id, categoryName: p.category_name || null, categorySlug: p.category_slug || null,
    imageUrl: p.image_url,
    galleryUrls: safeJson(p.gallery_urls, []),
    stockQuantity: p.stock_quantity, isFeatured: !!p.is_featured, isActive: !!p.is_active,
    colorOptions: safeJson(p.color_options, null),
    storageOptions: safeJson(p.storage_options, null),
    createdAt: p.created_at, updatedAt: p.updated_at,
  };
}

function safeJson(str, fallback) {
  if (!str) return fallback;
  try { return JSON.parse(str); } catch { return fallback; }
}

router.get('/', (req, res) => {
  let sql = `SELECT p.*, c.name as category_name, c.slug as category_slug FROM products p LEFT JOIN categories c ON p.category_id = c.id WHERE p.is_active = 1`;
  const params = [];
  const { category, search, featured, min_price, max_price, sort, page = 1, limit = 12 } = req.query;

  if (category) {
    sql += ' AND (c.slug = ? OR c.id = ?)';
    params.push(category, isNaN(parseInt(category)) ? -1 : parseInt(category));
  }
  if (search) { sql += ' AND (p.name LIKE ? OR p.description LIKE ?)'; params.push(`%${search}%`, `%${search}%`); }
  if (featured === '1') { sql += ' AND p.is_featured = 1'; }
  if (min_price) { sql += ' AND p.price >= ?'; params.push(parseFloat(min_price)); }
  if (max_price) { sql += ' AND p.price <= ?'; params.push(parseFloat(max_price)); }

  switch (sort) {
    case 'price_asc': sql += ' ORDER BY p.price ASC'; break;
    case 'price_desc': sql += ' ORDER BY p.price DESC'; break;
    case 'newest': sql += ' ORDER BY p.created_at DESC'; break;
    case 'name': sql += ' ORDER BY p.name ASC'; break;
    default: sql += ' ORDER BY p.is_featured DESC, p.created_at DESC';
  }

  const countSql = sql.replace(/SELECT .* FROM/, 'SELECT COUNT(*) as total FROM');
  const { total } = db.prepare(countSql).get(...params) || { total: 0 };

  sql += ' LIMIT ? OFFSET ?';
  params.push(parseInt(limit), (parseInt(page) - 1) * parseInt(limit));

  const products = db.prepare(sql).all(...params).map(formatProduct);

  res.json({
    products,
    pagination: { total, page: parseInt(page), limit: parseInt(limit), totalPages: Math.ceil(total / parseInt(limit)) },
  });
});

router.get('/:slug', (req, res) => {
  const product = db.prepare(
    `SELECT p.*, c.name as category_name, c.slug as category_slug FROM products p LEFT JOIN categories c ON p.category_id = c.id WHERE p.slug = ? AND p.is_active = 1`
  ).get(req.params.slug);

  if (!product) return res.status(404).json({ error: 'Product not found' });

  const specs = db.prepare('SELECT * FROM product_specs WHERE product_id = ? ORDER BY sort_order').all(product.id);
  const groupedSpecs = {};
  for (const s of specs) {
    if (!groupedSpecs[s.spec_group]) groupedSpecs[s.spec_group] = [];
    groupedSpecs[s.spec_group].push({ key: s.spec_key, value: s.spec_value });
  }

  const reviews = db.prepare(
    `SELECT r.*, u.first_name, u.last_name FROM reviews r JOIN users u ON r.user_id = u.id WHERE r.product_id = ? ORDER BY r.created_at DESC LIMIT 10`
  ).all(product.id);

  const reviewStats = db.prepare('SELECT COUNT(*) as count, AVG(rating) as avg_rating FROM reviews WHERE product_id = ?').get(product.id);

  const related = db.prepare(
    'SELECT * FROM products WHERE category_id = ? AND id != ? AND is_active = 1 LIMIT 4'
  ).all(product.category_id, product.id).map(formatProduct);

  const result = formatProduct(product);
  result.specs = groupedSpecs;
  result.reviews = reviews.map(r => ({
    id: r.id, rating: r.rating, title: r.title, comment: r.comment,
    userName: `${r.first_name} ${r.last_name}`, date: r.created_at,
  }));
  result.reviewStats = { count: reviewStats.count, averageRating: reviewStats.avg_rating ? Math.round(reviewStats.avg_rating * 10) / 10 : 0 };
  result.relatedProducts = related;

  res.json(result);
});

module.exports = router;
