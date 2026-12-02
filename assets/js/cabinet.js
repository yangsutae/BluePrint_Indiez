/* 아케이드 캐비닛 3D 모델과 장면. three.js(r160) 전역 THREE를 쓴다.
   Cabinet(canvas) → { frame(y, w, h, x), view(), screenView(aspect), pick(x, y), press(i), yaw(rad), door(rad), doorArt(fn), screen.draw(fn), screen.power(0..1) }
   치수는 미터. 캐비닛 기준으로 x 오른쪽, y 위, z 앞. */
window.Cabinet = function (canvas) {
  const T = THREE, PI = Math.PI;
  const W = 0.66, H = 1.78, SIDE = 0.025, IW = W - SIDE * 2;
  const SCREEN_W = 1024, SCREEN_H = 768;

  /* 옆판 윤곽 (z, y, 모서리 둥글림 반지름). 뒤 위쪽은 비스듬히 깎이고, 앞쪽 선은 앞으로 내민 간판,
     간판 밑면, 화면을 감싸는 후드, 조작부, 아랫몸 순으로 내려온다. 화면은 이 선보다 안쪽에 들어가 있다 */
  const PROFILE = [
    [-0.40, 0, 0], [-0.40, 1.58, 0.04], [-0.28, H, 0.04], [0.36, H, 0.025], [0.33, 1.56, 0.02], [0.20, 1.47, 0.035],
    [0.30, 1.02, 0.035], [0.50, 0.96, 0.025], [0.50, 0.88, 0.025], [0.34, 0.78, 0.05], [0.34, 0, 0]
  ];
  const outline = [];
  PROFILE.forEach(([z, y, r], i) => {
    const P = new T.Vector2(z, y);
    if (!r) { outline.push(P); return; }
    const p1 = new T.Vector2(...PROFILE[i - 1]).sub(P).setLength(r).add(P);
    const p2 = new T.Vector2(...PROFILE[i + 1]).sub(P).setLength(r).add(P);
    for (let k = 0; k <= 8; k++) {
      const t = k / 8, u = 1 - t;
      outline.push(new T.Vector2(u * u * p1.x + 2 * u * t * P.x + t * t * p2.x, u * u * p1.y + 2 * u * t * P.y + t * t * p2.y));
    }
  });

  /* 재질: 광택 있는 합판 몸체, 플라스틱, 금속, 그리고 스스로 빛나는 부분 */
  const phys = (color, roughness, clearcoat) => new T.MeshPhysicalMaterial({ color, roughness, clearcoat, clearcoatRoughness: 0.25 });
  const SHELL = phys(0x0c121d, 0.4, 0.6), KEY = phys(0x23466a, 0.4, 0.5), DARK = phys(0x050608, 0.35, 0.4);
  const PALE = phys(0xeef0e9, 0.2, 1), BALL = phys(0x9dbfe3, 0.15, 1);
  const TRIM = new T.MeshStandardMaterial({ color: 0x16202e, roughness: 0.65 });
  const METAL = new T.MeshStandardMaterial({ color: 0x8a94a0, roughness: 0.35, metalness: 1 });
  const LIT = new T.MeshBasicMaterial({ color: 0xa6e8eb, toneMapped: false });
  const MATTE = new T.MeshStandardMaterial({ color: 0x07090c, roughness: 0.8 });

  const cab = new T.Group();
  const add = (geo, m, x, y, z, parent) => {
    const mesh = new T.Mesh(geo, m);
    mesh.position.set(x, y, z);
    (parent || cab).add(mesh);
    return mesh;
  };
  const roundRect = (w, h, r) => {
    const s = new T.Shape(), x = -w / 2, y = -h / 2;
    s.moveTo(x + r, y);
    s.absarc(x + w - r, y + r, r, -PI / 2, 0);
    s.absarc(x + w - r, y + h - r, r, 0, PI / 2);
    s.absarc(x + r, y + h - r, r, PI / 2, PI);
    s.absarc(x + r, y + r, r, PI, PI * 1.5);
    return s;
  };
  /* 모서리가 둥근 상자 */
  const box = (w, h, d, m, x, y, z, parent, r) => {
    const b = Math.min(r ?? 0.004, w / 2.2, h / 2.2, d / 2.2);
    const geo = new T.ExtrudeGeometry(roundRect(w - b * 2, h - b * 2, b), { depth: d - b * 2, bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelSegments: 3, curveSegments: 4 });
    geo.translate(0, 0, -(d - b * 2) / 2);
    return add(geo, m, x, y, z, parent);
  };
  const disc = (r, h, m, x, y, z, parent) => {
    const mesh = add(new T.CylinderGeometry(r, r, h, 28), m, x, y, z, parent);
    mesh.rotation.x = PI / 2;
    return mesh;
  };
  /* 윤곽의 두 점 사이를 안쪽 폭으로 메우는 판. 자식의 좌표는 x 가로, y 판을 따라 위, z 판의 바깥 */
  const slab = (zB, yB, zT, yT, m, inset) => {
    const g = new T.Group(), len = Math.hypot(zT - zB, yT - yB);
    g.rotation.x = Math.atan2(zT - zB, yT - yB);
    g.position.set(0, (yB + yT) / 2, (zB + zT) / 2);
    g.translateZ(-(inset ?? 0.012));
    if (m) box(IW, len + 0.02, 0.02, m, 0, 0, -0.01, g, 0.002);
    g.userData.len = len;
    cab.add(g);
    return g;
  };

  /* 옆판 둘과, 옆판 모서리를 따라 도는 빛나는 몰딩 */
  const sideGeo = new T.ExtrudeGeometry(new T.Shape(outline), { depth: SIDE - 0.006, bevelEnabled: true, bevelThickness: 0.003, bevelSize: 0.003, bevelSegments: 2 });
  const edgePath = new T.CurvePath();
  for (let i = 1; i < outline.length; i++)
    edgePath.add(new T.LineCurve3(new T.Vector3(0, outline[i - 1].y, outline[i - 1].x), new T.Vector3(0, outline[i].y, outline[i].x)));
  const edgeGeo = new T.TubeGeometry(edgePath, 400, 0.007, 8);
  [1, -1].forEach(s => {
    const side = add(sideGeo, SHELL, s > 0 ? W / 2 - 0.003 : -W / 2 + SIDE - 0.003, 0, 0);
    side.rotation.y = -PI / 2;
    add(edgeGeo, LIT, s * (W / 2 - SIDE / 2), 0, 0);
  });

  /* 뒤판, 깎인 뒤 윗면, 윗판, 아랫몸 천장과 바닥 */
  box(IW, 1.58, 0.025, TRIM, 0, 0.79, -0.385);
  slab(-0.40, 1.58, -0.28, H, TRIM, 0);
  box(IW, 0.025, 0.64, SHELL, 0, H - 0.0125, 0.04);
  box(IW, 0.02, 0.72, TRIM, 0, 0.80, -0.03);
  box(IW, 0.02, 0.72, TRIM, 0, 0.09, -0.03);

  /* 간판: 뒤에서 빛이 비치는 판을 금속 띠 둘이 잡고 있다 */
  const marquee = slab(0.33, 1.56, 0.36, H, DARK);
  const marqueeCanvas = document.createElement('canvas');
  marqueeCanvas.width = 1024; marqueeCanvas.height = 320;
  const marqueeTex = new T.CanvasTexture(marqueeCanvas);
  marqueeTex.colorSpace = T.SRGBColorSpace;
  add(new T.PlaneGeometry(IW - 0.01, 0.185), new T.MeshBasicMaterial({ map: marqueeTex, toneMapped: false }), 0, 0, 0.002, marquee);
  [-0.1, 0.1].forEach(y => {
    box(IW, 0.018, 0.012, METAL, 0, y, 0.006, marquee, 0.004);
    box(IW, 0.005, 0.006, LIT, 0, y * 0.88, 0.004, marquee, 0.002);
  });

  /* 간판 밑 판. 스피커 없이 민판 */
  slab(0.20, 1.47, 0.33, 1.56, SHELL);

  /* 화면: 후드 안쪽에 들어가 있고, 모서리가 둥근 창이 뚫린 검은 틀 뒤에 볼록한 유리가 있다 */
  const bezel = slab(0.30, 1.02, 0.20, 1.47, null, 0.075);
  const bl = bezel.userData.len;
  const frameShape = roundRect(IW, bl + 0.04, 0.004);
  frameShape.holes.push(roundRect(0.49, 0.368, 0.028));
  add(new T.ExtrudeGeometry(frameShape, { depth: 0.022, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.008, bevelSegments: 4, curveSegments: 10 }), MATTE, 0, 0, 0, bezel);
  box(IW, 0.02, 0.1, MATTE, 0, bl / 2 + 0.012, 0.045, bezel);
  box(IW, 0.02, 0.1, MATTE, 0, -bl / 2 - 0.012, 0.045, bezel);

  const screenCanvas = document.createElement('canvas');
  screenCanvas.width = SCREEN_W; screenCanvas.height = SCREEN_H;
  const ctx = screenCanvas.getContext('2d');
  const screenTex = new T.CanvasTexture(screenCanvas);
  screenTex.colorSpace = T.SRGBColorSpace;
  /* 브라운관의 열화: 볼록하게 휜 그림, 주사선, 색 번짐, 삼색 격자, 가장자리 어두움. 움직이는 효과는 없다 */
  const crt = new T.ShaderMaterial({
    uniforms: { map: { value: screenTex }, power: { value: 0 } },
    toneMapped: false,
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `
      uniform sampler2D map; uniform float power; varying vec2 vUv;
      void main(){
        vec2 c = vUv * 2.0 - 1.0;
        c *= vec2(1.0 + c.y * c.y * 0.045, 1.0 + c.x * c.x * 0.06);
        vec2 uv = c * 0.5 + 0.5;
        vec2 edge = smoothstep(vec2(0.0), vec2(0.012), uv) * smoothstep(vec2(0.0), vec2(0.012), 1.0 - uv);
        float split = 0.0016 + 0.002 * dot(c, c);
        vec3 col = vec3(texture2D(map, uv + vec2(split, 0.0)).r, texture2D(map, uv).g, texture2D(map, uv - vec2(split, 0.0)).b);
        col = col * 1.25 + col * col * 0.4;
        col *= 0.84 + 0.16 * sin(uv.y * 600.0);
        float tri = mod(gl_FragCoord.x, 3.0);
        col *= vec3(tri < 1.0 ? 1.08 : 0.94, tri >= 1.0 && tri < 2.0 ? 1.08 : 0.94, tri >= 2.0 ? 1.08 : 0.94);
        col *= pow(16.0 * uv.x * uv.y * (1.0 - uv.x) * (1.0 - uv.y), 0.2);
        col = col * power + vec3(0.012, 0.016, 0.02);
        col += vec3(0.07) * smoothstep(0.55, 0.0, distance(vUv, vec2(0.22, 0.85)));
        gl_FragColor = vec4(col * edge.x * edge.y, 1.0);
        #include <colorspace_fragment>
      }`
  });
  const glass = new T.PlaneGeometry(0.50, 0.375, 24, 18), gp = glass.attributes.position;
  for (let i = 0; i < gp.count; i++) {
    const nx = gp.getX(i) / 0.25, ny = gp.getY(i) / 0.1875;
    gp.setZ(i, 0.02 * (1 - (nx * nx + ny * ny) * 0.5));
  }
  add(glass, crt, 0, 0, -0.008, bezel);
  const screenLight = new T.PointLight(0xa6e8eb, 0, 2.2, 1.6);
  screenLight.position.set(0, -0.05, 0.3);
  bezel.add(screenLight);

  /* 조작부: 조종간 둘, 단추 여섯 개씩, 가운데 시작 단추 둘 */
  const panel = slab(0.50, 0.96, 0.30, 1.02, KEY, 0);
  const capGeo = new T.LatheGeometry([[0.0125, 0], [0.0125, 0.007], [0.011, 0.0105], [0.007, 0.0125], [0, 0.013]].map(p => new T.Vector2(...p)), 24);
  const button = (x, y, m, scale) => {
    disc(0.0175 * scale, 0.005, DARK, x, y, 0.0025, panel);
    const cap = add(capGeo, m, x, y, 0.002, panel);
    cap.rotation.x = PI / 2;
    cap.scale.setScalar(scale);
    return cap;
  };
  /* 오른쪽 단추 무리의 아랫줄 셋(왼쪽부터)은 누를 수 있다. 누르는 판정은 단추보다 조금 넓은 보이지 않는 원판으로 한다 */
  const secret = [], HIT = new T.MeshBasicMaterial({ visible: false });
  [-0.15, 0.15].forEach(cx => {
    disc(0.026, 0.004, DARK, cx - 0.085, 0.005, 0.002, panel);
    disc(0.005, 0.07, METAL, cx - 0.085, 0.005, 0.035, panel);
    add(new T.SphereGeometry(0.019, 28, 18), BALL, cx - 0.085, 0.005, 0.078, panel);
    for (let i = 0; i < 6; i++) {
      const x = cx - 0.02 + (i % 3) * 0.044, y = 0.036 - Math.floor(i / 3) * 0.044 - (i % 3) * 0.007;
      const cap = button(x, y, PALE, 1);
      if (cx > 0 && i >= 3) secret.push({ cap, z: cap.position.z, hit: disc(0.021, 0.03, HIT, x, y, 0.01, panel) });
    }
  });
  [-0.02, 0.02].forEach(x => button(x, 0.062, LIT, 0.6));
  const lip = slab(0.50, 0.88, 0.50, 0.96, SHELL, 0);
  box(IW, 0.006, 0.008, LIT, 0, -0.03, 0.004, lip, 0.003);
  slab(0.34, 0.78, 0.50, 0.88, DARK);
  slab(0.34, 0, 0.34, 0.09, DARK);

  /* 아랫몸 문과 금속 동전 투입구. 오른쪽 모서리가 경첩이고 앞으로 열린다 */
  const doorPivot = new T.Group();
  doorPivot.position.set(IW / 2, 0.435, 0.325);
  cab.add(doorPivot);
  const doorMesh = box(IW, 0.69, 0.02, SHELL, -IW / 2, 0, 0, doorPivot);
  const coin = box(0.22, 0.29, 0.014, METAL, 0, 0.07, 0.012, doorMesh, 0.007);
  box(0.196, 0.266, 0.006, DARK, 0, 0, 0.007, coin, 0.003);
  [-0.045, 0.045].forEach(x => {
    box(0.052, 0.078, 0.008, METAL, x, 0.05, 0.012, coin, 0.004);
    box(0.03, 0.05, 0.004, LIT, x, 0.054, 0.017, coin, 0.002);
    box(0.052, 0.04, 0.008, METAL, x, -0.05, 0.012, coin, 0.004);
  });
  disc(0.009, 0.016, METAL, 0, 0, 0.012, coin);
  /* 문 안쪽 면에 붙인 포스터. 문보다 작게 해서 둘레에 문 면이 보인다 */
  const artCanvas = document.createElement('canvas');
  artCanvas.width = 1024; artCanvas.height = 1158;
  const artTex = new T.CanvasTexture(artCanvas);
  artTex.colorSpace = T.SRGBColorSpace;
  artTex.anisotropy = 8;
  const POSTER_H = 0.6;
  const art = add(new T.PlaneGeometry(POSTER_H * artCanvas.width / artCanvas.height, POSTER_H), new T.MeshBasicMaterial({ map: artTex, toneMapped: false }), 0, 0, -0.011, doorMesh);
  art.rotation.y = PI;

  /* 문 안쪽: 불빛 한 줄과 상자 하나 */
  box(IW * 0.82, 0.016, 0.03, LIT, 0, 0.775, 0.12);
  box(0.28, 0.14, 0.26, TRIM, -0.12, 0.17, -0.2, null, 0.01);
  const doorLight = new T.PointLight(0xa6e8eb, 0, 2.5, 1.4);
  doorLight.position.set(0, 0.6, 0.05);
  cab.add(doorLight);

  /* 장면. 캐비닛은 정면에서 5도만 오른쪽(글 쪽)으로 튼다 */
  cab.rotation.y = 5 * PI / 180;
  cab.traverse(o => { if (o.isMesh && o.material.isMeshStandardMaterial) o.castShadow = o.receiveShadow = true; });
  const scene = new T.Scene();
  scene.add(cab, new T.AmbientLight(0x9fb4d0, 0.25));
  const key = new T.DirectionalLight(0xffffff, 1.5);
  key.position.set(1.4, 3, 2.6);
  key.target.position.set(0, 0.9, 0);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  Object.assign(key.shadow.camera, { left: -1.2, right: 1.2, top: 1.2, bottom: -1.2, near: 0.5, far: 8 });
  key.shadow.bias = -0.0004;
  key.shadow.normalBias = 0.01;
  const rim = new T.DirectionalLight(0x7fa8d8, 0.6);
  rim.position.set(-3, 1.5, 0.5);
  scene.add(key, key.target, rim);

  const renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;

  /* 광택 면에 비칠 주변: 어두운 방에 빛 판 셋 */
  const room = new T.Scene();
  room.add(new T.Mesh(new T.BoxGeometry(10, 10, 10), new T.MeshBasicMaterial({ color: 0x05070b, side: T.BackSide })));
  [[4, 2.5, 0xffffff, 6, 3, 3, 4], [2, 4, 0x7fa8d8, 3, -4.5, 1, 1], [5, 1, 0xa6e8eb, 2, 0, 4.8, 0]].forEach(([w, h, color, power, x, y, z]) => {
    const light = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: new T.Color(color).multiplyScalar(power), side: T.DoubleSide }));
    light.position.set(x, y, z);
    light.lookAt(0, 0, 0);
    room.add(light);
  });
  scene.environment = new T.PMREMGenerator(renderer).fromScene(room, 0.03).texture;

  const camera = new T.PerspectiveCamera(26, 1, 0.1, 30);
  let view = { y: 1.4, w: 1, h: 1, x: 0 }, queued = false;
  const ray = new T.Raycaster();
  const draw = () => { queued = false; renderer.render(scene, camera); };
  const invalidate = () => { if (!queued) { queued = true; requestAnimationFrame(draw); } };
  const applyView = () => {
    const t = Math.tan(camera.fov * PI / 360);
    const dist = Math.max(view.w / 2 / (t * camera.aspect), view.h / 2 / t);
    camera.position.set(view.x, view.y + dist * 0.07, dist);
    camera.lookAt(view.x, view.y, 0);
    invalidate();
  };
  new ResizeObserver(() => {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    applyView();
    /* 크기를 바꾸면 그림이 지워진다. 다음 프레임을 기다리면 한 번 빈 화면이 보이므로 바로 그린다 */
    draw();
  }).observe(canvas);

  /* 간판은 글자 없이 뒤에서 비치는 빛만 */
  const mc = marqueeCanvas.getContext('2d');
  const mg = mc.createRadialGradient(512, 160, 40, 512, 160, 620);
  mg.addColorStop(0, '#2a5584'); mg.addColorStop(1, '#0f2036');
  mc.fillStyle = mg; mc.fillRect(0, 0, 1024, 320);

  return {
    /* 보이는 범위: 가운데 높이 y, 꼭 보여야 하는 폭 w와 높이 h, 가운데 가로 위치 x */
    frame(y, w, h, x) { view = { y, w, h, x: x ?? 0 }; applyView(); },
    view: () => ({ ...view }),
    /* 가로세로 비가 aspect인 캔버스를 브라운관이 꽉 채우는 frame 값. 유리 가장자리가 보이지 않게 조금 안쪽까지 다가간다 */
    screenView(aspect) {
      const t = Math.tan(camera.fov * PI / 360), z = bezel.position.z;
      const dist = z + Math.min(0.46 / aspect, 0.34) / (2 * t);
      return { y: bezel.position.y - z * 0.07, w: 0, h: dist * 2 * t, x: 0 };
    },
    /* 화면 좌표(clientX, clientY)에 있는 누를 수 있는 단추의 번호(왼쪽부터 0, 1, 2). 없으면 -1 */
    pick(cx, cy) {
      const r = canvas.getBoundingClientRect();
      ray.setFromCamera(new T.Vector2((cx - r.left) / r.width * 2 - 1, -((cy - r.top) / r.height) * 2 + 1), camera);
      const hit = ray.intersectObjects(secret.map(s => s.hit), false)[0];
      return hit ? secret.findIndex(s => s.hit === hit.object) : -1;
    },
    /* 단추가 들어가며 켜졌다가 잠시 뒤 돌아온다 */
    press(i) {
      const s = secret[i];
      s.cap.material = LIT; s.cap.position.z = s.z - 0.004; invalidate();
      clearTimeout(s.timer);
      s.timer = setTimeout(() => { s.cap.material = PALE; s.cap.position.z = s.z; invalidate(); }, 220);
    },
    yaw(rad) { cab.rotation.y = rad; invalidate(); },
    door(rad) { doorPivot.rotation.y = rad; doorLight.intensity = rad * 0.45; invalidate(); },
    /* fn(ctx, w, h)가 문 안쪽 면의 그림을 그린다 */
    doorArt(fn) { fn(artCanvas.getContext('2d'), artCanvas.width, artCanvas.height); artTex.needsUpdate = true; invalidate(); },
    screen: {
      width: SCREEN_W, height: SCREEN_H,
      /* fn(ctx, w, h)가 화면 내용을 그린다. 브라운관 효과는 셰이더가 입힌다 */
      draw(fn) {
        ctx.clearRect(0, 0, SCREEN_W, SCREEN_H);
        fn(ctx, SCREEN_W, SCREEN_H);
        screenTex.needsUpdate = true;
        invalidate();
      },
      power(v) { crt.uniforms.power.value = v; screenLight.intensity = v * 1.4; invalidate(); }
    }
  };
};

/* 화면 켜지는 연출과 그림 맞춤. 두 페이지가 같이 쓴다 */
window.CabinetScreen = {
  reduced: matchMedia('(prefers-reduced-motion: reduce)').matches,
  /* 꺼진 화면이 서서히 켜진다. 이미 켜진 화면은 그대로 둔다(다시 켜면 한 번 꺼졌다 켜져 깜빡인다) */
  powerOn(cab) {
    if (this.reduced || cab.screen.lit) { cab.screen.power(1); return; }
    cab.screen.lit = true;
    const start = performance.now();
    const step = now => {
      const t = Math.min((now - start) / 500, 1);
      cab.screen.power(1 - Math.pow(1 - t, 3));
      if (t < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  },
  load(src) {
    return new Promise((ok, fail) => {
      const img = new Image();
      img.onload = () => ok(img); img.onerror = fail; img.src = src;
    });
  },
  /* 그림을 화면에 꽉 차게 */
  cover(ctx, img, w, h) {
    const s = Math.max(w / img.width, h / img.height);
    ctx.drawImage(img, (w - img.width * s) / 2, (h - img.height * s) / 2, img.width * s, img.height * s);
  }
};
