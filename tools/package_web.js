// Turns a finished Flutter web build into what the server serves.
//
// - copies build/web into server/public (keeping our own index.html)
// - rewrites flutter_bootstrap.js so Flutter does not register its own
//   service worker (we ship sw.js instead)
// - writes sw.js with the real file list and a version for this build
//
// Run with: node tools/package_web.js

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const root = path.join(__dirname, '..');
const buildDir = path.join(root, 'build', 'web');
const publicDir = path.join(root, 'server', 'public');

// Files we write ourselves and must not overwrite.
const KEEP = new Set(['index.html', 'hub.html', 'sw.js', 'flutter_service_worker.js']);

// Not shipped: CanvasKit comes from Google's CDN (and is cached on the device),
// the other renderers are never used, and source maps only help developers.
const SKIP = [/^canvaskit\//, /^flutter\.js\.map$/, /^main\.dart\.js\.part\d+$/];

function walk(dir, base = '') {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const rel = base ? `${base}/${entry.name}` : entry.name;
    if (entry.isDirectory()) out.push(...walk(path.join(dir, entry.name), rel));
    else out.push(rel);
  }
  return out;
}

if (!fs.existsSync(buildDir)) {
  console.error('No build/web. Run: flutter build web --release --base-href /');
  process.exit(1);
}

// Leftovers from older builds: split bundle parts (the server would join them
// back over the new bundle) and the renderer we no longer ship.
for (const dir of ['canvaskit']) {
  const stale = path.join(publicDir, dir);
  if (fs.existsSync(stale)) fs.rmSync(stale, { recursive: true, force: true });
}
for (const file of ['flutter.js.map', '.last_build_id']) {
  const stale = path.join(publicDir, file);
  if (fs.existsSync(stale)) fs.unlinkSync(stale);
}
for (const f of fs.readdirSync(publicDir)) {
  if (/^main\.dart\.js\.part\d+$/.test(f)) fs.unlinkSync(path.join(publicDir, f));
}

const built = walk(buildDir);
for (const rel of built) {
  if (KEEP.has(rel)) continue;
  if (SKIP.some((re) => re.test(rel))) continue;
  const dest = path.join(publicDir, rel);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.copyFileSync(path.join(buildDir, rel), dest);
}
console.log(`copied ${built.length} built files`);

// Flutter would register its own service worker, which unregisters itself and
// would replace ours. Drop that call, keep everything else.
const bootstrapPath = path.join(publicDir, 'flutter_bootstrap.js');
let bootstrap = fs.readFileSync(bootstrapPath, 'utf8');
const cut = bootstrap.lastIndexOf('_flutter.loader.load(');
if (cut !== -1) {
  // No Flutter service worker (ours replaces it), and one renderer variant for
  // every browser so the offline copy is cached once.
  bootstrap = bootstrap.slice(0, cut) +
    "_flutter.loader.load({ config: { canvasKitVariant: 'full' } });\n";
  fs.writeFileSync(bootstrapPath, bootstrap);
  console.log('bootstrap: service worker registration removed');
} else {
  console.log('bootstrap: no loader call found, left as is');
}

// Old Flutter worker, no longer registered. Keep the file out of the way.
const oldWorker = path.join(publicDir, 'flutter_service_worker.js');
if (fs.existsSync(oldWorker)) fs.unlinkSync(oldWorker);

const bundlePath = path.join(publicDir, 'main.dart.js');
const bundle = fs.readFileSync(bundlePath);
const hash = crypto.createHash('sha1').update(bundle).digest('hex').slice(0, 10);

const bundleSize = bundle.length;
console.log(`bundle ${bundleSize} bytes, build ${hash}`);

// The shell list: everything the app loads before it can draw.
const shell = new Set(['/', '/hub.html', '/index.html', '/main.dart.js', '/cars/']);
for (const rel of walk(publicDir)) {
  if (/^main\.dart\.js\.part\d+$/.test(rel)) continue;
  if (rel === 'sw.js' || rel === 'main.dart.js') continue;
  if (rel.endsWith('.zip')) continue;
  if (rel === 'flutter.js.map' || rel === '.last_build_id') continue;
  shell.add('/' + rel);
}

const engine = /"engineRevision":"([0-9a-f]+)"/.exec(bootstrap);
const renderer = engine
  ? [
      `https://www.gstatic.com/flutter-canvaskit/${engine[1]}/canvaskit.js`,
      `https://www.gstatic.com/flutter-canvaskit/${engine[1]}/canvaskit.wasm`,
    ]
  : [];

const template = fs.readFileSync(path.join(root, 'tools', 'sw.template.js'), 'utf8');
const shellList = [...shell];
const sw = template
  .replace('__VERSION__', hash)
  .replace('__SHELL__', JSON.stringify(shellList, null, 2))
  .replace('__RENDERER__', JSON.stringify(renderer, null, 2));
fs.writeFileSync(path.join(publicDir, 'sw.js'), sw);
console.log(`sw.js written with ${shellList.length} files, engine ${engine ? engine[1].slice(0, 8) : 'unknown'}`);

// Point the page at this build's worker.
const indexPath = path.join(publicDir, 'index.html');
let index = fs.readFileSync(indexPath, 'utf8');
index = index.replace(/sw\.js\?v=[A-Za-z0-9._-]+/g, `sw.js?v=${hash}`);
fs.writeFileSync(indexPath, index);
console.log('index.html -> sw.js?v=' + hash);
