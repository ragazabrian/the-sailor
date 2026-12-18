import * as THREE from 'three';

/**
 * Procedural PBR CanvasTexture generator for Kestrel Reef station.
 * Eliminates external image fetches while producing weathered maritime materials:
 * diamond-plate steel, chipped teal bulkhead paint, hazard yellow railings,
 * wood grain, parchment sea chart, shortwave radio faceplate, and handwritten notes.
 */
function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  repeatX = 1,
  repeatY = 1,
  srgb = true,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export interface MaterialPalette {
  deckSteel: THREE.MeshStandardMaterial;
  wetGrate: THREE.MeshStandardMaterial;
  tealBulkhead: THREE.MeshStandardMaterial;
  rustYellow: THREE.MeshStandardMaterial;
  wood: THREE.MeshStandardMaterial;
  stainless: THREE.MeshStandardMaterial;
  darkIron: THREE.MeshStandardMaterial;
  radioFace: THREE.MeshStandardMaterial;
  crewNote: THREE.MeshStandardMaterial;
  seaChart: THREE.MeshStandardMaterial;
}

export function createMaterialPalette(): MaterialPalette {
  // 1. Diamond-plate interior steel floor
  const [deckC, deckX] = makeCanvas(512, 512);
  deckX.fillStyle = '#20282b';
  deckX.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 6000; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const v = 24 + Math.floor(Math.random() * 28);
    deckX.fillStyle = `rgb(${v},${v + 5},${v + 6})`;
    deckX.fillRect(x, y, 2, 2);
  }
  deckX.fillStyle = '#333e42';
  for (let y = 16; y < 512; y += 32) {
    for (let x = 16; x < 512; x += 32) {
      deckX.save();
      deckX.translate(x, y);
      deckX.rotate(((x + y) / 32) % 2 === 0 ? Math.PI / 4 : -Math.PI / 4);
      deckX.fillRect(-7, -2.5, 14, 5);
      deckX.restore();
    }
  }
  // Subtle panel seams & rivets
  deckX.strokeStyle = '#111618';
  deckX.lineWidth = 4;
  deckX.strokeRect(2, 2, 508, 508);
  const deckTex = finalizeTexture(deckC, 3, 3);

  // 2. Wet exterior metal catwalk grate
  const [grateC, grateX] = makeCanvas(256, 256);
  grateX.fillStyle = '#12181b';
  grateX.fillRect(0, 0, 256, 256);
  grateX.strokeStyle = '#344147';
  grateX.lineWidth = 3;
  for (let i = 0; i < 256; i += 16) {
    grateX.beginPath();
    grateX.moveTo(i, 0);
    grateX.lineTo(i, 256);
    grateX.stroke();
    grateX.beginPath();
    grateX.moveTo(0, i);
    grateX.lineTo(256, i);
    grateX.stroke();
  }
  const grateTex = finalizeTexture(grateC, 8, 5);

  // 3. Weathered teal-green bulkhead cabinetry/walls
  const [tealC, tealX] = makeCanvas(512, 512);
  tealX.fillStyle = '#254447';
  tealX.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 5000; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const a = Math.random() * 0.08;
    tealX.fillStyle = Math.random() > 0.45 ? `rgba(18,32,34,${a})` : `rgba(82,126,128,${a})`;
    tealX.fillRect(x, y, 4 + Math.random() * 8, 2 + Math.random() * 14);
  }
  // Rust streaks along lower edge
  const rustGrad = tealX.createLinearGradient(0, 420, 0, 512);
  rustGrad.addColorStop(0, 'rgba(92,46,24,0)');
  rustGrad.addColorStop(1, 'rgba(84,42,22,0.52)');
  tealX.fillStyle = rustGrad;
  tealX.fillRect(0, 420, 512, 92);
  const tealTex = finalizeTexture(tealC, 2, 1);

  // 4. Rusted safety yellow deck railing
  const [yelC, yelX] = makeCanvas(256, 256);
  yelX.fillStyle = '#b48a2e';
  yelX.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 1600; i++) {
    yelX.fillStyle = Math.random() > 0.65 ? 'rgba(95,44,18,0.45)' : 'rgba(218,179,78,0.25)';
    yelX.fillRect(Math.random() * 256, Math.random() * 256, 4 + Math.random() * 9, 3 + Math.random() * 5);
  }
  const yelTex = finalizeTexture(yelC, 1, 2);

  // 5. Warm galley wood
  const [woodC, woodX] = makeCanvas(512, 512);
  woodX.fillStyle = '#5c3f2b';
  woodX.fillRect(0, 0, 512, 512);
  for (let y = 0; y < 512; y += 2) {
    const shade = Math.sin(y * 0.08) * 14 + (Math.random() - 0.5) * 12;
    woodX.fillStyle = `rgb(${92 + shade},${63 + shade * 0.7},${43 + shade * 0.5})`;
    woodX.fillRect(0, y, 512, 2);
  }
  const woodTex = finalizeTexture(woodC, 1, 1);

  // 6. Radio faceplate
  const [radC, radX] = makeCanvas(512, 256);
  radX.fillStyle = '#182124';
  radX.fillRect(0, 0, 512, 256);
  radX.strokeStyle = '#6c7c80';
  radX.lineWidth = 4;
  radX.strokeRect(10, 10, 492, 236);
  // Warm backlit dial scale
  radX.fillStyle = '#2d2418';
  radX.fillRect(36, 42, 440, 64);
  radX.strokeStyle = '#e28955';
  radX.lineWidth = 2;
  radX.strokeRect(36, 42, 440, 64);
  radX.fillStyle = '#f2cc92';
  radX.font = 'bold 20px monospace';
  ['155.5', '156.0', '156.5', '156.8', '157.2'].forEach((label, i) => {
    const x = 58 + i * 92;
    radX.fillText(label, x, 76);
    radX.fillRect(x + 22, 86, 2, 16);
  });
  radX.fillStyle = '#e28955';
  radX.fillRect(326, 44, 3, 60);
  radX.fillStyle = '#cfd8d9';
  radX.font = '15px sans-serif';
  radX.fillText('KESTREL REEF · VHF CH 16 / SHORTWAVE AUX', 42, 148);
  radX.fillText('GAIN', 70, 218);
  radX.fillText('SQUELCH', 214, 218);
  radX.fillText('FINE TUNE', 368, 218);
  const radTex = finalizeTexture(radC, 1, 1);

  // 7. Handwritten note from Callum
  const [noteC, noteX] = makeCanvas(256, 320);
  noteX.fillStyle = '#e5dcc3';
  noteX.fillRect(0, 0, 256, 320);
  noteX.fillStyle = '#24292b';
  noteX.font = 'italic 26px Georgia, serif';
  noteX.fillText('Ellis,', 22, 54);
  noteX.font = '20px Georgia, serif';
  noteX.fillText('Kettle is on.', 22, 102);
  noteX.fillText('Check 156.800', 22, 138);
  noteX.fillText('before midnight.', 22, 174);
  noteX.fillText('Do NOT ignore', 22, 216);
  noteX.fillText('the return echo.', 22, 250);
  noteX.font = 'italic 24px Georgia, serif';
  noteX.fillText('— C.', 166, 294);
  const noteTex = finalizeTexture(noteC, 1, 1);

  // 8. Nautical sea chart
  const [chartC, chartX] = makeCanvas(512, 384);
  chartX.fillStyle = '#d3cab0';
  chartX.fillRect(0, 0, 512, 384);
  chartX.strokeStyle = 'rgba(42,68,72,0.35)';
  chartX.lineWidth = 1;
  for (let x = 0; x < 512; x += 48) {
    chartX.beginPath();
    chartX.moveTo(x, 0);
    chartX.lineTo(x, 384);
    chartX.stroke();
  }
  for (let y = 0; y < 384; y += 48) {
    chartX.beginPath();
    chartX.moveTo(0, y);
    chartX.lineTo(512, y);
    chartX.stroke();
  }
  // Contour rings
  chartX.strokeStyle = 'rgba(35,62,68,0.65)';
  chartX.lineWidth = 2;
  chartX.beginPath();
  chartX.ellipse(256, 192, 118, 72, -0.35, 0, Math.PI * 2);
  chartX.stroke();
  chartX.beginPath();
  chartX.ellipse(256, 192, 74, 44, -0.35, 0, Math.PI * 2);
  chartX.stroke();
  // Compass rose
  chartX.strokeStyle = '#9e4e2a';
  chartX.beginPath();
  chartX.arc(105, 96, 36, 0, Math.PI * 2);
  chartX.stroke();
  chartX.fillStyle = '#1b2c30';
  chartX.font = 'bold 18px monospace';
  chartX.fillText('KESTREL REEF 09', 180, 196);
  chartX.font = '14px monospace';
  chartX.fillText('BEARING 002° · 48°14\'N', 165, 224);
  const chartTex = finalizeTexture(chartC, 1, 1);

  return {
    deckSteel: new THREE.MeshStandardMaterial({
      map: deckTex,
      roughness: 0.42,
      metalness: 0.65,
    }),
    wetGrate: new THREE.MeshStandardMaterial({
      map: grateTex,
      roughness: 0.22,
      metalness: 0.78,
    }),
    tealBulkhead: new THREE.MeshStandardMaterial({
      map: tealTex,
      roughness: 0.68,
      metalness: 0.22,
    }),
    rustYellow: new THREE.MeshStandardMaterial({
      map: yelTex,
      roughness: 0.56,
      metalness: 0.48,
    }),
    wood: new THREE.MeshStandardMaterial({
      map: woodTex,
      roughness: 0.72,
      metalness: 0.05,
    }),
    stainless: new THREE.MeshStandardMaterial({
      color: 0x899499,
      roughness: 0.28,
      metalness: 0.85,
    }),
    darkIron: new THREE.MeshStandardMaterial({
      color: 0x1b2226,
      roughness: 0.55,
      metalness: 0.72,
    }),
    radioFace: new THREE.MeshStandardMaterial({
      map: radTex,
      emissive: 0x452812,
      emissiveIntensity: 0.55,
      roughness: 0.45,
      metalness: 0.4,
    }),
    crewNote: new THREE.MeshStandardMaterial({
      map: noteTex,
      roughness: 0.9,
      metalness: 0.0,
    }),
    seaChart: new THREE.MeshStandardMaterial({
      map: chartTex,
      roughness: 0.86,
      metalness: 0.0,
    }),
  };
}
