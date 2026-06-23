const express = require('express');
const db = require('../config/database');
const { authenticate } = require('../middleware/auth');
const router = express.Router();

router.post('/', authenticate, (req, res) => {
  const { productId, rating, title, comment } = req.body;
  if (!productId || !rating || rating < 1 || rating > 5) return res.status(400).json({ error: 'Invalid data' });
  const existing = db.prepare('SELECT id FROM reviews WHERE user_id = ? AND product_id = ?').get(req.user.id, productId);
  if (existing) return res.status(409).json({ error: 'Already reviewed' });
  const r = db.prepare('INSERT INTO reviews (user_id, product_id, rating, title, comment) VALUES (?, ?, ?, ?, ?)').run(req.user.id, productId, rating, title || '', comment || '');
  res.status(201).json({ id: r.lastInsertRowid, message: 'Submitted' });
});

router.get('/product/:productId', (req, res) => {
  const { page = 1, limit = 10 } = req.query;
  const offset = (parseInt(page) - 1) * parseInt(limit);
  const reviews = db.prepare(
    `SELECT r.*, u.first_name, u.last_name FROM reviews r JOIN users u ON r.user_id = u.id WHERE r.product_id = ? ORDER BY r.created_at DESC LIMIT ? OFFSET ?`
  ).all(req.params.productId, parseInt(limit), offset);
  const stats = db.prepare('SELECT COUNT(*) as count, AVG(rating) as avg_rating FROM reviews WHERE product_id = ?').get(req.params.productId);
  res.json({
    reviews: reviews.map(r => ({ id: r.id, rating: r.rating, title: r.title, comment: r.comment, userName: `${r.first_name} ${r.last_name}`, isVerifiedPurchase: !!r.is_verified_purchase, date: r.created_at })),
    stats: { count: stats.count, averageRating: stats.avg_rating ? Math.round(stats.avg_rating * 10) / 10 : 0 },
  });
});

module.exports = router;
