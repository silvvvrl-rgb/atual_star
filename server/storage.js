const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
function ensure(dir) { fs.mkdirSync(dir, { recursive: true }); fs.accessSync(dir, fs.constants.W_OK); return dir; }

let dir;
try { dir = ensure(path.resolve(process.env.UPLOADS_DIR || path.join(root, '..', 'uploads'))); }
catch (e) {
  console.warn(`Aviso: pasta de fotos indisponível (${e.message}). Usando uploads dentro do app: as fotos podem ser perdidas em novo deploy.`);
  dir = ensure(path.join(root, 'uploads'));
}
console.log('Fotos em:', dir);
module.exports = { dir };
