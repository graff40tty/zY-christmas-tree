(function () {
  var tokenInput = document.getElementById('token');
  var msg = document.getElementById('msg');
  var list = document.getElementById('list');
  var TYPE_LABEL = { ball:'彩球', star:'星星', bell:'铃铛', snowflake:'雪花', gift:'礼物盒', candy:'拐杖糖' };
  var COLOR_LABEL = { red:'圣诞红', gold:'香槟金', silver:'银白', blue:'冰蓝', pink:'樱粉', green:'松绿', purple:'紫晶', white:'珍珠白' };
  var tab = 'ornaments';
  var cache = { ornaments: [], letters: [] };

  function token() { return sessionStorage.getItem('xtree-admin') || ''; }
  function headers() { return { 'x-admin-token': token() }; }
  function fmtTime(iso) {
    return new Date(iso).toLocaleString('zh-CN', { hour12: false });
  }
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text; // textContent: XSS-safe
    return e;
  }
  function tag(parent, cls, label) {
    parent.appendChild(el('span', 'tag ' + cls, label));
  }

  function render() {
    document.getElementById('tabOrnaments').className = 'tab' + (tab === 'ornaments' ? ' active' : '');
    document.getElementById('tabLetters').className = 'tab' + (tab === 'letters' ? ' active' : '');
    document.getElementById('stats').textContent =
      '共 ' + cache.ornaments.length + ' 个装饰 · 信箱里 ' + cache.letters.length + ' 封信';
    list.textContent = '';
    if (tab === 'ornaments') renderOrnaments(); else renderLetters();
  }

  function renderOrnaments() {
    if (!cache.ornaments.length) { list.textContent = '还没有装饰。'; return; }
    cache.ornaments.slice().reverse().forEach(function (o) {
      var card = el('div', 'card');
      card.appendChild(el('div', 'meta',
        (TYPE_LABEL[o.type] || o.type) + ' · ' + (COLOR_LABEL[o.color] || o.color) +
        ' · 高度 ' + Math.round(o.height * 100) + '% · ' + fmtTime(o.createdAt)));
      var who = o.anonymous ? '一位神秘朋友' : (o.name || '');
      card.appendChild(el('div', 'text',
        o.system ? (o.blessing || '圣诞老人挂的欢迎装饰')
                 : ('由 ' + who + ' 挂上' + (o.blessing ? '（旧版祝福：' + o.blessing + '）' : ''))));
      var foot = el('div', 'foot');
      var tags = el('div');
      if (typeof o.score === 'number') tag(tags, 'score', '答对 ' + o.score + ' 题');
      tag(tags, 'anon', o.anonymous ? '匿名' : ('实名：' + (o.name || '')));
      if (o.system) tag(tags, 'sys', '系统欢迎');
      var del = el('button', 'danger', '删除'); del.type = 'button';
      del.addEventListener('click', function () {
        if (!confirm('确定删除这个装饰吗？')) return;
        fetch('/api/admin/ornaments/' + encodeURIComponent(o.id),
          { method: 'DELETE', headers: headers() })
          .then(function (r) { if (!r.ok) throw new Error('删除失败'); load(); })
          .catch(function (e) { msg.textContent = e.message; });
      });
      foot.appendChild(tags); foot.appendChild(del);
      card.appendChild(foot);
      list.appendChild(card);
    });
  }

  function renderLetters() {
    if (!cache.letters.length) { list.textContent = '信箱还是空的。'; return; }
    cache.letters.slice().reverse().forEach(function (l) {
      var card = el('div', 'card');
      card.appendChild(el('div', 'meta', '📮 ' + fmtTime(l.createdAt)));
      card.appendChild(el('div', 'text', l.text));
      var foot = el('div', 'foot');
      var tags = el('div');
      tag(tags, 'anon', l.anonymous ? '匿名' : ('实名：' + (l.name || '')));
      var del = el('button', 'danger', '删除'); del.type = 'button';
      del.addEventListener('click', function () {
        if (!confirm('确定删除这封信吗？')) return;
        fetch('/api/admin/letters/' + encodeURIComponent(l.id),
          { method: 'DELETE', headers: headers() })
          .then(function (r) { if (!r.ok) throw new Error('删除失败'); load(); })
          .catch(function (e) { msg.textContent = e.message; });
      });
      foot.appendChild(tags); foot.appendChild(del);
      card.appendChild(foot);
      list.appendChild(card);
    });
  }

  function fetchJson(path) {
    return fetch(path, { headers: headers(), cache: 'no-store' })
      .then(function (r) {
        if (r.status === 401) throw new Error('管理口令不正确。');
        if (r.status === 503) throw new Error('服务器还没配置 ADMIN_TOKEN。');
        if (!r.ok) throw new Error('加载失败（' + r.status + '）。');
        return r.json();
      });
  }

  function load() {
    msg.textContent = '';
    Promise.all([fetchJson('/api/admin/ornaments'), fetchJson('/api/admin/letters')])
      .then(function (results) {
        cache.ornaments = results[0].ornaments;
        cache.letters = results[1].letters;
        document.getElementById('tools').style.display = 'flex';
        document.getElementById('tabs').style.display = 'flex';
        render();
      })
      .catch(function (e) { msg.textContent = e.message; });
  }

  function download(format) {
    fetch('/api/admin/export?format=' + format, { headers: headers() })
      .then(function (r) { if (!r.ok) throw new Error('导出失败'); return r.blob(); })
      .then(function (blob) {
        var a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = 'christmas-tree-export.' + format;
        a.click();
        URL.revokeObjectURL(a.href);
      })
      .catch(function (e) { msg.textContent = e.message; });
  }

  document.getElementById('loginBtn').addEventListener('click', function () {
    sessionStorage.setItem('xtree-admin', tokenInput.value.trim());
    load();
  });
  tokenInput.addEventListener('keydown', function (e) {
    if (e.key === 'Enter') document.getElementById('loginBtn').click();
  });
  document.getElementById('refreshBtn').addEventListener('click', load);
  document.getElementById('exportJson').addEventListener('click', function () { download('json'); });
  document.getElementById('exportCsv').addEventListener('click', function () { download('csv'); });
  document.getElementById('tabOrnaments').addEventListener('click', function () { tab = 'ornaments'; render(); });
  document.getElementById('tabLetters').addEventListener('click', function () { tab = 'letters'; render(); });
  document.getElementById('logoutBtn').addEventListener('click', function () {
    sessionStorage.removeItem('xtree-admin');
    cache = { ornaments: [], letters: [] };
    list.textContent = '';
    document.getElementById('tools').style.display = 'none';
    document.getElementById('tabs').style.display = 'none';
  });
  if (token()) load();
})();
