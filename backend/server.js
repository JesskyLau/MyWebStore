require('dotenv').config();

const express = require('express');
const cors = require('cors');
const session = require('express-session');
const helmet = require('helmet');
const morgan = require('morgan');
const rateLimit = require('express-rate-limit');
const mongoSanitize = require('express-mongo-sanitize');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;
const isProduction = process.env.NODE_ENV === 'production';

// ========== 1. Trust proxy (for reverse proxy / load balancer) ==========
app.set('trust proxy', 1);

// ========== 2. Helmet — Security headers ==========
const cspDirectives = {
  defaultSrc: ["'self'"],
  scriptSrc: ["'self'", "'unsafe-inline'"],
  scriptSrcAttr: ["'unsafe-inline'"], // Allow onclick, onsubmit etc.
  styleSrc: ["'self'", "'unsafe-inline'"],
  imgSrc: ["'self'", "data:", "blob:"],
  fontSrc: ["'self'"],
  connectSrc: ["'self'", "ws://localhost:3000", "ws:", "wss:"],
  mediaSrc: ["'self'"],
  objectSrc: ["'none'"],
  frameSrc: ["'none'"],
  formAction: ["'self'"],
  manifestSrc: ["'self'"],
  baseUri: ["'self'"],
};
if (isProduction) {
  cspDirectives.upgradeInsecureRequests = [];
}

app.use(helmet({
  contentSecurityPolicy: { directives: cspDirectives },
  crossOriginEmbedderPolicy: false, // Allow WASM (sql.js)
  crossOriginResourcePolicy: { policy: 'same-origin' },
  crossOriginOpenerPolicy: false,
  dnsPrefetchControl: { allow: false },
  frameguard: { action: 'deny' },
  hidePoweredBy: true,
  hsts: {
    maxAge: 31536000,
    includeSubDomains: true,
    preload: true,
  },
  ieNoOpen: true,
  noSniff: true,
  referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
  xssFilter: true,
}));

// ========== 3. Rate Limiting — Prevent brute force / DDoS ==========
const generalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 500,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many requests, please try again later.' },
});

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20, // 20 login attempts per 15 min
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many login attempts, please try again later.' },
  skipSuccessfulRequests: true,
});

const apiLimiter = rateLimit({
  windowMs: 1 * 60 * 1000,
  max: 100, // 100 API calls per minute
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Rate limit exceeded.' },
});

app.use(generalLimiter);
app.use('/api/auth/login', authLimiter);
app.use('/api/auth/register', authLimiter);
app.use('/api/', apiLimiter);

// ========== 4. Logging (disabled in production for privacy) ==========
if (!isProduction) {
  app.use(morgan('dev'));
} else {
  // Minimal, privacy-safe logging
  app.use(morgan(':method :url :status - :response-time ms', {
    skip: (req) => req.url === '/api/health',
  }));
}

// ========== 5. CORS — Strict origin policy ==========
app.use(cors({
  origin: isProduction ? (process.env.CORS_ORIGIN || 'https://localhost') : '*',
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Session-Id'],
  maxAge: 86400,
}));

// ========== 6. Body parsing with size limits ==========
app.use(express.json({ limit: '100kb' })); // Prevent large payload attacks
app.use(express.urlencoded({ extended: true, limit: '100kb' }));

// ========== 7. Input sanitization ==========
app.use(mongoSanitize()); // Prevent NoSQL injection

// ========== 8. Session — Secure configuration ==========
app.use(session({
  secret: process.env.SESSION_SECRET || require('crypto').randomBytes(64).toString('hex'),
  resave: false,
  saveUninitialized: false,
  cookie: {
    secure: isProduction,
    httpOnly: true,
    sameSite: 'lax', // 'strict' blocks cross-origin CAPTCHA requests; 'lax' is safe enough
    maxAge: 24 * 60 * 60 * 1000, // 24 hours
    path: '/',
  },
  name: isProduction ? '__Host-sid' : 'sid',
}));

// ========== 9. Request timeout ==========
app.use((req, res, next) => {
  res.setTimeout(30000, () => {
    res.status(408).json({ error: 'Request timeout' });
  });
  next();
});

// ========== 10. Security.txt endpoint ==========
app.get('/.well-known/security.txt', (req, res) => {
  res.type('text/plain');
  res.send(`Contact: mailto:${process.env.SECURITY_CONTACT || 'security@mywebstore.com'}\nExpires: 2027-12-31T23:59:59.000Z\nPreferred-Languages: en, zh\nCanonical: ${req.protocol}://${req.get('host')}/.well-known/security.txt\n`);
});

// ========== 11. Privacy.txt endpoint ==========
app.get('/.well-known/privacy.txt', (req, res) => {
  res.type('text/plain');
  res.send(`# MyWebStore Privacy Statement
# We do NOT track, sell, or share your personal data.
# No analytics, no third-party scripts, no fingerprinting.
# Session cookies are essential only and expire after 24 hours.
# All data is stored locally and encrypted at rest.
# Questions: ${process.env.SECURITY_CONTACT || 'security@mywebstore.com'}
`);
});

// ========== Static files ==========
app.use(express.static(path.join(__dirname, '..', 'frontend'), {
  setHeaders: (res, filePath) => {
    // No caching for HTML, aggressive caching for assets
    if (filePath.endsWith('.html')) {
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      res.setHeader('Pragma', 'no-cache');
    } else if (/\.(css|js|png|jpg|svg|ico|woff2?)$/.test(filePath)) {
      // Short cache during development — change to longer when live
      res.setHeader('Cache-Control', 'public, max-age=60, must-revalidate');
    }
  },
}));

// ========== Routes ==========
app.use('/api/auth', require('./routes/auth'));
app.use('/api/products', require('./routes/products'));
app.use('/api/categories', require('./routes/categories'));
app.use('/api/cart', require('./routes/cart'));
app.use('/api/orders', require('./routes/orders'));
app.use('/api/users', require('./routes/users'));
app.use('/api/reviews', require('./routes/reviews'));
app.use('/api/support', require('./routes/support'));
app.use('/api/settings', require('./routes/settings'));
app.use('/api/wishlist', require('./routes/wishlist'));
app.use('/api/chat', require('./routes/chat'));

// ========== Health check ==========
app.get('/api/health', (req, res) => {
  // No sensitive info in health response
  res.json({ status: 'ok' });
});

// ========== SPA fallback ==========
app.get('*', (req, res) => {
  if (req.path.startsWith('/api/')) {
    return res.status(404).json({ error: 'Not found' });
  }
  res.sendFile(path.join(__dirname, '..', 'frontend', 'index.html'));
});

// ========== Global error handler (no stack trace leak) ==========
app.use((err, req, res, next) => {
  console.error(`[Error] ${req.method} ${req.path}:`, isProduction ? err.message : err.stack);
  res.status(err.status || 500).json({
    error: isProduction ? 'Internal server error' : err.message,
  });
});

// ========== Crash protection ==========
process.on('uncaughtException', (err) => {
  console.error('[FATAL] Uncaught exception:', err.message);
  // Don't crash — log and continue
});
process.on('unhandledRejection', (reason) => {
  console.error('[FATAL] Unhandled rejection:', reason?.message || reason);
});

// ========== Start ==========
const http = require('http');
const { initDatabase } = require('./config/database');

async function start() {
  await initDatabase();

  const server = http.createServer(app);

  // Attach WebSocket chat server
  const { initChatServer } = require('./chat');
  initChatServer(server);

  server.listen(PORT, () => {
    console.log(`
╔══════════════════════════════════════════╗
║   MyWebStore Server                     ║
║   http://localhost:${PORT}                   ║
║   Database: mywebstore.db (SQLite)       ║
║   Chat:     WebSocket /ws/chat          ║
║   Security: Helmet + CSP + RateLimit     ║
║   Privacy: No tracking, no 3rd party    ║
╚══════════════════════════════════════════╝
    `);
  });
}

start();
module.exports = app;
