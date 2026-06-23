const express = require('express');
const db = require('../config/database');
const { authenticate } = require('../middleware/auth');
const router = express.Router();

router.get('/addresses', authenticate, (req, res) => {
  res.json(db.prepare('SELECT * FROM user_addresses WHERE user_id = ? ORDER BY is_default DESC').all(req.user.id));
});

router.post('/addresses', authenticate, (req, res) => {
  const { street, city, state, zipCode, country, addressType, isDefault } = req.body;
  if (!street || !city || !zipCode) return res.status(400).json({ error: 'Required: street, city, zipCode' });
  if (isDefault) db.prepare('UPDATE user_addresses SET is_default = 0 WHERE user_id = ?').run(req.user.id);
  const r = db.prepare('INSERT INTO user_addresses (user_id, address_type, street, city, state, zip_code, country, is_default) VALUES (?,?,?,?,?,?,?,?)').run(req.user.id, addressType || 'shipping', street, city, state || '', zipCode, country || 'CN', isDefault ? 1 : 0);
  res.status(201).json({ id: r.lastInsertRowid, message: 'Added' });
});

router.delete('/addresses/:id', authenticate, (req, res) => {
  db.prepare('DELETE FROM user_addresses WHERE id = ? AND user_id = ?').run(req.params.id, req.user.id);
  res.json({ message: 'Deleted' });
});

module.exports = router;
