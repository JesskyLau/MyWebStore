/**
 * Reversible AES-256-GCM encryption
 * Used ONLY for admin-viewable password storage
 * Key: stored in server environment (env or hardcoded for dev)
 */
const crypto = require('crypto');

// 256-bit key (32 bytes) — in production, use env var
const ENC_KEY = process.env.PASSWORD_ENC_KEY || 'mywebstore_admin_encryption_k32!'; // 32 chars

function getKey() {
  return crypto.createHash('sha256').update(ENC_KEY).digest(); // Ensure 32 bytes
}

// Encrypt plaintext → base64 string
function encrypt(plaintext) {
  const key = getKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  let encrypted = cipher.update(plaintext, 'utf8', 'hex');
  encrypted += cipher.final('hex');
  const tag = cipher.getAuthTag();
  return iv.toString('hex') + ':' + tag.toString('hex') + ':' + encrypted;
}

// Decrypt base64 string → plaintext
function decrypt(encryptedStr) {
  try {
    const key = getKey();
    const parts = encryptedStr.split(':');
    if (parts.length !== 3) return '[Decrypt failed]';
    const iv = Buffer.from(parts[0], 'hex');
    const tag = Buffer.from(parts[1], 'hex');
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(tag);
    let decrypted = decipher.update(parts[2], 'hex', 'utf8');
    decrypted += decipher.final('utf8');
    return decrypted;
  } catch {
    return '[Decrypt failed]';
  }
}

module.exports = { encrypt, decrypt };
