const express = require('express');
const mysql   = require('mysql2/promise');
const cors    = require('cors');

const app  = express();
const PORT = process.env.PORT || 5000;

app.use(cors());
app.use(express.json());

// ── MySQL connection pool ────────────────────────────────────
const pool = mysql.createPool({
  host:     process.env.DB_HOST     || 'mysql',
  port:     process.env.DB_PORT     || 3306,
  user:     process.env.DB_USER     || 'stickyuser',
  password: process.env.DB_PASSWORD || 'stickypass',
  database: process.env.DB_NAME     || 'stickynotes',
  waitForConnections: true,
  connectionLimit: 10,
});

// ── Create table if not exists ───────────────────────────────
async function initDB() {
  let retries = 30;          // 30 × 5 s = 150 s max wait (MySQL 8.0 needs 45-90 s on first boot)
  while (retries > 0) {
    try {
      await pool.query(`
        CREATE TABLE IF NOT EXISTS notes (
          id         INT AUTO_INCREMENT PRIMARY KEY,
          title      VARCHAR(255) DEFAULT '',
          body       TEXT         DEFAULT '',
          color      VARCHAR(20)  DEFAULT 'yellow',
          x          FLOAT        DEFAULT 100,
          y          FLOAT        DEFAULT 100,
          zIndex     INT          DEFAULT 10,
          createdAt  DATETIME     DEFAULT CURRENT_TIMESTAMP
        )
      `);
      console.log('✅  MySQL connected & table ready');
      return;
    } catch (e) {
      retries--;
      console.log(`⏳  Waiting for MySQL... (${retries} retries left) — ${e.message}`);
      await new Promise(r => setTimeout(r, 5000));
    }
  }
  console.error('❌  Could not connect to MySQL after all retries');
  process.exit(1);
}

// ── Routes ───────────────────────────────────────────────────

// Health check
app.get('/api/health', async (req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({ status: 'OK', db: 'MySQL connected' });
  } catch (e) {
    res.status(500).json({ status: 'ERROR', db: e.message });
  }
});

// GET all notes
app.get('/api/notes', async (req, res) => {
  try {
    const [rows] = await pool.query('SELECT * FROM notes ORDER BY createdAt DESC');
    res.json(rows);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// POST create note
app.post('/api/notes', async (req, res) => {
  try {
    const { title='', body='', color='yellow', x=100, y=100, zIndex=10, createdAt } = req.body;
    const [result] = await pool.query(
      'INSERT INTO notes (title, body, color, x, y, zIndex, createdAt) VALUES (?,?,?,?,?,?,?)',
      [title, body, color, x, y, zIndex, createdAt ? new Date(createdAt) : new Date()]
    );
    const [rows] = await pool.query('SELECT * FROM notes WHERE id = ?', [result.insertId]);
    res.status(201).json(rows[0]);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// PUT update note
app.put('/api/notes/:id', async (req, res) => {
  try {
    const fields = req.body;
    const allowed = ['title','body','color','x','y','zIndex'];
    const updates = Object.keys(fields).filter(k => allowed.includes(k));
    if (!updates.length) return res.status(400).json({ error: 'No valid fields' });

    const sql = 'UPDATE notes SET ' + updates.map(k => `${k}=?`).join(',') + ' WHERE id=?';
    const vals = [...updates.map(k => fields[k]), req.params.id];
    await pool.query(sql, vals);

    const [rows] = await pool.query('SELECT * FROM notes WHERE id = ?', [req.params.id]);
    if (!rows.length) return res.status(404).json({ error: 'Not found' });
    res.json(rows[0]);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// DELETE note
app.delete('/api/notes/:id', async (req, res) => {
  try {
    const [result] = await pool.query('DELETE FROM notes WHERE id = ?', [req.params.id]);
    if (!result.affectedRows) return res.status(404).json({ error: 'Not found' });
    res.json({ message: 'Deleted' });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// ── Start ─────────────────────────────────────────────────────
initDB().then(() => {
  app.listen(PORT, () => console.log(`🚀  Backend running on port ${PORT}`));
});
