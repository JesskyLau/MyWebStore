const express = require('express');
const db = require('../config/database');
const { authenticate, requireAdmin } = require('../middleware/auth');
const router = express.Router();

// GET /api/chat/history — user's chat history
router.get('/history', authenticate, (req, res) => {
  const messages = db.query('chat_messages', m => m.user_id === req.user.id);
  res.json(messages.slice(-200));
});

// GET /api/chat/admin/users — admin: list users who have chatted
router.get('/admin/users', authenticate, requireAdmin, (req, res) => {
  const messages = db.query('chat_messages', () => true);
  const userIds = [...new Set(messages.filter(m => m.user_id).map(m => m.user_id))];
  const users = userIds.map(uid => {
    const u = db.getById('users', uid);
    return u ? { id: u.id, email: u.email, name: `${u.first_name} ${u.last_name}` } : null;
  }).filter(Boolean);
  res.json(users);
});

// GET /api/chat/admin/messages/:userId — admin: get messages with specific user
router.get('/admin/messages/:userId', authenticate, requireAdmin, (req, res) => {
  const messages = db.query('chat_messages', m =>
    m.user_id === parseInt(req.params.userId)
  );
  res.json(messages.slice(-200));
});

module.exports = router;
