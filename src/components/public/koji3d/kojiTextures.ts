import * as THREE from 'three';

function createCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  isColor: boolean,
  anisotropy: number,
  repeatX = 1,
  repeatY = 1
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = Math.max(1, anisotropy);
  if (repeatX !== 1 || repeatY !== 1) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
  } else {
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
  }
  tex.needsUpdate = true;
  return tex;
}

export interface KojiTextureSet {
  stuccoColor: THREE.CanvasTexture;
  stuccoBump: THREE.CanvasTexture;
  roofColor: THREE.CanvasTexture;
  roofBump: THREE.CanvasTexture;
  concreteColor: THREE.CanvasTexture;
  asphaltColor: THREE.CanvasTexture;
  barkColor: THREE.CanvasTexture;
  woodColor: THREE.CanvasTexture;
  meshFenceAlpha: THREE.CanvasTexture;
  kojiSign: THREE.CanvasTexture;
  coffeeBreakFlag: THREE.CanvasTexture;
  menuBoard: THREE.CanvasTexture;
  softShadow: THREE.CanvasTexture;
  particleGlow: THREE.CanvasTexture;
  dispose: () => void;
}

export function createKojiTextures(maxAnisotropy: number): KojiTextureSet {
  const textures: THREE.CanvasTexture[] = [];
  const track = (t: THREE.CanvasTexture) => {
    textures.push(t);
    return t;
  };

  // 1. White painted stucco plaster (color + bump)
  const [sc, sctx] = createCanvas(512, 512);
  sctx.fillStyle = '#F3F1EA';
  sctx.fillRect(0, 0, 512, 512);
  const [sb, sbctx] = createCanvas(512, 512);
  sbctx.fillStyle = '#808080';
  sbctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 4200; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const r = 1 + Math.random() * 4;
    const v = Math.floor(228 + Math.random() * 24);
    sctx.fillStyle = `rgba(${v},${v - 2},${v - 6},0.16)`;
    sctx.beginPath();
    sctx.arc(x, y, r, 0, Math.PI * 2);
    sctx.fill();
    const b = Math.floor(105 + Math.random() * 48);
    sbctx.fillStyle = `rgba(${b},${b},${b},0.22)`;
    sbctx.beginPath();
    sbctx.arc(x, y, r * 0.9, 0, Math.PI * 2);
    sbctx.fill();
  }
  const stuccoColor = track(finalizeTexture(sc, true, maxAnisotropy, 2, 2));
  const stuccoBump = track(finalizeTexture(sb, false, maxAnisotropy, 2, 2));

  // 2. Dark Indonesian clay roof tiles (inspired by DSCF1778 & flag_0966be8e)
  const [rc, rctx] = createCanvas(512, 512);
  const [rb, rbctx] = createCanvas(512, 512);
  rctx.fillStyle = '#222524';
  rctx.fillRect(0, 0, 512, 512);
  rbctx.fillStyle = '#404040';
  rbctx.fillRect(0, 0, 512, 512);
  const cols = 10;
  const rows = 8;
  const tw = 512 / cols;
  const th = 512 / rows;
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const x = col * tw;
      const y = row * th;
      const shade = 26 + Math.floor(Math.random() * 18);
      const grad = rctx.createLinearGradient(x, y, x + tw, y);
      grad.addColorStop(0, `rgb(${shade - 6},${shade - 5},${shade - 5})`);
      grad.addColorStop(0.5, `rgb(${shade + 18},${shade + 19},${shade + 18})`);
      grad.addColorStop(1, `rgb(${shade - 8},${shade - 7},${shade - 7})`);
      rctx.fillStyle = grad;
      rctx.fillRect(x, y, tw - 1, th - 2);

      // Subtle moss flecks matching real Griya Shanta roof photo
      if (Math.random() < 0.24) {
        rctx.fillStyle = 'rgba(72, 92, 62, 0.34)';
        rctx.beginPath();
        rctx.arc(x + Math.random() * tw, y + th * 0.78, 3 + Math.random() * 6, 0, Math.PI * 2);
        rctx.fill();
      }
      rctx.fillStyle = 'rgba(0,0,0,0.5)';
      rctx.fillRect(x, y + th - 5, tw, 5);

      const bgrad = rbctx.createLinearGradient(x, y, x + tw, y);
      bgrad.addColorStop(0, '#282828');
      bgrad.addColorStop(0.5, '#efefef');
      bgrad.addColorStop(1, '#282828');
      rbctx.fillStyle = bgrad;
      rbctx.fillRect(x, y, tw, th - 3);
      rbctx.fillStyle = '#151515';
      rbctx.fillRect(x, y + th - 4, tw, 4);
    }
  }
  const roofColor = track(finalizeTexture(rc, true, maxAnisotropy, 3, 2));
  const roofBump = track(finalizeTexture(rb, false, maxAnisotropy, 3, 2));

  // 3. Weathered raw concrete wall (inspired by DSCF1773 & DSCF1774)
  const [cc, cctx] = createCanvas(512, 512);
  cctx.fillStyle = '#7E7F7A';
  cctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 60; i++) {
    const x = Math.random() * 512;
    const w = 18 + Math.random() * 64;
    const alpha = 0.04 + Math.random() * 0.07;
    cctx.fillStyle = Math.random() > 0.5 ? `rgba(55,56,52,${alpha})` : `rgba(170,170,162,${alpha})`;
    cctx.fillRect(x, 0, w, 512);
  }
  for (let i = 0; i < 2400; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const v = 90 + Math.floor(Math.random() * 70);
    cctx.fillStyle = `rgba(${v},${v},${v - 4},0.18)`;
    cctx.fillRect(x, y, 2, 2);
  }
  const concreteColor = track(finalizeTexture(cc, true, maxAnisotropy, 2, 1));

  // 4. Residential asphalt street (Malang neighborhood road)
  const [ac, actx] = createCanvas(512, 512);
  actx.fillStyle = '#4A4D49';
  actx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 12000; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const v = 54 + Math.floor(Math.random() * 44);
    actx.fillStyle = `rgba(${v},${v + 1},${v},0.42)`;
    actx.fillRect(x, y, 2, 2);
  }
  for (let i = 0; i < 20; i++) {
    const g = actx.createRadialGradient(
      Math.random() * 512,
      Math.random() * 512,
      8,
      Math.random() * 512,
      Math.random() * 512,
      70
    );
    g.addColorStop(0, 'rgba(32,34,30,0.22)');
    g.addColorStop(1, 'rgba(32,34,30,0)');
    actx.fillStyle = g;
    actx.fillRect(0, 0, 512, 512);
  }
  const asphaltColor = track(finalizeTexture(ac, true, maxAnisotropy, 5, 3));

  // 5. Tree bark with light tropical moss patches
  const [bc, bctx] = createCanvas(256, 512);
  bctx.fillStyle = '#6A6357';
  bctx.fillRect(0, 0, 256, 512);
  for (let i = 0; i < 900; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 512;
    const h = 16 + Math.random() * 42;
    const v = 64 + Math.floor(Math.random() * 52);
    bctx.fillStyle = `rgba(${v + 8},${v + 2},${v - 8},0.35)`;
    bctx.fillRect(x, y, 2 + Math.random() * 4, h);
  }
  for (let i = 0; i < 32; i++) {
    bctx.fillStyle = 'rgba(72, 102, 58, 0.28)';
    bctx.beginPath();
    bctx.ellipse(
      Math.random() * 256,
      Math.random() * 512,
      10 + Math.random() * 18,
      16 + Math.random() * 28,
      Math.random(),
      0,
      Math.PI * 2
    );
    bctx.fill();
  }
  const barkColor = track(finalizeTexture(bc, true, maxAnisotropy, 1, 2));

  // 6. Warm Indonesian teak/oak wood
  const [wc, wctx] = createCanvas(256, 256);
  wctx.fillStyle = '#9A6B45';
  wctx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 2) {
    const v = Math.floor(Math.sin(y * 0.14) * 14 + (Math.random() - 0.5) * 12);
    wctx.fillStyle = `rgb(${150 + v},${102 + v * 0.7},${64 + v * 0.5})`;
    wctx.fillRect(0, y, 256, 2);
  }
  const woodColor = track(finalizeTexture(wc, true, maxAnisotropy, 2, 1));

  // 7. Expanded black wire-mesh sliding fence alpha map (authentic DSCF1781 detail!)
  const [mc, mctx] = createCanvas(256, 256);
  mctx.clearRect(0, 0, 256, 256);
  mctx.strokeStyle = '#FFFFFF';
  mctx.lineWidth = 4.2;
  const step = 28;
  for (let i = -256; i < 512; i += step) {
    mctx.beginPath();
    mctx.moveTo(i, 0);
    mctx.lineTo(i + 256, 256);
    mctx.stroke();

    mctx.beginPath();
    mctx.moveTo(i + 256, 0);
    mctx.lineTo(i, 256);
    mctx.stroke();
  }
  const meshFenceAlpha = track(finalizeTexture(mc, false, maxAnisotropy, 3.5, 2));

  // 8. Official KOJI forest-green & geometric tangerine signboard (inspired by flag_0966be8e.jpg)
  const [kc, kctx] = createCanvas(512, 170);
  kctx.fillStyle = '#14291C';
  kctx.fillRect(0, 0, 512, 170);
  kctx.strokeStyle = 'rgba(232,117,26,0.35)';
  kctx.lineWidth = 4;
  kctx.strokeRect(8, 8, 496, 154);
  // Stylized bold geometric K O J I blocks matching flag artwork vibe
  kctx.fillStyle = '#E8751A';
  const drawGlyphK = (x: number, y: number, w: number, h: number) => {
    kctx.beginPath();
    kctx.moveTo(x, y);
    kctx.lineTo(x + w * 0.42, y);
    kctx.lineTo(x + w * 0.42, y + h * 0.42);
    kctx.lineTo(x + w, y);
    kctx.lineTo(x + w, y + h * 0.28);
    kctx.lineTo(x + w * 0.56, y + h * 0.5);
    kctx.lineTo(x + w, y + h * 0.72);
    kctx.lineTo(x + w, y + h);
    kctx.lineTo(x + w * 0.42, y + h * 0.58);
    kctx.lineTo(x + w * 0.42, y + h);
    kctx.lineTo(x, y + h);
    kctx.closePath();
    kctx.fill();
  };
  const drawGlyphO = (x: number, y: number, w: number, h: number) => {
    kctx.beginPath();
    kctx.roundRect(x, y, w, h, 20);
    kctx.fill();
    kctx.fillStyle = '#14291C';
    kctx.beginPath();
    kctx.moveTo(x + w * 0.5, y + h * 0.22);
    kctx.lineTo(x + w * 0.78, y + h * 0.5);
    kctx.lineTo(x + w * 0.5, y + h * 0.78);
    kctx.lineTo(x + w * 0.22, y + h * 0.5);
    kctx.closePath();
    kctx.fill();
    kctx.fillStyle = '#E8751A';
  };
  const drawGlyphJ = (x: number, y: number, w: number, h: number) => {
    kctx.beginPath();
    kctx.roundRect(x + w * 0.44, y, w * 0.42, h * 0.85, 14);
    kctx.fill();
    kctx.beginPath();
    kctx.roundRect(x, y + h * 0.56, w * 0.86, h * 0.44, 18);
    kctx.fill();
  };
  const drawGlyphI = (x: number, y: number, w: number, h: number) => {
    kctx.beginPath();
    kctx.roundRect(x, y, w, h, 16);
    kctx.fill();
    kctx.fillStyle = '#14291C';
    kctx.beginPath();
    kctx.arc(x, y + h * 0.5, h * 0.16, 0, Math.PI * 2);
    kctx.arc(x + w, y + h * 0.5, h * 0.16, 0, Math.PI * 2);
    kctx.fill();
    kctx.fillStyle = '#E8751A';
  };
  drawGlyphK(48, 36, 92, 98);
  drawGlyphO(160, 36, 96, 98);
  drawGlyphJ(274, 36, 86, 98);
  drawGlyphI(378, 36, 84, 98);
  const kojiSign = track(finalizeTexture(kc, true, maxAnisotropy));

  // 9. Animated hanging Coffee Break twin-smiley banner cloth
  const [fc, fctx] = createCanvas(512, 220);
  fctx.fillStyle = '#F7F3E8';
  fctx.fillRect(0, 0, 512, 220);
  fctx.strokeStyle = '#132217';
  fctx.lineWidth = 6;
  fctx.strokeRect(10, 10, 492, 200);
  fctx.fillStyle = '#132217';
  fctx.font = 'italic 600 58px Georgia, serif';
  fctx.textBaseline = 'middle';
  fctx.textAlign = 'center';
  fctx.fillText('Coffee', 110, 110);
  fctx.fillText('Break', 402, 110);
  // Twin smiley cups inspired by flag_0966be8e.jpg
  for (const cx of [234, 278]) {
    fctx.beginPath();
    fctx.arc(cx, 110, 26, 0, Math.PI * 2);
    fctx.fillStyle = '#E8751A';
    fctx.fill();
    fctx.lineWidth = 3.5;
    fctx.strokeStyle = '#132217';
    fctx.stroke();
    fctx.beginPath();
    fctx.moveTo(cx - 7, 100);
    fctx.lineTo(cx - 7, 107);
    fctx.moveTo(cx + 7, 100);
    fctx.lineTo(cx + 7, 107);
    fctx.stroke();
    fctx.beginPath();
    fctx.arc(cx, 112, 12, 0.2 * Math.PI, 0.8 * Math.PI);
    fctx.stroke();
  }
  fctx.font = '600 17px monospace';
  fctx.fillStyle = '#3F5244';
  fctx.fillText('GRIYA SHANTA BLK. K NO. 360 · MALANG', 256, 178);
  const coffeeBreakFlag = track(finalizeTexture(fc, true, maxAnisotropy));

  // 10. Warm interior backlit coffee menu board
  const [mbc, mbctx] = createCanvas(256, 128);
  mbctx.fillStyle = '#1B241E';
  mbctx.fillRect(0, 0, 256, 128);
  mbctx.strokeStyle = '#E8751A';
  mbctx.lineWidth = 3;
  mbctx.strokeRect(8, 8, 240, 112);
  mbctx.fillStyle = '#F7EFE0';
  mbctx.font = 'bold 16px sans-serif';
  mbctx.fillText('KOJI COFFEE BAR', 24, 34);
  mbctx.font = '12px monospace';
  mbctx.fillStyle = '#F2C185';
  mbctx.fillText('OROCHI ICED       24K', 24, 62);
  mbctx.fillText('DAWN WHISPER      26K', 24, 82);
  mbctx.fillText('MATCHA MIRACLE    28K', 24, 102);
  const menuBoard = track(finalizeTexture(mbc, true, maxAnisotropy));

  // 11. Soft radial contact shadow decal
  const [shc, shctx] = createCanvas(256, 256);
  const shg = shctx.createRadialGradient(128, 128, 16, 128, 128, 124);
  shg.addColorStop(0, 'rgba(15, 22, 16, 0.55)');
  shg.addColorStop(0.55, 'rgba(15, 22, 16, 0.22)');
  shg.addColorStop(1, 'rgba(15, 22, 16, 0)');
  shctx.fillStyle = shg;
  shctx.fillRect(0, 0, 256, 256);
  const softShadow = track(finalizeTexture(shc, false, maxAnisotropy));

  // 12. Soft glow particle sprite (steam puffs / golden dust / fireflies)
  const [pgc, pgctx] = createCanvas(128, 128);
  const pgg = pgctx.createRadialGradient(64, 64, 2, 64, 64, 62);
  pgg.addColorStop(0, 'rgba(255,255,255,0.95)');
  pgg.addColorStop(0.45, 'rgba(255,248,232,0.42)');
  pgg.addColorStop(1, 'rgba(255,248,232,0)');
  pgctx.fillStyle = pgg;
  pgctx.fillRect(0, 0, 128, 128);
  const particleGlow = track(finalizeTexture(pgc, true, maxAnisotropy));

  return {
    stuccoColor,
    stuccoBump,
    roofColor,
    roofBump,
    concreteColor,
    asphaltColor,
    barkColor,
    woodColor,
    meshFenceAlpha,
    kojiSign,
    coffeeBreakFlag,
    menuBoard,
    softShadow,
    particleGlow,
    dispose: () => {
      textures.forEach((t) => t.dispose());
    },
  };
}
