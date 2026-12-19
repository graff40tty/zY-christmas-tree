// 3D Christmas tree scene (Three.js, WebGL).
// Procedurally grown fir: whorls of drooping branches dressed with thousands
// of instanced needle cards, spiral fairy lights, snow, moon, distant village.
import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.min.js';
import { createOrnament, starGeometry } from './ornaments.js?v=20261219c';

export const TREE = {
  baseY: 0.55,      // lowest foliage height
  topY: 6.05,       // foliage top
  maxRadius: 2.2,
};
export function foliageRadius(h) { // h: 0 bottom .. 1 top
  return TREE.maxRadius * Math.pow(1 - h, 0.82) + 0.06;
}
export function surfacePoint(theta, h, radiusFactor = 1) {
  const r = foliageRadius(h) * radiusFactor;
  return new THREE.Vector3(
    Math.cos(theta) * r,
    TREE.baseY + h * (TREE.topY - TREE.baseY),
    Math.sin(theta) * r,
  );
}

function detectQuality() {
  // manual override, e.g. ?quality=saver (also handy for low-end phones)
  try {
    const q = new URLSearchParams(location.search).get('quality');
    if (q === 'high' || q === 'balanced' || q === 'saver') return q;
  } catch {}
  const coarse = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
  const cores = navigator.hardwareConcurrency || 4;
  const mem = navigator.deviceMemory || 4;
  const smallScreen = Math.min(screen.width, screen.height) < 500;
  if (!coarse) return cores >= 6 ? 'high' : 'balanced';
  if (cores <= 4 || mem <= 3) return 'saver';
  if (smallScreen && cores <= 6) return 'balanced';
  return 'balanced';
}
const QUALITY = {
  high:     { dpr: 2,   needles: 8500, lights: 340, snow: 1400, stars: 900, shadows: true },
  balanced: { dpr: 1.5, needles: 5200,  lights: 260, snow: 900,  stars: 600, shadows: false },
  saver:    { dpr: 1.15, needles: 3000, lights: 190, snow: 500,  stars: 350, shadows: false },
};

function needleTexture() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 256;
  const g = c.getContext('2d');
  g.clearRect(0, 0, 256, 256);
  // spray of needles fanning from bottom-center toward top
  const drawLayer = (count, lenMin, lenMax, colors, width) => {
    for (let i = 0; i < count; i++) {
      const spread = (Math.random() - 0.5) * 1.35;         // fan angle
      const len = lenMin + Math.random() * (lenMax - lenMin);
      const x0 = 128 + (Math.random() - 0.5) * 26;
      const y0 = 252;
      const x1 = x0 + Math.sin(spread) * len;
      const y1 = y0 - Math.cos(spread) * len;
      const mx = (x0 + x1) / 2 + (Math.random() - 0.5) * 14;
      const my = (y0 + y1) / 2;
      g.strokeStyle = colors[(Math.random() * colors.length) | 0];
      g.lineWidth = width * (0.7 + Math.random() * 0.7);
      g.lineCap = 'round';
      g.beginPath(); g.moveTo(x0, y0);
      g.quadraticCurveTo(mx, my, x1, y1); g.stroke();
      // waxy highlight line
      if (Math.random() < 0.4) {
        g.strokeStyle = 'rgba(190,230,190,0.5)';
        g.lineWidth = 1;
        g.beginPath(); g.moveTo(x0, y0 - 4);
        g.quadraticCurveTo(mx, my - 3, x1, y1); g.stroke();
      }
    }
  };
  drawLayer(230, 90, 175, ['#0d2013', '#12291a', '#17351f'], 3.2);   // dark under-layer
  drawLayer(300, 120, 230, ['#173d24', '#1f5230', '#27663c', '#2f7a46'], 2.3); // fresh top
  drawLayer(30, 150, 240, ['#3f8a54', '#57a86b'], 1.5);              // bright tips
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

let _dotTex = null;
function dotTexture() {
  if (_dotTex) return _dotTex;
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.55, 'rgba(255,255,255,0.85)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad; g.fillRect(0, 0, 64, 64);
  _dotTex = new THREE.CanvasTexture(c);
  return _dotTex;
}

function glowSprite(color, size, opacity = 0.85) {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.25, 'rgba(255,240,200,0.75)');
  grad.addColorStop(1, 'rgba(255,220,150,0)');
  g.fillStyle = grad; g.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  const mat = new THREE.SpriteMaterial({
    map: tex, color, transparent: true, opacity,
    blending: THREE.AdditiveBlending, depthWrite: false,
  });
  const s = new THREE.Sprite(mat);
  s.scale.setScalar(size);
  return s;
}

function santaSprite() {
  // Silhouette of sleigh + reindeer drawn on canvas.
  const c = document.createElement('canvas'); c.width = 512; c.height = 192;
  const g = c.getContext('2d');
  g.fillStyle = '#0a0f24'; g.strokeStyle = '#0a0f24';
  const deer = (x, y, s) => {
    g.save(); g.translate(x, y); g.scale(s, s);
    g.beginPath(); g.ellipse(0, 0, 34, 15, -0.1, 0, Math.PI * 2); g.fill(); // body
    g.beginPath(); g.ellipse(36, -16, 13, 8, 0.5, 0, Math.PI * 2); g.fill(); // neck/head
    g.beginPath(); g.ellipse(48, -22, 9, 6, 0.2, 0, Math.PI * 2); g.fill();
    g.lineWidth = 4; g.lineCap = 'round';
    // antlers
    g.beginPath(); g.moveTo(44, -28); g.lineTo(38, -46); g.moveTo(41, -38); g.lineTo(30, -44);
    g.moveTo(50, -28); g.lineTo(52, -48); g.moveTo(51, -40); g.lineTo(62, -46); g.stroke();
    // legs galloping
    g.lineWidth = 6;
    g.beginPath(); g.moveTo(24, 10); g.lineTo(44, 26); g.moveTo(18, 12); g.lineTo(30, 32);
    g.moveTo(-24, 10); g.lineTo(-44, 24); g.moveTo(-18, 12); g.lineTo(-30, 32); g.stroke();
    g.restore();
  };
  deer(400, 82, 1); deer(300, 70, 0.88); deer(212, 84, 0.78);
  // reins
  g.lineWidth = 3;
  g.beginPath(); g.moveTo(150, 92); g.quadraticCurveTo(280, 60, 392, 78); g.stroke();
  // sleigh
  g.save(); g.translate(96, 96);
  g.beginPath();
  g.moveTo(-58, 6); g.quadraticCurveTo(-62, 34, -30, 38);
  g.lineTo(38, 38); g.quadraticCurveTo(62, 36, 60, 12);
  g.lineTo(48, 12); g.quadraticCurveTo(44, 26, 30, 27);
  g.lineTo(-26, 27); g.quadraticCurveTo(-46, 25, -46, 6); g.closePath(); g.fill();
  g.lineWidth = 6; g.beginPath();
  g.moveTo(-64, 52); g.quadraticCurveTo(0, 62, 66, 50);
  g.quadraticCurveTo(78, 47, 76, 34); g.stroke();
  g.beginPath(); g.moveTo(-34, 38); g.lineTo(-30, 54); g.moveTo(30, 38); g.lineTo(34, 53); g.stroke();
  // Santa + sack
  g.beginPath(); g.ellipse(-8, -8, 20, 24, 0.15, 0, Math.PI * 2); g.fill();
  g.beginPath(); g.arc(2, -36, 12, 0, Math.PI * 2); g.fill();
  g.beginPath(); g.moveTo(-10, -44); g.lineTo(16, -46); g.lineTo(20, -30); g.lineTo(-6, -30); g.closePath(); g.fill();
  g.beginPath(); g.ellipse(-40, -2, 17, 20, -0.3, 0, Math.PI * 2); g.fill();
  g.restore();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, opacity: 0.92, depthWrite: false });
  const s = new THREE.Sprite(mat);
  s.scale.set(7.5, 2.8, 1);
  return s;
}

export class ChristmasScene {
  constructor(canvas) {
    this.canvas = canvas;
    this.quality = detectQuality();
    this.q = QUALITY[this.quality];
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: this.quality === 'high' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.q.dpr));
    this.renderer.shadowMap.enabled = this.q.shadows;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0a1030);
    this.scene.fog = new THREE.Fog(0x0d1433, 18, 46);

    this.camera = new THREE.PerspectiveCamera(46, 1, 0.1, 120);
    this.orbit = { azimuth: 0.5, polar: 1.18, dist: 11.5, tAz: 0.5, tPol: 1.18, tDist: 11.5 };
    this.viewTargetY = 3.15;   // camera look-at height (lower = tree rides higher on screen)
    this.tViewTargetY = 3.15;
    this.tFov = 46;
    this._decorateFramed = false;
    this._savedDecorate = null;
    this.autoRotate = true;
    this.spinVel = 0;
    this.candleMode = false;
    this.rainbowUntil = 0;
    this.snowBoostUntil = 0;
    this.ornaments = new Map(); // id -> group
    this.preview = null;
    this.effects = [];
    this.clock = new THREE.Clock();
    this.elapsed = 0;
    this.santa = null;
    this.santaState = null;
    this.shooting = null;

    this._buildLights();
    this._buildSky();
    this._buildGround();
    this._buildVillage();
    this._buildCabin();
    this._buildGroundExtras();
    this._buildCharacter();
    this.treeGroup = new THREE.Group();
    this.scene.add(this.treeGroup);
    this._buildTree();
    this._buildMailbox();
    this._buildSignpost();
    this._buildSnow();
    this.resize();
    window.addEventListener('resize', () => this.resize());
  }

  resize() {
    const w = window.innerWidth, h = window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    // frame the whole tree on portrait phones
    this.orbit.tDist = THREE.MathUtils.clamp(this.orbit.tDist, 7.5, 19);
    if (!this._decorateFramed && this.camera.aspect < 0.7 && this.orbit.dist < 12.5) {
      this.orbit.tDist = 13.2; this.orbit.dist = 13.2;
    }
    this.camera.updateProjectionMatrix();
    if (this._decorateFramed) this._applyDecorateFraming(); // rotation / resize
  }

  _buildLights() {
    this.hemi = new THREE.HemisphereLight(0x8fb4ff, 0x1c2b1e, 0.62);
    this.scene.add(this.hemi);
    this.moonLight = new THREE.DirectionalLight(0xbcd2ff, 1.15);
    this.moonLight.position.set(-9, 13, -6);
    if (this.q.shadows) {
      this.moonLight.castShadow = true;
      this.moonLight.shadow.mapSize.set(1024, 1024);
      this.moonLight.shadow.camera.left = -6; this.moonLight.shadow.camera.right = 6;
      this.moonLight.shadow.camera.top = 8; this.moonLight.shadow.camera.bottom = -2;
    }
    this.scene.add(this.moonLight);
    this.warmLight = new THREE.PointLight(0xffc37a, 34, 16, 1.9);
    this.warmLight.position.set(2.5, 3.6, 5.5);
    this.scene.add(this.warmLight);
    this.rimLight = new THREE.DirectionalLight(0xffe2b0, 0.5);
    this.rimLight.position.set(7, 5, -9);
    this.scene.add(this.rimLight);
  }

  _buildSky() {
    // gradient sky dome
    const skyGeo = new THREE.SphereGeometry(58, 24, 16);
    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: {},
      vertexShader: 'varying vec3 vP; void main(){ vP=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
      fragmentShader: `varying vec3 vP;
        void main(){
          vec3 d = normalize(vP);
          float h = d.y;
          vec3 top = vec3(0.012,0.025,0.10);
          vec3 mid = vec3(0.045,0.09,0.26);
          vec3 low = vec3(0.16,0.19,0.40);
          vec3 c = h > 0.25 ? mix(mid, top, smoothstep(0.25,0.85,h))
                            : mix(low, mid, smoothstep(-0.08,0.25,h));
          // faint rose / teal wash low on the horizon, opposite sides
          float horizon = pow(max(0.0, 1.0 - abs(h + 0.02) * 3.2), 2.0);
          c += vec3(0.10,0.045,0.07) * horizon * max(0.0, d.x * 0.5 + 0.5);
          c += vec3(0.01,0.07,0.08) * horizon * max(0.0, -d.x * 0.5 + 0.5);
          gl_FragColor = vec4(c,1.0);
        }`,
    });
    this.scene.add(new THREE.Mesh(skyGeo, skyMat));

    // aurora ribbons: two huge curved shader curtains, very slow flow
    this.auroraUniforms = [];
    const auroraLayer = (radius, y, height, strength, speed, hueShift, rotY = Math.PI * 0.425) => {
      const uniforms = {
        uTime: { value: 0 }, uStrength: { value: strength },
        uSpeed: { value: speed }, uHue: { value: hueShift },
      };
      this.auroraUniforms.push(uniforms);
      const mat = new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending, fog: false, uniforms,
        vertexShader: `varying vec2 vUv; varying vec3 vP;
          void main(){ vUv = uv; vP = position;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
        fragmentShader: `varying vec2 vUv; varying vec3 vP;
          uniform float uTime; uniform float uStrength; uniform float uSpeed; uniform float uHue;
          float wave(float x, float t){
            return sin(x*9.0 + t*0.35 + sin(x*23.0 - t*0.22)*1.4)*0.5
                 + sin(x*17.0 - t*0.27)*0.3 + sin(x*4.0 + t*0.12)*0.45;
          }
          void main(){
            float t = uTime * uSpeed;
            float band = wave(vUv.x, t) * 0.16;
            float y = vUv.y + band;
            // curtain: bright lower edge, long soft fade upward, ray stripes
            float body = smoothstep(0.0, 0.18, y) * pow(max(0.0, 1.0 - y), 1.1);
            float rays = 0.72 + 0.28 * sin(vUv.x*260.0 + sin(vUv.x*40.0 + t)*3.0 + t*0.6);
            float ends = smoothstep(0.0, 0.16, vUv.x) * (1.0 - smoothstep(0.84, 1.0, vUv.x));
            vec3 green = vec3(0.16, 0.95, 0.55);
            vec3 teal  = vec3(0.10, 0.75, 0.85);
            vec3 violet= vec3(0.55, 0.30, 0.95);
            vec3 c = mix(green, teal, clamp(y*1.4 + uHue, 0.0, 1.0));
            c = mix(c, violet, smoothstep(0.55, 1.0, y) * 0.75);
            float a = body * rays * ends * uStrength;
            gl_FragColor = vec4(c, a);
          }`,
      });
      const seg = this.quality === 'saver' ? 48 : 96;
      const geo = new THREE.CylinderGeometry(radius, radius, height, seg, 1, true, 0, Math.PI * 1.15);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.y = y;
      mesh.rotation.y = rotY; // curtain centred across the back sky (-z)
      mesh.renderOrder = -1;
      this.scene.add(mesh);
    };
    auroraLayer(49, 9.5, 14, this.quality === 'saver' ? 0.55 : 0.85, 1.0, 0.0);
    auroraLayer(52, 12, 16, 0.34, 0.62, 0.35);
    auroraLayer(50, 10.5, 15, 0.3, 0.8, 0.15, Math.PI * 1.425); // far side, for when the tree is spun round

    // twinkling stars (per-star phase + size in a shader)
    const n = this.q.stars;
    const pos = new Float32Array(n * 3);
    const phase = new Float32Array(n);
    const size = new Float32Array(n);
    const tint = new Float32Array(n * 3);
    const starCols = [new THREE.Color(0xffffff), new THREE.Color(0xcfe0ff),
      new THREE.Color(0xffe9c4), new THREE.Color(0xffd9e8)];
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const e = Math.asin(Math.random() * 0.92 + 0.06);
      const r = 52;
      pos[i * 3] = Math.cos(a) * Math.cos(e) * r;
      pos[i * 3 + 1] = Math.sin(e) * r;
      pos[i * 3 + 2] = Math.sin(a) * Math.cos(e) * r;
      phase[i] = Math.random() * Math.PI * 2;
      size[i] = 0.7 + Math.pow(Math.random(), 2.2) * 2.3;
      const c = starCols[(Math.random() * starCols.length) | 0];
      tint.set([c.r, c.g, c.b], i * 3);
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    starGeo.setAttribute('aPhase', new THREE.BufferAttribute(phase, 1));
    starGeo.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
    starGeo.setAttribute('aColor', new THREE.BufferAttribute(tint, 3));
    this.starUniforms = { uTime: { value: 0 } };
    this.starPoints = new THREE.Points(starGeo, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
      uniforms: this.starUniforms,
      vertexShader: `attribute float aPhase; attribute float aSize; attribute vec3 aColor;
        varying vec3 vC; varying float vTw; uniform float uTime;
        void main(){
          vC = aColor;
          vTw = 0.55 + 0.45 * sin(uTime * (1.1 + fract(aPhase) * 1.7) + aPhase * 7.0);
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = aSize * (1.5 + vTw) * 46.0 / -mv.z;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `varying vec3 vC; varying float vTw;
        void main(){
          vec2 uv = gl_PointCoord - 0.5;
          float d = length(uv) * 2.0;
          float a = pow(max(0.0, 1.0 - d), 2.0) * (0.35 + 0.65 * vTw);
          gl_FragColor = vec4(vC, a);
        }`,
    }));
    this.scene.add(this.starPoints);

    // moon
    this.moonGroup = new THREE.Group();
    this.moonGroup.position.set(-8.5, 9.8, -26);
    const moon = new THREE.Mesh(new THREE.CircleGeometry(2.5, 40),
      new THREE.MeshBasicMaterial({ color: 0xf6efdc, fog: false }));
    moon.name = 'moon';
    this.moonMesh = moon;
    this.moonGroup.add(moon);
    // craters
    const craterMat = new THREE.MeshBasicMaterial({ color: 0xe2d7bd, fog: false, transparent: true, opacity: 0.7 });
    [[-0.7, 0.5, 0.5], [0.6, -0.4, 0.38], [0.2, 0.9, 0.28], [-0.3, -0.9, 0.3]].forEach(([x, y, r]) => {
      const cr = new THREE.Mesh(new THREE.CircleGeometry(r, 20), craterMat);
      cr.position.set(x, y, 0.01);
      this.moonGroup.add(cr);
    });
    const halo = glowSprite(0xfff2cf, 11, 0.5);
    halo.position.z = -0.5;
    this.moonGroup.add(halo);
    this.moonHalo = halo;
    const haloOuter = glowSprite(0xbcd2ff, 20, 0.16);
    haloOuter.position.z = -1;
    this.moonGroup.add(haloOuter);
    this.scene.add(this.moonGroup);
  }

  _buildGround() {
    const ground = new THREE.Mesh(
      new THREE.CircleGeometry(30, 48),
      new THREE.MeshStandardMaterial({ color: 0x9db1d4, roughness: 0.95, metalness: 0 }),
    );
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = this.q.shadows;
    this.scene.add(ground);
    // soft warm light pool under tree
    const pool = glowSprite(0xffc37a, 8.5, 0.22);
    pool.position.set(0, 0.25, 0);
    this.scene.add(pool);
    // snow sparkles
    const n = 260;
    const pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, r = 1 + Math.random() * 13;
      pos[i * 3] = Math.cos(a) * r; pos[i * 3 + 1] = 0.03; pos[i * 3 + 2] = Math.sin(a) * r;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.scene.add(new THREE.Points(g, new THREE.PointsMaterial({
      color: 0xffffff, size: 0.055, map: dotTexture(), alphaTest: 0.01, transparent: true, opacity: 0.8, depthWrite: false,
    })));
    // distant hills
    const hillMat = new THREE.MeshStandardMaterial({ color: 0x2e4170, roughness: 1 });
    [[-20, -24, 15, 5.5], [16, -27, 19, 7], [0, -34, 24, 8.5], [-30, -12, 13, 4.5], [29, -14, 14, 5]]
      .forEach(([x, z, r, h]) => {
        const hill = new THREE.Mesh(new THREE.ConeGeometry(r, h, 48), hillMat);
        hill.position.set(x, h / 2 - 0.4, z);
        this.scene.add(hill);
      });
  }

  _buildVillage() {
    // a few cozy houses with warm windows in the distance
    const wallMat = new THREE.MeshStandardMaterial({ color: 0x46507a, roughness: 0.95 });
    const roofMat = new THREE.MeshStandardMaterial({ color: 0xe8eef8, roughness: 0.9 });
    const winMat = new THREE.MeshBasicMaterial({ color: 0xffc37a });
    const spots = [[-9.5, -11, 0.5], [9, -12.5, -0.4], [-13, -7, 0.9], [13.5, -8, -0.8], [5.5, -16, 0.15]];
    spots.forEach(([x, z, ry]) => {
      const house = new THREE.Group();
      const w = 2.2 + Math.random(), h = 1.7 + Math.random() * 0.7;
      const walls = new THREE.Mesh(new THREE.BoxGeometry(w, h, w * 0.9), wallMat);
      walls.position.y = h / 2;
      house.add(walls);
      const roof = new THREE.Mesh(new THREE.ConeGeometry(w * 0.82, 1.05, 4), roofMat);
      roof.position.y = h + 0.5; roof.rotation.y = Math.PI / 4;
      house.add(roof);
      for (let i = 0; i < 3; i++) {
        const win = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.42), winMat);
        win.position.set((i - 1) * w * 0.3, h * 0.52, w * 0.45 + 0.01);
        house.add(win);
      }
      house.position.set(x, 0, z);
      house.rotation.y = ry;
      this.scene.add(house);
    });
    // layered background pine forest (instanced tiers + trunks, fog does depth)
    const pineCount = this.quality === 'high' ? 64 : this.quality === 'balanced' ? 46 : 30;
    const tierGeo = new THREE.ConeGeometry(1, 1, 9);
    const trunkGeo = new THREE.CylinderGeometry(0.09, 0.13, 1, 6);
    const pineMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1 });
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x3d2a1a, roughness: 1 });
    const tiers = new THREE.InstancedMesh(tierGeo, pineMat, pineCount * 3);
    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, pineCount);
    const dummy = new THREE.Object3D();
    const col = new THREE.Color();
    const near = new THREE.Color(0x1f4d33), far = new THREE.Color(0x35507c);
    let placed = 0, guard = 0;
    while (placed < pineCount && guard++ < pineCount * 8) {
      const a = Math.random() * Math.PI * 2;
      const r = 11.5 + Math.pow(Math.random(), 0.8) * 16;
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      if (z > 3 && Math.abs(x) < 9) continue; // keep the opening view clear
      if (Math.hypot(x + 6.9, z + 4.6) < 4.2) continue; // cabin clearing
      const h = 2.8 + Math.random() * 3.6 * (r / 24);
      const depthT = THREE.MathUtils.clamp((r - 11.5) / 16, 0, 1);
      col.copy(near).lerp(far, depthT * 0.85);
      dummy.rotation.set(0, Math.random() * Math.PI, 0);
      for (let tier = 0; tier < 3; tier++) {
        const tw = h * 0.34 * (1 - tier * 0.26);
        const th = h * 0.52;
        dummy.position.set(x, h * (0.34 + tier * 0.27), z);
        dummy.scale.set(tw, th, tw);
        dummy.updateMatrix();
        tiers.setMatrixAt(placed * 3 + tier, dummy.matrix);
        tiers.setColorAt(placed * 3 + tier, col);
      }
      dummy.position.set(x, h * 0.14, z);
      dummy.scale.set(1, h * 0.3, 1);
      dummy.updateMatrix();
      trunks.setMatrixAt(placed, dummy.matrix);
      placed++;
    }
    tiers.count = placed * 3; trunks.count = placed;
    tiers.instanceMatrix.needsUpdate = true;
    trunks.instanceMatrix.needsUpdate = true;
    if (tiers.instanceColor) tiers.instanceColor.needsUpdate = true;
    this.scene.add(tiers, trunks);
  }

  _buildCabin() {
    // Detailed cozy log cabin, mid-ground left of the tree. All procedural:
    // stacked log walls, snow roof, glowing cross-framed windows, wreath
    // door, porch lantern, chimney smoke, eave string lights, woodpile.
    const cabin = new THREE.Group();
    const W = 4.4, D = 3.6, wallH = 2.5;
    const logMat = new THREE.MeshStandardMaterial({ color: 0x6b4426, roughness: 0.95 });
    const logMat2 = new THREE.MeshStandardMaterial({ color: 0x7d5230, roughness: 0.95 });
    const darkWood = new THREE.MeshStandardMaterial({ color: 0x4a3018, roughness: 0.95 });
    const snowMat = new THREE.MeshStandardMaterial({ color: 0xf2f6ff, roughness: 0.95 });
    const stoneMat = new THREE.MeshStandardMaterial({ color: 0x5d6474, roughness: 1 });
    const roofMat = new THREE.MeshStandardMaterial({ color: 0x5e2a24, roughness: 0.9 });

    // stone foundation
    const found = new THREE.Mesh(new THREE.BoxGeometry(W + 0.25, 0.34, D + 0.25), stoneMat);
    found.position.y = 0.14;
    cabin.add(found);

    // stacked log walls (front/back along x, sides along z, ends protrude)
    const logGeoFB = new THREE.CylinderGeometry(0.135, 0.135, W + 0.34, 10);
    const logGeoSide = new THREE.CylinderGeometry(0.135, 0.135, D + 0.1, 10);
    const logDummy = new THREE.Object3D();
    const logCol = new THREE.Color();
    const logsFB = new THREE.InstancedMesh(logGeoFB,
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95 }), 20);
    const logsSide = new THREE.InstancedMesh(logGeoSide, logsFB.material, 20);
    for (let i = 0; i < 10; i++) {
      const y = 0.42 + i * 0.225;
      logCol.set(i % 2 ? 0x6b4426 : 0x7d5230);
      [D / 2, -D / 2].forEach((z, j) => {
        logDummy.position.set(0, y, z);
        logDummy.rotation.set(0, 0, Math.PI / 2);
        logDummy.scale.setScalar(1);
        logDummy.updateMatrix();
        logsFB.setMatrixAt(i * 2 + j, logDummy.matrix);
        logsFB.setColorAt(i * 2 + j, logCol);
      });
      [W / 2, -W / 2].forEach((x, j) => {
        logDummy.position.set(x, y + 0.11, 0);
        logDummy.rotation.set(Math.PI / 2, 0, 0);
        logDummy.updateMatrix();
        logsSide.setMatrixAt(i * 2 + j, logDummy.matrix);
        logsSide.setColorAt(i * 2 + j, logCol);
      });
    }
    [logsFB, logsSide].forEach((m) => {
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
      cabin.add(m);
    });
    // corner posts hide the log seams
    [[W / 2, D / 2], [-W / 2, D / 2], [W / 2, -D / 2], [-W / 2, -D / 2]].forEach(([x, z]) => {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.17, wallH, 10), darkWood);
      post.position.set(x, wallH / 2 + 0.25, z);
      cabin.add(post);
    });

    // gables (triangles at both x ends)
    const gableShape = new THREE.Shape();
    gableShape.moveTo(-D / 2, 0); gableShape.lineTo(D / 2, 0); gableShape.lineTo(0, 1.38);
    gableShape.closePath();
    const gableGeo = new THREE.ExtrudeGeometry(gableShape, { depth: 0.16, bevelEnabled: false });
    [W / 2 - 0.08, -W / 2 - 0.08].forEach((x) => {
      const gable = new THREE.Mesh(gableGeo, logMat2);
      gable.rotation.y = Math.PI / 2;
      gable.position.set(x, wallH + 0.22, 0);
      cabin.add(gable);
    });

    // pitched roof slabs + thick snow blankets
    const ridgeY = wallH + 1.62, eaveY = wallH + 0.18, eaveZ = D / 2 + 0.62;
    const slope = Math.hypot(eaveZ, ridgeY - eaveY);
    const roofAngle = Math.atan2(ridgeY - eaveY, eaveZ);
    [1, -1].forEach((s) => {
      const slab = new THREE.Mesh(new THREE.BoxGeometry(W + 1.0, 0.13, slope + 0.15), roofMat);
      slab.position.set(0, (ridgeY + eaveY) / 2, s * eaveZ / 2);
      slab.rotation.x = s * roofAngle;
      cabin.add(slab);
      const snow = new THREE.Mesh(new THREE.BoxGeometry(W + 1.06, 0.15, slope * 0.94), snowMat);
      snow.position.set(0, (ridgeY + eaveY) / 2 + 0.13, s * (eaveZ / 2 - 0.05));
      snow.rotation.x = s * roofAngle;
      cabin.add(snow);
    });
    const ridgeSnow = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, W + 1.0, 12), snowMat);
    ridgeSnow.rotation.z = Math.PI / 2;
    ridgeSnow.scale.y = 1; ridgeSnow.scale.z = 0.72;
    ridgeSnow.position.y = ridgeY + 0.1;
    cabin.add(ridgeSnow);

    // icicles along the front eave
    const icCount = this.quality === 'saver' ? 10 : 18;
    const icicles = new THREE.InstancedMesh(
      new THREE.ConeGeometry(0.035, 1, 7),
      new THREE.MeshStandardMaterial({ color: 0xdcecfc, roughness: 0.25, metalness: 0.1,
        transparent: true, opacity: 0.88 }), icCount);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < icCount; i++) {
      const len = 0.16 + Math.random() * 0.34;
      dummy.position.set(-W / 2 - 0.3 + (i / (icCount - 1)) * (W + 0.6) + (Math.random() - 0.5) * 0.12,
        eaveY - len / 2 + 0.02, eaveZ - 0.04);
      dummy.rotation.set(Math.PI, 0, 0);
      dummy.scale.set(1, len, 1);
      dummy.updateMatrix();
      icicles.setMatrixAt(i, dummy.matrix);
    }
    icicles.instanceMatrix.needsUpdate = true;
    cabin.add(icicles);

    // glowing windows with cross frames (front pair + one on the side)
    this.cabinWindowMats = [];
    const makeWindow = (w, h) => {
      const g = new THREE.Group();
      const frame = new THREE.Mesh(new THREE.BoxGeometry(w + 0.16, h + 0.16, 0.1), darkWood);
      g.add(frame);
      const paneMat = new THREE.MeshBasicMaterial({ color: 0xffc978 });
      this.cabinWindowMats.push(paneMat);
      const pane = new THREE.Mesh(new THREE.PlaneGeometry(w, h), paneMat);
      pane.position.z = 0.06;
      g.add(pane);
      const barV = new THREE.Mesh(new THREE.BoxGeometry(0.055, h, 0.04), darkWood);
      barV.position.z = 0.08; g.add(barV);
      const barH = new THREE.Mesh(new THREE.BoxGeometry(w, 0.055, 0.04), darkWood);
      barH.position.z = 0.08; g.add(barH);
      // curtain hints
      const curtainMat = new THREE.MeshBasicMaterial({ color: 0xffe3ae });
      [-1, 1].forEach((s) => {
        const cur = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.2, h * 0.94), curtainMat);
        cur.position.set(s * w * 0.38, 0, 0.07);
        g.add(cur);
      });
      const sill = new THREE.Mesh(new THREE.BoxGeometry(w + 0.3, 0.09, 0.2), snowMat);
      sill.position.set(0, -h / 2 - 0.12, 0.05);
      g.add(sill);
      const glow = glowSprite(0xffbe6e, 1.7, 0.42);
      glow.position.z = 0.35;
      g.add(glow);
      return g;
    };
    [-1.42, 1.42].forEach((x) => {
      const win = makeWindow(0.8, 0.95);
      win.position.set(x, 1.62, D / 2 + 0.14);
      cabin.add(win);
    });
    const sideWin = makeWindow(0.68, 0.8);
    sideWin.rotation.y = Math.PI / 2;
    sideWin.position.set(W / 2 + 0.14, 1.62, -0.4);
    cabin.add(sideWin);
    const backWin = makeWindow(0.8, 0.95);
    backWin.rotation.y = Math.PI;
    backWin.position.set(-0.9, 1.62, -D / 2 - 0.14);
    cabin.add(backWin);
    // tiny round attic window in the gable
    const atticMat = new THREE.MeshBasicMaterial({ color: 0xffd9a0 });
    this.cabinWindowMats.push(atticMat);
    const attic = new THREE.Mesh(new THREE.CircleGeometry(0.21, 20), atticMat);
    attic.rotation.y = Math.PI / 2;
    attic.position.set(W / 2 + 0.1, wallH + 0.72, 0);
    cabin.add(attic);
    const atticRim = new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.035, 8, 24), darkWood);
    atticRim.rotation.y = Math.PI / 2;
    atticRim.position.copy(attic.position);
    cabin.add(atticRim);

    // door with wreath, porch posts + snow porch roof + hanging lantern
    const door = new THREE.Mesh(new THREE.BoxGeometry(0.88, 1.9, 0.1),
      new THREE.MeshStandardMaterial({ color: 0x7e1f2b, roughness: 0.65 }));
    door.position.set(0, 1.24, D / 2 + 0.13);
    cabin.add(door);
    const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(1.04, 2.04, 0.07), darkWood);
    doorFrame.position.set(0, 1.27, D / 2 + 0.09);
    cabin.add(doorFrame);
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.05, 12, 10),
      new THREE.MeshStandardMaterial({ color: 0xe3b34e, metalness: 0.8, roughness: 0.3 }));
    knob.position.set(0.32, 1.22, D / 2 + 0.22);
    cabin.add(knob);
    const wreath = new THREE.Group();
    const wreathRing = new THREE.Mesh(new THREE.TorusGeometry(0.27, 0.095, 10, 26),
      new THREE.MeshStandardMaterial({ color: 0x21563a, roughness: 0.95 }));
    wreath.add(wreathRing);
    const berryMat = new THREE.MeshStandardMaterial({ color: 0xd23345, roughness: 0.4,
      emissive: 0x5e0f1a, emissiveIntensity: 0.5 });
    for (let i = 0; i < 11; i++) {
      const a = (i / 11) * Math.PI * 2;
      const berry = new THREE.Mesh(new THREE.SphereGeometry(0.038, 8, 8), berryMat);
      berry.position.set(Math.cos(a) * 0.27, Math.sin(a) * 0.27, 0.085);
      wreath.add(berry);
    }
    const bowMat = new THREE.MeshStandardMaterial({ color: 0xc42b37, roughness: 0.55 });
    [-1, 1].forEach((s) => {
      const wing = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.2, 4), bowMat);
      wing.rotation.z = s * 1.9;
      wing.position.set(s * 0.1, -0.3, 0.08);
      wreath.add(wing);
    });
    wreath.position.set(0, 1.72, D / 2 + 0.24);
    cabin.add(wreath);
    const step = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.16, 0.55), stoneMat);
    step.position.set(0, 0.1, D / 2 + 0.42);
    cabin.add(step);
    const stepSnow = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.06, 0.5), snowMat);
    stepSnow.position.set(0, 0.2, D / 2 + 0.42);
    cabin.add(stepSnow);
    [-0.85, 0.85].forEach((x) => {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 2.35, 10), darkWood);
      post.position.set(x, 1.2, D / 2 + 0.78);
      cabin.add(post);
    });
    const porchRoof = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.1, 1.05), roofMat);
    porchRoof.position.set(0, 2.42, D / 2 + 0.45);
    porchRoof.rotation.x = 0.22;
    cabin.add(porchRoof);
    const porchSnow = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.11, 1.0), snowMat);
    porchSnow.position.set(0, 2.52, D / 2 + 0.43);
    porchSnow.rotation.x = 0.22;
    cabin.add(porchSnow);
    // hanging porch lantern
    const lantern = new THREE.Group();
    const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.3, 6), darkWood);
    chain.position.y = 0.15;
    lantern.add(chain);
    const lampCoreMat = new THREE.MeshBasicMaterial({ color: 0xffd9a0 });
    this.cabinWindowMats.push(lampCoreMat);
    const lampCore = new THREE.Mesh(new THREE.SphereGeometry(0.095, 14, 12), lampCoreMat);
    lantern.add(lampCore);
    const lampCap = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.12, 8), darkWood);
    lampCap.position.y = 0.13;
    lantern.add(lampCap);
    const lampGlow = glowSprite(0xffc37a, 1.5, 0.55);
    lantern.add(lampGlow);
    lantern.position.set(0.62, 2.12, D / 2 + 0.72);
    cabin.add(lantern);
    this.porchLantern = lantern;
    const porchLight = new THREE.PointLight(0xffb45e, 11, 10, 1.9);
    porchLight.position.set(0.4, 2.0, D / 2 + 1.1);
    cabin.add(porchLight);

    // string lights sagging along the front eave
    const bulbCount = this.quality === 'saver' ? 26 : 40;
    const bulbs = new THREE.InstancedMesh(new THREE.SphereGeometry(0.045, 8, 8),
      new THREE.MeshBasicMaterial({ color: 0xffffff }), bulbCount);
    const palette = [0xffd98a, 0xff8fa3, 0x8fd0ff, 0xb8ffb0, 0xffb36b].map((c) => new THREE.Color(c));
    const wirePts = [];
    for (let i = 0; i < bulbCount; i++) {
      const t = i / (bulbCount - 1);
      const x = -W / 2 - 0.35 + t * (W + 0.7);
      const sag = Math.abs(Math.sin(t * Math.PI * 4)) * 0.17;
      const y = eaveY - 0.06 - sag;
      dummy.position.set(x, y, eaveZ + 0.02);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      bulbs.setMatrixAt(i, dummy.matrix);
      bulbs.setColorAt(i, palette[i % palette.length]);
      wirePts.push(new THREE.Vector3(x, y + 0.05, eaveZ + 0.02));
    }
    bulbs.instanceMatrix.needsUpdate = true;
    if (bulbs.instanceColor) bulbs.instanceColor.needsUpdate = true;
    cabin.add(bulbs);
    const wire = new THREE.Mesh(
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3(wirePts), 90, 0.012, 5), darkWood);
    cabin.add(wire);

    // chimney with snow cap; smoke sprites live in world space
    const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.52, 1.5, 0.52), stoneMat);
    chimney.position.set(1.5, ridgeY - 0.25, -0.55);
    cabin.add(chimney);
    const chimCap = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.14, 0.68), snowMat);
    chimCap.position.set(1.5, ridgeY + 0.55, -0.55);
    cabin.add(chimCap);
    this.chimneyLocal = new THREE.Vector3(1.5, ridgeY + 0.68, -0.55);

    // woodpile against the side wall, snow dusted
    const pile = new THREE.Group();
    const endMat = new THREE.MeshStandardMaterial({ color: 0xc9a06b, roughness: 0.9 });
    const rows = [5, 5, 4, 3];
    rows.forEach((count, r) => {
      for (let i = 0; i < count; i++) {
        const log = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.95, 10),
          r % 2 ? logMat : logMat2);
        log.rotation.x = Math.PI / 2;
        log.position.set((i - (count - 1) / 2) * 0.28, 0.15 + r * 0.24, 0);
        pile.add(log);
        const end = new THREE.Mesh(new THREE.CircleGeometry(0.115, 12), endMat);
        end.position.set(log.position.x, log.position.y, 0.485);
        pile.add(end);
      }
    });
    const pileSnow = new THREE.Mesh(new THREE.SphereGeometry(0.62, 16, 12), snowMat);
    pileSnow.scale.set(1.25, 0.3, 0.85);
    pileSnow.position.y = 1.02;
    pile.add(pileSnow);
    pile.position.set(-W / 2 - 0.15, 0, 0.55);
    pile.rotation.y = Math.PI / 2;
    cabin.add(pile);
    // a barrel + leaning sled by the door
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.26, 0.68, 14), logMat);
    barrel.position.set(-1.15, 0.36, D / 2 + 0.5);
    cabin.add(barrel);
    const barrelSnow = new THREE.Mesh(new THREE.CylinderGeometry(0.31, 0.31, 0.08, 14), snowMat);
    barrelSnow.position.set(-1.15, 0.73, D / 2 + 0.5);
    cabin.add(barrelSnow);

    cabin.traverse((o) => { if (o.isMesh) o.castShadow = this.q.shadows; });
    // generous invisible tap target: tapping the cabin opens its door
    const cabinHit = new THREE.Mesh(new THREE.BoxGeometry(W + 0.9, 4.7, D + 1.5),
      new THREE.MeshBasicMaterial({ visible: false }));
    cabinHit.position.set(0, 2.2, 0.35);
    cabinHit.name = 'cabin-hit';
    cabin.add(cabinHit);
    this.cabinHit = cabinHit;
    cabin.position.set(-6.9, 0, -4.6);
    cabin.rotation.y = 0.98; // front door faces the tree / opening camera
    cabin.scale.setScalar(1.04);
    this.cabin = cabin;
    this.scene.add(cabin);

    // soft chimney smoke: recycled sprites rising, expanding, drifting
    const smokeCount = this.quality === 'high' ? 26 : this.quality === 'balanced' ? 18 : 11;
    this.smoke = [];
    for (let i = 0; i < smokeCount; i++) {
      const s = glowSprite(0xcfd8ea, 1, 0);
      s.material.blending = THREE.NormalBlending;
      this.scene.add(s);
      this.smoke.push({ sprite: s, phase: i / smokeCount });
    }
  }

  _buildGroundExtras() {
    const snowMat = new THREE.MeshStandardMaterial({ color: 0xd7e2f4, roughness: 0.97 });
    const dummy = new THREE.Object3D();

    // snow drifts (instanced flattened mounds, kept out of the play area)
    const driftCount = this.quality === 'saver' ? 16 : 28;
    const drifts = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 18, 12), snowMat, driftCount);
    let di = 0, guard = 0;
    while (di < driftCount && guard++ < 300) {
      const a = Math.random() * Math.PI * 2;
      const r = 4.2 + Math.random() * 10;
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      if (Math.hypot(x + 6.9, z + 4.6) < 3.6) continue;
      if (Math.hypot(x - 3.12, z - 1.42) < 1.6) continue; // mailbox
      if (Math.hypot(x + 2.55, z - 2.35) < 1.5) continue; // character
      dummy.position.set(x, -0.12, z);
      dummy.rotation.set(0, Math.random() * Math.PI, 0);
      dummy.scale.set(0.65 + Math.random() * 1.15, 0.16 + Math.random() * 0.22, 0.6 + Math.random() * 0.9);
      dummy.updateMatrix();
      drifts.setMatrixAt(di++, dummy.matrix);
    }
    drifts.count = di;
    drifts.instanceMatrix.needsUpdate = true;
    drifts.receiveShadow = this.q.shadows;
    this.scene.add(drifts);

    // wooden fence arc behind the clearing, snow-capped posts
    const fence = new THREE.Group();
    const fenceWood = new THREE.MeshStandardMaterial({ color: 0x5a3d24, roughness: 0.95 });
    const postCount = 20;
    const posts = new THREE.InstancedMesh(new THREE.BoxGeometry(0.13, 1.0, 0.13), fenceWood, postCount);
    const caps = new THREE.InstancedMesh(new THREE.BoxGeometry(0.2, 0.09, 0.2), snowMat, postCount);
    const rails = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.09, 0.05), fenceWood, (postCount - 1) * 2);
    const fencePts = [];
    for (let i = 0; i < postCount; i++) {
      const a = Math.PI * (0.72 + (i / (postCount - 1)) * 1.35); // back + sides, front open
      const r = 10.2 + Math.sin(i * 1.7) * 0.35;
      fencePts.push(new THREE.Vector3(Math.cos(a) * r, 0, Math.sin(a) * r));
    }
    fencePts.forEach((p, i) => {
      dummy.position.set(p.x, 0.48, p.z);
      dummy.rotation.set(0, Math.atan2(p.x, p.z), (Math.random() - 0.5) * 0.05);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      posts.setMatrixAt(i, dummy.matrix);
      dummy.position.y = 1.0;
      dummy.updateMatrix();
      caps.setMatrixAt(i, dummy.matrix);
    });
    let ri = 0;
    for (let i = 0; i < postCount - 1; i++) {
      const a = fencePts[i], b = fencePts[i + 1];
      if (Math.hypot((a.x + b.x) / 2 + 6.9, (a.z + b.z) / 2 + 4.6) < 3.4) continue; // cabin gap
      [0.72, 0.38].forEach((y) => {
        dummy.position.set((a.x + b.x) / 2, y, (a.z + b.z) / 2);
        dummy.rotation.set(0, Math.atan2(b.x - a.x, b.z - a.z) + Math.PI / 2, 0);
        dummy.scale.set(a.distanceTo(b) + 0.1, 1, 1);
        dummy.updateMatrix();
        rails.setMatrixAt(ri++, dummy.matrix);
      });
    }
    rails.count = ri;
    [posts, caps, rails].forEach((m) => { m.instanceMatrix.needsUpdate = true; fence.add(m); });
    this.scene.add(fence);

    // lantern path + footprints from the cabin door toward the tree
    const path = new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(-4.7, 0, -2.55),
      new THREE.Vector3(-3.9, 0, 0.4),
      new THREE.Vector3(-2.35, 0, 1.55));
    this.pathLanternMats = [];
    const postMat = new THREE.MeshStandardMaterial({ color: 0x3d2a1a, roughness: 0.95 });
    for (let i = 0; i < 5; i++) {
      const t = 0.06 + i * 0.22;
      const p = path.getPoint(t);
      const tan = path.getTangent(t);
      const side = i % 2 ? 1 : -1;
      const lx = p.x - tan.z * side * 0.55, lz = p.z + tan.x * side * 0.55;
      const g = new THREE.Group();
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 0.85, 8), postMat);
      post.position.y = 0.42;
      g.add(post);
      const coreMat = new THREE.MeshBasicMaterial({ color: 0xffd9a0 });
      this.pathLanternMats.push(coreMat);
      const core = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 10), coreMat);
      core.position.y = 0.95;
      g.add(core);
      const cap = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.16, 8), postMat);
      cap.position.y = 1.12;
      g.add(cap);
      const capSnow = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.09, 8), snowMat);
      capSnow.position.y = 1.18;
      g.add(capSnow);
      const glow = glowSprite(0xffc37a, 1.05, 0.5);
      glow.position.y = 0.95;
      g.add(glow);
      const mound = new THREE.Mesh(new THREE.SphereGeometry(0.3, 14, 10), snowMat);
      mound.scale.set(1, 0.3, 1);
      mound.position.y = 0.02;
      g.add(mound);
      g.position.set(lx, 0, lz);
      this.scene.add(g);
    }
    // footprints pressed into the snow along the path
    const printMat = new THREE.MeshStandardMaterial({ color: 0x8fa5c9, roughness: 1 });
    const prints = new THREE.InstancedMesh(new THREE.CircleGeometry(0.11, 12), printMat, 22);
    for (let i = 0; i < 22; i++) {
      const t = i / 21;
      const p = path.getPoint(t);
      const tan = path.getTangent(t);
      const side = i % 2 ? 0.16 : -0.16;
      dummy.position.set(p.x - tan.z * side, 0.015, p.z + tan.x * side);
      dummy.rotation.set(-Math.PI / 2, 0, Math.atan2(tan.x, tan.z));
      dummy.scale.set(0.75, 1.35, 1);
      dummy.updateMatrix();
      prints.setMatrixAt(i, dummy.matrix);
    }
    prints.instanceMatrix.needsUpdate = true;
    this.scene.add(prints);

    // snowman near the cabin, scarf + carrot + stick arms
    const snowman = new THREE.Group();
    const smMat = new THREE.MeshStandardMaterial({ color: 0xf4f8ff, roughness: 0.9 });
    [[0.52, 0.42], [0.38, 1.08], [0.27, 1.58]].forEach(([r, y]) => {
      const ball = new THREE.Mesh(new THREE.SphereGeometry(r, 22, 18), smMat);
      ball.position.y = y;
      snowman.add(ball);
    });
    const coalMat = new THREE.MeshStandardMaterial({ color: 0x1c1c22, roughness: 0.6 });
    [-0.09, 0.09].forEach((x) => {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.032, 10, 8), coalMat);
      eye.position.set(x, 1.66, 0.24);
      snowman.add(eye);
    });
    [1.22, 1.02, 0.82].forEach((y) => {
      const btn = new THREE.Mesh(new THREE.SphereGeometry(0.04, 10, 8), coalMat);
      btn.position.set(0, y, 0.36 - (1.22 - y) * 0.18);
      snowman.add(btn);
    });
    const carrot = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.34, 10),
      new THREE.MeshStandardMaterial({ color: 0xe87c2a, roughness: 0.7 }));
    carrot.rotation.x = Math.PI / 2 + 0.12;
    carrot.position.set(0, 1.57, 0.38);
    snowman.add(carrot);
    const smScarf = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.085, 10, 22),
      new THREE.MeshStandardMaterial({ color: 0x2e7d4f, roughness: 0.85 }));
    smScarf.rotation.x = Math.PI / 2 - 0.15;
    smScarf.position.y = 1.38;
    snowman.add(smScarf);
    const smTail = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.42, 0.05),
      smScarf.material);
    smTail.position.set(0.2, 1.12, 0.3);
    smTail.rotation.z = 0.18;
    snowman.add(smTail);
    const stickMat = new THREE.MeshStandardMaterial({ color: 0x4a3220, roughness: 1 });
    [-1, 1].forEach((s) => {
      const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.035, 0.85, 7), stickMat);
      arm.position.set(s * 0.55, 1.28, 0);
      arm.rotation.z = s * 1.15;
      snowman.add(arm);
      const twig = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.02, 0.3, 6), stickMat);
      twig.position.set(s * 0.88, 1.52, 0);
      twig.rotation.z = s * 0.6;
      snowman.add(twig);
    });
    const hatMat = new THREE.MeshStandardMaterial({ color: 0x2b2b36, roughness: 0.7 });
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.045, 22), hatMat);
    brim.position.y = 1.82;
    snowman.add(brim);
    const topHat = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.21, 0.34, 22), hatMat);
    topHat.position.y = 2.0;
    snowman.add(topHat);
    const hatBand = new THREE.Mesh(new THREE.CylinderGeometry(0.215, 0.215, 0.09, 22),
      new THREE.MeshStandardMaterial({ color: 0xc42b37, roughness: 0.6 }));
    hatBand.position.y = 1.88;
    snowman.add(hatBand);
    snowman.traverse((o) => { if (o.isMesh) o.castShadow = this.q.shadows; });
    snowman.position.set(-4.35, 0, -1.35);
    snowman.rotation.y = 0.75;
    this.scene.add(snowman);

    // frozen pond with a moonlight sheen, right background
    const pond = new THREE.Group();
    const ice = new THREE.Mesh(new THREE.CircleGeometry(1.9, 36),
      new THREE.MeshStandardMaterial({ color: 0x8fb8e2, roughness: 0.14, metalness: 0.45 }));
    ice.rotation.x = -Math.PI / 2;
    ice.scale.set(1, 0.62, 1);
    ice.position.y = 0.02;
    pond.add(ice);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(1.9, 0.16, 10, 40), snowMat);
    rim.rotation.x = Math.PI / 2;
    rim.scale.set(1, 0.62, 0.55);
    rim.position.y = 0.03;
    pond.add(rim);
    const sheen = new THREE.Mesh(new THREE.PlaneGeometry(0.55, 2.0),
      new THREE.MeshBasicMaterial({ color: 0xdceaff, transparent: true, opacity: 0.22,
        blending: THREE.AdditiveBlending, depthWrite: false }));
    sheen.rotation.x = -Math.PI / 2;
    sheen.rotation.z = 0.5;
    sheen.position.set(-0.5, 0.045, 0);
    pond.add(sheen);
    pond.position.set(6.6, 0, -4.9);
    pond.rotation.y = -0.4;
    this.scene.add(pond);
  }

  _buildCharacter() {
    // Chibi green ogre in a Santa suit (procedural, inspired by the
    // reference the owner sent): big round head, trumpet ears, sleepy
    // eyes, flat nose; holding a gingerbread man's hand, gift sack beside
    // him. Idle bob/sway, gingerbread bounce; clickable -> mascot bubble.
    const g = new THREE.Group();
    const inner = new THREE.Group();
    g.add(inner);
    const skin = new THREE.MeshStandardMaterial({ color: 0x9fbf3f, roughness: 0.62 });
    const skinDark = new THREE.MeshStandardMaterial({ color: 0x7fa332, roughness: 0.7 });
    const red = new THREE.MeshStandardMaterial({ color: 0xc1272d, roughness: 0.62 });
    const white = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95 });
    const black = new THREE.MeshStandardMaterial({ color: 0x17171c, roughness: 0.45 });
    const gold = new THREE.MeshStandardMaterial({ color: 0xe3b34e, metalness: 0.8, roughness: 0.32 });
    const green = new THREE.MeshStandardMaterial({ color: 0x1e7a46, roughness: 0.8 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x2c2410, roughness: 0.55 });

    // ---- body: red Santa suit, white trim, black belt, gold buckle ----
    const torso = new THREE.Mesh(new THREE.SphereGeometry(0.5, 26, 20), red);
    torso.scale.set(1.02, 1.02, 0.86);
    torso.position.y = 0.72;
    inner.add(torso);
    const trim = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.62, 0.06), white);
    trim.position.set(0, 0.82, 0.42);
    trim.rotation.x = 0.1;
    inner.add(trim);
    const hem = new THREE.Mesh(new THREE.TorusGeometry(0.47, 0.075, 10, 28), white);
    hem.rotation.x = Math.PI / 2;
    hem.scale.set(1.05, 0.88, 1);
    hem.position.y = 0.34;
    inner.add(hem);
    const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.525, 0.525, 0.17, 26, 1, true), black);
    belt.scale.set(1.02, 1, 0.86);
    belt.position.y = 0.6;
    inner.add(belt);
    const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.19, 0.05), gold);
    buckle.position.set(0, 0.6, 0.45);
    inner.add(buckle);
    const buckleHole = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.1, 0.055), black);
    buckleHole.position.set(0, 0.6, 0.452);
    inner.add(buckleHole);
    const button = new THREE.Mesh(new THREE.SphereGeometry(0.055, 12, 10), white);
    button.position.set(0, 0.98, 0.45);
    inner.add(button);
    // elf collar: white fur ring + green zigzag points
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.09, 10, 24), white);
    collar.rotation.x = Math.PI / 2 - 0.12;
    collar.position.y = 1.16;
    inner.add(collar);
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2;
      const point = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.22, 4), green);
      point.position.set(Math.cos(a) * 0.4, 1.08, Math.sin(a) * 0.36);
      point.rotation.x = Math.PI + Math.sin(a) * 0.5;
      point.rotation.z = -Math.cos(a) * 0.5;
      inner.add(point);
    }
    // short red legs, white cuffs, black boots
    [-0.22, 0.22].forEach((x) => {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.16, 0.3, 14), red);
      leg.position.set(x, 0.26, 0);
      inner.add(leg);
      const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.155, 0.05, 8, 18), white);
      cuff.rotation.x = Math.PI / 2;
      cuff.position.set(x, 0.16, 0);
      inner.add(cuff);
      const boot = new THREE.Mesh(new THREE.SphereGeometry(0.19, 18, 14), black);
      boot.scale.set(0.95, 0.62, 1.45);
      boot.position.set(x, 0.1, 0.09);
      inner.add(boot);
    });

    // ---- arms: left waves, right reaches down to hold gingerbread ----
    const makeArm = (s) => {
      const pivot = new THREE.Group();
      pivot.position.set(s * 0.48, 1.0, 0.02);
      const sleeve = new THREE.Mesh(new THREE.CapsuleGeometry(0.14, 0.3, 6, 14), red);
      sleeve.position.y = -0.24;
      pivot.add(sleeve);
      const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.135, 0.05, 8, 18), white);
      cuff.rotation.x = Math.PI / 2;
      cuff.position.y = -0.44;
      pivot.add(cuff);
      const hand = new THREE.Mesh(new THREE.SphereGeometry(0.125, 16, 14), skin);
      hand.position.y = -0.56;
      pivot.add(hand);
      inner.add(pivot);
      return pivot;
    };
    this.charArmL = makeArm(-1);
    this.charArmL.rotation.z = 0.42;
    this.charArmR = makeArm(1);
    this.charArmR.rotation.z = -0.92; // reaching out/down toward gingerbread

    // ---- head: big, round, trumpet ears, sleepy face ----
    const head = new THREE.Group();
    head.position.y = 1.52;
    inner.add(head);
    this.charHead = head;
    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.53, 30, 24), skin);
    skull.scale.set(1.06, 0.94, 0.92);
    head.add(skull);
    const jaw = new THREE.Mesh(new THREE.SphereGeometry(0.42, 24, 18), skin);
    jaw.scale.set(1.08, 0.72, 0.9);
    jaw.position.set(0, -0.28, 0.05);
    head.add(jaw);
    const chin = new THREE.Mesh(new THREE.SphereGeometry(0.2, 16, 12), skinDark);
    chin.scale.set(1.25, 0.55, 0.8);
    chin.position.set(0, -0.47, 0.22);
    head.add(chin);
    // trumpet ears sticking out sideways
    [-1, 1].forEach((s) => {
      const ear = new THREE.Group();
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.07, 0.3, 10), skin);
      stem.rotation.z = Math.PI / 2;
      stem.position.x = s * 0.13;
      ear.add(stem);
      const flare = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.06, 0.2, 16, 1, true),
        new THREE.MeshStandardMaterial({ color: 0x9fbf3f, roughness: 0.62, side: THREE.DoubleSide }));
      flare.rotation.z = s * Math.PI / 2;
      flare.position.x = s * 0.34;
      ear.add(flare);
      const earHole = new THREE.Mesh(new THREE.CircleGeometry(0.13, 16), skinDark);
      earHole.rotation.y = s * Math.PI / 2;
      earHole.position.x = s * 0.43;
      ear.add(earHole);
      ear.position.set(s * 0.5, 0.14, 0);
      ear.rotation.z = s * 0.1;
      head.add(ear);
    });
    // sleepy eyes under heavy lids + brow ridge
    this.charEyes = [];
    [-0.2, 0.2].forEach((x) => {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.062, 14, 12), dark);
      eye.scale.set(1.25, 0.72, 0.55);
      eye.position.set(x, 0.06, 0.46);
      head.add(eye);
      this.charEyes.push(eye);
      const lid = new THREE.Mesh(new THREE.SphereGeometry(0.085, 14, 10), skinDark);
      lid.scale.set(1.35, 0.5, 0.6);
      lid.position.set(x, 0.125, 0.45);
      head.add(lid);
    });
    const brow = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.055, 8, 24, Math.PI), skinDark);
    brow.position.set(0, 0.14, 0.42);
    brow.rotation.x = -0.35;
    head.add(brow);
    // flat wide nose + nostrils
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.13, 18, 14), skin);
    nose.scale.set(1.45, 0.62, 0.75);
    nose.position.set(0, -0.1, 0.47);
    head.add(nose);
    [-0.07, 0.07].forEach((x) => {
      const nostril = new THREE.Mesh(new THREE.SphereGeometry(0.026, 8, 8), skinDark);
      nostril.position.set(x, -0.14, 0.55);
      head.add(nostril);
    });
    // small flat mouth, cheeks
    const mouth = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.02, 8, 20, Math.PI * 0.8),
      new THREE.MeshStandardMaterial({ color: 0x5d7028, roughness: 0.7 }));
    mouth.rotation.z = Math.PI * 1.1;
    mouth.position.set(0, -0.3, 0.46);
    head.add(mouth);
    [-0.36, 0.36].forEach((x) => {
      const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.14, 16, 12), skin);
      cheek.scale.set(1, 0.8, 0.6);
      cheek.position.set(x, -0.2, 0.34);
      head.add(cheek);
    });

    // ---- Santa hat: white fur brim, drooping cone, pompom ----
    const hat = new THREE.Group();
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.57, 0.19, 26), white);
    hat.add(brim);
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.5, 0.78, 26), red);
    cone.position.set(0.1, 0.42, 0);
    cone.rotation.z = -0.3;
    hat.add(cone);
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.5, 18), red);
    tip.position.set(0.42, 0.68, 0);
    tip.rotation.z = -1.85;
    hat.add(tip);
    const pompom = new THREE.Mesh(new THREE.SphereGeometry(0.15, 18, 14), white);
    pompom.position.set(0.62, 0.55, 0);
    hat.add(pompom);
    hat.position.set(-0.03, 0.42, 0);
    hat.rotation.z = 0.1;
    head.add(hat);
    this.charHat = hat;

    // ---- gingerbread man holding his hand ----
    const gb = new THREE.Group();
    const dough = new THREE.MeshStandardMaterial({ color: 0xb06a32, roughness: 0.85 });
    const icing = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.7 });
    const gbHead = new THREE.Mesh(new THREE.SphereGeometry(0.2, 20, 16), dough);
    gbHead.scale.set(1, 1, 0.62);
    gbHead.position.y = 0.72;
    gb.add(gbHead);
    const gbBody = new THREE.Mesh(new THREE.CapsuleGeometry(0.17, 0.26, 6, 16), dough);
    gbBody.scale.set(1, 1, 0.6);
    gbBody.position.y = 0.38;
    gb.add(gbBody);
    const gbArmL = new THREE.Mesh(new THREE.CapsuleGeometry(0.07, 0.24, 5, 12), dough);
    gbArmL.scale.z = 0.6;
    gbArmL.position.set(-0.26, 0.56, 0);
    gbArmL.rotation.z = 2.25; // raised up to the ogre's hand
    gb.add(gbArmL);
    const gbArmR = new THREE.Mesh(new THREE.CapsuleGeometry(0.07, 0.24, 5, 12), dough);
    gbArmR.scale.z = 0.6;
    gbArmR.position.set(0.27, 0.46, 0);
    gbArmR.rotation.z = -0.95;
    gb.add(gbArmR);
    this.gbArmR = gbArmR;
    [-1, 1].forEach((s) => {
      const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.085, 0.2, 5, 12), dough);
      leg.scale.z = 0.6;
      leg.position.set(s * 0.13, 0.1, 0);
      leg.rotation.z = s * 0.42;
      gb.add(leg);
      const icingWave = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.022, 6, 14, Math.PI), icing);
      icingWave.position.set(s * 0.2, 0.03, 0.07);
      icingWave.rotation.z = Math.PI;
      gb.add(icingWave);
    });
    [-0.07, 0.07].forEach((x) => {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.028, 10, 8), dark);
      eye.position.set(x, 0.76, 0.12);
      gb.add(eye);
    });
    const gbSmile = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.016, 6, 16, Math.PI), icing);
    gbSmile.rotation.z = Math.PI;
    gbSmile.position.set(0, 0.68, 0.125);
    gb.add(gbSmile);
    [0.48, 0.34].forEach((y) => {
      const btn = new THREE.Mesh(new THREE.SphereGeometry(0.035, 10, 8), icing);
      btn.position.set(0, y, 0.11);
      gb.add(btn);
    });
    // mini Santa hat
    const gbBrim = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.21, 0.08, 18), white);
    gbBrim.position.y = 0.9;
    gb.add(gbBrim);
    const gbCone = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.34, 18), red);
    gbCone.position.set(0.04, 1.08, 0);
    gbCone.rotation.z = -0.22;
    gb.add(gbCone);
    const gbPom = new THREE.Mesh(new THREE.SphereGeometry(0.065, 12, 10), white);
    gbPom.position.set(0.13, 1.22, 0);
    gb.add(gbPom);
    gb.position.set(1.12, 0, 0.18);
    gb.rotation.y = -0.15;
    g.add(gb);
    this.gingerbread = gb;

    // ---- big red gift sack on the snow beside him ----
    const sack = new THREE.Group();
    const sackBody = new THREE.Mesh(new THREE.SphereGeometry(0.52, 24, 20), red);
    sackBody.scale.set(1.02, 1.08, 0.88);
    sackBody.position.y = 0.5;
    sack.add(sackBody);
    const sackNeck = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.42, 0.34, 18), red);
    sackNeck.position.y = 1.02;
    sackNeck.rotation.z = 0.18;
    sack.add(sackNeck);
    const furFlap = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.11, 10, 24), white);
    furFlap.rotation.x = Math.PI / 2 - 0.42;
    furFlap.position.set(0.04, 1.06, 0.08);
    sack.add(furFlap);
    const sackBuckle = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.14, 0.05), gold);
    sackBuckle.position.set(0.1, 0.82, 0.46);
    sackBuckle.rotation.x = -0.25;
    sack.add(sackBuckle);
    const giftPeek = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.34, 0.34),
      new THREE.MeshStandardMaterial({ color: 0x2e7d4f, roughness: 0.55 }));
    giftPeek.position.set(-0.12, 1.18, -0.05);
    giftPeek.rotation.set(0.3, 0.5, 0.22);
    sack.add(giftPeek);
    const giftRib = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.36, 0.36), gold);
    giftRib.position.copy(giftPeek.position);
    giftRib.rotation.copy(giftPeek.rotation);
    sack.add(giftRib);
    sack.position.set(-1.08, 0, -0.12);
    sack.rotation.y = 0.5;
    g.add(sack);

    // snow mound + warm glow at their feet
    const mound = new THREE.Mesh(new THREE.SphereGeometry(0.85, 20, 14),
      new THREE.MeshStandardMaterial({ color: 0xf2f6ff, roughness: 0.95 }));
    mound.scale.set(1.45, 0.16, 0.92);
    mound.position.set(0.1, 0.01, 0.05);
    g.add(mound);
    const glow = glowSprite(0xffd98a, 2.3, 0.26);
    glow.position.y = 1.0;
    g.add(glow);

    g.traverse((o) => { if (o.isMesh) o.castShadow = this.q.shadows; });

    // generous invisible tap target covering ogre + gingerbread
    const hit = new THREE.Mesh(new THREE.SphereGeometry(1.05, 10, 10),
      new THREE.MeshBasicMaterial({ visible: false }));
    hit.position.set(0.25, 1.0, 0.1);
    hit.name = 'mascot-hit';
    g.add(hit);
    this.mascotHit = hit;
    this.character = g;
    this.charInner = inner;
    this.charWaveUntil = 0;

    // left of the tree from the opening camera, clear of mailbox + buttons
    g.position.set(-2.38, 0, 2.55);
    g.rotation.y = 0.78; // face the opening camera
    g.scale.setScalar(0.98);
    this.scene.add(g);
  }

  characterWave() { this.charWaveUntil = this.elapsed + 1.8; }

  _buildTree() {
    // trunk
    const trunk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.24, 1.15, 10),
      new THREE.MeshStandardMaterial({ color: 0x4a3220, roughness: 1 }),
    );
    trunk.position.y = 0.5;
    trunk.castShadow = this.q.shadows;
    this.treeGroup.add(trunk);
    // tree stand + skirt
    const skirt = new THREE.Mesh(
      new THREE.CylinderGeometry(1.05, 1.45, 0.16, 36),
      new THREE.MeshStandardMaterial({ color: 0x7e1f2b, roughness: 0.85 }),
    );
    skirt.position.y = 0.09;
    skirt.receiveShadow = this.q.shadows;
    this.treeGroup.add(skirt);
    const skirtTrim = new THREE.Mesh(
      new THREE.TorusGeometry(1.42, 0.045, 8, 44),
      new THREE.MeshStandardMaterial({ color: 0xe3b34e, metalness: 0.8, roughness: 0.35 }),
    );
    skirtTrim.rotation.x = Math.PI / 2; skirtTrim.position.y = 0.13;
    this.treeGroup.add(skirtTrim);

    // inner dark cone so gaps show deep foliage, not sky
    const inner = new THREE.Mesh(
      new THREE.ConeGeometry(TREE.maxRadius * 0.7, (TREE.topY - TREE.baseY) * 0.92, 24, 1, true),
      new THREE.MeshStandardMaterial({ color: 0x14291c, roughness: 1, side: THREE.DoubleSide }),
    );
    inner.position.y = TREE.baseY + (TREE.topY - TREE.baseY) * 0.46;
    this.treeGroup.add(inner);

    this._buildFoliage();
    this._buildGarlandAndLights();

    // star topper
    this.starGroup = new THREE.Group();
    this.starGroup.position.y = TREE.topY + 0.2;
    this.starMesh = new THREE.Mesh(starGeometry(0.34, 0.145, 0.09),
      new THREE.MeshStandardMaterial({
        color: 0xffd98a, metalness: 0.65, roughness: 0.22,
        emissive: 0xffbe4d, emissiveIntensity: 1.5,
      }));
    this.starMesh.name = 'star';
    this.starGroup.add(this.starMesh);
    const starGlow = glowSprite(0xffd98a, 1.45, 0.62);
    this.starGroup.add(starGlow);
    this.starGlow = starGlow;
    const starLight = new THREE.PointLight(0xffd98a, 7, 6, 1.8);
    this.starGroup.add(starLight);
    this.treeGroup.add(this.starGroup);

    // invisible placement proxy cone
    this.proxy = new THREE.Mesh(
      new THREE.ConeGeometry(TREE.maxRadius, TREE.topY - TREE.baseY, 32, 8, true),
      new THREE.MeshBasicMaterial({ visible: false }),
    );
    this.proxy.position.y = (TREE.baseY + TREE.topY) / 2;
    this.proxy.name = 'proxy';
    this.treeGroup.add(this.proxy);

    // a few gift boxes under the tree (decor, not user ornaments)
    const giftCols = [0xc42b37, 0x2e7d4f, 0x4a90d9, 0x8b5cf6];
    giftCols.forEach((col, i) => {
      const a = i * 1.7 + 0.5, r = 1.75;
      const s = 0.42 + (i % 2) * 0.16;
      const gift = new THREE.Group();
      const box = new THREE.Mesh(new THREE.BoxGeometry(s, s * 0.8, s),
        new THREE.MeshStandardMaterial({ color: col, roughness: 0.5 }));
      box.position.y = s * 0.4;
      gift.add(box);
      const rib = new THREE.Mesh(new THREE.BoxGeometry(s * 0.22, s * 0.84, s * 1.02),
        new THREE.MeshStandardMaterial({ color: 0xe3b34e, metalness: 0.7, roughness: 0.35 }));
      rib.position.y = s * 0.4;
      gift.add(rib);
      gift.position.set(Math.cos(a) * r, 0, Math.sin(a) * r);
      gift.rotation.y = a + 0.4;
      this.scene.add(gift);
    });
  }

  _buildMailbox() {
    // Red mailbox beside the tree: letters to the owner go in here.
    // Procedural geometry only; clickable via an invisible hit box.
    const mb = new THREE.Group();
    const red = new THREE.MeshStandardMaterial({ color: 0xb02330, roughness: 0.42, metalness: 0.25 });
    const redDark = new THREE.MeshStandardMaterial({ color: 0x8c1a26, roughness: 0.5, metalness: 0.2 });
    const gold = new THREE.MeshStandardMaterial({ color: 0xe3b34e, metalness: 0.8, roughness: 0.32 });
    const snowMat = new THREE.MeshStandardMaterial({ color: 0xf2f6ff, roughness: 0.95 });
    const wood = new THREE.MeshStandardMaterial({ color: 0x5a3d24, roughness: 0.95 });

    // post + cross brace, sunk into the snow
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.13, 1.05, 0.13), wood);
    post.position.y = 0.5;
    mb.add(post);
    const brace = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.09, 0.34), wood);
    brace.position.y = 1.0;
    mb.add(brace);
    const snowMound = new THREE.Mesh(new THREE.SphereGeometry(0.42, 20, 14), snowMat);
    snowMound.scale.set(1.25, 0.32, 1.25);
    snowMound.position.y = 0.02;
    mb.add(snowMound);

    // body: box + half-cylinder roof (classic tunnel mailbox)
    const body = new THREE.Group();
    body.position.y = 1.05;
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.42, 0.92), red);
    box.position.y = 0.21;
    body.add(box);
    const roof = new THREE.Mesh(
      new THREE.CylinderGeometry(0.31, 0.31, 0.92, 24, 1, false, 0, Math.PI), red);
    roof.rotation.z = Math.PI / 2;
    roof.rotation.y = Math.PI / 2;
    roof.position.y = 0.42;
    body.add(roof);
    // snow cap hugging the roof curve
    const cap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.328, 0.328, 0.72, 24, 1, false, 0, Math.PI), snowMat);
    cap.rotation.z = Math.PI / 2;
    cap.rotation.y = Math.PI / 2;
    cap.position.y = 0.44;
    body.add(cap);
    const capBlob = new THREE.Mesh(new THREE.SphereGeometry(0.17, 16, 12), snowMat);
    capBlob.scale.set(1.35, 0.38, 1.7);
    capBlob.position.y = 0.72;
    body.add(capBlob);

    // front door (facing +z local) with gold rim, knob and letter slot
    const door = new THREE.Mesh(new THREE.CircleGeometry(0.285, 28), redDark);
    door.position.set(0, 0.42, 0.465);
    body.add(door);
    const doorLow = new THREE.Mesh(new THREE.PlaneGeometry(0.57, 0.42), redDark);
    doorLow.position.set(0, 0.21, 0.465);
    body.add(doorLow);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.285, 0.022, 8, 36), gold);
    rim.position.set(0, 0.42, 0.47);
    body.add(rim);
    const slot = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.045, 0.03),
      new THREE.MeshStandardMaterial({ color: 0x2a1408, roughness: 0.8 }));
    slot.position.set(0, 0.47, 0.48);
    body.add(slot);
    // an envelope peeking out of the slot
    const env = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.19),
      new THREE.MeshStandardMaterial({ color: 0xfff6e0, roughness: 0.85, side: THREE.DoubleSide }));
    env.position.set(0.02, 0.56, 0.5);
    env.rotation.x = -0.32;
    env.rotation.z = 0.07;
    body.add(env);
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.045, 14, 12), gold);
    knob.position.set(0, 0.24, 0.5);
    body.add(knob);
    // gold band around the body
    const band = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.05, 0.94), gold);
    band.position.y = 0.06;
    body.add(band);

    // signal flag on the side, raised = "you've got mail"
    const flagPivot = new THREE.Group();
    flagPivot.position.set(0.33, 0.34, 0.28);
    const flagArm = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.42, 0.035), gold);
    flagArm.position.y = 0.19;
    flagPivot.add(flagArm);
    const flagCloth = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.17, 0.26),
      new THREE.MeshStandardMaterial({ color: 0xe8c476, roughness: 0.55, emissive: 0x6b4d10, emissiveIntensity: 0.35 }));
    flagCloth.position.set(0, 0.36, -0.12);
    flagPivot.add(flagCloth);
    flagPivot.rotation.x = -0.12; // raised, slight lean
    body.add(flagPivot);
    this.mailboxFlag = flagPivot;
    this.mailboxFlagUntil = 0;

    // warm lantern glow so it reads at night
    const glow = glowSprite(0xffc37a, 1.9, 0.34);
    glow.position.set(0, 0.45, 0.55);
    body.add(glow);
    this.mailboxGlow = glow;
    const lamp = new THREE.PointLight(0xffb45e, 2.6, 4.5, 1.9);
    lamp.position.set(0, 0.7, 0.85);
    body.add(lamp);

    mb.add(body);
    mb.traverse((o) => { if (o.isMesh) { o.castShadow = this.q.shadows; } });

    // generous invisible tap target
    const hit = new THREE.Mesh(new THREE.BoxGeometry(1.15, 1.9, 1.3),
      new THREE.MeshBasicMaterial({ visible: false }));
    hit.position.y = 1.05;
    hit.name = 'mailbox-hit';
    mb.add(hit);
    this.mailboxHit = hit;

    // right of the tree from the opening camera angle, clear of the
    // bottom action buttons
    mb.position.set(3.12, 0, 1.42);
    mb.rotation.y = Math.atan2(3.12, 1.42);
    mb.scale.setScalar(1.08);
    this.mailbox = mb;
    this.scene.add(mb);
  }

  _buildSignpost() {
    // Rustic wooden signpost in the front snow: "zY's Christmas Tree",
    // canvas-painted plank, snow cap, hanging warm lantern beside it.
    const g = new THREE.Group();
    const wood = new THREE.MeshStandardMaterial({ color: 0x5a3d24, roughness: 0.95 });
    const woodDark = new THREE.MeshStandardMaterial({ color: 0x45301c, roughness: 0.95 });
    const snowMat = new THREE.MeshStandardMaterial({ color: 0xf2f6ff, roughness: 0.95 });

    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 1.5, 10), wood);
    post.position.y = 0.68;
    g.add(post);
    const brace = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.62, 0.07), woodDark);
    brace.position.set(0.24, 0.3, -0.05);
    brace.rotation.z = 0.6;
    g.add(brace);
    const mound = new THREE.Mesh(new THREE.SphereGeometry(0.34, 14, 10), snowMat);
    mound.scale.set(1, 0.32, 1);
    mound.position.y = 0.02;
    g.add(mound);

    // painted plank face (canvas texture)
    const c = document.createElement('canvas'); c.width = 1024; c.height = 340;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#4a3220'; ctx.fillRect(0, 0, 1024, 340);
    for (let i = 0; i < 3; i++) { // plank seams + grain
      const y = i * 114;
      ctx.fillStyle = ['#523824', '#48301e', '#503620'][i];
      ctx.fillRect(0, y, 1024, 112);
      ctx.strokeStyle = 'rgba(30,18,8,0.55)'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(0, y + 112); ctx.lineTo(1024, y + 112); ctx.stroke();
      for (let k = 0; k < 26; k++) {
        ctx.strokeStyle = `rgba(${40 + Math.random() * 40},${24 + Math.random() * 22},10,0.35)`;
        ctx.lineWidth = 1.6;
        const gy = y + 8 + Math.random() * 96;
        ctx.beginPath(); ctx.moveTo(0, gy);
        ctx.bezierCurveTo(300, gy + (Math.random() - 0.5) * 10, 700, gy + (Math.random() - 0.5) * 10, 1024, gy);
        ctx.stroke();
      }
    }
    ctx.strokeStyle = 'rgba(255,230,180,0.5)'; ctx.lineWidth = 5;
    ctx.strokeRect(18, 18, 988, 304);
    // little painted gold star + snowflakes
    const star = (x, y, r) => {
      ctx.fillStyle = '#f2c14e'; ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.45 : r;
        ctx[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * rr, y + Math.sin(a) * rr);
      }
      ctx.closePath(); ctx.fill();
    };
    star(96, 92, 34); star(928, 92, 34);
    ctx.fillStyle = '#fff3d6';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.shadowColor = 'rgba(0,0,0,0.55)'; ctx.shadowBlur = 6; ctx.shadowOffsetY = 4;
    ctx.font = 'italic 700 118px Georgia, "Times New Roman", serif';
    ctx.fillText("zY's", 512, 104);
    ctx.font = 'italic 700 92px Georgia, "Times New Roman", serif';
    ctx.fillText('Christmas Tree', 512, 238);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    const faceMat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.85 });
    const plank = new THREE.Mesh(
      new THREE.BoxGeometry(1.72, 0.57, 0.07),
      [woodDark, woodDark, woodDark, woodDark, faceMat, woodDark],
    );
    plank.position.set(0, 1.18, 0.1);
    plank.rotation.z = -0.025;
    g.add(plank);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.09, 0.16), snowMat);
    cap.position.set(0, 1.5, 0.1);
    cap.rotation.z = -0.025;
    g.add(cap);
    for (const sx of [-0.72, 0.72]) { // nail heads
      const nail = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 8),
        new THREE.MeshStandardMaterial({ color: 0x2b2b2b, roughness: 0.5, metalness: 0.6 }));
      nail.position.set(sx, 1.18, 0.145);
      g.add(nail);
    }

    // hanging lantern on a side arm, warm glow
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.06, 0.06), wood);
    arm.position.set(0.95, 1.52, 0);
    g.add(arm);
    const lantern = new THREE.Group();
    const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.2, 6), woodDark);
    chain.position.y = -0.1;
    lantern.add(chain);
    const lampCap = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.11, 8),
      new THREE.MeshStandardMaterial({ color: 0x8c1a26, roughness: 0.5 }));
    lampCap.position.y = -0.24;
    lantern.add(lampCap);
    const lampCore = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.09, 0.17, 8),
      new THREE.MeshStandardMaterial({ color: 0xffc46b, emissive: 0xff9a2e, emissiveIntensity: 2.2, roughness: 0.4 }));
    lampCore.position.y = -0.38;
    lantern.add(lampCore);
    const lampBase = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.035, 8), woodDark);
    lampBase.position.y = -0.48;
    lantern.add(lampBase);
    const glow = new THREE.PointLight(0xffb45e, 5.5, 5.5, 1.8);
    glow.position.y = -0.38;
    lantern.add(glow);
    lantern.position.set(1.22, 1.52, 0);
    g.add(lantern);
    this.signLantern = lantern;

    g.traverse((o) => { if (o.isMesh) o.castShadow = this.q.shadows; });
    // prominent front-left foreground: fully inside the initial mobile
    // portrait frame (was bottom-right, cut off behind the action buttons)
    g.position.set(1.85, 0, 2.4);
    g.rotation.y = Math.atan2(1.85, 2.4); // face the opening camera
    g.scale.setScalar(1.12);
    this.signpost = g;
    this.scene.add(g);
  }

  mailboxCelebrate() {
    // flag waves + glow pulses after a letter is posted
    this.mailboxFlagUntil = this.elapsed + 2.6;
    if (this.mailbox) {
      const p = this.mailbox.position.clone();
      p.y = 1.85;
      this.burst(p, [0xffd98a, 0xff8fa3, 0xffffff], 60, 1.5, 1.6, 0.07, -1.1);
    }
  }

  _buildFoliage() {
    const target = this.q.needles;
    // V-shaped needle card: two quads meeting along center spine
    const card = new THREE.BufferGeometry();
    const w = 0.27, hgt = 0.52, fold = 0.09;
    const verts = new Float32Array([
      // left quad
      0, 0, 0,  -w / 2, 0, fold,  -w / 2, hgt, fold,
      0, 0, 0,  -w / 2, hgt, fold,  0, hgt, 0,
      // right quad
      0, 0, 0,  w / 2, hgt, fold,  w / 2, 0, fold,
      0, 0, 0,  0, hgt, 0,  w / 2, hgt, fold,
    ]);
    const uvs = new Float32Array([
      0.5, 0, 0, 0, 0, 1, 0.5, 0, 0, 1, 0.5, 1,
      0.5, 0, 1, 1, 1, 0, 0.5, 0, 0.5, 1, 1, 1,
    ]);
    card.setAttribute('position', new THREE.BufferAttribute(verts, 3));
    card.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    card.computeVertexNormals();

    const mat = new THREE.MeshStandardMaterial({
      map: needleTexture(), alphaTest: 0.32, side: THREE.DoubleSide,
      roughness: 0.95, metalness: 0,
    });
    const inst = new THREE.InstancedMesh(card, mat, target);
    inst.castShadow = this.q.shadows;
    inst.receiveShadow = this.q.shadows;

    const dummy = new THREE.Object3D();
    const color = new THREE.Color();
    const dark = new THREE.Color(0x46584c);   // multiplied by texture greens
    const fresh = new THREE.Color(0xa9c4ae);
    const snowTint = new THREE.Color(0xf4f8ff);
    let placed = 0;
    const whorls = 30;
    // seeded RNG so the tree is the same shape for everyone
    let seed = 20261225;
    const rand = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };

    // Budget cards per whorl by weight first, so the crown never starves
    // (a bottom-up fill would exhaust the budget before reaching the top).
    const whorlSpecs = [];
    let totalWeight = 0;
    for (let wi = 0; wi < whorls; wi++) {
      const h = wi / (whorls - 1);
      const branches = Math.max(4, Math.round(11 * (1 - h) + 4));
      const weight = branches * (1.3 - h * 0.5) * (0.35 + foliageRadius(h) / TREE.maxRadius);
      whorlSpecs.push({ h, branches, weight });
      totalWeight += weight;
    }
    outer:
    for (let wi = 0; wi < whorls; wi++) {
      const { h, branches, weight } = whorlSpecs[wi];
      const y = TREE.baseY + h * (TREE.topY - TREE.baseY);
      const R = foliageRadius(h);
      const whorlTwist = wi * 2.39996;                   // golden angle
      const cardsOnBranch = Math.max(5,
        Math.round((target * weight / totalWeight) / branches));
      for (let b = 0; b < branches; b++) {
        const theta = whorlTwist + (b / branches) * Math.PI * 2 + (rand() - 0.5) * 0.22;
        const dirX = Math.cos(theta), dirZ = Math.sin(theta);
        const branchLen = R * (0.92 + rand() * 0.16);
        const droop = 0.34 * (1 - h) + 0.1;              // lower branches droop more
        for (let ci = 0; ci < cardsOnBranch; ci++) {
          if (placed >= target) break outer;
          const t = Math.pow(rand(), 0.72);              // denser toward tips
          const along = 0.14 + t * 0.88;
          // branch curve: out, sagging, tip lifts a little
          const sag = Math.sin(t * Math.PI * 0.72) * droop - t * t * 0.1;
          const side = (rand() - 0.5) * 0.5 * (0.35 + t * 0.65);
          const px = dirX * branchLen * along - dirZ * side * branchLen * 0.32;
          const pz = dirZ * branchLen * along + dirX * side * branchLen * 0.32;
          const py = y + 0.34 - sag + (rand() - 0.5) * 0.17;
          dummy.position.set(px, py, pz);
          // orient card outward + upward tilt, random roll
          dummy.rotation.set(0, 0, 0);
          dummy.lookAt(px + dirX, py + 0.55, pz + dirZ);
          dummy.rotateX(-0.5 - rand() * 0.55);
          dummy.rotateZ((rand() - 0.5) * 1.1);
          const s = (1.25 - h * 0.4) * (0.75 + rand() * 0.7) * (0.8 + t * 0.45) * 0.78;
          dummy.scale.setScalar(s);
          dummy.updateMatrix();
          inst.setMatrixAt(placed, dummy.matrix);
          // color: darker inside/near trunk, fresher at tips; some snow-dusted
          color.copy(dark).lerp(fresh, Math.min(1, t * 0.85 + rand() * 0.3));
          if (rand() < 0.13 && t > 0.45) color.lerp(snowTint, 0.55);
          inst.setColorAt(placed, color);
          placed++;
        }
      }
    }
    inst.count = placed;
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    this.foliage = inst;
    this.treeGroup.add(inst);

    // apex tuft: dense upward cards so the treetop never shows a bare cone
    const tuftCount = Math.round(target * 0.045);
    const tuft = new THREE.InstancedMesh(card, mat, tuftCount);
    for (let i = 0; i < tuftCount; i++) {
      const h = 0.86 + rand() * 0.17;
      const theta = rand() * Math.PI * 2;
      const r = foliageRadius(Math.min(h, 1)) * (0.25 + rand() * 0.8);
      const px = Math.cos(theta) * r, pz = Math.sin(theta) * r;
      const py = TREE.baseY + h * (TREE.topY - TREE.baseY) + (rand() - 0.5) * 0.14;
      dummy.position.set(px, py, pz);
      dummy.rotation.set(0, 0, 0);
      dummy.lookAt(px + Math.cos(theta) * 0.6, py + 1, pz + Math.sin(theta) * 0.6);
      dummy.rotateX(-0.25 - rand() * 0.5);
      dummy.rotateZ((rand() - 0.5) * 1.2);
      dummy.scale.setScalar(0.45 + rand() * 0.42);
      dummy.updateMatrix();
      tuft.setMatrixAt(i, dummy.matrix);
      color.copy(dark).lerp(fresh, rand() * 0.22);
      tuft.setColorAt(i, color);
    }
    tuft.instanceMatrix.needsUpdate = true;
    if (tuft.instanceColor) tuft.instanceColor.needsUpdate = true;
    this.treeGroup.add(tuft);
  }

  _buildGarlandAndLights() {
    // spiral garland tube
    const turns = 7.5;
    const pts = [];
    for (let i = 0; i <= 220; i++) {
      const h = 0.04 + (i / 220) * 0.84;
      const theta = h * turns * Math.PI * 2;
      pts.push(surfacePoint(theta, h, 0.97));
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    const garland = new THREE.Mesh(
      new THREE.TubeGeometry(curve, 320, 0.011, 6),
      new THREE.MeshStandardMaterial({ color: 0x8a6428, metalness: 0.85, roughness: 0.38,
        emissive: 0x8a5f14, emissiveIntensity: 0.15 }),
    );
    this.treeGroup.add(garland);

    // fairy lights: instanced bulbs + shader glow points with twinkle
    const n = this.q.lights;
    const bulbGeo = new THREE.SphereGeometry(0.04, 10, 8);
    const bulbMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.bulbs = new THREE.InstancedMesh(bulbGeo, bulbMat, n);
    const dummy = new THREE.Object3D();
    const palette = [0xffd98a, 0xffb36b, 0xfff3d6, 0xff9d7a, 0xffe9a8].map((c) => new THREE.Color(c));
    const pos = new Float32Array(n * 3);
    const phase = new Float32Array(n);
    const colAttr = new Float32Array(n * 3);
    this.lightBaseColors = [];
    for (let i = 0; i < n; i++) {
      const h = 0.03 + (i / n) * 0.86;
      const theta = h * turns * Math.PI * 2 + 0.55; // offset from garland
      const p = surfacePoint(theta, h, 1.045);
      dummy.position.copy(p);
      dummy.scale.setScalar(0.85 + Math.random() * 0.5);
      dummy.updateMatrix();
      this.bulbs.setMatrixAt(i, dummy.matrix);
      const c = palette[i % palette.length];
      this.bulbs.setColorAt(i, c);
      this.lightBaseColors.push(c.clone());
      pos.set([p.x, p.y, p.z], i * 3);
      phase[i] = Math.random() * Math.PI * 2;
      colAttr.set([c.r, c.g, c.b], i * 3);
    }
    this.bulbs.instanceMatrix.needsUpdate = true;
    if (this.bulbs.instanceColor) this.bulbs.instanceColor.needsUpdate = true;
    this.treeGroup.add(this.bulbs);

    const glowGeo = new THREE.BufferGeometry();
    glowGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    glowGeo.setAttribute('aPhase', new THREE.BufferAttribute(phase, 1));
    glowGeo.setAttribute('aColor', new THREE.BufferAttribute(colAttr, 3));
    this.glowUniforms = { uTime: { value: 0 }, uBoost: { value: 1 } };
    const glowMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: this.glowUniforms,
      vertexShader: `
        attribute float aPhase; attribute vec3 aColor;
        varying vec3 vC; varying float vTw;
        uniform float uTime;
        void main(){
          vC = aColor;
          vTw = 0.62 + 0.38 * sin(uTime * 2.4 + aPhase * 3.0);
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = (34.0 * vTw) / -mv.z * 3.4;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `
        varying vec3 vC; varying float vTw; uniform float uBoost;
        void main(){
          vec2 uv = gl_PointCoord - 0.5;
          float d = length(uv) * 2.0;
          float a = pow(max(0.0, 1.0 - d), 2.4) * 0.75 * vTw * uBoost;
          gl_FragColor = vec4(vC, a);
        }`,
    });
    this.lightGlow = new THREE.Points(glowGeo, glowMat);
    this.treeGroup.add(this.lightGlow);
  }

  _buildSnow() {
    const n = this.q.snow;
    this.snowCount = n;
    const pos = new Float32Array(n * 3);
    this.snowVel = new Float32Array(n);
    this.snowPhase = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 30;
      pos[i * 3 + 1] = Math.random() * 13;
      pos[i * 3 + 2] = (Math.random() - 0.5) * 30;
      this.snowVel[i] = 0.55 + Math.random() * 0.9;
      this.snowPhase[i] = Math.random() * Math.PI * 2;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.snow = new THREE.Points(g, new THREE.PointsMaterial({
      color: 0xffffff, size: 0.09, map: dotTexture(), alphaTest: 0.01, transparent: true, opacity: 0.88,
      depthWrite: false, sizeAttenuation: true,
    }));
    this.scene.add(this.snow);
  }

  // ---------- ornaments ----------
  addOrnament(data, { animate = false } = {}) {
    if (this.ornaments.has(data.id)) return this.ornaments.get(data.id);
    const group = createOrnament(data.type, data.color);
    const p = surfacePoint(data.theta, data.height, data.radius * 1.05);
    group.position.copy(p);
    group.lookAt(p.x * 2, p.y, p.z * 2); // face outward
    group.userData = {
      id: data.id, swayPhase: Math.random() * Math.PI * 2,
      baseRotX: group.rotation.x, born: animate ? this.elapsed : -10,
    };
    // generous invisible tap target
    const hit = new THREE.Mesh(new THREE.SphereGeometry(0.3, 8, 8),
      new THREE.MeshBasicMaterial({ visible: false }));
    hit.position.y = -0.17;
    hit.name = 'ornament-hit';
    hit.userData.ornamentId = data.id;
    group.add(hit);
    group.userData.baseScale = 1.32;
    group.scale.setScalar(animate ? 0.01 : 1.32);
    this.treeGroup.add(group);
    this.ornaments.set(data.id, group);
    return group;
  }
  removeOrnament(id) {
    const g = this.ornaments.get(id);
    if (g) { this.treeGroup.remove(g); this.ornaments.delete(id); }
  }
  setPreview(type, color, theta, height, radius) {
    this.clearPreview();
    const group = createOrnament(type, color);
    const p = surfacePoint(theta, height, radius);
    group.position.copy(p);
    group.lookAt(p.x * 2, p.y, p.z * 2);
    group.scale.setScalar(1.55);
    const halo = glowSprite(0xffd98a, 0.85, 0.75);
    halo.position.y = -0.17;
    group.add(halo);
    this.preview = group;
    this.treeGroup.add(group);
  }
  movePreview(theta, height, radius) {
    if (!this.preview) return;
    const p = surfacePoint(theta, height, radius);
    this.preview.position.copy(p);
    this.preview.lookAt(p.x * 2, p.y, p.z * 2);
  }
  clearPreview() {
    if (this.preview) { this.treeGroup.remove(this.preview); this.preview = null; }
  }

  // ---------- picking ----------
  pick(ndcX, ndcY) {
    const ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2(ndcX, ndcY), this.camera);
    // santa first (it's in the sky)
    if (this.santa && this.santa.visible) {
      const hit = ray.intersectObject(this.santa, false);
      if (hit.length) return { kind: 'santa' };
    }
    const targets = [this.starMesh, this.moonMesh];
    if (this.mailboxHit) targets.push(this.mailboxHit);
    if (this.mascotHit) targets.push(this.mascotHit);
    if (this.cabinHit) targets.push(this.cabinHit);
    this.ornaments.forEach((g) => g.traverse((o) => {
      if (o.name === 'ornament-hit') targets.push(o);
    }));
    const hits = ray.intersectObjects(targets, false);
    if (hits.length) {
      const o = hits[0].object;
      if (o.name === 'ornament-hit') return { kind: 'ornament', id: o.userData.ornamentId };
      if (o.name === 'mailbox-hit') return { kind: 'mailbox' };
      if (o.name === 'mascot-hit') return { kind: 'mascot' };
      if (o.name === 'cabin-hit') return { kind: 'cabin' };
      if (o.name === 'star') return { kind: 'star' };
      if (o.name === 'moon') return { kind: 'moon' };
    }
    const treeHit = ray.intersectObject(this.proxy, false);
    if (treeHit.length) {
      const p = treeHit[0].point;
      const h = THREE.MathUtils.clamp((p.y - TREE.baseY) / (TREE.topY - TREE.baseY), 0.03, 0.97);
      let theta = Math.atan2(p.z, p.x);
      if (theta < 0) theta += Math.PI * 2;
      return { kind: 'tree', theta, height: h, radius: 1.1, point: p };
    }
    return { kind: 'none' };
  }

  // ---------- effects ----------
  burst(position, colors, count = 130, speed = 3.2, life = 1.7, size = 0.09, gravity = -2.4) {
    const pos = new Float32Array(count * 3);
    const vel = new Float32Array(count * 3);
    const col = new Float32Array(count * 3);
    const c = new THREE.Color();
    for (let i = 0; i < count; i++) {
      pos.set([position.x, position.y, position.z], i * 3);
      const a = Math.random() * Math.PI * 2;
      const e = Math.acos(2 * Math.random() - 1);
      const s = speed * (0.35 + Math.random() * 0.85);
      vel[i * 3] = Math.sin(e) * Math.cos(a) * s;
      vel[i * 3 + 1] = Math.cos(e) * s + speed * 0.25;
      vel[i * 3 + 2] = Math.sin(e) * Math.sin(a) * s;
      c.set(colors[(Math.random() * colors.length) | 0]);
      col.set([c.r, c.g, c.b], i * 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const m = new THREE.PointsMaterial({
      size, vertexColors: true, transparent: true, opacity: 1,
      blending: THREE.AdditiveBlending, depthWrite: false,
    });
    const points = new THREE.Points(g, m);
    this.scene.add(points);
    this.effects.push({ points, vel, born: this.elapsed, life, gravity });
  }

  fireworks() {
    const palette = [0xffd98a, 0xff8fa3, 0x8fd0ff, 0xb8ffb0, 0xe3b34e, 0xff6b6b];
    for (let i = 0; i < 5; i++) {
      setTimeout(() => {
        const p = new THREE.Vector3(
          (Math.random() - 0.5) * 9, 7.6 + Math.random() * 3.4, -3 - Math.random() * 4);
        this.burst(p, palette, 170, 3.6, 2.1, 0.1, -2.1);
      }, i * 340);
    }
  }
  goldenRain() {
    for (let i = 0; i < 6; i++) {
      setTimeout(() => {
        const p = new THREE.Vector3((Math.random() - 0.5) * 7, 8.6, (Math.random() - 0.5) * 4);
        this.burst(p, [0xffd98a, 0xe3b34e, 0xfff3d6], 90, 1.1, 2.8, 0.075, -1.5);
      }, i * 260);
    }
  }
  sparkleAt(theta, height, radius) {
    const p = surfacePoint(theta, height, radius + 0.08);
    p.y -= 0.17;
    this.burst(p, [0xffd98a, 0xffffff, 0xffe9a8], 46, 1.15, 1.15, 0.06, -0.7);
  }
  snowAvalanche() {
    this.snowBoostUntil = this.elapsed + 4.5;
    const p = new THREE.Vector3(0, TREE.topY, 0);
    this.burst(p, [0xffffff, 0xdce8f7], 240, 2.6, 2.6, 0.085, -3.4);
  }
  rainbowWave() { this.rainbowUntil = this.elapsed + 6; }

  shootingStar() {
    if (this.shooting) return;
    const head = glowSprite(0xffffff, 1.15, 0.95);
    const start = new THREE.Vector3(11, 11.5, -26);
    head.position.copy(start);
    this.scene.add(head);
    this.shooting = { head, born: this.elapsed, start, vel: new THREE.Vector3(-11, -5.2, 0) };
  }

  launchSanta() {
    if (this.santaState) return;
    if (!this.santa) {
      this.santa = santaSprite();
      this.scene.add(this.santa);
    }
    this.santa.visible = true;
    this.santaState = { born: this.elapsed, dur: 13 };
  }

  setCandleMode(on) {
    this.candleMode = on;
    this.hemi.intensity = on ? 0.2 : 0.62;
    this.moonLight.intensity = on ? 0.35 : 1.15;
    this.warmLight.intensity = on ? 62 : 34;
    this.glowUniforms.uBoost.value = on ? 1.65 : 1;
    this.renderer.toneMappingExposure = on ? 1.0 : 1.12;
  }

  // ---------- camera ----------
  rotateBy(dAz, dPol) {
    this.orbit.tAz += dAz;
    this.orbit.tPol = THREE.MathUtils.clamp(this.orbit.tPol + dPol, 0.62, 1.52);
  }
  zoomBy(factor) {
    this.orbit.tDist = THREE.MathUtils.clamp(this.orbit.tDist * factor, 7.2, 19);
  }
  // Decorate framing: pull back, widen FOV and lower the look-at point so
  // the whole tree sits in the visible area above the compact bottom sheet
  // (mobile) instead of hiding behind it. Azimuth is preserved so the user
  // can still rotate to the back; restoreDecorate() undoes the framing.
  frameDecorate() {
    if (this._decorateFramed) return;
    this._decorateFramed = true;
    this._savedDecorate = {
      tPol: this.orbit.tPol, tDist: this.orbit.tDist,
      tFov: this.tFov, tViewTargetY: this.tViewTargetY,
    };
    this.autoRotate = false;
    this.spinVel = 0;
    this._applyDecorateFraming();
  }
  _applyDecorateFraming() {
    const aspect = this.camera.aspect || 1;
    if (aspect < 0.8) {           // portrait phone: sheet covers bottom ~38%
      this.orbit.tDist = 17.2;
      this.orbit.tPol = 1.24;
      this.tFov = 58;
      this.tViewTargetY = 1.35;
    } else if (aspect < 1.25) {   // tablet / squarish
      this.orbit.tDist = Math.max(this.orbit.tDist, 15.2);
      this.orbit.tPol = 1.22;
      this.tFov = 54;
      this.tViewTargetY = 1.95;
    } else {                      // desktop: compact panel at right, tree centred
      this.orbit.tDist = Math.max(this.orbit.tDist, 13.0);
      this.tFov = 50;
      this.tViewTargetY = 2.7;
    }
  }
  restoreDecorate() {
    if (!this._decorateFramed) return;
    this._decorateFramed = false;
    if (this._savedDecorate) {
      this.orbit.tPol = this._savedDecorate.tPol;
      this.orbit.tDist = this._savedDecorate.tDist;
      this.tFov = this._savedDecorate.tFov;
      this.tViewTargetY = this._savedDecorate.tViewTargetY;
      this._savedDecorate = null;
    }
  }
  // Gentle push-in toward the cabin (owner entering); restore on close.
  focusCabin() {
    if (!this._savedOrbit) {
      this._savedOrbit = { tAz: this.orbit.tAz, tPol: this.orbit.tPol, tDist: this.orbit.tDist };
    }
    this.autoRotate = false;
    this.spinVel = 0;
    // camera opposite the cabin (-6.9,-4.6) so the cabin fronts the view
    const targetAz = Math.atan2(6.9, 4.6);
    let delta = (targetAz - this.orbit.tAz) % (Math.PI * 2);
    if (delta > Math.PI) delta -= Math.PI * 2;
    if (delta < -Math.PI) delta += Math.PI * 2;
    this.orbit.tAz += delta;
    this.orbit.tPol = 1.24;
    this.orbit.tDist = 9.6;
  }
  restoreOrbit() {
    if (!this._savedOrbit) return;
    this.orbit.tAz = this._savedOrbit.tAz;
    this.orbit.tPol = this._savedOrbit.tPol;
    this.orbit.tDist = this._savedOrbit.tDist;
    this._savedOrbit = null;
  }

  animate() {
    requestAnimationFrame(() => this.animate());
    const rawDt = this.clock.getDelta();
    const dt = Math.min(rawDt, 0.05);
    this.elapsed += dt;
    // auto-degrade pixel ratio if the device can't keep up (low-end WeChat)
    this._frameAcc = (this._frameAcc || 0) + rawDt;
    this._frameN = (this._frameN || 0) + 1;
    if (this._frameN >= 110) {
      const avg = this._frameAcc / this._frameN;
      this._frameAcc = 0; this._frameN = 0;
      const dpr = this.renderer.getPixelRatio();
      if (avg > 0.034 && dpr > 1 && (this._degrades || 0) < 3) {
        this._degrades = (this._degrades || 0) + 1;
        this.renderer.setPixelRatio(Math.max(1, dpr - 0.35));
        this.resize();
      }
    }
    const t = this.elapsed;

    // camera damping + auto rotate + spin inertia
    if (this.autoRotate) this.orbit.tAz += dt * 0.07;
    if (Math.abs(this.spinVel) > 0.001) {
      this.orbit.tAz += this.spinVel * dt;
      this.spinVel *= Math.pow(0.12, dt); // decay
    }
    const k = 1 - Math.pow(0.0015, Math.min(rawDt, 0.25)); // real-time damping, even on janky phones
    this.orbit.azimuth += (this.orbit.tAz - this.orbit.azimuth) * k;
    this.orbit.polar += (this.orbit.tPol - this.orbit.polar) * k;
    this.orbit.dist += (this.orbit.tDist - this.orbit.dist) * k;
    this.viewTargetY += (this.tViewTargetY - this.viewTargetY) * k;
    if (Math.abs(this.camera.fov - this.tFov) > 0.01) {
      this.camera.fov += (this.tFov - this.camera.fov) * k;
      this.camera.updateProjectionMatrix();
    }
    const { azimuth, polar, dist } = this.orbit;
    this.camera.position.set(
      Math.sin(polar) * Math.sin(azimuth) * dist,
      Math.cos(polar) * dist + this.viewTargetY - 0.05,
      Math.sin(polar) * Math.cos(azimuth) * dist,
    );
    this.camera.lookAt(0, this.viewTargetY, 0);
    this.moonGroup.lookAt(this.camera.position);

    // mailbox flag: gentle idle sway, excited wave after a letter lands
    if (this.mailboxFlag) {
      const excited = t < this.mailboxFlagUntil;
      this.mailboxFlag.rotation.x = -0.12 +
        Math.sin(t * (excited ? 11 : 1.6)) * (excited ? 0.38 : 0.045);
      if (this.mailboxGlow) {
        this.mailboxGlow.material.opacity = excited
          ? 0.5 + Math.sin(t * 9) * 0.18
          : 0.32 + Math.sin(t * 2.1) * 0.05;
      }
    }

    // sky life: aurora flow, star twinkle, moon halo breathing
    if (this.auroraUniforms) this.auroraUniforms.forEach((u) => { u.uTime.value = t; });
    if (this.starUniforms) this.starUniforms.uTime.value = t;
    if (this.moonHalo) this.moonHalo.material.opacity = 0.46 + Math.sin(t * 0.6) * 0.07;

    // cabin: window/lantern warm flicker, porch lantern sway, chimney smoke
    if (this.cabinWindowMats) {
      this.cabinWindowMats.forEach((m, i) => {
        const f = 0.92 + Math.sin(t * 7.3 + i * 2.1) * 0.045 + Math.sin(t * 13.7 + i) * 0.03;
        m.color.setRGB(1.0 * f, 0.79 * f, 0.47 * f);
      });
    }
    if (this.pathLanternMats) {
      this.pathLanternMats.forEach((m, i) => {
        const f = 0.9 + Math.sin(t * 6.1 + i * 1.7) * 0.1;
        m.color.setRGB(1.0 * f, 0.85 * f, 0.63 * f);
      });
    }
    if (this.porchLantern) this.porchLantern.rotation.z = Math.sin(t * 1.3) * 0.07;
    if (this.signLantern) this.signLantern.rotation.z = Math.sin(t * 1.15 + 1.2) * 0.09;
    if (this.smoke && this.cabin) {
      const origin = this.cabin.localToWorld(this.chimneyLocal.clone());
      this.smoke.forEach(({ sprite, phase }) => {
        const life = (t * 0.09 + phase) % 1; // ~11s per puff cycle
        sprite.position.set(
          origin.x + Math.sin(life * 5.2 + phase * 9) * 0.22 * life + life * life * 2.1,
          origin.y + life * 3.4,
          origin.z + Math.cos(life * 4.1 + phase * 7) * 0.16 * life - life * 0.7);
        const s = 0.55 + life * 2.3;
        sprite.scale.set(s, s * 0.82, 1);
        sprite.material.opacity = Math.sin(Math.min(1, life * 1.15) * Math.PI) * 0.34;
      });
    }

    // green ogre: gentle bob/sway, sleepy blink, left arm waves,
    // right arm holds the gingerbread man's hand as he bounces
    if (this.charInner) {
      const bob = Math.abs(Math.sin(t * 1.9));
      this.charInner.position.y = bob * 0.04;
      this.charInner.rotation.z = Math.sin(t * 0.95) * 0.028;
      if (this.charHead) this.charHead.rotation.z = Math.sin(t * 0.95 + 0.4) * 0.045;
      if (this.charHat) this.charHat.rotation.z = 0.1 + Math.sin(t * 1.9 - 0.5) * 0.04;
      const blink = (t % 4.3) > 4.14;
      this.charEyes.forEach((e) => { e.scale.y = blink ? 0.12 : 0.72; });
      const waving = (t % 8) < 1.8 || t < this.charWaveUntil;
      const target = waving ? 2.4 + Math.sin(t * 10.5) * 0.42 : 0.42 + Math.sin(t * 1.7) * 0.07;
      this.charArmL.rotation.z += (target - this.charArmL.rotation.z) * Math.min(1, dt * (waving ? 13 : 5));
      this.charArmR.rotation.z = -0.92 + Math.sin(t * 2.6) * 0.05;
      if (this.gingerbread) {
        this.gingerbread.position.y = Math.abs(Math.sin(t * 2.6 + 0.6)) * 0.07;
        this.gingerbread.rotation.z = Math.sin(t * 2.6) * 0.06;
      }
      if (this.gbArmR) this.gbArmR.rotation.z = -0.95 + Math.sin(t * 5.2) * 0.18;
    }

    // star shimmer
    this.starMesh.rotation.y = Math.sin(t * 0.7) * 0.35;
    this.starGlow.material.opacity = 0.5 + Math.sin(t * 2.2) * 0.14;
    this.warmLight.intensity = (this.candleMode ? 62 : 34) + Math.sin(t * 3.1) * 3;

    // fairy light twinkle / rainbow
    this.glowUniforms.uTime.value = t;
    if (t < this.rainbowUntil) {
      const c = new THREE.Color();
      for (let i = 0; i < this.lightBaseColors.length; i++) {
        c.setHSL((i / this.lightBaseColors.length + t * 0.22) % 1, 0.85, 0.62);
        this.bulbs.setColorAt(i, c);
      }
      if (this.bulbs.instanceColor) this.bulbs.instanceColor.needsUpdate = true;
    } else if (this._rainbowWasOn) {
      this.lightBaseColors.forEach((c, i) => this.bulbs.setColorAt(i, c));
      if (this.bulbs.instanceColor) this.bulbs.instanceColor.needsUpdate = true;
    }
    this._rainbowWasOn = t < this.rainbowUntil;

    // ornament sway + pop-in
    const swayAmp = 0.055 + Math.min(0.16, Math.abs(this.spinVel) * 0.05);
    this.ornaments.forEach((g) => {
      const ph = g.userData.swayPhase;
      g.rotation.x = g.userData.baseRotX + Math.sin(t * 1.35 + ph) * swayAmp;
      g.rotation.z = Math.cos(t * 1.12 + ph) * swayAmp * 0.8;
      const age = t - g.userData.born;
      const base = g.userData.baseScale || 1;
      if (age < 0.55) {
        const s = 1 + Math.sin((age / 0.55) * Math.PI) * 0.35;
        g.scale.setScalar(Math.max(0.01, (age / 0.55)) * s * base);
      } else if (g.scale.x !== base) g.scale.setScalar(base);
    });
    if (this.preview) {
      this.preview.rotation.z = Math.sin(t * 2.2) * 0.09;
      const s = 1.55 + Math.sin(t * 3) * 0.07;
      this.preview.scale.setScalar(s);
    }

    // snowfall
    const boost = t < this.snowBoostUntil ? 3.4 : 1;
    const posAttr = this.snow.geometry.getAttribute('position');
    const arr = posAttr.array;
    for (let i = 0; i < this.snowCount; i++) {
      arr[i * 3 + 1] -= this.snowVel[i] * boost * dt;
      arr[i * 3] += Math.sin(t * 0.9 + this.snowPhase[i]) * dt * 0.35;
      if (arr[i * 3 + 1] < 0) {
        arr[i * 3 + 1] = 12.5;
        arr[i * 3] = (Math.random() - 0.5) * 30;
        arr[i * 3 + 2] = (Math.random() - 0.5) * 30;
      }
    }
    posAttr.needsUpdate = true;
    this.snow.material.opacity = boost > 1 ? 1 : 0.88;

    // particle effects
    this.effects = this.effects.filter((fx) => {
      const age = t - fx.born;
      if (age > fx.life) {
        this.scene.remove(fx.points);
        fx.points.geometry.dispose(); fx.points.material.dispose();
        return false;
      }
      const p = fx.points.geometry.getAttribute('position');
      const a = p.array;
      for (let i = 0; i < a.length / 3; i++) {
        fx.vel[i * 3 + 1] += fx.gravity * dt;
        fx.vel[i * 3] *= (1 - 0.55 * dt);
        fx.vel[i * 3 + 2] *= (1 - 0.55 * dt);
        a[i * 3] += fx.vel[i * 3] * dt;
        a[i * 3 + 1] += fx.vel[i * 3 + 1] * dt;
        a[i * 3 + 2] += fx.vel[i * 3 + 2] * dt;
      }
      p.needsUpdate = true;
      fx.points.material.opacity = Math.max(0, 1 - age / fx.life);
      return true;
    });

    // shooting star
    if (this.shooting) {
      const age = t - this.shooting.born;
      const s = this.shooting;
      s.head.position.copy(s.start).addScaledVector(s.vel, age);
      if (Math.random() < 0.85) {
        this.burst(s.head.position.clone(), [0xffffff, 0xffe9a8], 2, 0.25, 0.7, 0.06, 0);
      }
      if (age > 1.7) { this.scene.remove(s.head); this.shooting = null; }
    }

    // santa crossing the moon
    if (this.santaState && this.santa) {
      const p = (t - this.santaState.born) / this.santaState.dur;
      if (p >= 1) { this.santa.visible = false; this.santaState = null; }
      else {
        const x = THREE.MathUtils.lerp(-26, 24, p);
        const y = 9.7 + Math.sin(p * Math.PI) * 1.2;
        this.santa.position.set(x, y, -25.5);
        this.santa.material.opacity = Math.min(0.95, Math.sin(p * Math.PI) * 1.6);
      }
    }

    this.renderer.render(this.scene, this.camera);
  }
}
