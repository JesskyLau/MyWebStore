/**
 * SQLite database via sql.js (pure JS, no native compilation)
 * Produces standard .db file — can be opened by Navicat!
 */
const initSqlJs = require('sql.js');
const path = require('path');
const fs = require('fs');

const DB_PATH = path.join(__dirname, '..', '..', 'database', 'mywebstore.db');

let SQL = null;
let db = null;
let autoSaveTimer = null;

// Initialize: load SQL.js WASM and open/create database
async function initDatabase() {
  if (db) return db;

  SQL = await initSqlJs();

  if (fs.existsSync(DB_PATH)) {
    const buffer = fs.readFileSync(DB_PATH);
    db = new SQL.Database(buffer);
    console.log(`Database loaded: ${DB_PATH} (${(fs.statSync(DB_PATH).size / 1024).toFixed(1)} KB)`);
  } else {
    db = new SQL.Database();
    console.log('Created new in-memory database');
  }

  // Enable WAL-like behavior
  db.run('PRAGMA foreign_keys = ON');
  db.run('PRAGMA journal_mode = MEMORY');

  return db;
}

function getDatabase() {
  if (!db) throw new Error('Database not initialized. Call initDatabase() first.');
  return db;
}

// Save to disk (debounced)
function scheduleSave() {
  clearTimeout(autoSaveTimer);
  autoSaveTimer = setTimeout(saveToDisk, 200);
}

function saveToDisk() {
  if (!db) return;
  const data = db.export();
  const dir = path.dirname(DB_PATH);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(DB_PATH, Buffer.from(data));
}

// Force immediate save (call before process exit)
function closeDatabase() {
  clearTimeout(autoSaveTimer);
  saveToDisk();
  if (db) { db.close(); db = null; }
}

// ========== Smarter Query Interface (wraps raw sql.js) ==========

function prepare(sql) {
  return {
    _sql: sql,

    // Get single row
    get(...params) {
      const stmt = db.prepare(sql);
      stmt.bind(params);
      let row = null;
      if (stmt.step()) {
        row = stmt.getAsObject();
      }
      stmt.free();
      return row;
    },

    // Get all rows
    all(...params) {
      const results = [];
      const stmt = db.prepare(sql);
      stmt.bind(params);
      while (stmt.step()) {
        results.push(stmt.getAsObject());
      }
      stmt.free();
      return results;
    },

    // Execute (INSERT/UPDATE/DELETE) — returns { lastInsertRowid, changes }
    run(...params) {
      db.run(sql, params);
      scheduleSave();
      return {
        lastInsertRowid: db.exec('SELECT last_insert_rowid() as id')[0]?.values[0]?.[0] || 0,
        changes: db.getRowsModified(),
      };
    },
  };
}

// Raw SQL execution for schema/setup
function exec(sql) {
  db.run(sql);
  scheduleSave();
}

// Convenience methods
function all(sql, ...params) {
  return prepare(sql).all(...params);
}

function get(sql, ...params) {
  return prepare(sql).get(...params);
}

function run(sql, ...params) {
  return prepare(sql).run(...params);
}

// Save on process exit
process.on('exit', closeDatabase);
process.on('SIGINT', () => { closeDatabase(); process.exit(); });
process.on('SIGTERM', () => { closeDatabase(); process.exit(); });

// ========== Table-based convenience wrappers ==========
function query(table, filterFn) {
  const rows = prepare(`SELECT * FROM ${table}`).all();
  return rows.filter(filterFn);
}

function insert(table, data) {
  const keys = Object.keys(data);
  const values = keys.map(k => data[k]);
  const placeholders = keys.map(() => '?').join(', ');
  const columns = keys.join(', ');
  const result = run(`INSERT INTO ${table} (${columns}) VALUES (${placeholders})`, ...values);
  return { id: result.lastInsertRowid, ...data };
}

function findBy(table, field, value) {
  return prepare(`SELECT * FROM ${table} WHERE ${field} = ?`).get(value) || null;
}

function findAllBy(table, field, value) {
  return prepare(`SELECT * FROM ${table} WHERE ${field} = ?`).all(value);
}

function update(table, id, data) {
  const keys = Object.keys(data);
  const sets = keys.map(k => `${k} = ?`).join(', ');
  const values = keys.map(k => data[k]);
  run(`UPDATE ${table} SET ${sets} WHERE id = ?`, ...values, id);
}

function remove(table, id) {
  run(`DELETE FROM ${table} WHERE id = ?`, id);
}

function removeAllBy(table, field, value) {
  run(`DELETE FROM ${table} WHERE ${field} = ?`, value);
}

function count(table) {
  const result = get(`SELECT COUNT(*) as cnt FROM ${table}`);
  return result?.cnt || 0;
}

function getById(table, id) {
  return prepare(`SELECT * FROM ${table} WHERE id = ?`).get(id) || null;
}

module.exports = {
  initDatabase,
  getDatabase,
  prepare,
  exec,
  all,
  get,
  run,
  query,
  insert,
  findBy,
  findAllBy,
  update,
  remove,
  removeAllBy,
  count,
  getById,
  saveToDisk,
  closeDatabase,
  DB_PATH,
};
