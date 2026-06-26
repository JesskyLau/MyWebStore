/**
 * WebSocket Chat Server — Real-time customer service
 */
const WebSocket = require('ws');
const db = require('./config/database');

let wss = null;
const clients = new Map(); // ws → { userId, email, isAdmin }

function initChatServer(httpServer) {
  wss = new WebSocket.Server({ server: httpServer, path: '/ws/chat' });

  wss.on('connection', (ws, req) => {
    const url = new URL(req.url, 'http://localhost');
    const token = url.searchParams.get('token');

    // MANDATORY authentication — reject if no valid token
    if (!token) {
      console.log('Chat rejected: no token');
      ws.send(JSON.stringify({ type: 'error', message: 'Please log in to use chat.' }));
      ws.close(4001, 'Authentication required');
      return;
    }

    let userId = null, email = 'Guest', isAdmin = false;
    try {
      const jwt = require('jsonwebtoken');
      const { JWT_SECRET } = require('./middleware/auth');
      const decoded = jwt.verify(token, JWT_SECRET);
      const user = db.getById('users', decoded.id);
      if (!user) {
        ws.send(JSON.stringify({ type: 'error', message: 'Account not found.' }));
        ws.close(4001, 'User not found');
        return;
      }
      userId = user.id;
      email = user.email;
      isAdmin = !!user.is_admin;
    } catch (e) {
      console.log('Chat rejected: invalid token');
      ws.send(JSON.stringify({ type: 'error', message: 'Session expired. Please log in again.' }));
      ws.close(4001, 'Invalid token');
      return;
    }

    clients.set(ws, { userId, email, isAdmin });
    console.log(`Chat connected: ${email} (admin: ${isAdmin})`);

    // Send recent history
    sendHistory(ws, userId, isAdmin);

    // Broadcast online status to admins
    if (!isAdmin) {
      broadcastToAdmins({ type: 'user_online', userId, email });
    }

    ws.on('message', (data) => {
      try {
        const msg = JSON.parse(data.toString());
        if (!msg || !msg.type) return;

        if (msg.type === 'message' && msg.text && msg.text.trim()) {
          const now = new Date().toISOString();
          const client = clients.get(ws);

          // Store in DB (encrypted if E2E, plaintext fallback)
          const dbText = msg.ciphertext
            ? JSON.stringify({ iv: msg.iv, ciphertext: msg.ciphertext }) // Store encrypted blob
            : msg.text?.trim() || '';

          // Admin replies belong to the target user's conversation
          const msgUserId = (client.isAdmin && msg.toUserId) ? msg.toUserId : client.userId;

          db.insert('chat_messages', {
            user_id: msgUserId,
            sender_email: client.email,
            sender_is_admin: client.isAdmin ? 1 : 0,
            text: dbText,
            created_at: now,
          });

          // Relay payload (pass through encrypted fields or plaintext)
          const payload = {
            type: 'message',
            id: Date.now(),
            userId: msgUserId,
            sender: client.email,
            senderName: client.isAdmin ? 'Support Agent' : (client.email || 'Guest'),
            isAdmin: client.isAdmin,
            time: new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' }),
            timestamp: now,
          };

          // Forward encrypted fields if present, otherwise plaintext
          if (msg.ciphertext) {
            payload.iv = msg.iv;
            payload.ciphertext = msg.ciphertext;
          } else {
            payload.text = msg.text?.trim() || '';
          }

          // Always echo back to sender
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify(payload));
          }

          if (client.isAdmin) {
            // Admin reply → also send to target user
            if (msg.toUserId) {
              sendToUser(msg.toUserId, payload);
            }
            // Also broadcast to other admins
            broadcastToAdmins(payload, ws);
          } else {
            // User message → broadcast to all admins
            broadcastToAdmins({ ...payload, toUserId: client.userId });
          }
        }

        if (msg.type === 'typing') {
          const client = clients.get(ws);
          if (!client.isAdmin) {
            broadcastToAdmins({ type: 'typing', userId: client.userId, email: client.email });
          }
        }
      } catch (e) {
        console.error('Chat parse error:', e.message);
      }
    });

    ws.on('close', () => {
      const client = clients.get(ws);
      if (client && !client.isAdmin) {
        broadcastToAdmins({ type: 'user_offline', userId: client.userId, email: client.email });
      }
      clients.delete(ws);
      console.log(`Chat disconnected: ${client?.email || 'unknown'}`);
    });
  });

  console.log('Chat WebSocket server started on /ws/chat');
}

function sendToUser(userId, payload) {
  for (const [ws, client] of clients) {
    if (client.userId === userId && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(payload));
    }
  }
}

function broadcastToAdmins(payload, excludeWs = null) {
  for (const [ws, client] of clients) {
    if (client.isAdmin && ws !== excludeWs && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(payload));
    }
  }
}

function sendHistory(ws, userId, isAdmin) {
  let messages;
  if (isAdmin) {
    messages = db.query('chat_messages', () => true).slice(-100);
    // Also send list of unique users who have chatted
    const userIds = [...new Set(messages.filter(m => m.user_id).map(m => m.user_id))];
    const users = userIds.map(uid => {
      const u = db.getById('users',uid);
      return u ? { id: u.id, email: u.email, name: `${u.first_name} ${u.last_name}` } : null;
    }).filter(Boolean);
    ws.send(JSON.stringify({ type: 'user_list', users }));
  } else {
    messages = db.query('chat_messages', m => m.user_id === userId).slice(-200);
  }

  const formatted = messages.map(m => {
    const msg = {
      type: 'message',
      id: m.id,
      userId: m.user_id,
      sender: m.sender_email,
      senderName: m.sender_is_admin ? 'Support Agent' : m.sender_email,
      isAdmin: !!m.sender_is_admin,
      time: new Date(m.created_at).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' }),
      timestamp: m.created_at,
    };
    // Check if stored text is encrypted JSON blob or plaintext
    try {
      const parsed = JSON.parse(m.text);
      if (parsed.iv && parsed.ciphertext) {
        msg.iv = parsed.iv;
        msg.ciphertext = parsed.ciphertext;
      } else {
        msg.text = m.text || '';
      }
    } catch {
      msg.text = m.text || '';
    }
    return msg;
  });

  ws.send(JSON.stringify({ type: 'history', messages: formatted }));
}

module.exports = { initChatServer };
