/**
 * "My Constellation" as a picture (1080 × 1350, the 4:5 portrait social feeds prefer),
 * drawn on a canvas so it can be saved or handed to the phone's share sheet.
 */
export interface ShareCard {
  persona?: string;
  date: string;
  points: [number, number][]; // in a 342 × 370 box
  titles: string[];
  lit: boolean[];
}

const W = 1080, H = 1350;

function star(g: CanvasRenderingContext2D, x: number, y: number, r: number) {
  const k = r * 0.2;
  g.beginPath();
  g.moveTo(x, y - r);
  g.quadraticCurveTo(x + k, y - k, x + r, y);
  g.quadraticCurveTo(x + k, y + k, x, y + r);
  g.quadraticCurveTo(x - k, y + k, x - r, y);
  g.quadraticCurveTo(x - k, y - k, x, y - r);
  g.fill();
}

function fit(g: CanvasRenderingContext2D, text: string, max: number) {
  if (g.measureText(text).width <= max) return text;
  let t = text;
  while (t.length > 4 && g.measureText(t + '…').width > max) t = t.slice(0, -1);
  return t.trimEnd() + '…';
}

export async function drawShareCard(c: ShareCard): Promise<Blob> {
  await document.fonts?.ready;
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const g = cv.getContext('2d')!;

  // Night sky
  const bg = g.createRadialGradient(W / 2, 0, 0, W / 2, 0, H);
  bg.addColorStop(0, '#141a33'); bg.addColorStop(0.45, '#070914'); bg.addColorStop(1, '#03040a');
  g.fillStyle = bg; g.fillRect(0, 0, W, H);
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 260; i++) {
    g.fillStyle = `rgba(236,239,246,${(0.12 + rnd() * 0.5).toFixed(2)})`;
    g.beginPath(); g.arc(rnd() * W, rnd() * H, 0.6 + rnd() * 1.8, 0, 7); g.fill();
  }

  // Heading
  g.textBaseline = 'alphabetic';
  g.fillStyle = 'rgba(200,222,255,.7)';
  g.font = '400 26px "Geist Mono", ui-monospace, monospace';
  g.fillText(`MoMA · ${c.date}`.toUpperCase(), 90, 130);
  g.fillStyle = '#ffffff';
  g.font = '700 84px Syne, sans-serif';
  g.fillText('My Constellation', 90, 226);
  if (c.persona) {
    g.fillStyle = '#a9c2ff';
    g.font = '500 38px Syne, sans-serif';
    g.fillText(fit(g, c.persona, W - 180), 90, 286);
  }

  // Constellation
  const s = 1.72, ox = (W - 342 * s) / 2, oy = 330;
  const pts = c.points.map(([x, y]) => [ox + x * s, oy + y * s] as [number, number]);
  g.strokeStyle = 'rgba(255,255,255,.8)'; g.lineWidth = 2.5; g.lineJoin = 'round';
  g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke();
  pts.forEach(([x, y], i) => {
    const r = i === 0 || i === pts.length - 1 ? 30 : 23;
    g.fillStyle = 'rgba(169,194,255,.22)'; g.beginPath(); g.arc(x, y, r * 1.1, 0, 7); g.fill();
    g.fillStyle = c.lit[i] ? '#ffffff' : 'rgba(236,239,246,.4)';
    star(g, x, y, r);
    g.fillStyle = 'rgba(200,222,255,.85)';
    g.font = '500 24px "Geist Mono", ui-monospace, monospace';
    g.fillText(String(i + 1), x + r * 0.75, y - r * 0.6);
  });

  // The works
  const top = oy + 370 * s + 44, n = c.titles.length, gap = Math.min(42, (H - 120 - top) / Math.max(1, n));
  c.titles.forEach((t, i) => {
    const y = top + i * gap;
    g.fillStyle = 'rgba(169,194,255,.9)';
    g.font = '500 24px "Geist Mono", ui-monospace, monospace';
    g.fillText(String(i + 1).padStart(2, '0'), 90, y);
    g.fillStyle = c.lit[i] ? 'rgba(236,239,246,.92)' : 'rgba(236,239,246,.5)';
    g.font = '400 27px Geist, system-ui, sans-serif';
    g.fillText(fit(g, t, W - 250), 150, y);
  });

  g.fillStyle = 'rgba(200,222,255,.6)';
  g.font = '400 22px Michroma, Syne, sans-serif';
  g.fillText('ZENITH', 90, H - 60);

  return new Promise((ok, fail) => cv.toBlob((b) => (b ? ok(b) : fail(new Error('no image'))), 'image/png'));
}

export function saveBlob(blob: Blob, name: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

/** Opens the phone's share sheet (Instagram, Messages, …). Returns false if this browser can't share files. */
export async function shareBlob(blob: Blob, name: string, text: string): Promise<boolean> {
  const file = new File([blob], name, { type: 'image/png' });
  if (!navigator.canShare?.({ files: [file] })) return false;
  try {
    await navigator.share({ files: [file], title: 'My Constellation', text });
  } catch { /* the visitor closed the sheet */ }
  return true;
}

// ---------------------------------------------------------------- the star keychain as a picture

const loadImage = (src: string) => new Promise<HTMLImageElement>((ok, fail) => {
  const im = new Image();
  im.crossOrigin = 'anonymous';
  im.onload = () => ok(im);
  im.onerror = () => fail(new Error('image failed'));
  im.src = src;
});
const asDataUrl = async (url: string) => {
  const blob = await (await fetch(url, { mode: 'cors' })).blob();
  return new Promise<string>((ok, fail) => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.onerror = fail; r.readAsDataURL(blob); });
};

/** An on-screen SVG as an image element (its linked pictures are inlined first, so the canvas stays exportable). */
async function svgImage(svg: SVGSVGElement, w: number, h: number): Promise<HTMLImageElement> {
  const copy = svg.cloneNode(true) as SVGSVGElement;
  copy.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  copy.setAttribute('width', String(w));
  copy.setAttribute('height', String(h));
  await Promise.all([...copy.querySelectorAll('image')].map(async (im) => {
    const href = im.getAttribute('href');
    if (href && !href.startsWith('data:')) im.setAttribute('href', await asDataUrl(href).catch(() => ''));
  }));
  const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(copy)], { type: 'image/svg+xml' }));
  try { return await loadImage(url); } finally { setTimeout(() => URL.revokeObjectURL(url), 4000); }
}

/**
 * Both sides of the star keychain, side by side, as a 1080 × 1350 picture.
 * `front`/`back` are the on-screen SVGs (the visitor's own star) or picture URLs (the film's star).
 */
export async function drawStarCard(c: { front: SVGSVGElement | string; back: SVGSVGElement | string; persona?: string; date: string }): Promise<Blob> {
  await document.fonts?.ready;
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const g = cv.getContext('2d')!;
  const bg = g.createRadialGradient(W / 2, 0, 0, W / 2, 0, H);
  bg.addColorStop(0, '#141a33'); bg.addColorStop(0.45, '#070914'); bg.addColorStop(1, '#03040a');
  g.fillStyle = bg; g.fillRect(0, 0, W, H);
  let seed = 11;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 260; i++) {
    g.fillStyle = `rgba(236,239,246,${(0.12 + rnd() * 0.5).toFixed(2)})`;
    g.beginPath(); g.arc(rnd() * W, rnd() * H, 0.6 + rnd() * 1.8, 0, 7); g.fill();
  }
  g.fillStyle = 'rgba(200,222,255,.7)';
  g.font = '400 26px "Geist Mono", ui-monospace, monospace';
  g.fillText(`MoMA · ${c.date}`.toUpperCase(), 90, 130);
  g.fillStyle = '#ffffff';
  g.font = '700 84px Syne, sans-serif';
  g.fillText('My Star', 90, 226);
  if (c.persona) {
    g.fillStyle = '#a9c2ff';
    g.font = '500 38px Syne, sans-serif';
    g.fillText(fit(g, c.persona, W - 180), 90, 286);
  }

  const w = 500, h = Math.round((w * 256) / 208), y = 400;
  const own = typeof c.front !== 'string';
  const [front, back] = await Promise.all([
    typeof c.front === 'string' ? loadImage(c.front) : svgImage(c.front, w * 2, h * 2),
    typeof c.back === 'string' ? loadImage(c.back) : svgImage(c.back, w * 2, h * 2),
  ]);
  const place = (im: HTMLImageElement, x: number, mirror: boolean) => {
    const s = Math.min(w / im.width, h / im.height), dw = im.width * s, dh = im.height * s;
    g.save();
    g.translate(x + w / 2, y + h / 2);
    if (mirror) g.scale(-1, 1);
    g.drawImage(im, -dw / 2, -dh / 2, dw, dh);
    g.restore();
  };
  place(front, 30, false);
  place(back, W - 30 - w, own); // the visitor's back face is drawn turned over on screen: turn it to face the viewer

  g.fillStyle = 'rgba(200,222,255,.75)';
  g.font = '400 24px "Geist Mono", ui-monospace, monospace';
  g.textAlign = 'center';
  g.fillText('FRONT · MY CONSTELLATION', 30 + w / 2, y + h + 60);
  g.fillText('BACK · WORKS I SAW', W - 30 - w / 2, y + h + 60);
  g.textAlign = 'left';
  g.fillStyle = 'rgba(200,222,255,.6)';
  g.font = '400 22px Michroma, Syne, sans-serif';
  g.fillText('ZENITH', 90, H - 60);
  return new Promise((ok, fail) => cv.toBlob((b) => (b ? ok(b) : fail(new Error('no image'))), 'image/png'));
}
