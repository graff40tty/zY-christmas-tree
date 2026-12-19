// Ornament geometry factory — all procedural Three.js geometry, no model files.
import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.min.js';

export const ORNAMENT_TYPES = [
  { key: 'ball', label: '彩球', emoji: '🔴' },
  { key: 'star', label: '星星', emoji: '⭐' },
  { key: 'bell', label: '铃铛', emoji: '🔔' },
  { key: 'snowflake', label: '雪花', emoji: '❄️' },
  { key: 'gift', label: '礼物盒', emoji: '🎁' },
  { key: 'candy', label: '拐杖糖', emoji: '🍬' },
];

export const ORNAMENT_COLORS = [
  { key: 'red', label: '圣诞红', hex: 0xc42b37, css: '#c42b37' },
  { key: 'gold', label: '香槟金', hex: 0xe3b34e, css: '#e3b34e' },
  { key: 'silver', label: '银白', hex: 0xdfe6f2, css: '#dfe6f2' },
  { key: 'blue', label: '冰蓝', hex: 0x4a90d9, css: '#4a90d9' },
  { key: 'pink', label: '樱粉', hex: 0xf2a7c3, css: '#f2a7c3' },
  { key: 'green', label: '松绿', hex: 0x2e9e63, css: '#2e9e63' },
  { key: 'purple', label: '紫晶', hex: 0x8b5cf6, css: '#8b5cf6' },
  { key: 'white', label: '珍珠白', hex: 0xf7f2e7, css: '#f7f2e7' },
];

export function colorHex(key) {
  const c = ORNAMENT_COLORS.find((x) => x.key === key);
  return c ? c.hex : 0xc42b37;
}
export function typeEmoji(key) {
  const t = ORNAMENT_TYPES.find((x) => x.key === key);
  return t ? t.emoji : '🎄';
}

const matCache = new Map();
function glassMat(hex) {
  const k = 'glass' + hex;
  if (!matCache.has(k)) {
    matCache.set(k, new THREE.MeshPhysicalMaterial({
      color: hex, metalness: 0.15, roughness: 0.12,
      clearcoat: 1, clearcoatRoughness: 0.08,
      emissive: hex, emissiveIntensity: 0.14,
      envMapIntensity: 1.1,
    }));
  }
  return matCache.get(k);
}
function metalMat(hex) {
  const k = 'metal' + hex;
  if (!matCache.has(k)) {
    matCache.set(k, new THREE.MeshStandardMaterial({
      color: hex, metalness: 0.95, roughness: 0.28,
      emissive: hex, emissiveIntensity: 0.08, envMapIntensity: 1.2,
    }));
  }
  return matCache.get(k);
}
const goldMat = () => metalMat(0xe3b34e);

function starGeometry(outer = 0.13, inner = 0.055, depth = 0.045) {
  const shape = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? outer : inner;
    const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
    const x = Math.cos(a) * r, y = Math.sin(a) * r;
    if (i === 0) shape.moveTo(x, y); else shape.lineTo(x, y);
  }
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.012, bevelSegments: 2,
  });
  geo.center();
  return geo;
}
export { starGeometry };

function candyTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, 128, 128);
  g.fillStyle = '#c42b37';
  for (let i = -2; i < 6; i++) {
    g.save(); g.translate(i * 36, 0); g.rotate(0.6);
    g.fillRect(0, -40, 17, 220); g.restore();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
let _candyMat = null;
function candyMat() {
  if (!_candyMat) {
    _candyMat = new THREE.MeshPhysicalMaterial({
      map: candyTexture(), roughness: 0.25, clearcoat: 0.8, clearcoatRoughness: 0.2,
    });
  }
  return _candyMat;
}

/**
 * Create an ornament group. Origin = hang point; body hangs below origin
 * so the parent can sway-rotate the group like a pendulum.
 */
export function createOrnament(type, colorKey) {
  const hex = colorHex(colorKey);
  const group = new THREE.Group();
  const body = new THREE.Group();
  body.position.y = -0.17;
  group.add(body);

  // string + cap
  const stringGeo = new THREE.CylinderGeometry(0.004, 0.004, 0.09, 5);
  const string = new THREE.Mesh(stringGeo,
    new THREE.MeshBasicMaterial({ color: 0xd8c690 }));
  string.position.y = -0.045;
  group.add(string);
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.034, 0.035, 12), goldMat());
  cap.position.y = -0.095;
  group.add(cap);

  if (type === 'ball') {
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.105, 28, 22), glassMat(hex));
    ball.position.y = -0.03;
    body.add(ball);
    // glitter band
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.104, 0.008, 8, 40), goldMat());
    band.rotation.x = Math.PI / 2.4; band.position.y = -0.03;
    body.add(band);
  } else if (type === 'star') {
    const star = new THREE.Mesh(starGeometry(0.135, 0.058, 0.05),
      new THREE.MeshStandardMaterial({
        color: hex, metalness: 0.7, roughness: 0.25,
        emissive: hex, emissiveIntensity: 0.55,
      }));
    body.add(star);
  } else if (type === 'bell') {
    const pts = [];
    pts.push(new THREE.Vector2(0.001, 0.09));
    pts.push(new THREE.Vector2(0.045, 0.085));
    pts.push(new THREE.Vector2(0.055, 0.04));
    pts.push(new THREE.Vector2(0.06, -0.02));
    pts.push(new THREE.Vector2(0.095, -0.075));
    pts.push(new THREE.Vector2(0.1, -0.09));
    const bell = new THREE.Mesh(new THREE.LatheGeometry(pts, 24), metalMat(hex));
    body.add(bell);
    const clapper = new THREE.Mesh(new THREE.SphereGeometry(0.026, 12, 10), goldMat());
    clapper.position.y = -0.1;
    body.add(clapper);
  } else if (type === 'snowflake') {
    const mat = new THREE.MeshPhysicalMaterial({
      color: hex, metalness: 0.1, roughness: 0.15, clearcoat: 1,
      emissive: hex, emissiveIntensity: 0.4, transparent: true, opacity: 0.94,
    });
    const flake = new THREE.Group();
    for (let i = 0; i < 6; i++) {
      const arm = new THREE.Group();
      const main = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.016, 0.24, 6), mat);
      main.position.y = 0.12;
      arm.add(main);
      [0.09, 0.16].forEach((y, j) => {
        [-1, 1].forEach((s) => {
          const twig = new THREE.Mesh(
            new THREE.CylinderGeometry(0.006, 0.009, 0.085 - j * 0.02, 5), mat);
          twig.position.set(s * 0.028, y + 0.028, 0);
          twig.rotation.z = s * -0.85;
          arm.add(twig);
        });
      });
      const tip = new THREE.Mesh(new THREE.OctahedronGeometry(0.02), mat);
      tip.position.y = 0.25;
      arm.add(tip);
      arm.rotation.z = (i / 6) * Math.PI * 2;
      flake.add(arm);
    }
    const center = new THREE.Mesh(new THREE.OctahedronGeometry(0.035), mat);
    flake.add(center);
    flake.scale.setScalar(0.62);
    body.add(flake);
  } else if (type === 'gift') {
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.15, 0.17),
      new THREE.MeshStandardMaterial({ color: hex, roughness: 0.45, metalness: 0.1,
        emissive: hex, emissiveIntensity: 0.1 }));
    body.add(box);
    const lid = new THREE.Mesh(new THREE.BoxGeometry(0.185, 0.04, 0.185),
      new THREE.MeshStandardMaterial({ color: hex, roughness: 0.4, metalness: 0.15 }));
    lid.position.y = 0.085;
    body.add(lid);
    const ribbonMat = goldMat();
    const r1 = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.2, 0.19), ribbonMat);
    r1.position.y = 0.01; body.add(r1);
    const r2 = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.2, 0.045), ribbonMat);
    r2.position.y = 0.01; body.add(r2);
    [-1, 1].forEach((s) => {
      const bow = new THREE.Mesh(new THREE.TorusGeometry(0.038, 0.013, 8, 20), ribbonMat);
      bow.position.set(s * 0.04, 0.13, 0);
      bow.rotation.set(0.4, s * 0.7, s * 0.5);
      body.add(bow);
    });
  } else { // candy
    const cane = new THREE.Group();
    const straight = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.26, 14), candyMat());
    straight.position.y = -0.06;
    cane.add(straight);
    const hook = new THREE.Mesh(
      new THREE.TorusGeometry(0.07, 0.032, 14, 24, Math.PI), candyMat());
    hook.position.set(0.07, 0.07, 0);
    cane.add(hook);
    cane.rotation.z = 0.18;
    body.add(cane);
  }

  group.traverse((o) => { if (o.isMesh) { o.castShadow = false; } });
  return group;
}
