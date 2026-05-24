const express = require('express');
const sqlite3 = require('sqlite3').verbose();
const cors = require('cors');
const path = require('path');

const app = express();
const PORT = 3000;

app.use(cors());
app.use(express.json());
app.use(express.static('public'));

// DB Setup (Remove duplicate `db` declaration)
const db = new sqlite3.Database('./airline.db', (err) => {
  if (err) console.error('Error opening database:', err.message);
});

// Create Tables
db.serialize(() => {
  db.run(`CREATE TABLE IF NOT EXISTS users (
    username TEXT PRIMARY KEY,
    password TEXT NOT NULL,
    role TEXT CHECK (role IN ('customer', 'employee'))
  )`);

  db.run(`CREATE TABLE IF NOT EXISTS flights (
    flight_id INTEGER PRIMARY KEY AUTOINCREMENT,
    source_city TEXT,
    dest_city TEXT,
    flight_date TEXT,
    seats_available INTEGER,
    price REAL,
    duration_hrs REAL,
    distance_km REAL,
    status TEXT DEFAULT 'On-Time'
  )`);

  db.run(`CREATE TABLE IF NOT EXISTS bookings (
    booking_id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT,
    flight_id INTEGER,
    FOREIGN KEY (username) REFERENCES users(username),
    FOREIGN KEY (flight_id) REFERENCES flights(flight_id)
  )`);
});

// APIs
app.post('/api/register', (req, res) => {
  const { username, password } = req.body;
  db.run(`INSERT INTO users(username, password, role) VALUES (?, ?, 'customer')`, [username, password],
    function (err) {
      if (err) return res.json({ success: false, message: 'Username exists' });
      res.json({ success: true });
    });
});

app.post('/api/login', (req, res) => {
  const { username, password, role } = req.body;
  db.get(`SELECT * FROM users WHERE username = ? AND password = ? AND role = ?`, [username, password, role],
    (err, row) => {
      if (row) res.json({ success: true });
      else res.json({ success: false });
    });
});

app.post('/api/book', (req, res) => {
  const { username, flight_id } = req.body;
  db.run(`INSERT INTO bookings(username, flight_id) VALUES (?, ?)`, [username, flight_id],
    function (err) {
      if (err) return res.json({ success: false });
      db.run(`UPDATE flights SET seats_available = seats_available - 1 WHERE flight_id = ?`, [flight_id]);
      res.json({ success: true });
    });
});

app.get('/api/flights', (req, res) => {
  const { source, destination, date } = req.query;
  db.all(`SELECT * FROM flights WHERE source_city = ? AND dest_city = ? AND flight_date = ? AND seats_available > 0`,
    [source, destination, date], (err, rows) => {
      res.json(rows);
    });
});

app.get('/api/bookings/:username', (req, res) => {
  db.all(`SELECT b.booking_id, f.* FROM bookings b JOIN flights f ON b.flight_id = f.flight_id WHERE b.username = ?`, [req.params.username],
    (err, rows) => res.json(rows));
});

app.delete('/api/bookings/:booking_id', (req, res) => {
  db.get(`SELECT flight_id FROM bookings WHERE booking_id = ?`, [req.params.booking_id], (err, row) => {
    if (row) {
      db.run(`DELETE FROM bookings WHERE booking_id = ?`, [req.params.booking_id]);
      db.run(`UPDATE flights SET seats_available = seats_available + 1 WHERE flight_id = ?`, [row.flight_id]);
    }
    res.json({ success: true });
  });
});

app.get('/api/all-bookings', (req, res) => {
  db.all(`SELECT b.booking_id, b.username, f.* FROM bookings b JOIN flights f ON b.flight_id = f.flight_id`, [],
    (err, rows) => res.json(rows));
});

app.put('/api/update-status', (req, res) => {
  const { flight_id, status } = req.body;
  db.run(`UPDATE flights SET status = ? WHERE flight_id = ?`, [status, flight_id], function (err) {
    res.json({ success: true });
  });
});

app.listen(PORT, () => console.log(`Server running at http://localhost:${PORT}`));
