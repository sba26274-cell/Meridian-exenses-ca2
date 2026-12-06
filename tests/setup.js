const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

// Configure the test environment
process.env.NODE_ENV = 'test';

// Generate a secure temporary JWT signing key
process.env.EXPENSES_JWT_SECRET = crypto
  .randomBytes(32)
  .toString('hex');

// Create an isolated temporary database directory
const testDir = fs.mkdtempSync(
  path.join(os.tmpdir(), 'meridian-test-')
);

// Configure the test database
process.env.APP_DB = path.join(
  testDir,
  'expenses-test.db'
);

// Seed the isolated database
execFileSync(process.execPath, ['seed.js'], {
  cwd: path.join(__dirname, '..'),
  env: process.env,
  stdio: 'inherit'
});