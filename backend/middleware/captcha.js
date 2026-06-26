/**
 * Simple SVG CAPTCHA generator
 * No external service, no tracking — pure math + text verification
 */
const crypto = require('crypto');

// Generate random 4-char code (excludes confusing chars: 0/O, 1/I/l)
const CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const OPERATORS = ['+', '-', '×'];

function generateCode() {
  let code = '';
  for (let i = 0; i < 4; i++) {
    code += CHARS[crypto.randomInt(0, CHARS.length)];
  }
  return code;
}

// Generate math captcha: "3 + 5 = ?"
function generateMath() {
  const a = crypto.randomInt(1, 20);
  const b = crypto.randomInt(1, 20);
  const op = OPERATORS[crypto.randomInt(0, OPERATORS.length)];
  let answer;
  switch (op) {
    case '+': answer = a + b; break;
    case '-': answer = a - b; break;
    case '×': answer = a * b; break;
    default: answer = a + b;
  }
  return { question: `${a} ${op} ${b} = ?`, answer };
}

// Generate SVG captcha image
function generateSVG(code) {
  const width = 140;
  const height = 50;
  const chars = code.split('');

  // Generate distorted character positions
  let svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
    <rect width="${width}" height="${height}" fill="#f5f5f7" rx="8"/>
    <rect x="1" y="1" width="${width - 2}" height="${height - 2}" fill="white" rx="7" stroke="#d2d2d7" stroke-width="1"/>
    <!-- Noise lines -->
    ${Array.from({ length: 4 }, (_, i) => {
      const x1 = crypto.randomInt(5, 40);
      const y1 = crypto.randomInt(5, 45);
      const x2 = crypto.randomInt(90, 135);
      const y2 = crypto.randomInt(5, 45);
      return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#e8e8ed" stroke-width="1"/>`;
    }).join('')}
    <!-- Noise dots -->
    ${Array.from({ length: 20 }, () => {
      const cx = crypto.randomInt(5, 135);
      const cy = crypto.randomInt(5, 45);
      return `<circle cx="${cx}" cy="${cy}" r="1" fill="#d2d2d7"/>`;
    }).join('')}
    <!-- Characters -->
    ${chars.map((c, i) => {
      const x = 18 + i * 30 + crypto.randomInt(-4, 4);
      const y = 33 + crypto.randomInt(-5, 5);
      const rot = crypto.randomInt(-25, 25);
      const size = crypto.randomInt(20, 26);
      const colors = ['#0071e3', '#1d1d1f', '#ff3b30', '#34c759', '#ff9500', '#af52de'];
      const color = colors[crypto.randomInt(0, colors.length)];
      return `<text x="${x}" y="${y}" font-family="Arial,sans-serif" font-size="${size}" font-weight="bold"
        fill="${color}" transform="rotate(${rot}, ${x}, ${y})" letter-spacing="2">${c}</text>`;
    }).join('')}
  </svg>`;
  return svg;
}

// Middleware: verify captcha stored in session
function verifyCaptcha(req, res, next) {
  const { captcha } = req.body;
  const stored = req.session.captchaAnswer;

  if (!stored) {
    return res.status(400).json({ error: 'CAPTCHA expired, please refresh' });
  }

  if (!captcha || String(captcha).toUpperCase() !== String(stored).toUpperCase()) {
    // Generate new captcha on failure
    req.session.captchaAnswer = null;
    return res.status(400).json({ error: 'CAPTCHA incorrect' });
  }

  // Clear after successful verification
  req.session.captchaAnswer = null;
  next();
}

module.exports = { generateCode, generateMath, generateSVG, verifyCaptcha };
