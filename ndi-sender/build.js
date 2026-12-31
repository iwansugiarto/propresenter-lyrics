// Builds the app, self-contained, into ndi-sender/dist/: "Worship Lyrics.app" plus a zip to copy to
// another Mac or, when run on Windows, an installer (x64 only).
//
//   npm run build              -> for this computer
//   npm run build -- x64       -> for Intel Macs
//   npm run build -- universal -> for both (twice the size)
//
// Inside the app:
//   site/      the lyrics page and serve.mjs, copied from the repo
//   site/settings.seed.json   the look saved on this Mac, used on a Mac that has none yet
//   vendor/    the NDI runtime (libndi.dylib or Processing.NDI.Lib.x64.dll) and its license file

const { packager } = require('@electron/packager');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const repo = path.resolve(__dirname, '..');
const SITE_FILES = ['index.html', 'settings.html', 'config.js', 'effects.js', 'mock-data.js', 'serve.mjs'];
const WIN = process.platform === 'win32';
const LIB_NAME = WIN ? 'Processing.NDI.Lib.x64.dll' : 'libndi.dylib';
const NDI_LIB = process.env.NDI_LIB || path.join(WIN ? process.env.NDI_RUNTIME_DIR_V6 || process.env.NDI_RUNTIME_DIR_V5 || '' : '/usr/local/lib', LIB_NAME);
const arch = WIN ? 'x64' : process.argv[2] || process.arch;

const site = path.join(__dirname, 'site');
const vendor = path.join(__dirname, 'vendor');

function stage() {
  for (const d of [site, vendor]) { fs.rmSync(d, { recursive: true, force: true }); fs.mkdirSync(d); }
  for (const f of SITE_FILES) fs.copyFileSync(path.join(repo, f), path.join(site, f));
  fs.cpSync(path.join(repo, 'effects'), path.join(site, 'effects'), { recursive: true });
  if (fs.existsSync(path.join(repo, 'settings.json'))) fs.copyFileSync(path.join(repo, 'settings.json'), path.join(site, 'settings.seed.json'));
  // Without one to bundle, the Windows app uses the copy that comes with ProPresenter or NDI Tools.
  if (WIN && !fs.existsSync(NDI_LIB)) return console.warn('no NDI runtime to bundle: the app will use the one from ProPresenter or NDI Tools on the computer it runs on');
  if (!fs.existsSync(NDI_LIB)) throw new Error(`NDI runtime not found at ${NDI_LIB}. Install NDI Tools, or set NDI_LIB.`);
  fs.copyFileSync(fs.realpathSync(NDI_LIB), path.join(vendor, LIB_NAME));
  const license = WIN ? 'Processing.NDI.Lib.Licenses.txt' : 'libndi_licenses.txt';
  const from = path.join(path.dirname(NDI_LIB), license);
  if (fs.existsSync(from)) fs.copyFileSync(from, path.join(vendor, license));
  else console.warn(`warning: no ${license} next to the NDI runtime; NDI asks for it to go along with the runtime`);
}

// The Windows installer: for the current user (no administrator needed), with a Start menu entry and
// an uninstaller. Made by electron-builder, from the app folder that's already built.
function makeInstaller(appDir) {
  execFileSync(`npx --yes electron-builder@26.18.0 --win nsis --x64 --prepackaged "${appDir}" --config installer/config.json --publish never`,
    { cwd: __dirname, stdio: 'inherit', shell: true });
  const setup = path.join(__dirname, 'dist', 'Worship-Lyrics-Setup-x64.exe');
  console.log(`built ${setup} (${Math.round(fs.statSync(setup).size / 1e6)} MB)`);
}

(async () => {
  stage();
  try {
    const [out] = await packager({
      dir: __dirname,
      name: 'Worship Lyrics',
      executableName: 'Worship Lyrics',
      appBundleId: 'local.worship-lyrics.ndi',
      platform: WIN ? 'win32' : 'darwin',
      arch,
      out: path.join(__dirname, 'dist'),
      overwrite: true,
      asar: false,                                   // koffi and libndi load from real files
      ignore: [/^\/dist($|\/)/, /^\/tools($|\/)/, /^\/build\.js$/, /^\/installer($|\/)/],
      icon: WIN ? path.join(__dirname, 'installer', 'icon.ico') : undefined,
      extendInfo: {
        LSUIElement: true,                           // menu-bar app: no Dock icon
        NSAppSleepDisabled: true,                    // never App Nap: it's a live video source
      },
    });
    if (WIN) return makeInstaller(out);
    const app = path.join(out, 'Worship Lyrics.app');
    // Renaming the app and adding files breaks Electron's own signature, and macOS calls a copied
    // app with a broken signature "damaged". Sign the finished app again (ad hoc: no Apple ID).
    execFileSync('codesign', ['--force', '--deep', '--sign', '-', app]);
    execFileSync('codesign', ['--verify', '--deep', '--strict', app]);
    console.log(`built ${app}`);
    // ditto keeps the app's symlinks and signatures intact (a Finder-style zip of an app).
    const zip = path.join(__dirname, 'dist', `Worship Lyrics-${arch}.zip`);
    fs.rmSync(zip, { force: true });
    execFileSync('ditto', ['-c', '-k', '--keepParent', app, zip]);
    console.log(`zipped ${zip} (${Math.round(fs.statSync(zip).size / 1e6)} MB)`);
  } finally {
    fs.rmSync(site, { recursive: true, force: true });
    fs.rmSync(vendor, { recursive: true, force: true });
  }
})().catch((e) => { console.error(e.message || e); process.exit(1); });
