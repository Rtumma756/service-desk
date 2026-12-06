// ServiceDesk live smoke test — every shipped file returns 200 on production,
// and the homepage contains the key UI strings. Uses curl (proxy-aware).
// Run: node tests/smoke-live.mjs [base-url]  (exit 0 = green)
import { execFileSync } from 'node:child_process';

const BASE = process.argv[2] || 'https://service-desk-rtumma756.vercel.app';
let failures = 0;
function check(name, ok, extra = '') {
  console.log((ok ? '  PASS ' : '  FAIL ') + name + (extra ? ' — ' + extra : ''));
  if (!ok) failures++;
}
function get(path) {
  try {
    return execFileSync('curl', ['-s', '--max-time', '20', BASE + path], { encoding: 'utf-8' });
  } catch (e) { return null; }
}
function status(path) {
  try {
    return execFileSync('curl', ['-s', '-o', '/dev/null', '-w', '%{http_code}', '--max-time', '20', BASE + path], { encoding: 'utf-8' }).trim();
  } catch (e) { return 'ERR'; }
}

check('homepage 200', status('/') === '200', status('/'));
check('app.js 200', status('/app.js') === '200');
check('store.js 200', status('/store.js') === '200');
check('styles.css 200', status('/styles.css') === '200');
check('step1 photo 200', status('/img/step1.jpg') === '200');
check('step2 photo 200', status('/img/step2.jpg') === '200');
check('step3 photo 200', status('/img/step3.jpg') === '200');

const html = get('/') || '';
check('homepage has ServiceDesk title', html.includes('ServiceDesk'));
check('homepage has simulation banner text', html.includes('simulation'));
check('homepage has tour steps', html.includes('tour'));
check('homepage has Incidents nav', html.includes('Incidents'));
check('homepage has Changes nav', html.includes('Changes'));

console.log(failures === 0 ? '\nALL PASS' : `\n${failures} FAILURES`);
process.exit(failures === 0 ? 0 : 1);
