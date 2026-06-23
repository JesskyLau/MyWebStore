const express = require('express');
const { v4: uuidv4 } = require('uuid');
const db = require('../config/database');
const { authenticate, optionalAuth } = require('../middleware/auth');
const router = express.Router();

router.get('/', optionalAuth, (req, res) => {
  let items;
  const sessionId = req.headers['x-session-id'] || req.query.sessionId;

  if (req.user) {
    items = db.prepare(`SELECT ci.*, p.name, p.slug, p.price, p.image_url, p.sku FROM cart_items ci JOIN products p ON ci.product_id = p.id WHERE ci.user_id = ?`).all(req.user.id);
  } else if (sessionId) {
    items = db.prepare(`SELECT ci.*, p.name, p.slug, p.price, p.image_url, p.sku FROM cart_items ci JOIN products p ON ci.product_id = p.id WHERE ci.session_id = ?`).all(sessionId);
  } else {
    return res.json({ items: [], total: 0 });
  }

  const cartItems = items.map(i => ({
    id: i.id, productId: i.product_id, name: i.name, slug: i.slug, sku: i.sku,
    price: i.price, imageUrl: i.image_url, quantity: i.quantity,
    selectedColor: i.selected_color, selectedStorage: i.selected_storage,
  }));

  const total = cartItems.reduce((s, i) => s + i.price * i.quantity, 0);
  res.json({ items: cartItems, total: Math.round(total * 100) / 100 });
});

router.post('/add', optionalAuth, (req, res) => {
  const { productId, quantity = 1, color, storage } = req.body;
  // sql.js rejects undefined — normalize to null
  const c = color ?? null;
  const s = storage ?? null;
  let sessionId = req.headers['x-session-id'];
  if (!sessionId && !req.user) sessionId = uuidv4();

  const existing = req.user
    ? db.prepare('SELECT * FROM cart_items WHERE user_id = ? AND product_id = ? AND (selected_color = ? OR (selected_color IS NULL AND ? IS NULL)) AND (selected_storage = ? OR (selected_storage IS NULL AND ? IS NULL))').get(req.user.id, productId, c, c, s, s)
    : db.prepare('SELECT * FROM cart_items WHERE session_id = ? AND product_id = ? AND (selected_color = ? OR (selected_color IS NULL AND ? IS NULL)) AND (selected_storage = ? OR (selected_storage IS NULL AND ? IS NULL))').get(sessionId, productId, c, c, s, s);

  if (existing) {
    db.prepare('UPDATE cart_items SET quantity = quantity + ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?').run(quantity, existing.id);
  } else {
    db.prepare('INSERT INTO cart_items (user_id, session_id, product_id, quantity, selected_color, selected_storage) VALUES (?, ?, ?, ?, ?, ?)').run(req.user ? req.user.id : null, req.user ? null : sessionId, productId, quantity, c, s);
  }

  const countRow = req.user
    ? db.prepare('SELECT SUM(quantity) as count FROM cart_items WHERE user_id = ?').get(req.user.id)
    : db.prepare('SELECT SUM(quantity) as count FROM cart_items WHERE session_id = ?').get(sessionId);

  res.json({ message: 'Added to cart', sessionId: sessionId || null, cartCount: countRow?.count || 0 });
});

router.put('/:id', optionalAuth, (req, res) => {
  const { quantity } = req.body;
  if (quantity < 1) { db.prepare('DELETE FROM cart_items WHERE id = ?').run(req.params.id); return res.json({ message: 'Removed' }); }
  db.prepare('UPDATE cart_items SET quantity = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?').run(quantity, req.params.id);
  res.json({ message: 'Updated' });
});

router.delete('/:id', optionalAuth, (req, res) => {
  db.prepare('DELETE FROM cart_items WHERE id = ?').run(req.params.id);
  res.json({ message: 'Removed' });
});

router.delete('/', optionalAuth, (req, res) => {
  if (req.user) db.prepare('DELETE FROM cart_items WHERE user_id = ?').run(req.user.id);
  else { const sid = req.headers['x-session-id']; if (sid) db.prepare('DELETE FROM cart_items WHERE session_id = ?').run(sid); }
  res.json({ message: 'Cleared' });
});

module.exports = router;
