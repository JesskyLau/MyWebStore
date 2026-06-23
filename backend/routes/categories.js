const express = require('express');
const db = require('../config/database');
const router = express.Router();

router.get('/', (req, res) => {
  const cats = db.prepare(`
    SELECT c.*, (SELECT COUNT(*) FROM products WHERE category_id = c.id AND is_active = 1) as product_count
    FROM categories c ORDER BY c.sort_order
  `).all();
  res.json(cats.map(c => ({
    id: c.id, name: c.name, slug: c.slug, description: c.description,
    imageUrl: c.image_url, parentId: c.parent_id, sortOrder: c.sort_order, productCount: c.product_count,
  })));
});

router.get('/:slug', (req, res) => {
  const cat = db.prepare('SELECT * FROM categories WHERE slug = ?').get(req.params.slug);
  if (!cat) return res.status(404).json({ error: 'Category not found' });
  res.json({ id: cat.id, name: cat.name, slug: cat.slug, description: cat.description, imageUrl: cat.image_url, parentId: cat.parent_id, sortOrder: cat.sort_order });
});

module.exports = router;
