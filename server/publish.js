// Optional auto-publish bridge.
//
// The Express server itself is the live site (panel edits apply instantly).
// When PUBLISH_REPO (owner/repo) and PUBLISH_TOKEN are set in the server
// environment, every content sync also commits site-content.json (plus any
// mirrored uploads) to the GitHub repo's main branch, which rebuilds the
// GitHub Pages site. The token lives only in the server environment —
// managers on their phones never see or enter it.
//
// PUBLISH_DRY_RUN=1 rehearses the clone/copy/stage steps without pushing.
const fs = require('fs');
const path = require('path');
const { execFile } = require('child_process');

const ROOT = path.join(__dirname, '..');
const CLONE_DIR = process.env.PUBLISH_DIR || '/tmp/hosseinieh-publish';

let timer = null;
let running = false;
let rerun = false;

function run(cmd, args) {
  return new Promise((resolve, reject) => {
    execFile(cmd, args, { timeout: 120000 }, (err, stdout, stderr) => {
      if (err) { err.stdout = stdout; err.stderr = stderr; reject(err); }
      else resolve(stdout);
    });
  });
}

async function publishNow() {
  if (running) { rerun = true; return; }
  const repo = process.env.PUBLISH_REPO || '';
  const token = process.env.PUBLISH_TOKEN || '';
  const dryRun = process.env.PUBLISH_DRY_RUN === '1';
  if (!repo) return; // not configured: the server site itself is already live
  if (!token && !dryRun) {
    console.log('[publish] PUBLISH_TOKEN not set; skipping GitHub sync');
    return;
  }

  running = true;
  try {
    fs.rmSync(CLONE_DIR, { recursive: true, force: true });
    const gitArgs = [];
    if (token) {
      const b64 = Buffer.from('x-access-token:' + token).toString('base64');
      gitArgs.push('-c', 'http.https://github.com/.extraheader=AUTHORIZATION: basic ' + b64);
    }
    await run('git', [...gitArgs, 'clone', '--depth', '1', '--branch', 'main',
      'https://github.com/' + repo + '.git', CLONE_DIR]);

    fs.copyFileSync(path.join(ROOT, 'site-content.json'),
      path.join(CLONE_DIR, 'site-content.json'));

    const addPaths = ['site-content.json'];
    const uploadsSrc = path.join(ROOT, 'public', 'assets', 'images', 'user-uploads');
    if (fs.existsSync(uploadsSrc)) {
      const imagesDir = path.join(CLONE_DIR, 'public', 'assets', 'images');
      fs.mkdirSync(imagesDir, { recursive: true });
      fs.cpSync(uploadsSrc, path.join(imagesDir, 'user-uploads'), { recursive: true });
      addPaths.push('public/assets/images/user-uploads');
    }

    await run('git', ['-C', CLONE_DIR, 'add', ...addPaths]);
    const status = await run('git', ['-C', CLONE_DIR, 'status', '--porcelain']);
    if (!status.trim()) {
      console.log('[publish] no changes to push');
      return;
    }
    await run('git', ['-C', CLONE_DIR,
      '-c', 'user.name=Hosseinieh Panel Bot',
      '-c', 'user.email=panel@hosseinieh.invalid',
      'commit', '-m', 'به‌روزرسانی محتوای سایت از پنل مدیریت']);
    if (dryRun) {
      console.log('[publish] dry-run staged:\n' + status);
      return;
    }
    await run('git', [...gitArgs, '-C', CLONE_DIR, 'push', 'origin', 'main']);
    console.log('[publish] pushed to GitHub; Pages will rebuild');
  } catch (e) {
    console.log('[publish] failed:', e.message, String(e.stderr || '').slice(0, 300));
  } finally {
    running = false;
    if (rerun) { rerun = false; schedulePublish(); }
  }
}

function schedulePublish() {
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => { publishNow(); }, 4000);
}

module.exports = { schedulePublish, publishNow };
