/* 관리 화면. admin/server.py의 /api/…로 읽고 쓴다. 저장하면 서버가 build.py를 돌려 결과를 돌려준다. */
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
let S = { notices: [], games: [], events: [] };

// ---------- 서버와 주고받기 ----------
async function api(path, body, file) {
  const r = await fetch(path, {
    method: 'POST',
    headers: file ? { 'X-BPI': '1' } : { 'X-BPI': '1', 'Content-Type': 'application/json' },
    body: file || JSON.stringify(body),
  });
  const j = await r.json().catch(() => ({ error: '서버가 답하지 않습니다. 관리.cmd 창이 켜져 있는지 확인하세요.' }));
  if (!r.ok) throw new Error(j.error);
  return j;
}
async function load() { S = await (await fetch('/api/state')).json(); }

function status(text, ok, log) {
  const el = $('#status');
  el.hidden = false;
  el.className = `status ${ok ? 'ok' : 'err'}`;
  el.textContent = text;
  if (log) { const pre = document.createElement('pre'); pre.textContent = log; el.append(pre); }
}
function reportBuild(what, res) {
  if (res.build.ok) status(`${what} 저장했습니다. 사이트에 반영했습니다.`, true);
  else status(`${what} 저장했지만 사이트에 반영하지 못했습니다. 아래 틀린 곳을 고친 뒤 다시 저장하세요.`, false, res.build.log);
}
async function guard(fn) {
  try { await fn(); } catch (e) { status(e.message, false); }
}

// 파일 이름을 서버가 받는 모양(영문·한글·숫자·._-)으로 바꾼다
function safeName(name) {
  const dot = name.lastIndexOf('.');
  const base = name.slice(0, dot).replace(/[^A-Za-z0-9가-힣_-]+/g, '-').replace(/^-+|-+$/g, '') || 'image';
  return `${base}${name.slice(dot).toLowerCase()}`;
}
async function upload(folder, file) {
  const name = safeName(file.name);
  await api(`/api/upload?to=${encodeURIComponent(`${folder}/${name}`)}`, null, file);
  return name;
}

// ---------- 탭 ----------
function showTab() {
  const tab = (location.hash || '#notice').slice(1);
  $$('.pane').forEach(p => { p.hidden = p.id !== `tab-${tab}`; });
  $$('.tabs a').forEach(a => a.toggleAttribute('aria-current', a.dataset.tab === tab));
}
addEventListener('hashchange', showTab);

function listItems(ul, items, current, onPick) {
  ul.replaceChildren(...items.map(it => {
    const li = document.createElement('li');
    const b = document.createElement('button');
    b.type = 'button';
    b.innerHTML = `<small></small><span></span>`;
    b.firstChild.textContent = it.small;
    b.lastChild.textContent = it.label;
    if (it.id === current) b.setAttribute('aria-current', 'true');
    b.addEventListener('click', () => onPick(it.id));
    li.append(b);
    return li;
  }));
}

// ---------- 공지 ----------
let notice = null;
const nf = $('#notice-form'), N = nf.elements;   // form.title·form.id는 입력칸이 아니라 속성이라 elements로 읽는다
function showNotice(id) {
  notice = id;
  const n = S.notices.find(x => x.id === id) || { title: '', body: '' };
  N.date.value = id ? id.slice(0, 10) : new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
  N.date.disabled = Boolean(id);
  N.title.value = n.title;
  N.body.value = n.body;
  $('#notice-heading').textContent = id ? `공지 고치기 · ${id}` : '새 공지';
  $('#notice-delete').hidden = $('#notice-view').hidden = !id;
  $('#notice-view').href = `/notice/${id}/index.html`;
  $('#notice-image-btn').classList.toggle('off', !id);
  $('#notice-image').disabled = !id;
  $('#notice-image-hint').hidden = Boolean(id);
  listItems($('#notice-list'), S.notices.map(x => ({ id: x.id, small: x.id, label: x.title })), id, showNotice);
  preview();
}
let previewTimer;
function preview() {
  clearTimeout(previewTimer);
  previewTimer = setTimeout(() => guard(async () => {
    const { html } = await api('/api/preview', { md: N.body.value });
    const box = $('#notice-preview');
    box.innerHTML = html;
    // 공지 폴더 안의 그림은 그 폴더 기준으로 보여 준다
    box.querySelectorAll('img').forEach(img => {
      const src = img.getAttribute('src');
      if (notice && !/^(https?:|\/)/.test(src)) img.src = `/notice/${notice}/${src}`;
    });
  }), 250);
}
N.body.addEventListener('input', preview);
nf.addEventListener('submit', e => {
  e.preventDefault();
  guard(async () => {
    const res = await api('/api/notice', { id: notice, date: N.date.value, title: N.title.value, body: N.body.value });
    await load();
    showNotice(res.id);
    reportBuild('공지를', res);
  });
});
$('#notice-new').addEventListener('click', () => showNotice(null));
$('#notice-delete').addEventListener('click', () => guard(async () => {
  if (!confirm('이 공지를 지울까요? 파일은 _휴지통 폴더로 옮겨집니다.')) return;
  const res = await api('/api/delete', { kind: 'notice', id: notice });
  await load();
  showNotice(null);
  reportBuild('삭제를', res);
}));
$('#notice-image').addEventListener('change', e => guard(async () => {
  const file = e.target.files[0];
  if (!file) return;
  const name = await upload(`notice/${notice}`, file);
  const t = N.body, at = t.selectionStart;
  t.setRangeText(`\n![그림 설명](${name})\n`, at, t.selectionEnd, 'end');
  e.target.value = '';
  preview();
  status(`${name}을 올렸습니다. 그림 설명을 고친 뒤 저장하세요.`, true);
}));

// ---------- 게임 ----------
let game = null, gameData = {};
const gf = $('#game-form'), G = gf.elements;
const ROWS = {
  links: { box: '#game-links', fields: [['label', '이름 (예: Steam)'], ['url', '주소']] },
  developers: { box: '#game-devs', fields: [['name', '이름'], ['affiliation', '소속'], ['part', '파트'], ['email', '메일']] },
};
function addRow(key, item = {}) {
  const row = document.createElement('div');
  row.className = 'row item';
  for (const [k, ph] of ROWS[key].fields) {
    const input = document.createElement('input');
    input.name = k; input.placeholder = ph; input.value = item[k] || '';
    input.className = 'grow';
    row.append(input);
  }
  row.append(removeButton(row));
  $(ROWS[key].box).append(row);
}
function removeButton(row) {
  const b = document.createElement('button');
  b.type = 'button'; b.className = 'btn'; b.textContent = '빼기';
  b.addEventListener('click', () => row.remove());
  return b;
}
function readRows(key) {
  return $$('.item', $(ROWS[key].box)).map(r => Object.fromEntries($$('input', r).map(i => [i.name, i.value])));
}
function addShot(shot) {
  const row = document.createElement('div');
  row.className = 'row item shot';
  row.dataset.src = shot.src;
  row.innerHTML = '<img alt=""><input class="grow" placeholder="그림 설명 (예: 첫 스테이지 화면)">';
  $('img', row).src = `/games/${game}/${shot.src}`;
  $('input', row).value = shot.alt || '';
  row.append(removeButton(row));
  $('#game-shots').append(row);
}
function setImage(field, folder, value) {
  field.dataset.value = value || '';
  const img = $('img', field);
  img.hidden = !value;
  if (value) img.src = `/${folder}/${value}`;
}
function showGame(id) {
  game = id;
  const g = S.games.find(x => x.id === id);
  gameData = g ? structuredClone(g.data) : {};
  const d = gameData;
  G.id.value = id || ''; G.id.readOnly = Boolean(id);
  for (const k of ['title', 'team', 'summary', 'video']) G[k].value = d[k] || '';
  G.genre.value = (d.genre || []).join(', ');
  G.platforms.value = (d.platforms || []).join(', ');
  $('#game-events').replaceChildren(...S.events.map(ev => check('events', ev.id, `제${Number(ev.id)}회`, (d.events || []).includes(ev.id))));
  $$('.image-field', gf).forEach(f => setImage(f, `games/${id}`, d[f.dataset.key]));
  $('#game-shots').replaceChildren(); (d.shots || []).forEach(addShot);
  for (const key of Object.keys(ROWS)) { $(ROWS[key].box).replaceChildren(); (d[key] || []).forEach(it => addRow(key, it)); }
  $('#game-heading').textContent = id ? `게임 고치기 · ${d.title || id}` : '새 게임';
  $('#game-delete').hidden = $('#game-view').hidden = !id;
  $('#game-view').href = `/games/${id}/index.html`;
  $$('input[type=file]', gf).forEach(i => { i.disabled = !id; i.closest('.btn').classList.toggle('off', !id); });
  $('#game-image-hint').hidden = Boolean(id);
  listItems($('#game-list'), S.games.map(x => ({ id: x.id, small: x.id, label: x.data.title || '(이름 없음)' })), id, showGame);
}
function check(name, value, label, on) {
  const l = document.createElement('label');
  l.innerHTML = `<input type="checkbox" name="${name}"> <span></span>`;
  l.firstChild.value = value; l.firstChild.checked = on;
  l.lastChild.textContent = label;
  return l;
}
const list = s => s.split(',').map(x => x.trim()).filter(Boolean);
gf.addEventListener('submit', e => {
  e.preventDefault();
  guard(async () => {
    const d = { ...gameData };   // 화면에 없는 값은 그대로 둔다
    for (const k of ['title', 'team', 'summary', 'video']) d[k] = G[k].value;
    d.genre = list(G.genre.value);
    d.platforms = list(G.platforms.value);
    d.events = $$('#game-events input:checked').map(i => i.value);
    $$('.image-field', gf).forEach(f => { d[f.dataset.key] = f.dataset.value; });
    d.shots = $$('#game-shots .shot').map(r => ({ src: r.dataset.src, alt: $('input', r).value }));
    for (const key of Object.keys(ROWS)) d[key] = readRows(key);
    const res = await api('/api/game', { id: G.id.value.trim(), new: !game, data: d });
    await load();
    showGame(res.id);
    reportBuild('게임을', res);
  });
});
$('#game-new').addEventListener('click', () => showGame(null));
$('#game-link-add').addEventListener('click', () => addRow('links'));
$('#game-dev-add').addEventListener('click', () => addRow('developers'));
$('#game-delete').addEventListener('click', () => guard(async () => {
  if (!confirm('이 게임을 지울까요? 폴더는 _휴지통으로 옮겨집니다.')) return;
  const res = await api('/api/delete', { kind: 'game', id: game });
  await load();
  showGame(null);
  reportBuild('삭제를', res);
}));
$('#game-shot-add').addEventListener('change', e => guard(async () => {
  for (const file of e.target.files) addShot({ src: `img/${await upload(`games/${game}/img`, file)}`, alt: '' });
  e.target.value = '';
  status('그림을 올렸습니다. 설명을 적고 저장하세요.', true);
}));

// ---------- 다음 행사 ----------
let round = null, eventExtra = {};
const ef = $('#event-form'), E = ef.elements;
const EVENT_KEYS = ['회차', '날짜', '시작', '끝', '제목', '부제', '장소', '장소 상세', '주소', '지도', '참가비', '신청', '신청 마감', '포스터', '전시작', '요약'];
function parseMd(text) {
  const m = text.replace(/\r\n/g, '\n').match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
  const meta = {};
  if (!m) return { meta, body: text };
  for (const line of m[1].split('\n')) {
    const i = line.indexOf(':');
    if (i > 0) meta[line.slice(0, i).trim()] = line.slice(i + 1).trim();
  }
  return { meta, body: m[2] };
}
function showEvent(id) {
  const open = S.events.filter(x => !x.frozen);
  round = id || (open.length ? open[open.length - 1].id : null);
  $('#event-empty').hidden = Boolean(round);
  $('#event-fields').hidden = !round;
  listItems($('#event-list'), open.map(x => ({ id: x.id, small: `제${Number(x.id)}회`, label: parseMd(x.text).meta['날짜'] === '미정' ? '일정 미정' : parseMd(x.text).meta['날짜'] || '' })), round, showEvent);
  if (!round) return;
  const ev = S.events.find(x => x.id === round);
  const { meta, body } = parseMd(ev.text);
  eventExtra = Object.fromEntries(Object.entries(meta).filter(([k]) => !EVENT_KEYS.includes(k)));
  for (const k of EVENT_KEYS) if (E[k] && E[k].type !== 'file') E[k].value = meta[k] || '';
  const [dday, dtime] = (meta['신청 마감'] || '').split(' ');
  E.마감날짜.value = dday || ''; E.마감시각.value = dtime || '';
  setImage($('.image-field', ef), `events/${round}`, meta['포스터']);
  const picked = list(meta['전시작'] || '');
  $('#event-games').replaceChildren(...S.games.map(g => check('games', g.id, g.data.title || g.id, picked.includes(g.id))));
  E.body.value = body.trim();
  E.tbd.checked = meta['날짜'] === '미정';
  applyTbd();
  $('#event-heading').textContent = `다음 행사 · 제${Number(round)}회`;
  $('#event-record-note').hidden = !ev.record;
  $('#event-preview').src = '/events/next/index.html';
}
/* 일정 미정: 날짜·시간·신청 칸을 잠그고, 장소와 참가비는 빈칸을 허용한다(build.py와 같은 규칙) */
const TBD_LOCK = ['날짜', '시작', '끝', '마감날짜', '마감시각', '신청'];
function applyTbd() {
  const on = E.tbd.checked;
  TBD_LOCK.forEach(k => { E[k].disabled = on; });
  ['날짜', '시작', '끝', '장소', '참가비'].forEach(k => { E[k].required = !on; });
  $('#event-tbd-hint').hidden = !on;
}
E.tbd.addEventListener('change', applyTbd);
ef.addEventListener('submit', e => {
  e.preventDefault();
  guard(async () => {
    const meta = {};
    for (const k of EVENT_KEYS) if (E[k] && E[k].type !== 'file') meta[k] = E[k].value.trim();
    meta['신청 마감'] = [E.마감날짜.value, E.마감시각.value].filter(Boolean).join(' ');
    if (E.tbd.checked) Object.assign(meta, { 날짜: '미정', 시작: '', 끝: '', 신청: '', '신청 마감': '' });
    meta['포스터'] = $('.image-field', ef).dataset.value;
    meta['전시작'] = $$('#event-games input:checked').map(i => i.value).join(', ');
    const lines = [...EVENT_KEYS, ...Object.keys(eventExtra)].map(k => `${k}: ${meta[k] ?? eventExtra[k] ?? ''}`);
    const res = await api('/api/event', { id: round, text: `---\n${lines.join('\n')}\n---\n${E.body.value.trim()}\n` });
    await load();
    showEvent(res.id);
    reportBuild('다음 행사를', res);
  });
});
$('#event-new').addEventListener('click', () => guard(async () => {
  const next = String(Math.max(0, ...S.events.map(x => Number(x.id))) + 1).padStart(2, '0');
  if (!confirm(`제${Number(next)}회를 새로 만들까요?`)) return;
  const res = await api('/api/event', { id: next, new: true });
  await load();
  showEvent(res.id);
  reportBuild(`제${Number(next)}회를`, res);
}));

// ---------- 그림 칸(포스터, 표지) ----------
$$('.image-field').forEach(field => {
  const folder = () => (field.closest('#event-form') ? `events/${round}` : `games/${game}/img`);
  const prefix = () => (field.closest('#event-form') ? '' : 'img/');
  $('input[type=file]', field).addEventListener('change', e => guard(async () => {
    const file = e.target.files[0];
    if (!file) return;
    const name = await upload(folder(), file);
    setImage(field, folder().replace(/\/img$/, ''), prefix() + name);
    e.target.value = '';
    status('그림을 올렸습니다. 저장해야 페이지에 반영됩니다.', true);
  }));
  $('[data-clear]', field).addEventListener('click', () => setImage(field, '', ''));
});

// ---------- 확인 ----------
$('#build-run').addEventListener('click', () => guard(async () => {
  const { build } = await api('/api/build', {});
  $('#build-log').textContent = build.log;
  status(build.ok ? '사이트를 다시 만들었습니다.' : '틀린 곳이 있어 사이트를 만들지 못했습니다.', build.ok, build.ok ? '' : build.log);
}));

guard(async () => {
  await load();
  showNotice(null);
  showGame(null);
  showEvent(null);
  showTab();
});
