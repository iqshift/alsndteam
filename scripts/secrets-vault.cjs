const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const zlib = require('zlib');

const ROOT = path.resolve(__dirname, '..');
const VAULT_FILE = path.join(ROOT, 'secrets-vault.enc');

const SECRET_FILES = [
  'backend/.env',
  'backend/firebase-service-account.json',
  'driver-app/android/app/google-services.json',
  'restaurant-app/android/key.properties',
  'restaurant-app/android/app/google-services.json',
  'restaurant-app/android/app/upload-keystore.jks',
  'restaurant-app/ios/Runner/GoogleService-Info.plist',
];

function deriveKey(password, salt) {
  return crypto.scryptSync(password, salt, 32);
}

function pack(password) {
  if (!password) {
    console.error('Usage: node scripts/secrets-vault.cjs pack <password>');
    process.exit(1);
  }
  const bundle = {};
  let count = 0;
  for (const rel of SECRET_FILES) {
    const abs = path.join(ROOT, rel);
    if (fs.existsSync(abs)) {
      bundle[rel] = fs.readFileSync(abs).toString('base64');
      count++;
      console.log('  + Packed:', rel);
    } else {
      console.log('  - Missing (skipped):', rel);
    }
  }
  const payload = zlib.gzipSync(Buffer.from(JSON.stringify(bundle), 'utf8'));
  const salt = crypto.randomBytes(16);
  const iv = crypto.randomBytes(12);
  const key = deriveKey(password, salt);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(payload), cipher.final()]);
  const tag = cipher.getAuthTag();

  const out = Buffer.concat([Buffer.from('ZDVT1'), salt, iv, tag, encrypted]);
  fs.writeFileSync(VAULT_FILE, out);
  console.log(`Done. Encrypted ${count} secret files into secrets-vault.enc (${out.length} bytes).`);
}

function unpack(password) {
  if (!password) {
    console.error('Usage: node scripts/secrets-vault.cjs unpack <password>');
    process.exit(1);
  }
  if (!fs.existsSync(VAULT_FILE)) {
    console.error('secrets-vault.enc not found.');
    process.exit(1);
  }
  const raw = fs.readFileSync(VAULT_FILE);
  if (raw.subarray(0, 5).toString('utf8') !== 'ZDVT1') {
    console.error('Invalid vault file format.');
    process.exit(1);
  }
  const salt = raw.subarray(5, 21);
  const iv = raw.subarray(21, 33);
  const tag = raw.subarray(33, 49);
  const encrypted = raw.subarray(49);

  const key = deriveKey(password, salt);
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(tag);
  const decrypted = Buffer.concat([decipher.update(encrypted), decipher.final()]);
  const bundle = JSON.parse(zlib.gunzipSync(decrypted).toString('utf8'));

  let count = 0;
  for (const [rel, b64] of Object.entries(bundle)) {
    const abs = path.join(ROOT, rel);
    fs.mkdirSync(path.dirname(abs), { recursive: true });
    fs.writeFileSync(abs, Buffer.from(b64, 'base64'));
    count++;
    console.log('  ✓ Restored:', rel);
  }
  console.log(`Done. Restored ${count} secret files.`);
}

const [cmd, password] = process.argv.slice(2);
if (cmd === 'pack') pack(password);
else if (cmd === 'unpack') unpack(password);
else {
  console.log('Usage:');
  console.log('  node scripts/secrets-vault.cjs pack <password>');
  console.log('  node scripts/secrets-vault.cjs unpack <password>');
  process.exit(1);
}
