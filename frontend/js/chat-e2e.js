/**
 * End-to-End Encryption + Key Persistence via IndexedDB
 * - ECDH P-256 key exchange + AES-256-GCM encryption
 * - Private key & shared key stored in IndexedDB (survive page refresh)
 * - Server never sees plaintext
 */
const ChatCrypto = {
  keyPair: null,
  sharedKey: null,
  peerPublicKey: null,
  ready: false,
  DB_NAME: 'mywebstore_e2e',
  DB_VERSION: 1,

  // ===== IndexedDB for key persistence =====
  _db: null,
  async _openDB() {
    if (this._db) return this._db;
    return new Promise((resolve, reject) => {
      const req = indexedDB.open(this.DB_NAME, this.DB_VERSION);
      req.onupgradeneeded = () => {
        req.result.createObjectStore('keys', { keyPath: 'id' });
      };
      req.onsuccess = () => { this._db = req.result; resolve(req.result); };
      req.onerror = () => reject(req.error);
    });
  },

  async _saveKey(id, keyData) {
    try {
      const db = await this._openDB();
      const tx = db.transaction('keys', 'readwrite');
      tx.objectStore('keys').put({ id, data: keyData, updated: Date.now() });
      return new Promise(r => { tx.oncomplete = r; });
    } catch { /* IndexedDB unavailable, key is session-only */ }
  },

  async _loadKey(id) {
    try {
      const db = await this._openDB();
      const tx = db.transaction('keys', 'readonly');
      const req = tx.objectStore('keys').get(id);
      return new Promise((resolve) => {
        req.onsuccess = () => resolve(req.result?.data || null);
        req.onerror = () => resolve(null);
      });
    } catch { return null; }
  },

  async _deleteKey(id) {
    try {
      const db = await this._openDB();
      const tx = db.transaction('keys', 'readwrite');
      tx.objectStore('keys').delete(id);
    } catch {}
  },

  // ===== Key Generation =====
  async generateKeyPair() {
    if (!crypto || !crypto.subtle) {
      console.warn('Web Crypto API unavailable — encryption disabled');
      this.ready = false;
      return;
    }

    // Try loading existing key from IndexedDB
    const savedJWK = await this._loadKey('ecdh_private');
    if (savedJWK) {
      try {
        this.keyPair = {
          privateKey: await crypto.subtle.importKey(
            'jwk', savedJWK,
            { name: 'ECDH', namedCurve: 'P-256' },
            false, ['deriveKey', 'deriveBits']
          ),
          publicKey: await crypto.subtle.importKey(
            'jwk', savedJWK.publicJwk,
            { name: 'ECDH', namedCurve: 'P-256' },
            true, []
          ),
        };
        // Try loading existing shared key
        const savedAES = await this._loadKey('aes_shared');
        if (savedAES) {
          this.sharedKey = await crypto.subtle.importKey(
            'raw', savedAES,
            { name: 'AES-GCM', length: 256 },
            false, ['encrypt', 'decrypt']
          );
          this.ready = true;
          console.log('🔐 Loaded persistent E2E keys — history decryptable');
          return;
        }
        console.log('🔑 Loaded ECDH key, waiting for peer...');
        this.sharedKey = null;
        this.peerPublicKey = null;
        this.ready = false;
        return;
      } catch (e) {
        console.warn('Failed to load saved key, generating new:', e.message);
      }
    }

    // Generate new key pair
    try {
      this.keyPair = await crypto.subtle.generateKey(
        { name: 'ECDH', namedCurve: 'P-256' },
        true,
        ['deriveKey', 'deriveBits']
      );

      // Save private key + public key to IndexedDB
      const privateJWK = await crypto.subtle.exportKey('jwk', this.keyPair.privateKey);
      const publicJWK = await crypto.subtle.exportKey('jwk', this.keyPair.publicKey);
      await this._saveKey('ecdh_private', { ...privateJWK, publicJwk: publicJWK });

      this.sharedKey = null;
      this.peerPublicKey = null;
      this.ready = false;
    } catch (e) {
      console.warn('Key generation failed:', e.message);
      this.ready = false;
    }
  },

  // ===== Public Key Exchange =====
  async getPublicKeyBase64() {
    if (!this.keyPair) await this.generateKeyPair();
    const raw = await crypto.subtle.exportKey('raw', this.keyPair.publicKey);
    return this.arrayBufferToBase64(raw);
  },

  async setPeerPublicKey(base64) {
    const raw = this.base64ToArrayBuffer(base64);
    this.peerPublicKey = await crypto.subtle.importKey(
      'raw', raw,
      { name: 'ECDH', namedCurve: 'P-256' },
      false, ['deriveKey', 'deriveBits']
    );
    await this.deriveSharedKey();
  },

  async deriveSharedKey() {
    if (!this.keyPair || !this.peerPublicKey) return;
    this.sharedKey = await crypto.subtle.deriveKey(
      { name: 'ECDH', public: this.peerPublicKey },
      this.keyPair.privateKey,
      { name: 'AES-GCM', length: 256 },
      true, // extractable — needed for IndexedDB persistence
      ['encrypt', 'decrypt']
    );

    // Persist shared key to IndexedDB
    try {
      const rawAES = await crypto.subtle.exportKey('raw', this.sharedKey);
      await this._saveKey('aes_shared', new Uint8Array(rawAES));
    } catch {}

    this.ready = true;
    console.log('🔐 E2E encryption established & keys persisted');
  },

  // ===== Encrypt / Decrypt =====
  async encrypt(plaintext) {
    if (!this.sharedKey) throw new Error('Key not ready');
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const encoded = new TextEncoder().encode(plaintext);
    const ciphertext = await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv }, this.sharedKey, encoded
    );
    return {
      iv: this.arrayBufferToBase64(iv),
      ciphertext: this.arrayBufferToBase64(ciphertext),
    };
  },

  async decrypt(encrypted) {
    if (!this.sharedKey) throw new Error('Key not ready');
    const iv = this.base64ToArrayBuffer(encrypted.iv);
    const ciphertext = this.base64ToArrayBuffer(encrypted.ciphertext);
    const decrypted = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv }, this.sharedKey, ciphertext
    );
    return new TextDecoder().decode(decrypted);
  },

  isReady() { return this.ready; },

  // ===== Clear keys =====
  async clearKeys() {
    this.keyPair = null;
    this.sharedKey = null;
    this.peerPublicKey = null;
    this.ready = false;
    await this._deleteKey('ecdh_private');
    await this._deleteKey('aes_shared');
  },

  // ===== Utilities =====
  arrayBufferToBase64(buffer) {
    const bytes = new Uint8Array(buffer);
    let binary = '';
    for (let i = 0; i < bytes.byteLength; i++) binary += String.fromCharCode(bytes[i]);
    return btoa(binary);
  },

  base64ToArrayBuffer(base64) {
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return bytes.buffer;
  },

  reset() {
    this.keyPair = null;
    this.sharedKey = null;
    this.peerPublicKey = null;
    this.ready = false;
  }
};
