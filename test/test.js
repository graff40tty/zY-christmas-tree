'use strict';
/* Local integration test v2: quiz gate + height tiers + mailbox letters.
   Spawns server on a test port with temp DATA_DIR; never touches real data. */
const { spawn } = require('child_process');
const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');

const PORT = 34567;
const TOKEN = 'test-admin-token-throwaway';
const CABIN_PIN = '123456'; // throwaway test PIN, hash injected via env
const CABIN_HASH = crypto.createHash('sha256').update(CABIN_PIN).digest('hex');
const BASE = `http://127.0.0.1:${PORT}`;
const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'xtree-test-'));
const quizConfig = JSON.parse(
  fs.readFileSync(path.join(__dirname, '..', 'config', 'quiz.json'), 'utf8'));

let passed = 0, failed = 0;
function check(name, cond, extra = '') {
  if (cond) { passed++; console.log(`  PASS ${name}`); }
  else { failed++; console.log(`  FAIL ${name} ${extra}`); }
}

function startServer() {
  const proc = spawn('node', ['server.js'], {
    cwd: path.join(__dirname, '..'),
    env: { ...process.env, PORT: String(PORT), DATA_DIR: dataDir, ADMIN_TOKEN: TOKEN,
      CABIN_PASSWORD_HASH: CABIN_HASH },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  proc.stderr.on('data', (d) => process.stderr.write('[server] ' + d));
  return proc;
}
async function waitHealth() {
  for (let i = 0; i < 60; i++) {
    try {
      const r = await fetch(BASE + '/api/health');
      if (r.ok) return r.json();
    } catch {}
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error('server did not start');
}
let ipSeq = 0;
async function post(pathname, body) {
  ipSeq++; // simulate distinct visitors so per-IP limits don't mask logic
  const r = await fetch(BASE + pathname, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-forwarded-for': `10.0.0.${ipSeq}` },
    body: JSON.stringify(body),
  });
  return { status: r.status, json: await r.json().catch(() => ({})) };
}
const postOrnament = (body) => post('/api/ornaments', body);
const postLetter = (body) => post('/api/letters', body);

function answersWithScore(n) {
  // First n questions correct, the rest deliberately wrong.
  const answers = {};
  quizConfig.questions.forEach((q, i) => {
    answers[q.id] = i < n
      ? q.answer
      : q.options.find((o) => o.id !== q.answer).id;
  });
  return answers;
}
async function submitQuiz(deviceId, n) {
  return post('/api/quiz/submit', { deviceId, answers: answersWithScore(n) });
}

(async () => {
  let server = startServer();
  try {
    console.log('== health & seed ==');
    const health = await waitHealth();
    check('health ok', health.ok === true);
    check('seed welcome ornament present', health.count === 1, JSON.stringify(health));
    check('letterCount starts 0', health.letterCount === 0);

    console.log('== quiz questions endpoint (no answers leak) ==');
    const quizRes = await fetch(BASE + '/api/quiz');
    const quizText = await quizRes.text();
    const quizJson = JSON.parse(quizText);
    check('quiz returns 10 questions', quizJson.questions.length === 10);
    check('quiz passScore = 5', quizJson.passScore === 5);
    check('quiz payload has NO answer field', !quizText.includes('"answer"'));
    check('each question has 4 options',
      quizJson.questions.every((q) => q.options.length === 4 && q.text));
    const cfgStatic = await fetch(BASE + '/config/quiz.json');
    check('config/quiz.json not served statically', cfgStatic.status === 404);
    const cfgTraversal = await fetch(BASE + '/%2e%2e/config/quiz.json');
    check('config traversal blocked', cfgTraversal.status === 403 || cfgTraversal.status === 404);

    console.log('== quiz submit scoring ==');
    const dev1 = 'device-aaaa-1111';
    const dev2 = 'device-bbbb-2222';
    const fail4 = await submitQuiz(dev1, 4);
    check('4/10 fails', fail4.json.passed === false && fail4.json.score === 4, JSON.stringify(fail4.json));
    check('4/10 gets NO token', !fail4.json.token);
    const pass5 = await submitQuiz(dev1, 5);
    check('5/10 passes, maxHeight = 0.30', pass5.json.passed === true && pass5.json.maxHeight === 0.30, JSON.stringify(pass5.json));
    const pass6 = await submitQuiz(dev1, 6);
    check('6/10 passes', pass6.json.passed === true && pass6.json.score === 6);
    check('6/10 maxHeight = 0.42', pass6.json.maxHeight === 0.42, JSON.stringify(pass6.json));
    check('6/10 gets token', typeof pass6.json.token === 'string' && pass6.json.token.length > 20);
    const pass10 = await submitQuiz(dev2, 10);
    check('10/10 passes, maxHeight = 1', pass10.json.passed === true && pass10.json.maxHeight === 1);
    const token6 = pass6.json.token;
    const token10 = pass10.json.token;

    console.log('== ornament quiz gate + height tier ==');
    const noToken = await postOrnament({
      type: 'ball', color: 'red', theta: 1, height: 0.3, radius: 1.04,
      anonymous: true, deviceId: dev1,
    });
    check('ornament without token rejected 403', noToken.status === 403, JSON.stringify(noToken));
    check('rejection code quiz_required', noToken.json.code === 'quiz_required');
    const tooHigh = await postOrnament({
      type: 'ball', color: 'red', theta: 1, height: 0.9, radius: 1.04,
      anonymous: true, deviceId: dev1, quizToken: token6,
    });
    check('score6 at height 0.9 rejected 403', tooHigh.status === 403, JSON.stringify(tooHigh));
    check('rejection code height_tier', tooHigh.json.code === 'height_tier');
    const mismatch = await postOrnament({
      type: 'ball', color: 'red', theta: 1, height: 0.3, radius: 1.04,
      anonymous: true, deviceId: dev2, quizToken: token6,
    });
    check('token bound to device (mismatch rejected)', mismatch.status === 403);
    const tampered = await postOrnament({
      type: 'ball', color: 'red', theta: 1, height: 0.3, radius: 1.04,
      anonymous: true, deviceId: dev1, quizToken: token6.slice(0, -2) + 'xx',
    });
    check('tampered token rejected', tampered.status === 403);

    console.log('== ornament within tier + attribution ==');
    const anon = await postOrnament({
      type: 'ball', color: 'red', theta: 1.2, height: 0.3, radius: 1.04,
      anonymous: true, deviceId: dev1, quizToken: token6,
    });
    check('score6 within tier created 201', anon.status === 201, JSON.stringify(anon));
    check('anonymous name null', anon.json.ornament.name === null && anon.json.ornament.anonymous === true);
    check('score badge data = 6', anon.json.ornament.score === 6);
    const named = await postOrnament({
      type: 'star', color: 'gold', theta: 3.4, height: 0.97, radius: 1.04,
      anonymous: false, name: '小明', deviceId: dev2, quizToken: token10,
    });
    check('score10 near top created 201', named.status === 201, JSON.stringify(named));
    check('real name shown', named.json.ornament.name === '小明');
    check('score badge data = 10', named.json.ornament.score === 10);

    console.log('== per-device cap (3) ==');
    const second = await postOrnament({
      type: 'bell', color: 'blue', theta: 5, height: 0.2, radius: 1.04,
      anonymous: true, deviceId: dev1, quizToken: token6,
    });
    const third = await postOrnament({
      type: 'bell', color: 'blue', theta: 5.2, height: 0.2, radius: 1.04,
      anonymous: true, deviceId: dev1, quizToken: token6,
    });
    check('2nd+3rd ornament ok', second.status === 201 && third.status === 201);
    const fourth = await postOrnament({
      type: 'bell', color: 'blue', theta: 5.4, height: 0.2, radius: 1.04,
      anonymous: true, deviceId: dev1, quizToken: token6,
    });
    check('4th ornament same device rejected 403', fourth.status === 403);

    console.log('== ornament validation ==');
    const dev3 = 'device-cccc-3333';
    const pass8 = await submitQuiz(dev3, 8);
    check('8/10 maxHeight = 0.70', pass8.json.maxHeight === 0.70);
    const badType = await postOrnament({
      type: 'rocket', color: 'red', theta: 0, height: 0.5, radius: 1,
      anonymous: true, deviceId: dev3, quizToken: pass8.json.token,
    });
    check('bad ornament type rejected 400', badType.status === 400);
    const noName = await postOrnament({
      type: 'ball', color: 'red', theta: 0, height: 0.5, radius: 1,
      anonymous: false, name: '', deviceId: dev3, quizToken: pass8.json.token,
    });
    check('real-name without name rejected 400', noName.status === 400);

    console.log('== mailbox letters ==');
    const LETTER_SECRET = '信箱秘密内容XYZ';
    const LETTER_NAME = '写信人ABC';
    const letterAnon = await postLetter({
      text: LETTER_SECRET, anonymous: true, deviceId: dev1,
    });
    check('anonymous letter created 201', letterAnon.status === 201, JSON.stringify(letterAnon));
    check('letter create response does NOT echo text',
      !JSON.stringify(letterAnon.json).includes(LETTER_SECRET));
    const letterNamed = await postLetter({
      text: '实名信件内容 <script>alert(1)</script> 圣诞快乐',
      anonymous: false, name: LETTER_NAME, deviceId: dev2,
    });
    check('named letter created 201', letterNamed.status === 201);
    check('letter count = 2', letterNamed.json.count === 2);

    const pubLetters = await (await fetch(BASE + '/api/letters')).text();
    check('public letters endpoint is count only',
      JSON.parse(pubLetters).count === 2 && !pubLetters.includes(LETTER_SECRET) &&
      !pubLetters.includes(LETTER_NAME) && !pubLetters.includes('实名信件'));
    const pubOrnText = await (await fetch(BASE + '/api/ornaments')).text();
    const pubOrn = JSON.parse(pubOrnText);
    check('public ornaments expose letterCount', pubOrn.letterCount === 2);
    check('public ornaments contain NO letter text/name',
      !pubOrnText.includes(LETTER_SECRET) && !pubOrnText.includes(LETTER_NAME));
    check('public ornament shows attribution + score',
      pubOrnText.includes('小明') && pubOrn.ornaments.some((o) => o.score === 10));
    const seed = pubOrn.ornaments.find((o) => o.id === 'welcome-santa');
    check('seed shows 圣诞老人, score null',
      !!seed && seed.name === '圣诞老人' && seed.score === null);

    const letterSensitive = await postLetter({
      text: '你这个傻逼', anonymous: true, deviceId: dev3,
    });
    check('sensitive letter rejected 400', letterSensitive.status === 400);
    const letterOversized = await postLetter({
      text: '信'.repeat(1200), anonymous: true, deviceId: dev3,
    });
    check('oversized letter rejected 400', letterOversized.status === 400);
    const letterNoName = await postLetter({
      text: '实名但没填名字', anonymous: false, name: '', deviceId: dev3,
    });
    check('named letter without name rejected 400', letterNoName.status === 400);

    console.log('== admin ==');
    const noTokOrn = await fetch(BASE + '/api/admin/ornaments');
    check('admin ornaments without token -> 401', noTokOrn.status === 401);
    const noTokLetters = await fetch(BASE + '/api/admin/letters');
    check('admin letters without token -> 401', noTokLetters.status === 401);
    const adminLetters = await (await fetch(BASE + '/api/admin/letters',
      { headers: { 'x-admin-token': TOKEN } })).text();
    check('admin sees letter text', adminLetters.includes(LETTER_SECRET));
    check('admin sees letter name', adminLetters.includes(LETTER_NAME));
    const adminOrn = await (await fetch(BASE + '/api/admin/ornaments',
      { headers: { 'x-admin-token': TOKEN } })).json();
    check('admin ornaments include scores',
      adminOrn.ornaments.some((o) => o.score === 6) &&
      adminOrn.ornaments.some((o) => o.score === 10));

    console.log('== cabin password letters ==');
    const cabinGet = await fetch(BASE + '/api/cabin/letters');
    check('cabin GET not allowed (404)', cabinGet.status === 404);
    const cabinWrong = await post('/api/cabin/letters', { password: '000000' });
    check('cabin wrong password -> 401', cabinWrong.status === 401, JSON.stringify(cabinWrong));
    check('cabin wrong password leaks no letter content',
      !JSON.stringify(cabinWrong.json).includes(LETTER_SECRET) &&
      !JSON.stringify(cabinWrong.json).includes(LETTER_NAME));
    const cabinNoPw = await post('/api/cabin/letters', {});
    check('cabin missing password -> 401', cabinNoPw.status === 401);
    const cabinOk = await post('/api/cabin/letters', { password: CABIN_PIN });
    check('cabin correct password -> 200', cabinOk.status === 200, JSON.stringify(cabinOk));
    check('cabin returns letters with text + name',
      cabinOk.json.count === 2 &&
      JSON.stringify(cabinOk.json).includes(LETTER_SECRET) &&
      JSON.stringify(cabinOk.json).includes(LETTER_NAME));
    check('cabin letter shape has no deviceId',
      cabinOk.json.letters.every((l) => !('deviceId' in l)));
    const cabinCfgStatic = await fetch(BASE + '/config/cabin.json');
    check('config/cabin.json not served statically', cabinCfgStatic.status === 404);
    // rate limit: 10 attempts/hour per IP, 11th is 429 (fixed IP)
    let cabinLastStatus = 0, cabinStatuses = [];
    for (let i = 0; i < 11; i++) {
      const r = await fetch(BASE + '/api/cabin/letters', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-forwarded-for': '10.9.9.9' },
        body: JSON.stringify({ password: '000000' }),
      });
      cabinStatuses.push(r.status);
      cabinLastStatus = r.status;
      await r.text();
    }
    check('cabin first 10 attempts -> 401',
      cabinStatuses.slice(0, 10).every((s) => s === 401), cabinStatuses.join(','));
    check('cabin 11th attempt rate-limited 429', cabinLastStatus === 429,
      cabinStatuses.join(','));

    console.log('== export covers both ==');
    const exportJson = await (await fetch(BASE + '/api/admin/export?format=json',
      { headers: { 'x-admin-token': TOKEN } })).text();
    check('JSON export has ornaments + letters',
      exportJson.includes('"ornaments"') && exportJson.includes('"letters"') &&
      exportJson.includes(LETTER_SECRET));
    const exportCsv = await (await fetch(BASE + '/api/admin/export?format=csv',
      { headers: { 'x-admin-token': TOKEN } })).text();
    check('CSV export has ornament + letter rows',
      exportCsv.includes('ornament,') && exportCsv.includes('letter,') &&
      exportCsv.includes(LETTER_SECRET));

    console.log('== static + headers ==');
    const home = await fetch(BASE + '/');
    const homeText = await home.text();
    check('homepage 200 with title', home.status === 200 && homeText.includes('zY的圣诞树'));
    check('homepage has quiz + mailbox UI',
      homeText.includes('quizPanel') && homeText.includes('letterPanel'));
    check('homepage has cabin door + inside UI',
      homeText.includes('cabinPanel') && homeText.includes('cabinInside') &&
      homeText.includes('zY的小屋'));
    check('CSP header present', (home.headers.get('content-security-policy') || '').includes("default-src 'self'"));
    const traversal = await fetch(BASE + '/%2e%2e/server.js');
    check('path traversal blocked', traversal.status === 403 || traversal.status === 404);

    console.log('== delete ==');
    const adminLettersJson = JSON.parse(adminLetters);
    const delLetter = await fetch(
      BASE + '/api/admin/letters/' + adminLettersJson.letters[0].id,
      { method: 'DELETE', headers: { 'x-admin-token': TOKEN } });
    check('admin delete letter ok', delLetter.status === 200);
    const afterDelLetter = await (await fetch(BASE + '/api/letters')).json();
    check('letter count after delete = 1', afterDelLetter.count === 1);
    const delOrn = await fetch(BASE + '/api/admin/ornaments/' + third.json.ornament.id, {
      method: 'DELETE', headers: { 'x-admin-token': TOKEN },
    });
    check('admin delete ornament ok', delOrn.status === 200);

    console.log('== persistence across restart ==');
    const countBefore = (await (await fetch(BASE + '/api/health')).json()).count;
    server.kill('SIGTERM');
    await new Promise((r) => setTimeout(r, 400));
    server = startServer();
    const health2 = await waitHealth();
    check('ornaments survive restart', health2.count === countBefore,
      `${health2.count} vs ${countBefore}`);
    check('letters survive restart', health2.letterCount === 1);
    const adminLetters2 = await (await fetch(BASE + '/api/admin/letters',
      { headers: { 'x-admin-token': TOKEN } })).text();
    check('surviving letter readable by admin', adminLetters2.includes(LETTER_NAME));
    // Quiz secret persisted in DATA_DIR: pre-restart token still valid.
    const afterRestart = await postOrnament({
      type: 'gift', color: 'pink', theta: 2, height: 0.6, radius: 1.04,
      anonymous: true, deviceId: dev3, quizToken: pass8.json.token,
    });
    check('quiz token still valid after restart', afterRestart.status === 201,
      JSON.stringify(afterRestart));
  } finally {
    server.kill('SIGTERM');
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
  console.log(`\nRESULT: ${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
