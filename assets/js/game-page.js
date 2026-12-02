/* 게임 상세를 assets/data/games.js의 값으로 그린다. 게임 목록은 첫 화면의 게임 보기(assets/js/games.js)가 맡는다.
   body의 data-game은 그릴 게임의 id, data-root는 사이트 루트(assets/, games/, events/가 있는 폴더)까지의 경로다. */
(function () {
  var games = window.BPI_GAMES || [], events = window.BPI_EVENTS || {};
  var root = document.body.dataset.root || '';

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  function link(cls, href, text, newTab) {
    var a = el('a', cls, text);
    a.href = href;
    if (newTab) {
      a.target = '_blank';
      a.rel = 'noopener';
      a.appendChild(el('span', 'sr-only', ' (새 창)'));
    }
    return a;
  }

  /* 게임 상세 */
  var head = document.getElementById('game-head');
  if (head) {
    head.textContent = '';   // 빌드가 검색 로봇용으로 넣어 둔 머리를 지우고 다시 그린다
    var id = document.body.dataset.game;
    var g = games.filter(function (x) { return x.id === id; })[0];
    var listUrl = root + 'index.html#games';
    var body = document.getElementById('game-body');

    if (!g) {
      var none = el('div');
      none.appendChild(el('h1', '', '게임을 찾을 수 없음'));
      var p = el('p', 'lead', '주소가 바뀌었거나 목록에서 내려간 게임입니다. ');
      p.appendChild(link('', listUrl, '게임 목록 보기'));
      none.appendChild(p);
      head.appendChild(none);
      body.hidden = true;
      return;
    }

    document.title = g.title + ' · 게임 · 블루프린트 인디즈(BluePrint Indiez, BPI)';
    var youtube = g.video && g.video.match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|embed\/|shorts\/))([\w-]{11})/);

    // 링크 아이콘: 16×16, 글자색을 따른다. 주소의 호스트로 고르고 모르는 곳은 지구본
    var ICONS = {
      globe: '<g fill="none" stroke="currentColor" stroke-width="1.3"><circle cx="8" cy="8" r="6.3"/><ellipse cx="8" cy="8" rx="2.8" ry="6.3"/><path d="M1.7 8h12.6"/></g>',
      steam: '<path transform="scale(.6667)" fill="currentColor" d="M11.979 0C5.678 0 .511 4.86.022 11.037l6.432 2.658c.545-.371 1.203-.59 1.912-.59.063 0 .125.004.188.006l2.861-4.142V8.91c0-2.495 2.028-4.524 4.524-4.524 2.494 0 4.524 2.031 4.524 4.527s-2.03 4.525-4.524 4.525h-.105l-4.076 2.911c0 .052.004.105.004.159 0 1.875-1.515 3.396-3.39 3.396-1.635 0-3.016-1.173-3.331-2.727L.436 15.27C1.862 20.307 6.486 24 11.979 24c6.627 0 11.999-5.373 11.999-12S18.605 0 11.979 0zM7.54 18.21l-1.473-.61c.262.543.714.999 1.314 1.25 1.297.539 2.793-.076 3.332-1.375.263-.63.264-1.319.005-1.949s-.75-1.121-1.377-1.383c-.624-.26-1.29-.249-1.878-.03l1.523.63c.956.4 1.409 1.5 1.009 2.455-.397.957-1.497 1.41-2.454 1.012H7.54zm11.415-9.303c0-1.662-1.353-3.015-3.015-3.015-1.665 0-3.015 1.353-3.015 3.015 0 1.665 1.35 3.015 3.015 3.015 1.663 0 3.015-1.35 3.015-3.015zm-5.273-.005c0-1.252 1.013-2.266 2.265-2.266 1.249 0 2.266 1.014 2.266 2.266 0 1.251-1.017 2.265-2.266 2.265-1.253 0-2.265-1.014-2.265-2.265z"/>',
      store: '<g fill="none" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round"><path d="M2.8 5.6h10.4l-.8 8H3.6z"/><path d="M5.7 5.6V4.5a2.3 2.3 0 0 1 4.6 0v1.1"/></g>',
      x: '<path fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" d="M3.2 3.2l9.6 9.6M12.8 3.2l-9.6 9.6"/>',
      youtube: '<path fill="currentColor" fill-rule="evenodd" d="M3.5 3.5h9A2.5 2.5 0 0 1 15 6v4a2.5 2.5 0 0 1-2.5 2.5h-9A2.5 2.5 0 0 1 1 10V6a2.5 2.5 0 0 1 2.5-2.5zM6.6 5.7v4.6L10.6 8z"/>',
      instagram: '<g fill="none" stroke="currentColor" stroke-width="1.3"><rect x="2.2" y="2.2" width="11.6" height="11.6" rx="3.4"/><circle cx="8" cy="8" r="2.7"/></g><circle cx="11.5" cy="4.5" r=".8" fill="currentColor"/>',
      discord: '<path fill="currentColor" fill-rule="evenodd" d="M4.2 3.6C5.4 3.1 6.6 2.9 8 2.9s2.6.2 3.8.7c1.5 2.1 2.3 4.6 2.2 7.6-1.2.9-2.4 1.5-3.6 1.8l-.8-1.3c-1 .3-2.2.3-3.2 0l-.8 1.3c-1.2-.3-2.4-.9-3.6-1.8-.1-3 .7-5.5 2.2-7.6zM6.1 9.9c.7 0 1.2-.6 1.2-1.4S6.8 7.1 6.1 7.1 4.9 7.7 4.9 8.5s.5 1.4 1.2 1.4zm3.8 0c.7 0 1.2-.6 1.2-1.4s-.5-1.4-1.2-1.4-1.2.6-1.2 1.4.5 1.4 1.2 1.4z"/>',
      facebook: '<path fill="currentColor" d="M9.2 14V8.7h1.8l.3-2.1H9.2V5.3c0-.6.2-1 1-1h1.2V2.4c-.2 0-.9-.1-1.7-.1-1.7 0-2.8 1-2.8 2.9v1.4H5v2.1h1.9V14z"/>',
      twitch: '<path fill="currentColor" fill-rule="evenodd" d="M3.5 1.5L2 4.5V13h3v2h2l2-2h2.5L14 10.5v-9zM12.5 9.8l-1.7 1.7H8L6.5 13v-1.5H4V3h8.5zM10.5 5v3.5H9.2V5zM7.5 5v3.5H6.2V5z"/>'
    };
    var HOSTS = [
      [/(^|\.)(x|twitter)\.com$/, 'x'], [/(^|\.)(youtube\.com|youtu\.be)$/, 'youtube'], [/(^|\.)instagram\.com$/, 'instagram'],
      [/(^|\.)discord\.(gg|com)$/, 'discord'], [/(^|\.)facebook\.com$/, 'facebook'], [/(^|\.)twitch\.tv$/, 'twitch'],
      [/(^|\.)steampowered\.com$/, 'steam'], [/(^|\.)(itch\.io|onstove\.com|play\.google\.com|apps\.apple\.com)$/, 'store']
    ];
    // 링크 줄: 아이콘, 이름, 오른쪽에 가는 곳의 주소
    var linkRows = function (list) {
      var ul = el('ul', 'link-rows');
      list.forEach(function (l) {
        var li = el('li'), a = link('', l.url, '', true), host = l.url, icon = 'globe';
        try { host = new URL(l.url).hostname.replace(/^www\./, ''); } catch (e) { /* 주소 모양이 아니면 적힌 그대로 보인다 */ }
        HOSTS.forEach(function (h) { if (h[0].test(host)) icon = h[1]; });
        var svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        svg.setAttribute('viewBox', '0 0 16 16');
        svg.setAttribute('aria-hidden', 'true');
        svg.innerHTML = ICONS[icon];
        a.insertBefore(el('span', 'link-where', host), a.firstChild);
        a.insertBefore(el('span', 'link-label', l.label), a.firstChild);
        a.insertBefore(svg, a.firstChild);
        li.appendChild(a);
        ul.appendChild(li);
      });
      return ul;
    };

    /* 머리. 왼쪽: 큰 그림 자리와 그 밑의 작은 그림 줄. 오른쪽: 이름, 팀, 한 줄 소개, 항목 나열, 게임 공식 링크.
       작은 그림 줄에는 영상(있으면), 표지, 화면 그림이 차례로 놓인다. 한 번에 넷이 보이고 옆으로 넘긴다. 누른 것이 큰 그림 자리에 나온다 */
    var media = el('div', 'game-media'), stage = el('div', 'game-cover');
    var items = (g.shots || []).map(function (s) { return { src: root + s.src, alt: s.alt }; });
    if (g.cover) items.unshift({ src: root + g.cover, alt: g.title + ' 표지' });
    if (youtube) items.unshift({ video: 'https://www.youtube-nocookie.com/embed/' + youtube[1], src: g.cover && root + g.cover, alt: g.title + ' 소개 영상' });
    var thumbs = [];
    var show = function (i) {
      var it = items[i], node;
      if (it.video) {
        node = el('iframe');
        node.src = it.video;
        node.title = it.alt;
        node.allow = 'accelerometer; clipboard-write; encrypted-media; gyroscope; picture-in-picture';
        node.allowFullscreen = true;
      } else {
        node = el('img');
        node.src = it.src;
        node.alt = it.alt;
      }
      stage.replaceChildren(node);
      thumbs.forEach(function (b, n) { b.setAttribute('aria-pressed', n === i); });
    };
    media.appendChild(stage);
    if (!items.length) {
      stage.textContent = Array.from(g.title)[0];
      stage.setAttribute('aria-hidden', 'true');
    }
    if (items.length > 1) {
      var strip = el('div', 'shots'), row = el('div', 'shots-row');
      items.forEach(function (it, i) {
        var b = el('button'), pic = it.src ? el('img') : el('span', 'shot-video', '영상');
        b.type = 'button';
        if (it.src) { pic.src = it.src; pic.alt = it.alt + ' 보기'; }
        if (it.video && it.src) b.className = 'is-video';
        b.appendChild(pic);
        b.addEventListener('click', function () { show(i); });
        thumbs.push(b);
        strip.appendChild(b);
      });
      row.appendChild(strip);
      // 넷보다 많으면 양옆에 넘기는 단추. 끝에 닿은 쪽은 꺼진다
      if (items.length > 4) {
        var arrows = [-1, 1].map(function (dir) {
          var b = el('button', 'shots-nav ' + (dir < 0 ? 'prev' : 'next'));
          b.type = 'button';
          b.setAttribute('aria-label', dir < 0 ? '앞 그림들' : '다음 그림들');
          b.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + (dir < 0 ? 'M15 5l-7 7 7 7' : 'M9 5l7 7-7 7') + '"/></svg>';
          b.addEventListener('click', function () { strip.scrollBy({ left: dir * strip.clientWidth, behavior: 'smooth' }); });
          row.appendChild(b);
          return b;
        });
        var sync = function () {
          arrows[0].disabled = strip.scrollLeft < 2;
          arrows[1].disabled = strip.scrollLeft > strip.scrollWidth - strip.clientWidth - 2;
        };
        strip.addEventListener('scroll', sync, { passive: true });
        addEventListener('resize', sync);
        requestAnimationFrame(sync);
      }
      media.appendChild(row);
    }
    if (items.length) show(0);
    head.appendChild(media);
    var panel = el('div', 'game-panel');
    panel.appendChild(el('h1', '', g.title));
    panel.appendChild(el('p', 'game-team', g.team));
    panel.appendChild(el('p', 'lead', g.summary));

    // 항목 나열: 항목 이름 옆에 값이 태그로 놓인다. 값이 없는 항목은 그리지 않는다. 전시 태그는 그 회차로 가는 링크다
    var facts = el('dl', 'game-facts');
    var fact = function (label, values) {
      if (!values || !values.length) return;
      var div = el('div'), dd = el('dd');
      values.forEach(function (v) { dd.appendChild(typeof v === 'string' ? el('span', 'tag', v) : v); });
      div.appendChild(el('dt', '', label));
      div.appendChild(dd);
      facts.appendChild(div);
    };
    fact('장르', g.genre);
    fact('플랫폼', g.platforms);
    fact('전시', g.events.slice().sort().map(function (k) { return link('tag', root + events[k].url, events[k].name); }));
    panel.appendChild(facts);

    var links = (g.links || []).slice();
    if (g.video && !youtube) links.push({ label: '소개 영상', url: g.video });
    if (links.length) panel.appendChild(linkRows(links));
    head.appendChild(panel);

    var section = function (key, title, cls) {
      var s = el('section', cls || ''), h = el('h2', 'h2', title), hd = el('div', 'sec-head');
      s.id = key;
      h.id = key + '-title';
      s.setAttribute('aria-labelledby', h.id);
      hd.appendChild(h);
      s.appendChild(hd);
      body.appendChild(s);
      return s;
    };

    /* 개발자 정보: 한 단계 밝은 면. 팀 이름 아래 이름, 소속, 파트, 이메일 표. 개발자를 적지 않았으면 구역을 그리지 않는다 */
    if (g.developers && g.developers.length) {
      var devSec = section('team', '개발자 정보', 'team-panel');
      devSec.appendChild(el('h3', 'team-name', g.team));
      var table = el('table', 'table dev-table'), thead = el('thead'), hr = el('tr'), tbody = el('tbody');
      ['이름', '소속', '파트', '이메일'].forEach(function (t) { var th = el('th', '', t); th.scope = 'col'; hr.appendChild(th); });
      thead.appendChild(hr);
      g.developers.forEach(function (d) {
        var tr = el('tr'), th = el('th', '', d.name), mail = el('td');
        th.scope = 'row';
        if (d.email) mail.appendChild(link('', 'mailto:' + d.email, d.email));
        tr.appendChild(th);
        tr.appendChild(el('td', '', d.affiliation || ''));
        tr.appendChild(el('td', '', d.part || ''));
        tr.appendChild(mail);
        tbody.appendChild(tr);
      });
      table.appendChild(thead);
      table.appendChild(tbody);
      devSec.appendChild(table);
    }

    var back = el('div', 'cta-row');
    back.appendChild(link('btn btn-alt', listUrl, '게임 목록'));
    body.appendChild(back);
  }
})();
