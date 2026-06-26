const express = require('express');
const bcrypt = require('bcryptjs');
const db = require('../config/database');
const { generateToken, authenticate, requireAdmin } = require('../middleware/auth');
const { generateSVG } = require('../middleware/captcha');
const { encrypt, decrypt } = require('../middleware/crypto');
const { body, validationResult } = require('express-validator');
const router = express.Router();

// GET /api/auth/captcha — Generate CAPTCHA image + store answer in session
router.get('/captcha', (req, res) => {
  const code = require('../middleware/captcha').generateCode();
  req.session.captchaAnswer = code;
  const svg = generateSVG(code);
  res.type('image/svg+xml');
  res.send(svg);
});

// POST /api/auth/register — with phone + CAPTCHA verification
router.post('/register', [
  body('email').isEmail().normalizeEmail().withMessage('Invalid email'),
  body('password').isLength({ min: 6 }).withMessage('Password must be at least 6 characters'),
  body('phone').optional().matches(/^[\d\s\-+()]{7,20}$/).withMessage('Invalid phone number'),
], (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

  const { email, password, firstName, lastName, phone, captcha } = req.body;

  // Verify CAPTCHA
  const storedCaptcha = req.session.captchaAnswer;
  if (!storedCaptcha) {
    return res.status(400).json({ error: 'CAPTCHA expired. Please refresh and try again.' });
  }
  if (!captcha || String(captcha).toUpperCase() !== String(storedCaptcha).toUpperCase()) {
    req.session.captchaAnswer = null;
    return res.status(400).json({ error: 'CAPTCHA incorrect. Please try again.' });
  }
  // Clear captcha after verification
  req.session.captchaAnswer = null;

  // Check email uniqueness
  if (db.prepare('SELECT id FROM users WHERE email = ?').get(email)) {
    return res.status(409).json({ error: 'Email already registered' });
  }

  const hash = bcrypt.hashSync(password, 10);
  const result = db.prepare(
    'INSERT INTO users (email, password_hash, password_encrypted, first_name, last_name, phone, is_admin) VALUES (?, ?, ?, ?, ?, ?, 0)'
  ).run(email, hash, encrypt(password), firstName || '', lastName || '', phone || '');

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

// GET /api/auth/admin/users — Admin: view all users with passwords
router.get('/admin/users', authenticate, requireAdmin, (req, res) => {
  const users = db.prepare('SELECT id, email, first_name, last_name, phone, password_encrypted, is_admin, created_at FROM users ORDER BY id').all();
  res.json(users.map(u => ({
    id: u.id,
    email: u.email,
    firstName: u.first_name,
    lastName: u.last_name,
    phone: u.phone,
    password: u.password_encrypted ? decrypt(u.password_encrypted) : '[Not available]',
    isAdmin: !!u.is_admin,
    createdAt: u.created_at,
  })));
});

function formatUser(u) {
  return { id: u.id, email: u.email, firstName: u.first_name, lastName: u.last_name, phone: u.phone, avatarUrl: u.avatar_url, isAdmin: !!u.is_admin, createdAt: u.created_at };
}

module.exports = router;
