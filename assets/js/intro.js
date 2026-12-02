/* 소개와 게임 보기를 한 캐비닛으로 오간다. 소개: 화면에 로고를 띄우고, 스크롤에 맞춰 캐비닛을 돌리며 아랫몸 문을 열고 문 안쪽 도면으로 시선을 옮긴다 */
(function () {
  const S = CabinetScreen;
  const canvas = document.querySelector('.cab canvas'), cab = Cabinet(canvas);
  const games = Games(cab, canvas);
  let view = 'intro';
  const narrow = matchMedia('(max-width: 820px)');
  const SANS = '"IBM Plex Sans KR", "Malgun Gothic", sans-serif', MONO = '"JetBrains Mono", monospace';

  const logoReady = S.load('assets/img/BPI_무배경.svg');
  const showLogo = () => logoReady.then(logo => {
    if (view !== 'intro') return;
    cab.screen.draw((ctx, w, h) => {
      ctx.fillStyle = '#12233a'; ctx.fillRect(0, 0, w, h);
      /* 로고는 화면 폭에 차게. 파일 아래쪽 빈 여백(전체 높이의 20%)을 빼고 세로 가운데를 잡는다 */
      const lw = w * 0.92, lh = lw * logo.height / logo.width;
      ctx.drawImage(logo, (w - lw) / 2, (h - lh * 0.8) / 2, lw, lh);
    });
    S.powerOn(cab);
  });

  /* 문 안쪽 면: 도면 격자 위에 표제, 로고, 로그라인, 설명, 캐비닛 선 그림 */
  const fonts = document.fonts ? Promise.all([document.fonts.load('700 45px ' + SANS), document.fonts.load('500 22px ' + MONO)]).catch(() => {}) : Promise.resolve();
  Promise.all([logoReady, S.load('assets/img/cabinet-wire.png'), fonts]).then(([logo, wire]) => cab.doorArt((c, w, h) => {
    c.fillStyle = '#23466a'; c.fillRect(0, 0, w, h);
    for (let i = 0; i <= h; i += 32) {
      c.fillStyle = i % 160 ? 'rgba(166,232,235,.06)' : 'rgba(166,232,235,.16)';
      c.fillRect(i, 0, 1, h); c.fillRect(0, i, w, 1);
    }
    const m = 36, line = 'rgba(238,240,233,.32)';
    c.strokeStyle = line; c.lineWidth = 2;
    c.beginPath();
    c.moveTo(m, m); c.lineTo(w - m, m); c.lineTo(w - m, h - m - 48);
    c.quadraticCurveTo(w - m, h - m, w - m - 48, h - m); c.lineTo(m, h - m); c.closePath();
    c.moveTo(m, m + 64); c.lineTo(w - m, m + 64);
    c.moveTo(m, h - m - 64); c.lineTo(w - m, h - m - 64);
    c.stroke();

    c.fillStyle = '#a6e8eb'; c.textBaseline = 'middle'; c.font = '500 22px ' + MONO;
    c.fillText('BLUEPRINT INDIEZ', m + 28, m + 33);
    c.fillText('EACH GAME. TOGETHER.', m + 28, h - m - 31);
    c.fillText('BPI CONNECTED · BUSAN·ULSAN·GYEONGNAM', 72, 150);
    c.textAlign = 'right'; c.fillText('indiez.org', w - m - 28, m + 33); c.textAlign = 'left';
    c.fillRect(w - m - 60, h - m - 40, 16, 16);

    c.drawImage(logo, 72, 184, 640, 640 * logo.height / logo.width);
    const wh = 500, ww = wh * wire.width / wire.height;
    c.drawImage(wire, w - m - 24 - ww, h - m - 88 - wh, ww, wh);

    /* 로그라인: 성장, 게임개발자, 커뮤니티만 2배. 글자 밑선을 맞춘다 */
    c.textBaseline = 'alphabetic'; c.fillStyle = '#eef0e9';
    [[['함께 ', 0], ['성장', 1], ['하는', 0]], [['게임개발자', 1], ['의 ', 0], ['커뮤니티', 1]]].forEach((parts, row) => {
      let x = 72;
      parts.forEach(([text, big]) => {
        c.font = `700 ${big ? 48 : 24}px ${SANS}`;
        c.fillText(text, x, 610 + row * 64);
        x += c.measureText(text).width;
      });
    });
    c.fillStyle = '#d5dce4'; c.font = '400 24px ' + SANS;
    ['부산·울산·경남을 거점으로,', '다양한 개발자가 각자의 작업을', '공유하고 함께 만들어 가는', '게임 커뮤니티입니다.'].forEach((t, i) => c.fillText(t, 72, 742 + i * 38));
  }));

  const lerp = (a, b, t) => a + (b - a) * t;
  const smooth = t => t * t * (3 - 2 * t);
  const DEG = Math.PI / 180;
  const foot = document.querySelector('.foot');
  const update = () => {
    /* 바닥글이 올라오면 캔버스를 그만큼 줄여 캐비닛을 바닥글 위 칸에 다시 맞춘다. 바닥글이 문 포스터를 가리지 않는다. 좁은 화면은 캔버스가 고정이 아니라서 그대로 둔다 */
    const lift = view === 'intro' && !narrow.matches ? Math.max(0, innerHeight - foot.getBoundingClientRect().top) : 0;
    canvas.style.height = lift ? `calc(100svh - ${Math.round(lift)}px)` : '';
    /* 게임 보기에서는 캐비닛 윗부분에 머문다. 세로 1.15m는 간판 위부터 조작부 아래까지라서, 낮고 넓은 창에서도 조작부가 잘리지 않는다 */
    if (view === 'games') {
      if (narrow.matches) cab.frame(1.245, 0.4, 0.5); else cab.frame(1.225, 0.873, 0.891, 0.04);
      cab.yaw(5 * DEG);
      cab.door(0);
      return;
    }
    /* 좁은 화면: 캐비닛은 맨 위에 한 번 보이고 내용과 같이 스크롤된다. 문 연출 없이 화면과 조작부까지(숨은 단추를 누를 수 있게) */
    if (narrow.matches) { cab.frame(1.2, 0.5, 0.64); cab.yaw(5 * DEG); cab.door(0); return; }
    /* 첫 화면 높이만큼 내리는 동안 다 열린다. 움직임 줄이기에서는 중간 단계 없이 바뀐다 */
    let p = Math.min(scrollY / (innerHeight * 0.85), 1);
    if (S.reduced) p = p > 0.3 ? 1 : 0;
    const t = smooth(p), open = smooth(Math.max(0, (p - 0.2) / 0.8));
    /* 문이 150도 열리고 캐비닛이 30도 돌면 문 안쪽 면이 정면을 본다. 시선은 그 면의 가운데로 간다 */
    cab.frame(lerp(1.225, 0.44, t), lerp(0.873, 0.84, t), lerp(0.891, 0.8, t), lerp(0.04, 0.72, t));
    cab.yaw(lerp(5, 30, open) * DEG);
    cab.door(open * 150 * DEG);
  };
  addEventListener('scroll', update, { passive: true });
  addEventListener('resize', update);

  /* 주소의 #games나 #<게임 id>면 게임 보기, 아니면 소개. 캐비닛은 그대로 두고 화면과 오른쪽만 바꾼다 */
  const route = () => {
    const id = decodeURIComponent(location.hash.slice(1));
    const next = id === 'games' || games.has(id) ? 'games' : 'intro';
    if (next !== view) {
      if (view === 'games') games.leave();
      view = next;
      document.body.classList.toggle('games', view === 'games');
      scrollTo({ top: 0, behavior: 'instant' });
      if (view === 'games') games.enter(id); else showLogo();
      document.querySelectorAll('.bar [data-view]').forEach(a => a.dataset.view === view ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
    }
    update();
  };
  addEventListener('hashchange', route);

  /* 숨은 길: 조작부 오른쪽 아랫줄 단추 셋을 3초 안에 왼쪽부터 차례로 누르면 화면이 꺼지고 2026-11-20의 첫 화면(classic/)으로 간다.
     좁은 화면은 3D 대신 도면의 선 그림(.m-egg)에서 같은 단추 자리를 누른다 */
  let step = 0, first = 0;
  const secret = (i, screenOff) => {
    const now = performance.now();
    if (i === 0) { step = 1; first = now; return; }
    step = i === step && now - first < 3000 ? step + 1 : 0;
    if (step < 3) return;
    step = 0;
    if (!screenOff) { setTimeout(() => { location.href = 'classic/index.html'; }, 250); return; }
    const off = t => {
      const p = Math.min((t - now) / 350, 1);
      cab.screen.power(1 - p);
      if (p < 1) requestAnimationFrame(off); else location.href = 'classic/index.html';
    };
    requestAnimationFrame(off);
  };
  canvas.addEventListener('pointerdown', e => {
    const i = cab.pick(e.clientX, e.clientY);
    if (i < 0) return;
    cab.press(i);
    secret(i, true);
  });
  document.querySelectorAll('.m-egg button').forEach((b, i) => b.addEventListener('pointerdown', () => {
    b.classList.add('lit');
    setTimeout(() => b.classList.remove('lit'), 220);
    secret(i, false);
  }));

  /* 좁은 화면의 "BPI 소개 펼치기": 숨겨 둔 소개 구역을 연다 */
  const about = document.querySelector('.m-about');
  if (about) about.addEventListener('click', () => {
    const open = document.body.classList.toggle('about-open');
    about.setAttribute('aria-expanded', open);
    about.textContent = open ? 'BPI 소개 접기' : 'BPI 소개 펼치기';
  });

  showLogo();
  route();
})();
