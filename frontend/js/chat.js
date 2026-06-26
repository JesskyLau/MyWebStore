/**
 * Live Chat Widget — Real-time customer service
 * Admin mode: user list + conversation per user
 */
class ChatWidget {
  constructor() {
    this.ws = null;
    this.messages = [];
    this.isOpen = false;
    this.isAdmin = false;
    this.unread = 0;
    this.connected = false;
    this.reconnectTimer = null;
    this.users = [];            // Admin: list of users who chatted
    this.activeUserId = null;   // Admin: currently chatting with
    this.init();
  }

  init() {
    this.isAdmin = !!(AppState.user && AppState.user.isAdmin);
    this.hasToken = !!(AppState.token);
    this.createDOM();
    if (this.hasToken) {
      this.connect();
    } else {
      this.updateStatus('Please log in to chat', false);
    }
    this.bindEvents();
  }

  createDOM() {
    const panelWidth = this.isAdmin ? '680px' : '380px';
    const html = `
      <div id="chat-bubble" class="chat-bubble">
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>
        <span id="chat-badge" class="chat-badge" style="display:none">0</span>
      </div>

      <div id="chat-panel" class="chat-panel" style="display:none;width:${panelWidth}">
        <div class="chat-header">
          <div class="chat-header__info">
            <div class="chat-header__avatar">${this.isAdmin ? '🛡️' : '💬'}</div>
            <div>
              <div class="chat-header__title">${this.isAdmin ? 'Admin Panel — Customer Chat' : 'Customer Support'}</div>
              <div class="chat-header__status" id="chat-status"><span class="chat-dot"></span> Connecting...</div>
            </div>
          </div>
          <button id="chat-close" class="chat-close-btn">✕</button>
        </div>

        <div style="display:flex;flex:1;overflow:hidden">
          ${this.isAdmin ? `
            <!-- User list sidebar (admin only) -->
            <div id="chat-userlist" class="chat-userlist">
              <div class="chat-userlist__title">Users</div>
              <div id="chat-users"></div>
            </div>
          ` : ''}

          <div style="flex:1;display:flex;flex-direction:column;overflow:hidden">
            <div id="chat-messages" class="chat-messages" style="${this.isAdmin ? '' : ''}">
              <div class="chat-welcome">
                <div class="chat-welcome__icon">💬</div>
                <p class="chat-welcome__title">${this.isAdmin ? 'Select a user to chat' : 'Need help?'}</p>
                <p class="chat-welcome__text">${this.isAdmin ? 'Click on a user from the list.' : 'Send us a message.'}</p>
              </div>
            </div>

            <div class="chat-input-area">
              <input type="text" id="chat-input" class="chat-input" placeholder="${this.isAdmin ? 'Select a user first...' : 'Type your message...'}" autocomplete="off" ${this.isAdmin ? 'disabled' : ''}>
              <button id="chat-send" class="chat-send-btn" ${this.isAdmin ? 'disabled' : ''}>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M2 21l21-9L2 3v7l15 2-15 2v7z"/></svg>
              </button>
            </div>
          </div>
        </div>
      </div>
    `;

    const container = document.createElement('div');
    container.innerHTML = html;
    document.body.appendChild(container);
  }

  connect() {
    const protocol = window.location.protocol === 'https:' ? 'wss' : 'ws';
    const token = AppState.token || '';
    const url = `${protocol}://${window.location.host}/ws/chat?token=${encodeURIComponent(token)}`;

    try {
      this.ws = new WebSocket(url);
      this.ws.onopen = () => {
        console.log('WS OPENED');
        this.connected = true;
        this.stopReconnect();
        this.updateStatus('Online', true);

        // E2E encryption setup (non-blocking)
        ChatCrypto.generateKeyPair()
          .then(() => ChatCrypto.getPublicKeyBase64())
          .then(pubKey => {
            if (this.ws && this.ws.readyState === WebSocket.OPEN) {
              this.ws.send(JSON.stringify({ type: 'key_exchange', publicKey: pubKey }));
              this.updateStatus('Online 🔐', true);
            }
          })
          .catch(() => {}); // Silently fall back — chat still works without encryption
      };
      this.ws.onmessage = (event) => { try { this.handleMessage(JSON.parse(event.data)); } catch {} };
      this.ws.onclose = () => { console.log('WS CLOSED'); this.connected = false; this.updateStatus('Reconnecting...', false); this.reconnect(); };
      this.ws.onerror = (err) => { console.log('WS ERROR'); this.ws.close(); };
    } catch (e) {
      console.log('WS CONSTRUCTOR FAILED:', e);
      this.reconnect();
    }
  }

  async handleMessage(data) {
    // Server errors
    if (data.type === 'error') {
      this.updateStatus(data.message || 'Error', false);
      this.messages.push({ text: '⚠️ ' + (data.message || 'Connection error'), isAdmin: true, senderName: 'System', time: '' });
      this.renderMessages();
      return;
    }

    // Key exchange
    if (data.type === 'key_exchange' && data.publicKey) {
      try {
        await ChatCrypto.setPeerPublicKey(data.publicKey);
        this.updateStatus('🔒 End-to-end encrypted', true);
        // Re-render any encrypted messages that couldn't be decrypted before
        this.renderMessages();
      } catch (e) {
        console.error('Key exchange failed:', e);
      }
      return;
    }

    // Encrypted message
    if (data.type === 'message' && data.ciphertext && data.iv) {
      try {
        const plaintext = await ChatCrypto.decrypt({ iv: data.iv, ciphertext: data.ciphertext });
        data.text = plaintext;
      } catch (e) {
        data.text = '🔒 [Cannot decrypt — key mismatch]';
      }
    }

    if (data.type === 'history') {
      // Decrypt history messages
      const decrypted = [];
      for (const m of (data.messages || [])) {
        if (m.ciphertext && m.iv) {
          try {
            m.text = await ChatCrypto.decrypt({ iv: m.iv, ciphertext: m.ciphertext });
          } catch { m.text = '🔒 [Encrypted]'; }
        }
        decrypted.push(m);
      }
      this.messages = decrypted;
      this.renderMessages();
    } else if (data.type === 'message') {
      if (!this.messages.find(m => m.id === data.id && m.text === data.text)) {
        this.messages.push(data);
        this.renderMessages();
        if (!this.isOpen && !data.isAdmin) { this.unread++; this.updateBadge(); }
      }
      if (this.isAdmin && data.userId && !this.users.find(u => u.id === data.userId)) {
        this.users.push({ id: data.userId, email: data.sender, name: data.sender });
        this.renderUserList();
      }
    } else if (data.type === 'user_list') {
      this.users = data.users || [];
      this.renderUserList();
    } else if (data.type === 'user_online') {
      this.updateUserStatus(data.userId, true);
    } else if (data.type === 'user_offline') {
      this.updateUserStatus(data.userId, false);
    } else if (data.type === 'typing') {
      if (!this.isAdmin || this.activeUserId === data.userId) {
        this.showTyping();
      }
    }
  }

  // ===== Admin: User List =====
  renderUserList() {
    const container = document.getElementById('chat-users');
    if (!container) return;
    if (this.users.length === 0) {
      container.innerHTML = '<p style="padding:16px;font-size:13px;color:var(--color-text-tertiary);text-align:center">No users yet</p>';
      return;
    }
    container.innerHTML = this.users.map(u => `
      <div class="chat-user-item ${this.activeUserId === u.id ? 'chat-user-item--active' : ''}"
           data-user-id="${u.id}" onclick="window.chatWidget.selectUser(${u.id})">
        <div class="chat-user-item__avatar">${(u.name || u.email || '?')[0].toUpperCase()}</div>
        <div class="chat-user-item__info">
          <div class="chat-user-item__name">${u.name || u.email}</div>
          <div class="chat-user-item__email">${u.email}</div>
        </div>
        <span class="chat-user-dot" id="user-dot-${u.id}"></span>
      </div>
    `).join('');
  }

  updateUserStatus(userId, online) {
    const dot = document.getElementById(`user-dot-${userId}`);
    if (dot) dot.style.background = online ? 'var(--color-success)' : 'var(--color-text-tertiary)';
  }

  selectUser(userId) {
    this.activeUserId = userId;
    // Filter messages for this user
    const userMsgs = this.messages.filter(m => m.userId === userId || (m.isAdmin && m.userId === userId));
    // Actually, we need to load all messages and filter
    this.renderMessages();
    this.renderUserList();
    // Enable input
    const input = document.getElementById('chat-input');
    const sendBtn = document.getElementById('chat-send');
    if (input) { input.disabled = false; input.placeholder = 'Type your reply...'; input.focus(); }
    if (sendBtn) sendBtn.disabled = false;
    // Update title
    const user = this.users.find(u => u.id === userId);
    document.querySelector('.chat-header__title').textContent = user ? `Chat with ${user.name || user.email}` : 'Admin Chat';
  }

  // ===== Messages =====
  renderMessages() {
    const container = document.getElementById('chat-messages');
    if (!container) return;

    // Filter for active user if admin
    let displayMsgs = this.messages;
    if (this.isAdmin && this.activeUserId) {
      displayMsgs = this.messages.filter(m => m.userId === this.activeUserId);
    }

    if (displayMsgs.length === 0) {
      container.innerHTML = `
        <div class="chat-welcome">
          <div class="chat-welcome__icon">💬</div>
          <p class="chat-welcome__title">${this.isAdmin ? 'Select a user to chat' : 'Need help?'}</p>
          <p class="chat-welcome__text">${this.isAdmin ? 'Click on a user from the list.' : 'Send us a message.'}</p>
        </div>`;
      return;
    }

    container.innerHTML = displayMsgs.map(m => {
      // Check AppState.user at render time (not init time, since fetchUser is async)
      const myIsAdmin = !!(AppState.user && AppState.user.isAdmin);
      // isMine: the message I sent (show on right, blue)
      const isMine = (m.isAdmin === myIsAdmin);
      return `
      <div class="chat-msg ${isMine ? 'chat-msg--out' : 'chat-msg--in'}">
        <div class="chat-msg__bubble">${this.escapeHtml(m.text)}</div>
        <div class="chat-msg__meta">
          <span class="chat-msg__sender">${isMine ? 'Me' : (m.senderName || m.sender || 'User')}</span>
          <span class="chat-msg__time">${m.time || ''}</span>
        </div>
      </div>`;
    }).join('');
    container.scrollTop = container.scrollHeight;
  }

  showTyping() {
    const container = document.getElementById('chat-messages');
    if (!container) return;
    const existing = container.querySelector('.chat-typing');
    if (existing) { clearTimeout(existing._timeout); }
    else {
      const el = document.createElement('div');
      el.className = 'chat-typing';
      el.innerHTML = '<span></span><span></span><span></span>';
      container.appendChild(el);
    }
    const typing = container.querySelector('.chat-typing');
    typing._timeout = setTimeout(() => typing.remove(), 2000);
    container.scrollTop = container.scrollHeight;
  }

  // ===== Reset / Destroy =====
  reset() {
    // Close WebSocket
    if (this.ws) {
      try { this.ws.close(); } catch {}
      this.ws = null;
    }
    // Clear state
    this.messages = [];
    this.users = [];
    this.activeUserId = null;
    this.connected = false;
    this.unread = 0;
    this.updateBadge();
    // Close panel, show bubble
    const panel = document.getElementById('chat-panel');
    const bubble = document.getElementById('chat-bubble');
    if (panel) panel.style.display = 'none';
    if (bubble) bubble.style.display = 'flex';
    this.isOpen = false;
    // Reset encryption
    ChatCrypto.reset();
    // Remove old DOM and recreate
    const oldPanel = document.getElementById('chat-panel');
    if (oldPanel) oldPanel.remove();
    const oldBubble = document.getElementById('chat-bubble');
    if (oldBubble) oldBubble.remove();
    this.createDOM();
    this.bindEvents();
    this.updateStatus('Please log in to chat', false);
  }

  // ===== Connection helpers =====
  reconnect() {
    this.stopReconnect();
    this.reconnectTimer = setTimeout(() => this.connect(), 3000);
  }

  stopReconnect() {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  // ===== Send =====
  async send() {
    const input = document.getElementById('chat-input');
    const text = input?.value?.trim();
    if (!text) return;

    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
      this.updateStatus('Disconnected — reconnecting...', false);
      this.connect();
      return;
    }

    try {
      const payload = { type: 'message' };

      // Encrypt if E2E is ready
      if (ChatCrypto.isReady()) {
        const encrypted = await ChatCrypto.encrypt(text);
        payload.iv = encrypted.iv;
        payload.ciphertext = encrypted.ciphertext;
      } else {
        payload.text = text; // Fallback: plaintext (before key exchange completes)
      }

      if ((AppState.user?.isAdmin) && this.activeUserId) {
        payload.toUserId = this.activeUserId;
      }

      this.ws.send(JSON.stringify(payload));
      input.value = '';
      input.focus();
    } catch (e) {
      console.error('Send failed:', e);
      this.updateStatus('Send failed — retrying...', false);
    }
  }

  toggle() {
    // Require login
    if (!AppState.token) {
      alert('Please log in to use live chat.');
      window.navigate ? navigate('/signin') : (location.href = '/signin');
      return;
    }

    // Reconnect if not connected
    if (!this.connected && this.hasToken) {
      this.connect();
    }

    this.isOpen = !this.isOpen;
    const panel = document.getElementById('chat-panel');
    const bubble = document.getElementById('chat-bubble');
    if (this.isOpen) {
      panel.style.display = 'flex';
      bubble.style.display = 'none';
      this.unread = 0;
      this.updateBadge();
      setTimeout(() => {
        const container = document.getElementById('chat-messages');
        if (container) container.scrollTop = container.scrollHeight;
      }, 100);
    } else {
      panel.style.display = 'none';
      bubble.style.display = 'flex';
    }
  }

  updateStatus(text, online) {
    const status = document.getElementById('chat-status');
    if (status) {
      status.innerHTML = `<span class="chat-dot ${online ? 'chat-dot--online' : 'chat-dot--offline'}"></span> ${text}`;
    }
  }

  updateBadge() {
    const badge = document.getElementById('chat-badge');
    if (badge) {
      badge.textContent = this.unread > 99 ? '99+' : this.unread;
      badge.style.display = this.unread > 0 ? 'flex' : 'none';
    }
  }

  escapeHtml(str) {
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
  }

  bindEvents() {
    document.addEventListener('click', (e) => {
      if (e.target.closest('#chat-bubble')) this.toggle();
      if (e.target.closest('#chat-close')) this.toggle();
      if (e.target.closest('#chat-send')) this.send();
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && document.activeElement?.id === 'chat-input') {
        e.preventDefault(); this.send();
      }
    });
    let typingTimer;
    document.addEventListener('input', (e) => {
      if (e.target.id === 'chat-input') {
        clearTimeout(typingTimer);
        if (this.ws?.readyState === WebSocket.OPEN) {
          this.ws.send(JSON.stringify({ type: 'typing' }));
        }
        typingTimer = setTimeout(() => {}, 2000);
      }
    });
  }
}

document.addEventListener('DOMContentLoaded', () => {
  // Wait for AppState.user to be loaded before creating chat widget
  const tryInit = () => {
    if (AppState.token && !AppState.user) {
      setTimeout(tryInit, 200); // Still loading, retry
    } else {
      window.chatWidget = new ChatWidget();
    }
  };
  setTimeout(tryInit, 600);
});
