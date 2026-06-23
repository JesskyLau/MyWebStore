const express = require('express');
const db = require('../config/database');
const router = express.Router();

router.get('/', (req, res) => {
  const rows = db.prepare('SELECT setting_key, setting_value FROM site_settings').all();
  const settings = {};
  for (const r of rows) settings[r.setting_key] = r.setting_value;
  res.json(settings);
});

router.post('/subscribe', (req, res) => {
  const { email } = req.body;
  if (!email) return res.status(400).json({ error: 'Email required' });
  db.prepare('INSERT OR IGNORE INTO subscribers (email) VALUES (?)').run(email);
  res.json({ message: 'Subscribed!' });
});

module.exports = router;
