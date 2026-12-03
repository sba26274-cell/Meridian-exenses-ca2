const Database = require('better-sqlite3');
const argon2 = require('argon2');
const path = require('path');

async function main() {
  const hash = await argon2.hash('password1', {
    type: argon2.argon2id,
    memoryCost: 19456,
    timeCost: 2,
    parallelism: 1
  });

  const db = new Database(
    path.join(__dirname, 'expenses.db'),
    { fileMustExist: true }
  );

  try {
    const result = db.prepare(
      'UPDATE users SET password = ? WHERE username = ?'
    ).run(hash, 'jdoe');

    console.log('Accounts updated:', result.changes);
  } finally {
    db.close();
  }
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});