const express = require('express');
const bcrypt = require('bcryptjs');
const db = require('../config/database');
const { generateToken, authenticate } = require('../middleware/auth');
const { body, validationResult } = require('express-validator');
const router = express.Router();

router.post('/register', [
  body('email').isEmail().normalizeEmail(),
  body('password').isLength({ min: 6 }),
], (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

  const { email, password, firstName, lastName } = req.body;
  if (db.prepare('SELECT id FROM users WHERE email = ?').get(email)) {
    return res.status(409).json({ error: 'Email already registered' });
  }

  const hash = bcrypt.hashSync(password, 10);
  const result = db.prepare(
    'INSERT INTO users (email, password_hash, first_name, last_name, is_admin) VALUES (?, ?, ?, ?, 0)'
  ).run(email, hash, firstName || '', lastName || '');

  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(result.lastInsertRowid);
  req.session.userId = user.id; req.session.userEmail = user.email; req.session.isAdmin = user.is_admin;

  const token = generateToken(user);
  res.status(201).json({ token, user: formatUser(user) });
});

router.post('/login', [
  body('email').isEmail().normalizeEmail(),
  body('password').notEmpty(),
], (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

  const { email, password } = req.body;
  const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email);

  if (!user || !bcrypt.compareSync(password, user.password_hash)) {
    return res.status(401).json({ error: 'Invalid email or password' });
  }

  req.session.userId = user.id; req.session.userEmail = user.email; req.session.isAdmin = user.is_admin;
  const token = generateToken(user);
  res.json({ token, user: formatUser(user) });
});

router.post('/logout', (req, res) => { req.session.destroy(); res.json({ message: 'Logged out' }); });

router.get('/me', authenticate, (req, res) => {
  const user = db.prepare('SELECT id, email, first_name, last_name, phone, avatar_url, is_admin, created_at FROM users WHERE id = ?').get(req.user.id);
  if (!user) return res.status(404).json({ error: 'User not found' });
  res.json(formatUser(user));
});

router.put('/profile', authenticate, (req, res) => {
  const { firstName, lastName, phone } = req.body;
  db.prepare('UPDATE users SET first_name = COALESCE(?, first_name), last_name = COALESCE(?, last_name), phone = COALESCE(?, phone), updated_at = CURRENT_TIMESTAMP WHERE id = ?')
    .run(firstName, lastName, phone, req.user.id);
  res.json({ message: 'Profile updated' });
});

function formatUser(u) {
  return { id: u.id, email: u.email, firstName: u.first_name, lastName: u.last_name, phone: u.phone, avatarUrl: u.avatar_url, isAdmin: !!u.is_admin, createdAt: u.created_at };
}

module.exports = router;
