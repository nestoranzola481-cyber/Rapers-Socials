import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dataDir = path.join(__dirname, 'data');

for (const name of ['rappers_socials.db', 'rappers_socials.db-wal', 'rappers_socials.db-shm']) {
  const p = path.join(dataDir, name);
  if (fs.existsSync(p)) {
    fs.unlinkSync(p);
  }
}

console.log('✅ Base de datos limpiada (sin usuarios ficticios). Inicia con SEED_DEMO=false.');
