const express = require('express');
const db = require('../config/database');
const { authenticate } = require('../middleware/auth');
const router = express.Router();

router.get('/', authenticate, (req, res) => {
  const items = db.prepare(`SELECT w.*, p.name, p.slug, p.price, p.image_url, p.sku FROM wishlist_items w JOIN products p ON w.product_id = p.id WHERE w.user_id = ?`).all(req.user.id);
  res.json(items.map(i => ({ id: i.id, productId: i.product_id, name: i.name, slug: i.slug, price: i.price, imageUrl: i.image_url, sku: i.sku, addedAt: i.created_at })));
});

router.post('/', authenticate, (req, res) => {
  const { productId } = req.body;
  const exists = db.prepare('SELECT id FROM wishlist_items WHERE user_id = ? AND product_id = ?').get(req.user.id, productId);
  if (exists) return res.status(400).json({ error: 'Already in wishlist' });
  db.prepare('INSERT INTO wishlist_items (user_id, product_id) VALUES (?, ?)').run(req.user.id, productId);
  res.json({ message: 'Added' });
});

router.delete('/:productId', authenticate, (req, res) => {
  db.prepare('DELETE FROM wishlist_items WHERE user_id = ? AND product_id = ?').run(req.user.id, req.params.productId);
  res.json({ message: 'Removed' });
});

module.exports = router;
