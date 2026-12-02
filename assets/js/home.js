/* 첫 화면의 가벼운 부분. 3D(three.js 670KB)는 필요할 때만 받는다.
   넓은 화면: 바로 3D 캐비닛을 띄운다. 좁은 화면: 첫머리는 도면 그림이라 3D가 필요 없고, 게임 보기(#games, #<게임 id>)로 갈 때 받는다.
   숨은 길의 순서 세기와 "BPI 소개 펼치기"는 3D 없이도 돌아야 해서 여기 둔다. */
(function () {
  /* 숨은 길: 조작부 오른쪽 아랫줄 단추 셋을 3초 안에 왼쪽부터 차례로 누르면 2026-11-20의 첫 화면(classic/)으로 간다.
     BPISecret(i, done): i번 단추가 눌렸다. 순서가 맞아 끝나면 done()이 있으면 부르고(화면 끄는 연출 뒤 이동), 없으면 바로 간다 */
  var step = 0, first = 0;
  window.BPISecret = function (i, done) {
    var now = performance.now();
    if (i === 0) { step = 1; first = now; return; }
    step = i === step && now - first < 3000 ? step + 1 : 0;
    if (step < 3) return;
    step = 0;
    var go = function () { location.href = 'classic/index.html'; };
    if (done) done(go); else setTimeout(go, 250);
  };
  /* 좁은 화면: 도면 선 그림의 같은 단추 자리 */
  document.querySelectorAll('.m-egg button').forEach(function (b, i) {
    b.addEventListener('pointerdown', function () {
      b.classList.add('lit');
      setTimeout(function () { b.classList.remove('lit'); }, 220);
      BPISecret(i);
    });
  });

  /* 좁은 화면의 "BPI 소개 펼치기": 숨겨 둔 소개 구역을 연다 */
  var about = document.querySelector('.m-about');
  if (about) about.addEventListener('click', function () {
    var open = document.body.classList.toggle('about-open');
    about.setAttribute('aria-expanded', open);
    about.textContent = open ? 'BPI 소개 접기' : 'BPI 소개 펼치기';
  });

  /* 3D와 게임 보기 스크립트를 차례로 받는다. 한 번만 */
  var SCRIPTS = ['assets/lib/three.min.js', 'assets/data/games.js', 'assets/js/cabinet.js', 'assets/js/games.js', 'assets/js/intro.js'];
  var started = false;
  function load3d() {
    if (started) return;
    started = true;
    SCRIPTS.reduce(function (wait, src) {
      return wait.then(function () {
        return new Promise(function (ok, fail) {
          var s = document.createElement('script');
          s.src = src; s.onload = ok; s.onerror = fail;
          document.body.appendChild(s);
        });
      });
    }, Promise.resolve());
  }
  var narrow = matchMedia('(max-width: 820px)');
  if (!narrow.matches || location.hash.length > 1) load3d();
  addEventListener('hashchange', function () { if (location.hash.length > 1) load3d(); });
  narrow.addEventListener('change', function () { if (!narrow.matches) load3d(); });
})();
