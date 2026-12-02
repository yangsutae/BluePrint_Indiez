/* 게임 보기: 브라운관 가운데에 CD 한 장이 떠 있고, 목록에서 가리킨 게임의 CD로 바뀐다.
   카드를 누르면 상단바와 목록이 사라지고 캐비닛이 창 가운데로 온다. CD 아래에 슬롯이 나타나고, CD가 제자리에서 돌며 점점 빨라진다. 다 빨라진 CD가 슬롯 안으로 빨려 들어가고, 다 들어가면 슬롯에 파란 불이 들어온다.
   이어서 화면에 게임 그림이 뜨고 브라운관이 창을 꽉 채울 때까지 다가간 뒤 게임 페이지로 넘어간다.
   Games(cab, canvas) → { has(id), enter(id), leave() }. 캐비닛은 소개와 같은 것을 쓴다 */
window.Games = function (cab, canvas) {
  const S = CabinetScreen, GAMES = window.BPI_GAMES, PER_PAGE = 16;
  const detail = g => 'games/' + g.id + '/index.html';
  const $ = s => document.querySelector(s);
  const shelf = $('.shelf');
  /* CD에 쓰는 그림: 포스터, 없으면 표지. 목록 칸(16:9)에 쓰는 그림: 표지, 없으면 첫 화면 그림이나 포스터.
     켜진 화면에 쓰는 그림: 첫 화면 그림, 없으면 표지나 포스터 */
  const art = g => g.poster || g.cover;
  const thumb = g => g.cover || (g.shots && g.shots[0] && g.shots[0].src) || g.poster;
  const screenArt = g => (g.shots && g.shots[0] && g.shots[0].src) || g.cover || g.poster;
  const none = Promise.resolve(null);
  const esc = s => s.replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
  const SANS = '"IBM Plex Sans KR", "Malgun Gothic", sans-serif';
  const posters = new Map();
  const poster = g => posters.get(g.id) || posters.set(g.id, art(g) ? S.load(art(g)).catch(() => null) : none).get(g.id);
  let shown = null, running = 0, fade = null;

  /* 브라운관(1024×768) 안의 CD 자리와 그 아래 슬롯 */
  const CD = { x: 512, y: 350, r: 240 };
  const SLOT = { y: 680, w: CD.r * 2 + 56, h: 12 };

  /* CD: 포스터를 둥글게 오려 라벨로 쓴다. 그림이 없으면 게임 이름 첫 글자.
     blur(라디안)가 있으면 지나온 각도에 라벨을 흐리게 몇 장 더 겹쳐 빠르게 도는 잔상을 낸다 */
  const drawCD = (ctx, img, x, y, r, turn, g, blur = 0) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.arc(0, 0, r * 0.08, 0, Math.PI * 2, true); ctx.clip('evenodd');
    ctx.fillStyle = '#23466a'; ctx.fillRect(-r, -r, r * 2, r * 2);
    const label = a => {
      ctx.save(); ctx.rotate(a);
      if (img) { const k = Math.max(r * 2 / img.width, r * 2 / img.height), iw = img.width * k, ih = img.height * k; ctx.drawImage(img, -iw / 2, -r - (ih - r * 2) * 0.22, iw, ih); }
      else { ctx.fillStyle = '#9dbfe3'; ctx.font = `700 ${r}px ${SANS}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(Array.from(g.title)[0], 0, r * 0.04); }
      ctx.restore();
    };
    label(turn);
    if (blur > 0.02) { ctx.globalAlpha = 0.12; for (let i = 1; i <= 3; i++) label(turn - blur * i / 3); ctx.globalAlpha = 1; }
    ctx.restore();
    ctx.strokeStyle = '#080a0e'; ctx.lineWidth = r * 0.035;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.stroke();
  };

  /* 슬롯: 회색 테두리 안의 가로로 긴 검은 틈(화면 바탕이 검어서 테두리로 보이게 한다). light(0~1)만큼 틈 둘레에 파란 불이 든다 */
  const drawSlot = (ctx, alpha, light) => {
    const x = CD.x - SLOT.w / 2, y = SLOT.y - SLOT.h / 2;
    ctx.globalAlpha = alpha;
    ctx.fillStyle = '#3a424d';
    ctx.beginPath(); ctx.roundRect(x, y, SLOT.w, SLOT.h, SLOT.h / 2); ctx.fill();
    if (light > 0) {
      ctx.save();
      ctx.shadowColor = `rgba(90, 190, 255, ${light})`; ctx.shadowBlur = 40;
      ctx.fillStyle = `rgba(90, 190, 255, ${light * 0.9})`;
      ctx.beginPath(); ctx.roundRect(x, y, SLOT.w, SLOT.h, SLOT.h / 2); ctx.fill();
      ctx.restore();
    }
    ctx.fillStyle = '#05070a';
    ctx.beginPath(); ctx.roundRect(x + 3, y + 3, SLOT.w - 6, SLOT.h - 6, (SLOT.h - 6) / 2); ctx.fill();
    ctx.globalAlpha = 1;
  };

  /* 화면 그리기: CD 하나. slot이 있으면 CD는 슬롯 선 위로만 보인다(슬롯 안으로 들어간 부분은 가려진다) */
  const paint = (g, img, y, slot, turn = 0, blur = 0) => cab.screen.draw((ctx, w, h) => {
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, w, h);
    ctx.save();
    if (slot) { ctx.beginPath(); ctx.rect(0, 0, w, SLOT.y); ctx.clip(); }
    drawCD(ctx, img, CD.x, y, CD.r, turn, g, blur);
    ctx.restore();
    if (slot) drawSlot(ctx, slot.alpha, slot.light);
  });

  /* 브라운관의 CD를 이 게임으로 */
  const show = g => {
    if (running || g === shown) return;
    shown = g;
    shelf.querySelectorAll('.card').forEach(b => b.classList.toggle('is-shown', b.dataset.id === g.id));
    paint(g, null, CD.y);
    poster(g).then(img => { if (img && shown === g && !running) paint(g, img, CD.y); });
  };

  /* 누르면: 슬롯이 나타나고 CD가 제자리에서 돌며 점점 빨라진다 → 다 빨라진 뒤 빨려 들어가고, 다 들어가면 슬롯이 파랗게 켜진다 → 화면이 켜지고 캐비닛 화면으로 다가간다 → 게임 페이지 */
  const lerp = (a, b, t) => a + (b - a) * t;
  const ease = t => t * t * (3 - 2 * t);
  const part = (ms, from, to) => Math.min(Math.max((ms - from) / (to - from), 0), 1);
  const GONE = SLOT.y + CD.r + 4;
  const W_MAX = 6 * Math.PI * 2 / 1000, LIFT = 10;   /* 최고 회전 속도(초당 6바퀴, 라디안/ms), 들어가기 전에 들리는 높이(px) */
  const open = async g => {
    if (running) return;
    /* 움직임 줄이기와 좁은 화면은 CD 연출 없이 바로 상세로 */
    if (S.reduced || matchMedia('(max-width: 820px)').matches) { location.href = detail(g); return; }
    show(g);
    const run = running = performance.now();
    const [img, shot] = await Promise.all([poster(g), screenArt(g) ? S.load(screenArt(g)).catch(() => null) : none]);
    if (running !== run) return;
    const from = cab.view(), box = canvas.getBoundingClientRect(), start = performance.now();
    /* 상단바와 목록은 사라지고(body.launch) 캔버스가 창 전체로 넓어진다. 넓어지는 동안 캐비닛 크기가 그대로이도록 보이는 높이를 캔버스 높이에 맞춘다 */
    const seen = Math.max(from.w * box.height / box.width, from.h);
    const vw = document.documentElement.clientWidth, vh = innerHeight;
    const spread = a => {
      const h = lerp(box.height, vh, a);
      Object.assign(canvas.style, { left: lerp(box.left, 0, a) + 'px', top: lerp(box.top, 0, a) + 'px', width: lerp(box.width, vw, a) + 'px', height: h + 'px' });
      return { y: from.y, h: seen * h / box.height, x: lerp(from.x, 0, a) };
    };
    document.body.classList.add('launch');
    canvas.style.position = 'fixed';
    const to = cab.screenView(vw / vh);
    let lit = -1;
    const step = now => {
      if (running !== run) return;
      const ms = now - start;
      if (ms < 2300) {
        const v = spread(ease(part(ms, 0, 500)));
        cab.frame(v.y, 0, v.h, v.x);
        /* 넓어지는 동안은 멈춰 있다 → 제자리에서 1초 동안 초당 6바퀴까지 빨라진다(500~1500, 2바퀴) → 최고 속도로 돌며 들어간다.
           속도는 시간의 제곱으로 오르고, 각도는 그 속도를 쌓은 값이라 이어 붙인 자리에서 끊기지 않는다 */
        const u = part(ms, 500, 1500), turn = W_MAX * (1000 * u * u * u / 3 + Math.max(ms - 1500, 0));
        /* 다 빨라질 즈음 살짝 들렸다가(1350~1500) 갈수록 빨라지며 슬롯으로 빨려 들어간다(1500~1800) */
        const y = ms < 1500 ? CD.y - LIFT * ease(part(ms, 1350, 1500)) : lerp(CD.y - LIFT, GONE, Math.pow(part(ms, 1500, 1800), 3));
        /* 슬롯 불: 다 들어간 순간 켜지고 한 번 깜빡이며 잦아든다 */
        const light = ms < 1800 ? 0 : 0.55 + 0.45 * Math.cos(part(ms, 1800, 2300) * Math.PI * 2);
        /* 잔상: 한 프레임(16ms) 동안 도는 각도의 3분의 1만큼, 옅게 */
        paint(g, img, y, { alpha: ease(part(ms, 100, 450)), light }, turn, W_MAX * u * u * 5);
      } else {
        if (lit < 0) fade = document.body.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 300, delay: 1100, fill: 'forwards' });
        if (lit < 1) {
          lit = part(ms, 2300, 2600);
          cab.screen.draw((ctx, w, h) => {
            ctx.fillStyle = '#000'; ctx.fillRect(0, 0, w, h);
            if (shot) { ctx.globalAlpha = lit; S.cover(ctx, shot, w, h); ctx.globalAlpha = 1; }
          });
        }
        /* 브라운관이 창을 꽉 채울 때까지 다가간다. 거리를 비율로 줄여서 속도가 고르게 보인다 */
        const z = ease(part(ms, 2300, 3500)), v = spread(1);
        cab.frame(lerp(v.y, to.y, z), 0, v.h * Math.pow(to.h / v.h, z), lerp(v.x, to.x, z));
        cab.yaw(lerp(5, 0, z) * Math.PI / 180);
        if (ms >= 3700) { location.href = detail(g); return; }
      }
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  };

  /* 연출을 걷는다: 사라진 상단바와 목록, 넓힌 캔버스를 되돌린다 */
  const settle = () => {
    running = 0;
    if (fade) { fade.cancel(); fade = null; }
    document.body.classList.remove('launch');
    canvas.style.cssText = '';
  };

  /* 뒤로 돌아오면 연출을 걷고 처음 모습으로. 카메라는 소개 스크립트가 resize에서 다시 잡는다 */
  const reset = () => {
    settle();
    const g = shown; shown = null;
    if (g && document.body.classList.contains('games')) show(g);
    dispatchEvent(new Event('resize'));
  };
  addEventListener('pageshow', e => { if (e.persisted) reset(); });

  /* 목록: 16:9 그림 칸을 열여섯 개씩 한 쪽에. 마우스를 올리거나 키보드로 고르면 플랫폼, 이름, 팀, 한 줄 소개가 그림 위에 나온다 */
  for (let i = 0; i < GAMES.length; i += PER_PAGE) {
    const page = document.createElement('ul');
    page.className = 'page';
    page.innerHTML = GAMES.slice(i, i + PER_PAGE).map(g => `
      <li><a class="card" href="${detail(g)}" data-id="${g.id}" draggable="false">
        ${thumb(g) ? `<img src="${thumb(g)}" alt="" draggable="false">` : `<span class="tile" aria-hidden="true">${esc(Array.from(g.title)[0])}</span>`}
        ${g.platforms ? `<span class="tags">${g.platforms.slice(0, 2).map(p => `<span>${esc(p)}</span>`).join('')}</span>` : ''}
        <span class="txt"><strong>${esc(g.title)}</strong><span class="team">${esc(g.team)}</span><span class="line">${esc(g.summary)}</span></span>
      </a></li>`).join('');
    shelf.append(page);
  }
  const pages = shelf.children.length;
  /* 첫 게임의 CD 그림은 미리 받아 둔다. 게임 보기로 들어온 뒤에 받으면 빈 CD가 먼저 보였다가 바뀐다 */
  if (GAMES[0]) poster(GAMES[0]);
  const gameOf = e => { const card = e.target.closest('.card'); return card && GAMES.find(g => g.id === card.dataset.id); };
  shelf.addEventListener('pointerover', e => { const g = gameOf(e); if (g && e.pointerType === 'mouse') show(g); });
  shelf.addEventListener('focusin', e => { const g = gameOf(e); if (g) show(g); });

  /* 옆으로 넘기기: 단추, 방향키(스크롤), 터치, 마우스 끌기 */
  const page = () => Math.round(shelf.scrollLeft / shelf.clientWidth) || 0;
  const syncPager = () => {
    $('.pager output').textContent = `${page() + 1} / ${pages}`;
    $('.pager .prev').disabled = page() === 0;
    $('.pager .next').disabled = page() === pages - 1;
  };
  const go = n => shelf.scrollTo({ left: n * shelf.clientWidth, behavior: S.reduced ? 'auto' : 'smooth' });
  $('.pager .prev').addEventListener('click', () => go(page() - 1));
  $('.pager .next').addEventListener('click', () => go(page() + 1));
  shelf.addEventListener('scroll', syncPager, { passive: true });

  let drag = null, dragged = false;
  shelf.addEventListener('pointerdown', e => { if (e.pointerType === 'mouse' && e.button === 0) { drag = { x: e.clientX, left: shelf.scrollLeft }; dragged = false; } });
  addEventListener('pointermove', e => {
    if (!drag) return;
    if (Math.abs(e.clientX - drag.x) > 6) { dragged = true; shelf.classList.add('dragging'); }
    if (dragged) shelf.scrollLeft = drag.left - (e.clientX - drag.x);
  });
  addEventListener('pointerup', () => {
    if (!drag) return;
    const moved = shelf.scrollLeft - drag.left;
    drag = null;
    shelf.classList.remove('dragging');
    if (dragged) go(Math.round((shelf.scrollLeft + Math.sign(moved) * shelf.clientWidth * 0.3) / shelf.clientWidth));
  });
  /* 카드는 링크라서 휠 클릭, Ctrl/Shift/⌘ 클릭, 우클릭 메뉴로 새 탭에 열린다(연출 없음). 그냥 클릭만 연출을 거쳐 넘어간다 */
  shelf.addEventListener('click', e => {
    const g = gameOf(e);
    if (!g) return;
    if (dragged) { dragged = false; e.preventDefault(); return; }
    if (e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    open(g);
  });

  return {
    has: id => GAMES.some(g => g.id === id),
    /* 게임 보기로 들어온다. id가 있으면 그 게임의 CD를, 없으면 보던 것이나 첫 게임을 띄운다 */
    enter(id) {
      const g = GAMES.find(x => x.id === id) || shown || GAMES[0];
      shown = null;
      shelf.scrollLeft = Math.floor(GAMES.indexOf(g) / PER_PAGE) * shelf.clientWidth;
      show(g);
      S.powerOn(cab);
      if (document.fonts) document.fonts.load('700 46px "IBM Plex Sans KR"').then(() => { if (shown === g && !running) { shown = null; show(g); } }, () => {});
      syncPager();
    },
    leave: settle
  };
};
