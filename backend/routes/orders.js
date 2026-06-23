const express = require('express');
const db = require('../config/database');
const { authenticate } = require('../middleware/auth');
const router = express.Router();

function genOrderNumber() {
  return 'ORD-' + Date.now().toString(36).toUpperCase() + '-' + Math.random().toString(36).substring(2, 6).toUpperCase();
}

router.post('/', authenticate, (req, res) => {
  const { addressId, paymentMethod } = req.body;

  const cartItems = db.prepare(`
    SELECT ci.*, p.name, p.sku, p.price, p.stock_quantity FROM cart_items ci
    JOIN products p ON ci.product_id = p.id WHERE ci.user_id = ?
  `).all(req.user.id);

  if (cartItems.length === 0) return res.status(400).json({ error: 'Cart is empty' });

  for (const item of cartItems) {
    if (item.stock_quantity < item.quantity) return res.status(400).json({ error: `Insufficient stock: ${item.name}` });
  }

  const subtotal = cartItems.reduce((s, i) => s + i.price * i.quantity, 0);
  const tax = Math.round(subtotal * 0.13 * 100) / 100;
  const shippingCost = subtotal >= 5000 ? 0 : 199;
  const total = Math.round((subtotal + tax + shippingCost) * 100) / 100;
  const orderNumber = genOrderNumber();

  const result = db.prepare(`
    INSERT INTO orders (order_number, user_id, address_id, status, subtotal, tax, shipping_cost, total, payment_method, payment_status)
    VALUES (?, ?, ?, 'pending', ?, ?, ?, ?, ?, 'pending')
  `).run(orderNumber, req.user.id, addressId || null, subtotal, tax, shippingCost, total, paymentMethod || 'credit_card');

  const orderId = result.lastInsertRowid;

  for (const item of cartItems) {
    db.prepare(`INSERT INTO order_items (order_id, product_id, product_name, product_sku, quantity, unit_price, total_price, selected_color, selected_storage)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(orderId, item.product_id, item.name, item.sku, item.quantity, item.price, item.price * item.quantity, item.selected_color, item.selected_storage);
    db.prepare('UPDATE products SET stock_quantity = stock_quantity - ? WHERE id = ?').run(item.quantity, item.product_id);
  }

  db.prepare('DELETE FROM cart_items WHERE user_id = ?').run(req.user.id);

  const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId);
  const items = db.prepare('SELECT * FROM order_items WHERE order_id = ?').all(orderId);

  res.status(201).json({
    order: {
      id: order.id, orderNumber: order.order_number, status: order.status,
      subtotal: order.subtotal, tax: order.tax, shippingCost: order.shipping_cost,
      total: order.total, paymentMethod: order.payment_method, paymentStatus: order.payment_status,
      createdAt: order.created_at,
    }, items,
  });
});

router.get('/', authenticate, (req, res) => {
  const orders = db.prepare('SELECT * FROM orders WHERE user_id = ? ORDER BY created_at DESC').all(req.user.id);
  const result = orders.map(o => ({
    id: o.id, orderNumber: o.order_number, status: o.status,
    subtotal: o.subtotal, tax: o.tax, shippingCost: o.shipping_cost, total: o.total,
    paymentMethod: o.payment_method, paymentStatus: o.payment_status, createdAt: o.created_at,
    items: db.prepare('SELECT * FROM order_items WHERE order_id = ?').all(o.id),
  }));
  res.json({ orders: result });
});

router.get('/:id', authenticate, (req, res) => {
  const order = db.prepare('SELECT * FROM orders WHERE id = ? AND user_id = ?').get(req.params.id, req.user.id);
  if (!order) return res.status(404).json({ error: 'Not found' });
  res.json({ ...order, items: db.prepare('SELECT * FROM order_items WHERE order_id = ?').all(order.id) });
});

router.put('/:id/cancel', authenticate, (req, res) => {
  const order = db.prepare('SELECT * FROM orders WHERE id = ? AND user_id = ? AND status = ?').get(req.params.id, req.user.id, 'pending');
  if (!order) return res.status(400).json({ error: 'Cannot cancel' });
  db.prepare('UPDATE orders SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?').run('cancelled', req.params.id);
  res.json({ message: 'Cancelled' });
});

module.exports = router;
