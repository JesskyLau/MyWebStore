const express = require('express');
const db = require('../config/database');
const { authenticate, optionalAuth } = require('../middleware/auth');
const router = express.Router();

router.post('/', optionalAuth, (req, res) => {
  const { name, email, subject, message } = req.body;
  if (!name || !email || !subject || !message) return res.status(400).json({ error: 'All fields required' });
  db.prepare('INSERT INTO support_messages (user_id, name, email, subject, message) VALUES (?, ?, ?, ?, ?)').run(req.user?.id || null, name, email, subject, message);
  res.status(201).json({ message: 'Submitted' });
});

router.get('/', authenticate, (req, res) => {
  res.json(db.prepare('SELECT * FROM support_messages WHERE user_id = ? ORDER BY created_at DESC').all(req.user.id));
});

module.exports = router;
