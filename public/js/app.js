// Main app: UI, shared-ornament sync, placement flow, easter eggs.
import { ChristmasScene } from './tree.js?v=20261219c';
import { ORNAMENT_TYPES, ORNAMENT_COLORS, typeEmoji } from './ornaments.js?v=20261219c';
import { MusicEngine, TRACK_NAMES } from './music.js?v=20261219c';

const $ = (id) => document.getElementById(id);
const EGG_TOTAL = 10;

let scene = null;
try {
  scene = new ChristmasScene($('scene'));
  scene.animate();
} catch (err) {
  console.error('WebGL init failed', err);
  $('webglFallback').classList.remove('hidden');
  $('entry').classList.add('hidden');
}
const music = new MusicEngine();
window.__xtree = { get scene() { return scene; }, music }; // debug/testing handle, no secrets

// ---------- persistent local state ----------
function getDeviceId() {
  let id = localStorage.getItem('xtree-device');
  if (!id) {
    id = (crypto.randomUUID ? crypto.randomUUID()
      : 'dev-' + Date.now() + '-' + Math.random().toString(36).slice(2));
    localStorage.setItem('xtree-device', id);
  }
  return id;
}
const deviceId = getDeviceId();

const foundEggs = new Set(JSON.parse(localStorage.getItem('xtree-eggs') || '[]'));
function updateEggCounter() {
  $('eggCounter').textContent = `彩蛋 ${foundEggs.size}/${EGG_TOTAL}`;
}
function findEgg(key, toastText) {
  if (!foundEggs.has(key)) {
    foundEggs.add(key);
    localStorage.setItem('xtree-eggs', JSON.stringify([...foundEggs]));
    updateEggCounter();
    toast(toastText || `发现彩蛋！(${foundEggs.size}/${EGG_TOTAL})`);
    if (foundEggs.size === EGG_TOTAL) {
      setTimeout(() => toast('彩蛋全收集！圣诞老人说你今年很乖 🎅'), 2200);
      if (scene) scene.fireworks();
    }
  } else if (toastText) {
    toast(toastText);
  }
}
updateEggCounter();

let toastTimer = null;
function toast(text, ms = 2600) {
  const el = $('toast');
  el.textContent = text;
  el.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.add('hidden'), ms);
}

// ---------- countdown ----------
const XMAS = new Date('2026-12-25T00:00:00+08:00').getTime();
function tickCountdown() {
  const el = $('countdown');
  const diff = XMAS - Date.now();
  if (diff <= 0) {
    el.innerHTML = '🎄 <b>圣诞快乐！</b>';
    return;
  }
  const d = Math.floor(diff / 86400000);
  const h = Math.floor(diff / 3600000) % 24;
  const m = Math.floor(diff / 60000) % 60;
  const s = Math.floor(diff / 1000) % 60;
  el.innerHTML = `距圣诞还有 <b>${d}</b> 天 <b>${h}</b> 时 <b>${m}</b> 分 <b>${s}</b> 秒`;
}
tickCountdown();
setInterval(tickCountdown, 1000);

// ---------- shared ornaments sync ----------
const ornamentData = new Map();
let knownCount = 0;
let milestoneCelebrated = localStorage.getItem('xtree-milestone') === '1';

async function fetchOrnaments(initial = false) {
  try {
    const res = await fetch('/api/ornaments', { cache: 'no-store' });
    if (!res.ok) return;
    const data = await res.json();
    const seen = new Set();
    data.ornaments.forEach((o) => {
      seen.add(o.id);
      if (!ornamentData.has(o.id)) {
        ornamentData.set(o.id, o);
        if (scene) scene.addOrnament(o, { animate: !initial });
      } else {
        ornamentData.set(o.id, o);
      }
    });
    // removals (admin deleted)
    [...ornamentData.keys()].forEach((id) => {
      if (!seen.has(id)) {
        ornamentData.delete(id);
        if (scene) scene.removeOrnament(id);
      }
    });
    const prev = knownCount;
    knownCount = data.count;
    $('ornamentCount').textContent = `已有 ${data.count} 个装饰`;
    if (typeof data.letterCount === 'number') {
      $('letterCount').textContent = `信箱里已有 ${data.letterCount} 封信`;
    }
    // Easter egg 9: 25-ornament milestone
    if (data.count >= 25 && !milestoneCelebrated && (prev < 25 || initial)) {
      milestoneCelebrated = true;
      localStorage.setItem('xtree-milestone', '1');
      if (document.body.classList.contains('entered')) {
        if (scene) { scene.fireworks(); scene.rainbowWave(); }
        findEgg('milestone25', '第25个装饰达成！整棵树为你们庆祝 🎆');
      }
    }
  } catch { /* offline: keep last known state */ }
}
fetchOrnaments(true);
setInterval(() => fetchOrnaments(false), 15000);

// ---------- entry / music ----------
let entered = false;
let musicTapCount = 0, musicTapTimer = null;
let boxUnlocked = localStorage.getItem('xtree-box') === '1';

async function doEnter() {
  if (entered) return;
  entered = true;
  document.body.classList.add('entered');
  $('entry').classList.add('gone');
  setTimeout(() => $('entry').classList.add('hidden'), 800);
  await music.start('snow');
  updateMusicBtn();
  // iOS motion permission for shake egg (must be in user gesture)
  if (typeof DeviceMotionEvent !== 'undefined' &&
      typeof DeviceMotionEvent.requestPermission === 'function') {
    try { await DeviceMotionEvent.requestPermission(); } catch {}
  }
  scheduleSanta(45000 + Math.random() * 30000);
}
window.__xtreeEnter = doEnter;
if (window.__xtreeEntered) doEnter();

function updateMusicBtn() {
  const audible = music.isAudible();
  $('musicBtn').classList.toggle('muted', !audible);
  $('musicBtn').textContent = audible ? '🔊' : '🔇';
  $('musicBtn').title = audible ? '音乐开着，点一下静音' : '点一下打开音乐';
  $('musicBtn').setAttribute('aria-label', audible ? '静音' : '打开音乐');
  $('trackBtn').textContent = TRACK_NAMES[music.current] || '雪夜柔光';
}
// Mobile audio safety net: if the entry gesture was lost (module loaded
// late) or iOS/WeChat suspended the context, the next touch anywhere
// resumes/starts BGM. Never overrides an explicit mute.
['pointerdown', 'touchend'].forEach((evt) => {
  window.addEventListener(evt, () => {
    if (!entered || music.muted) return;
    if (!music.isAudible()) {
      if (window.__xtreeUnlockAudio) window.__xtreeUnlockAudio();
      music.ensurePlaying().then(updateMusicBtn);
    }
  }, { passive: true });
});
document.addEventListener('WeixinJSBridgeReady', () => {
  if (entered && !music.muted) music.ensurePlaying().then(updateMusicBtn);
}, false);
$('musicBtn').addEventListener('click', () => {
  // Easter egg 10: tap music button 5x quickly -> unlock music-box track
  musicTapCount++;
  clearTimeout(musicTapTimer);
  musicTapTimer = setTimeout(() => { musicTapCount = 0; }, 1600);
  if (musicTapCount >= 5) {
    musicTapCount = 0;
    if (!boxUnlocked) {
      boxUnlocked = true;
      localStorage.setItem('xtree-box', '1');
      findEgg('musicbox', '解锁隐藏BGM「八音盒」🎵');
    } else {
      toast('八音盒为你而响 🎵');
    }
    music.setMuted(false);
    if (window.__xtreeUnlockAudio) window.__xtreeUnlockAudio();
    music.switchTrack('box');
    music.ensurePlaying().then(updateMusicBtn);
    updateMusicBtn();
    return;
  }
  if (!music.playing || (music.ctx && music.ctx.state !== 'running')) {
    // Audio never got going (lost gesture): this tap starts it.
    if (window.__xtreeUnlockAudio) window.__xtreeUnlockAudio();
    music.setMuted(false);
    music.ensurePlaying().then(() => {
      updateMusicBtn();
      if (!music.isAudible()) toast('点一下屏幕任意处，音乐就会响起来 🎵');
    });
    updateMusicBtn();
    return;
  }
  music.setMuted(!music.muted);
  updateMusicBtn();
});
$('trackBtn').addEventListener('click', () => {
  const order = boxUnlocked ? ['snow', 'cocoa', 'box'] : ['snow', 'cocoa'];
  const next = order[(order.indexOf(music.current) + 1) % order.length];
  music.setMuted(false);
  if (window.__xtreeUnlockAudio) window.__xtreeUnlockAudio();
  music.switchTrack(next);
  music.ensurePlaying().then(updateMusicBtn);
  updateMusicBtn();
  toast(`BGM：${TRACK_NAMES[next]}`);
});

// ---------- quiz gate ----------
// Score -> highest normalized tree height allowed (mirrors server tiers;
// the server re-checks on submit, this is only for friendly UI).
const TIER_LABELS = { 5: '下层', 6: '中下层', 7: '中层', 8: '中上层', 9: '上层', 10: '树顶附近' };

function loadQuizPass() {
  try {
    const raw = localStorage.getItem('xtree-quiz');
    if (!raw) return null;
    const pass = JSON.parse(raw);
    if (!pass || !pass.token || !pass.expiresAt || pass.expiresAt < Date.now()) {
      localStorage.removeItem('xtree-quiz');
      return null;
    }
    return pass;
  } catch { return null; }
}
let quizPass = loadQuizPass();

let quizState = null; // { questions, idx, answers }

async function openQuiz() {
  mode = 'quiz';
  document.body.classList.remove('decorating');
  if (scene) scene.restoreDecorate();
  $('decoratePanel').classList.add('hidden');
  $('signPanel').classList.add('hidden');
  $('letterPanel').classList.add('hidden');
  $('actionBar').classList.add('hidden');
  $('quizPanel').classList.remove('hidden');
  $('quizResult').classList.add('hidden');
  $('quizBody').classList.remove('hidden');
  $('quizError').classList.add('hidden');
  $('quizQuestion').textContent = '正在出题…';
  $('quizOptions').textContent = '';
  music.setDucked(true);
  try {
    const res = await fetch('/api/quiz', { cache: 'no-store' });
    if (!res.ok) throw new Error('quiz load failed');
    const data = await res.json();
    quizState = { questions: data.questions, idx: 0, answers: {}, passScore: data.passScore };
    renderQuizQuestion();
  } catch {
    $('quizQuestion').textContent = '';
    const err = $('quizError');
    err.textContent = '题目没加载出来，检查一下网络再试。';
    err.classList.remove('hidden');
  }
}

function renderQuizQuestion() {
  const { questions, idx } = quizState;
  const q = questions[idx];
  $('quizProgressText').textContent = `第 ${idx + 1} / ${questions.length} 题`;
  $('quizProgressBar').style.width = `${(idx / questions.length) * 100}%`;
  $('quizQuestion').textContent = q.text;
  const box = $('quizOptions');
  box.textContent = '';
  q.options.forEach((opt) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'quiz-option';
    b.textContent = opt.text;
    b.addEventListener('click', () => {
      box.querySelectorAll('.quiz-option').forEach((x) => x.classList.remove('picked'));
      b.classList.add('picked');
      quizState.answers[q.id] = opt.id;
      setTimeout(() => {
        if (quizState.idx < quizState.questions.length - 1) {
          quizState.idx++;
          renderQuizQuestion();
        } else {
          submitQuiz();
        }
      }, 260);
    });
    box.appendChild(b);
  });
}

async function submitQuiz() {
  $('quizProgressBar').style.width = '100%';
  $('quizQuestion').textContent = '正在判卷…';
  $('quizOptions').textContent = '';
  try {
    const res = await fetch('/api/quiz/submit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ deviceId, answers: quizState.answers }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || '判卷失败，稍后再试。');
    $('quizBody').classList.add('hidden');
    $('quizResult').classList.remove('hidden');
    $('quizScore').innerHTML = '';
    $('quizScore').appendChild(document.createTextNode(String(data.score)));
    const small = document.createElement('small');
    small.textContent = ` / ${data.total} 题`;
    $('quizScore').appendChild(small);
    const goBtn = $('quizGoBtn');
    if (data.passed) {
      quizPass = {
        token: data.token, score: data.score,
        maxHeight: data.maxHeight, tierLabel: data.tierLabel,
        expiresAt: data.expiresAt,
      };
      localStorage.setItem('xtree-quiz', JSON.stringify(quizPass));
      $('quizResultText').textContent =
        `答对 ${data.score} 题，你很了解他！你的装饰可以挂到${data.tierLabel}` +
        (data.score >= 10 ? '，就在树顶星星旁边 ⭐' : '。分数越高挂得越高，也可以再答一次冲满分。');
      goBtn.classList.remove('hidden');
      if (scene) scene.sparkleAt(0, 0.85, 0.6);
      if (music.ctx && !music.muted) music.chimeGliss(music.ctx.currentTime);
    } else {
      quizPass = loadQuizPass(); // keep any earlier still-valid pass
      $('quizResultText').textContent =
        `答对 ${data.score} 题，还差一点点。答对 ${data.passScore} 道以上才能装饰这棵树，分数越高挂得越高，再试一次吧，你可以的！`;
      goBtn.classList.toggle('hidden', !quizPass);
      if (quizPass) {
        $('quizResultText').textContent += `（你之前的成绩还有效，可以挂到${quizPass.tierLabel}）`;
      }
    }
  } catch (e) {
    $('quizBody').classList.remove('hidden');
    const err = $('quizError');
    err.textContent = e.message || '网络开小差了，检查一下再试。';
    err.classList.remove('hidden');
    renderQuizQuestion();
  }
}
$('quizRetryBtn').addEventListener('click', openQuiz);
$('quizGoBtn').addEventListener('click', () => {
  $('quizPanel').classList.add('hidden');
  music.setDucked(false);
  openDecorate();
});

// ---------- decorate flow ----------
let mode = 'browse'; // browse | quiz | decorate | form | letter
let selType = 'ball';
let selColor = 'red';
let placement = null;

function buildChips() {
  const typeRow = $('ornamentTypes');
  ORNAMENT_TYPES.forEach((t) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'chip' + (t.key === selType ? ' active' : '');
    b.textContent = `${t.emoji} ${t.label}`;
    b.setAttribute('aria-pressed', String(t.key === selType));
    b.addEventListener('click', () => {
      selType = t.key;
      typeRow.querySelectorAll('.chip').forEach((c) => {
        c.classList.remove('active'); c.setAttribute('aria-pressed', 'false');
      });
      b.classList.add('active');
      b.setAttribute('aria-pressed', 'true');
      b.scrollIntoView({ behavior: 'smooth', inline: 'nearest', block: 'nearest' });
      refreshPreview();
    });
    typeRow.appendChild(b);
  });
  const colorRow = $('ornamentColors');
  ORNAMENT_COLORS.forEach((c) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'chip' + (c.key === selColor ? ' active' : '');
    b.setAttribute('aria-label', c.label);
    b.setAttribute('aria-pressed', String(c.key === selColor));
    const sw = document.createElement('span');
    sw.className = 'swatch'; sw.style.background = c.css;
    b.appendChild(sw);
    b.appendChild(document.createTextNode(c.label));
    b.addEventListener('click', () => {
      selColor = c.key;
      colorRow.querySelectorAll('.chip').forEach((x) => {
        x.classList.remove('active'); x.setAttribute('aria-pressed', 'false');
      });
      b.classList.add('active');
      b.setAttribute('aria-pressed', 'true');
      b.scrollIntoView({ behavior: 'smooth', inline: 'nearest', block: 'nearest' });
      refreshPreview();
    });
    colorRow.appendChild(b);
  });
}
buildChips();

function refreshPreview() {
  if (scene && placement) scene.setPreview(selType, selColor, placement.theta, placement.height, placement.radius);
}
function updateTierLine() {
  const el = $('tierLine');
  el.textContent = '';
  if (!quizPass) { el.classList.add('hidden'); return; }
  el.classList.remove('hidden');
  el.appendChild(document.createTextNode(
    `🏅 答对 ${quizPass.score} 题 · 可挂${quizPass.tierLabel}` +
    (quizPass.score >= 10 ? '（星星旁）' : '')));
  if (quizPass.score < 10) {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = '重答冲更高';
    b.addEventListener('click', openQuiz);
    el.appendChild(b);
  }
}
function openDecorate() {
  quizPass = loadQuizPass();
  if (!quizPass) { openQuiz(); return; }
  mode = 'decorate';
  placement = null;
  document.body.classList.add('decorating');
  if (scene) { scene.autoRotate = false; scene.clearPreview(); scene.frameDecorate(); }
  $('quizPanel').classList.add('hidden');
  $('letterPanel').classList.add('hidden');
  $('decoratePanel').classList.remove('hidden');
  $('actionBar').classList.add('hidden');
  $('hint').textContent = '点一下树上想挂的位置 · 拖动可旋转到背面';
  updateTierLine();
  updatePlaceUI();
}
function closePanels() {
  mode = 'browse';
  placement = null;
  document.body.classList.remove('decorating');
  if (scene) { scene.clearPreview(); scene.restoreDecorate(); }
  $('decoratePanel').classList.add('hidden');
  $('signPanel').classList.add('hidden');
  $('quizPanel').classList.add('hidden');
  $('letterPanel').classList.add('hidden');
  $('cabinPanel').classList.add('hidden');
  $('cabinInside').classList.add('hidden');
  if (scene) scene.restoreOrbit();
  $('actionBar').classList.remove('hidden');
  $('hint').textContent = '拖动旋转 · 点挂饰看署名 · 点信箱写信 · 点小屋';
  music.setDucked(false);
  scheduleAutoRotateResume();
}
function updatePlaceUI() {
  const btn = $('confirmPlaceBtn');
  const hint = $('placeHint');
  if (placement) {
    btn.disabled = false;
    hint.textContent = '✓ 已选好，可再点树调整位置';
    hint.classList.add('ready');
  } else {
    btn.disabled = true;
    hint.textContent = '👆 点一下树上想挂的位置';
    hint.classList.remove('ready');
  }
}
$('decorateBtn').addEventListener('click', openDecorate);
$('cancelPlaceBtn').addEventListener('click', closePanels);
$('confirmPlaceBtn').addEventListener('click', () => {
  if (!placement) return;
  mode = 'form';
  $('decoratePanel').classList.add('hidden');
  $('signPanel').classList.remove('hidden');
  $('formError').classList.add('hidden');
  music.setDucked(true);
});
$('backPlaceBtn').addEventListener('click', () => {
  mode = 'decorate';
  document.body.classList.add('decorating');
  if (scene) scene.frameDecorate();
  $('signPanel').classList.add('hidden');
  $('decoratePanel').classList.remove('hidden');
  music.setDucked(false);
});
document.querySelectorAll('[data-close]').forEach((b) => {
  b.addEventListener('click', closePanels);
});

// segmented toggles
function segValue(id) {
  const active = $(id).querySelector('.seg.active');
  return active ? active.dataset.val : null;
}
function wireSegmented(id, onChange) {
  $(id).querySelectorAll('.seg').forEach((b) => {
    b.addEventListener('click', () => {
      $(id).querySelectorAll('.seg').forEach((x) => x.classList.remove('active'));
      b.classList.add('active');
      onChange(b.dataset.val);
    });
  });
}
wireSegmented('identitySeg', (v) => {
  $('nameField').classList.toggle('hidden', v !== 'realname');
});
wireSegmented('letterIdentitySeg', (v) => {
  $('letterNameField').classList.toggle('hidden', v !== 'realname');
});

// Easter egg 8: keyword letters (client-side only, checked on the
// author's own device before the letter is posted)
const KEYWORD_EGGS = [
  { words: ['增肌', '肌肉', '蛋白'], msg: '💪 祝你增肌成功，蛋白管够！', fx: 'gold' },
  { words: ['考试', '期末', '高分', '上岸'], msg: '📚 考的都会，蒙的全对！', fx: 'fire' },
  { words: ['发财', '暴富', '有钱'], msg: '🧧 金币雨来啦，财运亨通！', fx: 'gold' },
  { words: ['健康', '平安'], msg: '🍎 平安健康，比什么都重要', fx: 'snow' },
  { words: ['rosé', 'rose', '朴彩英'], msg: '🌹 愿她的歌声陪你过圣诞', fx: 'gold' },
  { words: ['林俊杰', 'jj'], msg: '🎤 愿你抢到心仪的演唱会票', fx: 'fire' },
  { words: ['汤令山', 'gareth'], msg: '🎶 红馆见！', fx: 'fire' },
  { words: ['漫威', '复联', 'marvel'], msg: '🦸 英雄集结，圣诞快乐！', fx: 'fire' },
];
function keywordEgg(text) {
  if (!scene) return;
  const lower = text.toLowerCase();
  const hit = KEYWORD_EGGS.find((k) => k.words.some((w) => lower.includes(w)));
  if (!hit) return;
  setTimeout(() => {
    if (hit.fx === 'gold') scene.goldenRain();
    else if (hit.fx === 'fire') scene.fireworks();
    else scene.snowAvalanche();
    findEgg('keyword', hit.msg);
  }, 650);
}

$('submitBtn').addEventListener('click', async () => {
  const errEl = $('formError');
  const showErr = (t) => { errEl.textContent = t; errEl.classList.remove('hidden'); };
  errEl.classList.add('hidden');
  if (!placement) return showErr('先把装饰挂到树上吧。');
  quizPass = loadQuizPass();
  if (!quizPass) {
    showErr('答题成绩过期啦，重新答一次吧。');
    setTimeout(openQuiz, 900);
    return;
  }
  const anonymous = segValue('identitySeg') !== 'realname';
  const name = anonymous ? null : $('nameInput').value.trim();
  if (!anonymous && !name) return showErr('实名的话，请填一下名字。');

  const btn = $('submitBtn');
  btn.disabled = true; btn.textContent = '正在挂上…';
  try {
    const res = await fetch('/api/ornaments', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        type: selType, color: selColor,
        theta: placement.theta, height: placement.height, radius: placement.radius,
        anonymous, name, deviceId, quizToken: quizPass.token,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      if (data.code === 'quiz_required') {
        localStorage.removeItem('xtree-quiz');
        quizPass = null;
        showErr(data.error || '先答题才能装饰哦。');
        setTimeout(openQuiz, 900);
        return;
      }
      showErr(data.error || '挂失败了，稍后再试。');
      return;
    }
    const o = data.ornament;
    ornamentData.set(o.id, o);
    if (scene) {
      scene.clearPreview();
      scene.addOrnament(o, { animate: true });
      scene.sparkleAt(o.theta, o.height, o.radius);
    }
    knownCount = data.count;
    $('ornamentCount').textContent = `已有 ${data.count} 个装饰`;
    if (music.ctx) music.chimeGliss(music.ctx.currentTime);
    toast('挂上啦！你的装饰已经在树上了 🎄 想说的话去信箱写信吧');
    closePanels();
    fetchOrnaments(false);
  } catch {
    showErr('网络开小差了，检查一下再试。');
  } finally {
    btn.disabled = false; btn.textContent = '挂上圣诞树';
  }
});

// ---------- mailbox letters ----------
function openLetter() {
  mode = 'letter';
  document.body.classList.remove('decorating');
  if (scene) scene.restoreDecorate();
  $('decoratePanel').classList.add('hidden');
  $('signPanel').classList.add('hidden');
  $('quizPanel').classList.add('hidden');
  $('actionBar').classList.add('hidden');
  $('letterPanel').classList.remove('hidden');
  $('letterError').classList.add('hidden');
  music.setDucked(true);
  setTimeout(() => $('letterInput').focus({ preventScroll: true }), 350);
}
$('letterBtn').addEventListener('click', openLetter);
$('letterCancelBtn').addEventListener('click', closePanels);
$('letterInput').addEventListener('input', (e) => {
  $('letterCharCount').textContent = `${e.target.value.length}/500`;
});

$('letterSubmitBtn').addEventListener('click', async () => {
  const errEl = $('letterError');
  const showErr = (t) => { errEl.textContent = t; errEl.classList.remove('hidden'); };
  errEl.classList.add('hidden');
  const text = $('letterInput').value.trim();
  if (!text) return showErr('写点什么再寄出吧。');
  const anonymous = segValue('letterIdentitySeg') !== 'realname';
  const name = anonymous ? null : $('letterNameInput').value.trim();
  if (!anonymous && !name) return showErr('实名的话，请填一下名字。');

  const btn = $('letterSubmitBtn');
  btn.disabled = true; btn.textContent = '正在投递…';
  try {
    const res = await fetch('/api/letters', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, anonymous, name, deviceId }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      showErr(data.error || '寄失败了，稍后再试。');
      return;
    }
    if (typeof data.count === 'number') {
      $('letterCount').textContent = `信箱里已有 ${data.count} 封信`;
    }
    if (scene) scene.mailboxCelebrate();
    if (music.ctx && !music.muted) music.bell(86, music.ctx.currentTime, 0.16, 1.2);
    toast('信投进信箱啦 📮 只有他能看到');
    keywordEgg(text);
    $('letterInput').value = '';
    $('letterCharCount').textContent = '0/500';
    closePanels();
    fetchOrnaments(false);
  } catch {
    showErr('网络开小差了，检查一下再试。');
  } finally {
    btn.disabled = false; btn.textContent = '投进信箱';
  }
});

// ---------- cabin (owner enters with password to read letters) ----------
function cabinDotsSync() {
  const n = $('cabinPinInput').value.length;
  [...$('cabinDots').children].forEach((d, i) => d.classList.toggle('filled', i < n));
}
function openCabin() {
  mode = 'cabin';
  document.body.classList.remove('decorating');
  if (scene) scene.restoreDecorate();
  $('decoratePanel').classList.add('hidden');
  $('signPanel').classList.add('hidden');
  $('quizPanel').classList.add('hidden');
  $('letterPanel').classList.add('hidden');
  $('cabinInside').classList.add('hidden');
  $('actionBar').classList.add('hidden');
  $('cabinError').classList.add('hidden');
  $('cabinPinInput').value = '';
  cabinDotsSync();
  if (scene) scene.focusCabin();
  music.setDucked(true);
  setTimeout(() => {
    $('cabinPanel').classList.remove('hidden');
    setTimeout(() => $('cabinPinInput').focus({ preventScroll: true }), 320);
  }, 420); // let the camera push in first
}
function closeCabin() {
  $('cabinPinInput').value = '';
  cabinDotsSync();
  closePanels(); // hides cabin panels, restores orbit + action bar
}
$('cabinBtn').addEventListener('click', openCabin);
$('cabinCloseBtn').addEventListener('click', closeCabin);
$('cabinCancelBtn').addEventListener('click', closeCabin);
$('cabinLeaveBtn').addEventListener('click', closeCabin);
$('cabinLeaveBtn2').addEventListener('click', closeCabin);
$('cabinInside').addEventListener('click', (e) => {
  if (e.target === $('cabinInside')) closeCabin();
});

function formatLetterTime(iso) {
  return beijingTime(iso); // always Beijing time, wherever the phone is
}
function renderCabinLetters(letters) {
  const box = $('cabinLetters');
  box.textContent = '';
  const sorted = letters.slice().sort((a, b) =>
    String(b.createdAt).localeCompare(String(a.createdAt)));
  $('cabinInsideSub').textContent = sorted.length
    ? `壁炉边收着 ${sorted.length} 封信，点信封打开看`
    : '壁炉烧得正暖';
  if (!sorted.length) {
    const empty = document.createElement('div');
    empty.className = 'cabin-empty';
    empty.textContent = '桌上还没有信。把链接发给朋友，他们写的信会寄到这里 📮';
    box.appendChild(empty);
    return;
  }
  sorted.forEach((l) => {
    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'envelope';
    const top = document.createElement('div');
    top.className = 'envelope-top';
    const from = document.createElement('span');
    from.className = 'envelope-from';
    from.textContent = `✉️ ${l.anonymous || !l.name ? '一位神秘朋友' : l.name}`;
    const time = document.createElement('span');
    time.className = 'envelope-time';
    time.textContent = formatLetterTime(l.createdAt);
    top.appendChild(from); top.appendChild(time);
    const preview = document.createElement('div');
    preview.className = 'envelope-preview';
    preview.textContent = l.text; // textContent = XSS-safe
    const hint = document.createElement('div');
    hint.className = 'envelope-hint';
    hint.textContent = '点开读信';
    card.appendChild(top); card.appendChild(preview); card.appendChild(hint);
    card.addEventListener('click', () => {
      const open = card.classList.toggle('open');
      hint.textContent = open ? '点一下收起' : '点开读信';
      if (open && music.ctx && !music.muted) music.bell(88, music.ctx.currentTime, 0.1, 0.9);
    });
    box.appendChild(card);
  });
}

let cabinSubmitting = false;
async function submitCabinPin() {
  if (cabinSubmitting) return;
  const pin = $('cabinPinInput').value;
  const errEl = $('cabinError');
  if (pin.length !== 6) {
    errEl.textContent = '密码是六位数哦。';
    errEl.classList.remove('hidden');
    return;
  }
  cabinSubmitting = true;
  const btn = $('cabinEnterBtn');
  btn.disabled = true; btn.textContent = '正在开门…';
  try {
    const res = await fetch('/api/cabin/letters', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: pin }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      errEl.textContent = data.error || '门没打开，稍后再试。';
      errEl.classList.remove('hidden');
      const panel = $('cabinPanel');
      panel.classList.remove('shake'); void panel.offsetWidth; panel.classList.add('shake');
      if (navigator.vibrate) navigator.vibrate(60);
      $('cabinPinInput').value = '';
      cabinDotsSync();
      $('cabinPinInput').focus({ preventScroll: true });
      return;
    }
    errEl.classList.add('hidden');
    $('cabinPinInput').value = '';
    cabinDotsSync();
    $('cabinPanel').classList.add('hidden');
    renderCabinLetters(data.letters || []);
    $('cabinInside').classList.remove('hidden');
    if (music.ctx && !music.muted) music.chimeGliss(music.ctx.currentTime);
    toast('欢迎回家 🏠');
  } catch {
    errEl.textContent = '网络开小差了，检查一下再试。';
    errEl.classList.remove('hidden');
  } finally {
    cabinSubmitting = false;
    btn.disabled = false; btn.textContent = '开门进屋';
  }
}
$('cabinEnterBtn').addEventListener('click', submitCabinPin);
$('cabinPinInput').addEventListener('input', (e) => {
  e.target.value = e.target.value.replace(/\D/g, '').slice(0, 6);
  cabinDotsSync();
  $('cabinError').classList.add('hidden');
  if (e.target.value.length === 6) setTimeout(submitCabinPin, 180);
});
$('cabinPinInput').addEventListener('keydown', (e) => {
  if (e.key === 'Enter') submitCabinPin();
});

// ---------- ornament card ----------
function showCard(emoji, text, author, badge, meta) {
  $('cardOrnament').textContent = emoji;
  $('cardText').textContent = text;       // textContent = XSS-safe
  $('cardAuthor').textContent = author;
  const badgeEl = $('cardBadge');
  if (badge) {
    badgeEl.textContent = badge;
    badgeEl.classList.remove('hidden');
  } else {
    badgeEl.classList.add('hidden');
  }
  const metaEl = $('cardMeta');
  if (meta) {
    metaEl.textContent = meta;
    metaEl.classList.remove('hidden');
  } else {
    metaEl.classList.add('hidden');
  }
  $('cardPopup').classList.remove('hidden');
}
function beijingTime(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const parts = new Intl.DateTimeFormat('zh-CN', {
    timeZone: 'Asia/Shanghai', month: 'numeric', day: 'numeric',
    hour: '2-digit', minute: '2-digit', hour12: false,
  }).format(d);
  return parts.replace(/\//g, '月').replace(' ', '日 ');
}
$('cardClose').addEventListener('click', () => $('cardPopup').classList.add('hidden'));
$('cardPopup').addEventListener('click', (e) => {
  if (e.target === $('cardPopup')) $('cardPopup').classList.add('hidden');
});
function openOrnamentCard(id) {
  const o = ornamentData.get(id);
  if (!o) return;
  const who = o.anonymous || !o.name ? '一位神秘朋友' : o.name;
  const typeLabel = (ORNAMENT_TYPES.find((t) => t.key === o.type) || {}).label || '装饰';
  const colorLabel = (ORNAMENT_COLORS.find((c) => c.key === o.color) || {}).label || '';
  const when = beijingTime(o.createdAt);
  const meta = `${colorLabel}${typeLabel}` + (when ? ` · ${when} 挂上` : '');
  if (o.system) {
    showCard(typeEmoji(o.type), o.blessing || '圣诞快乐！',
      '— 圣诞老人', '🎅 圣诞老人挂的', meta);
  } else if (typeof o.score === 'number') {
    showCard(typeEmoji(o.type), `这个装饰是 ${who} 挂的`,
      `挂在${TIER_LABELS[o.score] || '树上'} · 想说的话在信箱里`,
      `🏅 ${who} · 答对 ${o.score} 题`, meta);
  } else {
    showCard(typeEmoji(o.type), `这个装饰是 ${who} 挂的`, '圣诞快乐！',
      `✨ ${who} 挂的`, meta);
  }
  if (music.ctx && !music.muted) music.bell(86, music.ctx.currentTime, 0.12, 1.0);
}

// ---------- mascot ----------
const MASCOT_LINES = [
  '圣诞快乐！答对 5 道以上才能挂装饰，分数越高挂得越高哦',
  '答得越好，装饰挂得越高，满分到树顶！',
  '树旁的红色信箱，点它可以写信',
  '信只有主人能看到，放心写',
  '摇一摇手机试试？',
  '树顶的星星，点它五下看看',
  '月亮今晚好亮，点一下试试',
  '长按圣诞树，有烛光哦',
  '键盘敲 merry 会下金币雨',
  '把树转快一点，会有惊喜',
];
let mascotIdx = 0, bubbleTimer = null;
$('mascot').addEventListener('click', () => {
  const m = $('mascot');
  m.classList.remove('hop'); void m.offsetWidth; m.classList.add('hop');
  const bubble = $('mascotBubble');
  bubble.textContent = MASCOT_LINES[mascotIdx % MASCOT_LINES.length];
  mascotIdx++;
  bubble.classList.remove('hidden');
  clearTimeout(bubbleTimer);
  bubbleTimer = setTimeout(() => bubble.classList.add('hidden'), 3200);
  if (music.ctx && !music.muted) music.bell(88, music.ctx.currentTime, 0.16, 1.1);
});

// ---------- pointer interaction ----------
const canvas = $('scene');
const pointers = new Map();
let downInfo = null;
let pinchDist = 0;
let lastAzTime = 0, azVel = 0;
let autoResumeTimer = null;
let longPressTimer = null;
let longPressed = false;
let starTaps = 0, starTapTimer = null;
let moonTapAt = 0;

function scheduleAutoRotateResume() {
  clearTimeout(autoResumeTimer);
  autoResumeTimer = setTimeout(() => {
    if (scene && mode === 'browse') scene.autoRotate = true;
  }, 6000);
}
function ndc(e) {
  return {
    x: (e.clientX / window.innerWidth) * 2 - 1,
    y: -(e.clientY / window.innerHeight) * 2 + 1,
  };
}

canvas.addEventListener('pointerdown', (e) => {
  try { canvas.setPointerCapture(e.pointerId); } catch { /* some in-app browsers throw */ }
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pointers.size === 2) {
    const [a, b] = [...pointers.values()];
    pinchDist = Math.hypot(a.x - b.x, a.y - b.y);
  }
  downInfo = { x: e.clientX, y: e.clientY, t: e.timeStamp, moved: 0 }; // event timestamp: immune to handler queue delay on janky phones
  longPressed = false;
  if (scene) scene.autoRotate = false;
  clearTimeout(autoResumeTimer);
  // Easter egg 7: long-press -> candlelight mode
  clearTimeout(longPressTimer);
  longPressTimer = setTimeout(() => {
    if (downInfo && downInfo.moved < 12 && entered && mode === 'browse' && scene) {
      longPressed = true;
      scene.setCandleMode(!scene.candleMode);
      findEgg('candle', scene.candleMode ? '🕯️ 烛光模式，晚安雪夜' : '💡 灯光恢复啦');
      if (navigator.vibrate) navigator.vibrate(30);
    }
  }, 720);
});

canvas.addEventListener('pointermove', (e) => {
  if (!pointers.has(e.pointerId) || !scene) return;
  const prev = pointers.get(e.pointerId);
  const dx = e.clientX - prev.x, dy = e.clientY - prev.y;
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (downInfo) downInfo.moved += Math.abs(dx) + Math.abs(dy);
  if (pointers.size === 2) {
    const [a, b] = [...pointers.values()];
    const d = Math.hypot(a.x - b.x, a.y - b.y);
    if (pinchDist > 0) scene.zoomBy(pinchDist / d);
    pinchDist = d;
    return;
  }
  if (downInfo && downInfo.moved > 6) {
    const dAz = -dx * 0.0052;
    scene.rotateBy(dAz, -dy * 0.0022);
    const now = performance.now();
    if (lastAzTime) {
      const inst = dAz / Math.max(1, now - lastAzTime) * 1000;
      azVel = azVel * 0.6 + inst * 0.4;
    }
    lastAzTime = now;
  }
});

function endPointer(e) {
  const wasDown = downInfo;
  pointers.delete(e.pointerId);
  clearTimeout(longPressTimer);
  if (pointers.size > 0) return;
  downInfo = null;
  scheduleAutoRotateResume();
  if (!scene || !entered || longPressed) return;

  const moved = wasDown ? wasDown.moved : 999;
  // fling / fast spin (Easter egg 6)
  if (moved > 30 && Math.abs(azVel) > 0.6) {
    scene.spinVel = azVel;
    if (Math.abs(azVel) > 2.7) {
      scene.snowAvalanche();
      findEgg('fastspin', '🌀 转太快啦，雪都飞起来了！');
    }
  }
  azVel = 0;
  if (moved > 18) return; // drag, not tap. No duration cap: input timestamps stretch badly on janky phones; long-press is handled separately.

  const { x, y } = ndc(e);
  const hit = scene.pick(x, y);
  if (mode === 'decorate') {
    if (hit.kind === 'tree') {
      quizPass = loadQuizPass();
      if (quizPass && hit.height > quizPass.maxHeight + 0.001) {
        toast(`你答对了 ${quizPass.score} 题，可以挂到${quizPass.tierLabel}。想挂更高，再答一次冲高分吧！`, 3400);
        return;
      }
      placement = { theta: hit.theta, height: hit.height, radius: hit.radius };
      refreshPreview();
      updatePlaceUI();
      if (music.ctx && !music.muted) music.bell(84, music.ctx.currentTime, 0.12, 0.9);
    } else if (hit.kind === 'ornament') {
      toast('那里已经有装饰啦，换个位置试试');
    } else if (hit.kind === 'mailbox') {
      toast('这是信箱 📮 先把装饰挂好，再来写信吧');
    } else if (hit.kind === 'cabin') {
      toast('这是zY的小屋 🏠 先把装饰挂好吧');
    }
    return;
  }
  if (mode !== 'browse') return;
  switch (hit.kind) {
    case 'ornament':
      openOrnamentCard(hit.id);
      break;
    case 'mailbox':
      openLetter();
      break;
    case 'cabin':
      openCabin();
      break;
    case 'star': {
      // Easter egg 1: tap star 5x
      starTaps++;
      clearTimeout(starTapTimer);
      starTapTimer = setTimeout(() => { starTaps = 0; }, 2200);
      scene.sparkleAt(0, 1.02, 0.3);
      if (music.ctx && !music.muted) music.bell(79 + starTaps * 2, music.ctx.currentTime, 0.18, 1.3);
      if (starTaps >= 5) {
        starTaps = 0;
        scene.fireworks();
        scene.rainbowWave();
        findEgg('star5', '⭐ 树顶星星被你点亮啦！');
      }
      break;
    }
    case 'moon': {
      // Easter egg 4: shooting star; tap moon again while it flies -> Santa blessing
      const now = Date.now();
      if (scene.shooting && now - moonTapAt < 2600) {
        showCard('🎅', '愿你许下的愿望，都在圣诞夜悄悄实现。', '— 圣诞老人');
        findEgg('moon', '🌙 流星听见你的愿望啦');
      } else {
        scene.shootingStar();
        findEgg('moon', '🌠 有流星！再点一下月亮试试');
      }
      moonTapAt = now;
      break;
    }
    case 'santa': {
      // Easter egg 5: tap Santa crossing the moon
      showCard('🎅', '被你抓到啦！今晚的礼物有你一份，圣诞快乐！', '— 赶路的圣诞老人');
      scene.goldenRain();
      findEgg('santa', '🦌 抓到圣诞老人啦！');
      break;
    }
    case 'mascot':
      // 3D yellow character: wave + same blessing bubble as the DOM mascot
      scene.characterWave();
      $('mascot').click();
      break;
    case 'tree':
      scene.sparkleAt(hit.theta, hit.height, hit.radius);
      break;
    default:
      break;
  }
}
canvas.addEventListener('pointerup', endPointer);
canvas.addEventListener('pointercancel', endPointer);
canvas.addEventListener('wheel', (e) => {
  if (!scene) return;
  e.preventDefault();
  scene.zoomBy(e.deltaY > 0 ? 1.09 : 0.92);
}, { passive: false });

// ---------- keyboard eggs ----------
let keyBuffer = '';
window.addEventListener('keydown', (e) => {
  if (!entered || !scene) return;
  const tag = (document.activeElement || {}).tagName;
  if (tag === 'TEXTAREA' || tag === 'INPUT') return;
  const k = e.key.toLowerCase();
  // Easter egg 2 (keyboard path): S -> snow avalanche
  if (k === 's') {
    scene.snowAvalanche();
    findEgg('shake', '❄️ 雪崩啦！树上的雪都掉下来了');
    return;
  }
  // Easter egg 3: type "merry" -> golden rain
  keyBuffer = (keyBuffer + k).slice(-5);
  if (keyBuffer === 'merry') {
    keyBuffer = '';
    scene.goldenRain();
    findEgg('merry', '✨ Merry Christmas！金币雨来啦');
  }
});

// Easter egg 2 (device path): shake
let lastShake = 0;
window.addEventListener('devicemotion', (e) => {
  if (!entered || !scene) return;
  const a = e.accelerationIncludingGravity;
  if (!a) return;
  const mag = Math.abs(a.x || 0) + Math.abs(a.y || 0) + Math.abs(a.z || 0);
  const now = Date.now();
  if (mag > 42 && now - lastShake > 3500) {
    lastShake = now;
    scene.snowAvalanche();
    findEgg('shake', '❄️ 摇出雪崩啦！');
    if (navigator.vibrate) navigator.vibrate([40, 60, 40]);
  }
});

// Easter egg 5 scheduling: Santa periodically crosses the moon
function scheduleSanta(delay) {
  setTimeout(() => {
    if (scene && entered) scene.launchSanta();
    scheduleSanta(100000 + Math.random() * 70000);
  }, delay);
}
