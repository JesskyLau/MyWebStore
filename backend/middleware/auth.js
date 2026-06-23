const jwt = require('jsonwebtoken');

const JWT_SECRET = process.env.JWT_SECRET || 'mywebstore_jwt_secret_key_2024';

function generateToken(user) {
  return jwt.sign(
    { id: user.id, email: user.email, is_admin: user.is_admin },
    JWT_SECRET,
    { expiresIn: '7d' }
  );
}

function verifyToken(token) {
  try {
    return jwt.verify(token, JWT_SECRET);
  } catch (err) {
    return null;
  }
}

function authenticate(req, res, next) {
  const authHeader = req.headers.authorization;
  const token = authHeader && authHeader.split(' ')[1]; // Bearer <token>

  if (!token) {
    // Check session for web auth
    if (req.session && req.session.userId) {
      req.user = { id: req.session.userId, email: req.session.userEmail, is_admin: req.session.isAdmin };
      return next();
    }
    return res.status(401).json({ error: 'Authentication required' });
  }

  const decoded = verifyToken(token);
  if (!decoded) {
    return res.status(401).json({ error: 'Invalid or expired token' });
  }

  req.user = decoded;
  next();
}

function optionalAuth(req, res, next) {
  const authHeader = req.headers.authorization;
  const token = authHeader && authHeader.split(' ')[1];

  if (token) {
    const decoded = verifyToken(token);
    if (decoded) {
      req.user = decoded;
    }
  } else if (req.session && req.session.userId) {
    req.user = { id: req.session.userId, email: req.session.userEmail, is_admin: req.session.isAdmin };
  }

  next();
}

function requireAdmin(req, res, next) {
  if (!req.user || !req.user.is_admin) {
    return res.status(403).json({ error: 'Admin access required' });
  }
  next();
}

module.exports = { generateToken, verifyToken, authenticate, optionalAuth, requireAdmin, JWT_SECRET };
