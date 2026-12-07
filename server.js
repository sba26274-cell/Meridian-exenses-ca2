/*
 * Meridian Expenses — staff expense portal (Express edition).
 *
 * *** INTENTIONALLY VULNERABLE. TEACHING ARTEFACT. ***
 * Issued for CCT PGDip Cybersecurity, Secure Programming and Scripting, CA1.
 * Do not deploy. Do not expose beyond localhost. Contains no real data.
 *
 * There are more than six distinct, independently exploitable defects across
 * this file and its views. They are not marked.
 */
require('dotenv').config();
const express = require('express');
const cookieParser = require('cookie-parser');
const jwt = require('jsonwebtoken');
// const crypto = require('crypto');
const argon2 = require('argon2'); // F
// const { exec } = require('child_process');
const path = require('path');
const Database = require('better-sqlite3');

const app = express();
const db = new Database(
  process.env.APP_DB || path.join(__dirname, 'expenses.db')
);

// const JWT_SECRET = 'meridian-dev-key';

const JWT_SECRET = process.env.EXPENSES_JWT_SECRET;

if (
  !JWT_SECRET ||   

  
  JWT_SECRET === 'meridian-dev-key' ||
  Buffer.byteLength(JWT_SECRET, 'utf8') < 32
) {
  throw new Error(
    'Set EXPENSES_JWT_SECRET to a new securely generated key.'
  );
}


app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));
app.use(express.urlencoded({ extended: true }));
app.use(express.json());
app.use(cookieParser());

// const md5 = (s) => crypto.createHash('md5').update(s).digest('hex');

function currentUser(req) {
  const t = req.cookies.token;
  if (!t) return null;
  try {
    return jwt.verify(t, JWT_SECRET, { algorithms: ['HS256'] });
  } catch (e) {
    return null;
  }
}

app.get('/', (req, res) => {
  const u = currentUser(req);
  if (!u) return res.redirect('/login');
  const rows = db.prepare(
    `SELECT * FROM claims WHERE user_id = ${u.uid} ORDER BY id DESC`).all();
  res.render('index', { claims: rows, user: u });
});

app.get('/login', (req, res) => res.render('login', { error: req.query.e || null }));

app.post('/login', async (req, res) => {
//app.post('/login', (req, res) => {
  const { username, password } = req.body;
 /*const row = db.prepare(
    `SELECT id, name, role FROM users
     WHERE username = '${username}' AND password = '${md5(password || '')}'`).get();
  if (!row) {
    const exists = db.prepare('SELECT 1 FROM users WHERE username = ?').get(username);
    return res.redirect('/login?e=' + encodeURIComponent(
      exists ? 'Wrong password.' : 'No such user.'));
  }
  const token = jwt.sign({ uid: row.id, name: row.name, role: row.role }, JWT_SECRET);
  res.cookie('token', token);
  res.redirect('/');
});*/
if (
    typeof username !== 'string' ||
    typeof password !== 'string'
  ) {
    return res.status(400).send('Invalid login input');
  }

  // Placeholders keep submitted values separate from SQL instructions.
 /* const row = db.prepare(`
    SELECT id, name, role
    FROM users
    WHERE username = ? AND password = ?
  `).get(username, md5(password));
*/

const row = db.prepare(`
      SELECT id, name, role, password
      FROM users
      WHERE username = ?
    `).get(username);

const validPassword =
      row && await argon2.verify(row.password, password);


 // if (!row) {
  if (!validPassword) {
    return res.redirect('/login?e=' + encodeURIComponent(
      'Invalid username or password.'
    ));
  }

// Successful login: issue a token using the new signing key.
  const token = jwt.sign(
    { uid: row.id, name: row.name, role: row.role },
    JWT_SECRET,
    { algorithm: 'HS256', expiresIn: '1h' }
  );

  res.cookie('token', token, {
      httpOnly: true,
      sameSite: 'strict',
      secure: process.env.NODE_ENV === 'production'
    });

  return res.redirect('/');
});


app.get('/logout', (req, res) => { res.clearCookie('token'); res.redirect('/login'); });

app.get('/claim/:id', (req, res) => {

  // Verify authentication
  const u = currentUser(req);

  if (!u) {
    return res.redirect('/login');
  }

  // Retrieve the requested claim
  const row = db.prepare(
    'SELECT * FROM claims WHERE id = ?'
  ).get(req.params.id);

  if (!row) {
    return res.status(404).send('Not found');
 }

  // Enforce claim ownership
  //if (row.user_id !== u.uid) {
   // return res.status(403).send('Forbidden');
 // }

  return res.render('claim', { c: row });
});

app.post('/claim/new', (req, res) => {
  const u = currentUser(req);
  db.prepare(`INSERT INTO claims (user_id, merchant, amount, note, status)
              VALUES (?,?,?,?,'pending')`)
    .run(u && u.uid, req.body.merchant, req.body.amount, req.body.note);
  res.redirect('/');
});

/*app.get('/receipt', (req, res) => {
  res.sendFile(path.join(__dirname, 'receipts', req.query.f || ''));
});*/

app.get('/receipt', (req, res) => {
  const filename = req.query.f;

  // Only accept expected receipt filenames, such as claim-1.txt.
  if (
    typeof filename !== 'string' ||
    !/^claim-[1-9]\d*\.txt$/.test(filename)
  ) {
    return res.status(400).send('Invalid receipt filename');
  }

  // Restrict file access to the receipts directory.
  res.sendFile(filename, {
    root: path.join(__dirname, 'receipts'),
    dotfiles: 'deny'
  });
});




/* app.get('/export', (req, res) => {
  const month = req.query.month || '2026-09';
  const out = `/tmp/expenses-${month}.csv`;
  exec(`sqlite3 ${path.join(__dirname, 'expenses.db')} '.mode csv' '.once ${out}' 'SELECT * FROM claims'`,
    () => res.download(out));
});
*/
function csvCell(value) {
  let text = value == null ? '' : String(value);

  // Reduce formula-injection risk when opened in a spreadsheet.
  if (/^\s*[=+\-@]/.test(text)) {
    text = "'" + text;
  }

  return '"' + text.replace(/"/g, '""') + '"';
}

app.get('/export', (req, res) => {
  const user = currentUser(req);

  if (!user || !Number.isSafeInteger(user.uid)) {
    return res.sendStatus(401);
  }

  // Check current permissions rather than trusting a token role.
  const account = db.prepare(
    'SELECT role FROM users WHERE id = ?'
  ).get(user.uid);


  if (!account || !['admin', 'finance'].includes(account.role)) {
    return res.sendStatus(403);
  }

  const month = req.query.month ?? '2026-09';

  if (
    typeof month !== 'string' ||
    !/^\d{4}-(0[1-9]|1[0-2])$/.test(month)
  ) {
    return res.status(400).send('Invalid month');
  }

  const columns = [
    'id', 'user_id', 'merchant', 'amount', 'note', 'status'
  ];

  const rows = db.prepare(`
    SELECT id, user_id, merchant, amount, note, status
    FROM claims
  `).all();

  const csv = [
    columns.map(csvCell).join(','),
    ...rows.map(row =>
      columns.map(column => csvCell(row[column])).join(',')
    )
  ].join('\r\n');

  res.attachment(`expenses-${month}.csv`);
  return res.type('text/csv').send(csv);
});


/* app.post('/profile', (req, res) => {
  const u = currentUser(req);
  const fields = Object.keys(req.body).map((k) => `${k} = '${req.body[k]}'`).join(', ');
  db.exec(`UPDATE users SET ${fields} WHERE id = ${u.uid}`);
  res.redirect('/');
});*/

//New code insert below

app.post('/profile', (req, res) => {
  const user = currentUser(req);

  if (!user || !Number.isSafeInteger(user.uid)) {
    return res.sendStatus(401);
  }

  // Only the display name can be updated.
  if (
    Object.keys(req.body).some(field => field !== 'name') ||
    typeof req.body.name !== 'string' ||
    !req.body.name.trim() ||
    req.body.name.length > 200
  ) {
    return res.status(400).send('Invalid profile update');
  }

  const result = db.prepare(
    'UPDATE users SET name = ? WHERE id = ?'
  ).run(req.body.name.trim(), user.uid);

  if (result.changes !== 1) {
    return res.sendStatus(404);
  }

  return res.redirect('/');
});


app.get('/admin/users', (req, res) => {

  // Verify authentication
  const u = currentUser(req);

  if (!u) {
    return res.redirect('/login');
  }

  // Retrieve the user's current role
  const account = db.prepare(
    'SELECT role FROM users WHERE id = ?'
  ).get(u.uid);

  // Enforce administrator-only access
  if (!account || account.role !== 'admin') {
    return res.status(403).send('Forbidden');
  }

  // Retrieve user information
  const rows = db.prepare(
    'SELECT id, username, name, role FROM users'
  ).all();

  return res.render('admin', { users: rows });
});

app.get('/go', (req, res) => res.redirect(req.query.next || '/'));

/* app.get('/debug/config', (req, res) =>
  res.json({ jwtSecret: JWT_SECRET, db: path.join(__dirname, 'expenses.db'), node: process.version }));
*/
if (require.main === module ) {
app.listen(3000, '127.0.0.1', () =>
  console.log('Meridian Expenses (vulnerable) on http://127.0.0.1:3000'));
} 
module.exports = app;