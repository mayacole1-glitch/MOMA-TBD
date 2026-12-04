import { useEffect, useRef } from 'react';
import {
  ACESFilmicToneMapping, BackSide, BoxGeometry, BufferAttribute, BufferGeometry, Color, Group, Mesh, MeshBasicMaterial,
  MeshStandardMaterial, PerspectiveCamera, PMREMGenerator, PointLight, Scene, SRGBColorSpace, WebGLRenderer,
} from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { STAR_OUTLINE } from './chromeStarShape';

/**
 * The chrome star as a real 3D object, built in code from the star outline:
 * a smooth "inflated" solid (thick in the middle, thin toward the points), identical
 * on both sides, in mirror chrome that reflects a dark studio with white, blue and
 * violet light strips. It swings and spins like a charm on a thread.
 * Loaded lazily; calls onReady once the first frame is drawn so the PNG can be swapped out.
 */

// ---- geometry: inflate the outline using its distance-to-edge field ----
function starGeometry(): BufferGeometry {
  const P = STAR_OUTLINE, n = P.length;
  const N = 400, L = 1.04, step = (2 * L) / N; // grid over [-L, L]²
  const THICK = 0.2, R = 0.3; // dome height, and how far in from the edge it keeps swelling
  const LIP_W = 0.05, LIP_H = 0.07; // the rounded lip at the rim 

  /** Signed distance to the outline (inside > 0) and the nearest point on it. */
  const nearest = (x: number, y: number) => {
    let best = Infinity, bx = 0, by = 0, inside = false;
    for (let i = 0, j = n - 1; i < n; j = i++) {
      const [x1, y1] = P[j], [x2, y2] = P[i];
      if ((y1 > y) !== (y2 > y) && x < ((x2 - x1) * (y - y1)) / (y2 - y1) + x1) inside = !inside;
      const dx = x2 - x1, dy = y2 - y1;
      const t = Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / (dx * dx + dy * dy)));
      const qx = x1 + t * dx, qy = y1 + t * dy, d = (x - qx) ** 2 + (y - qy) ** 2;
      if (d < best) { best = d; bx = qx; by = qy; }
    }
    return { d: (inside ? 1 : -1) * Math.sqrt(best), bx, by };
  };

  const W = N + 1;
  const dist = new Float32Array(W * W), px = new Float32Array(W * W), py = new Float32Array(W * W);
  for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) {
    const x = -L + i * step, y = -L + j * step, r = nearest(x, y), k = j * W + i;
    dist[k] = r.d;
    // Points just outside are pulled onto the outline, so the rim is exact and smooth.
    px[k] = r.d > 0 ? x : r.bx;
    py[k] = r.d > 0 ? y : r.by;
  }
  // Blur the distance field (separable box blur, 3 passes ≈ gaussian) so the body swells like a
  // soft pillow with no creases down the arms.
  const blur1 = (src: Float32Array, r: number) => {
    const tmp = new Float32Array(src.length), out = new Float32Array(src.length);
    for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) {
      let sum = 0, c = 0;
      for (let a = Math.max(0, i - r); a <= Math.min(W - 1, i + r); a++) { sum += src[j * W + a]; c++; }
      tmp[j * W + i] = sum / c;
    }
    for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) {
      let sum = 0, c = 0;
      for (let b = Math.max(0, j - r); b <= Math.min(W - 1, j + r); b++) { sum += tmp[b * W + i]; c++; }
      out[j * W + i] = sum / c;
    }
    return out;
  };
  const soft = blur1(blur1(blur1(dist, 8), 8), 8);
  const height = (k: number) => {
    const d = dist[k];
    if (d <= 0) return 0;
    // 1. a rounded lip around the edge (the side of the star)
    const e = Math.min(1, d / LIP_W);
    const lip = LIP_H * Math.sin((e * Math.PI) / 2); // gentle start, so the rim stays even edge-on
    // 2. the soft dome rising inside the lip
    const t = Math.min(1, Math.max(0, soft[k] - 0.02) / R);
    const dome = THICK * Math.sin((t * Math.PI) / 2) ** 1.15;
    return lip + dome;
  };

  const pos: number[] = [], idx: number[] = [];
  const front = new Int32Array(W * W).fill(-1), back = new Int32Array(W * W).fill(-1);
  const vert = (k: number, side: 1 | -1) => {
    const map = side === 1 ? front : back;
    if (map[k] < 0) { map[k] = pos.length / 3; pos.push(px[k], py[k], side * height(k)); }
    return map[k];
  };
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const a = j * W + i, b = a + 1, c = a + W, d = c + 1;
    if (dist[a] <= 0 && dist[b] <= 0 && dist[c] <= 0 && dist[d] <= 0) continue;
    idx.push(vert(a, 1), vert(b, 1), vert(d, 1), vert(a, 1), vert(d, 1), vert(c, 1)); // front
    idx.push(vert(a, -1), vert(d, -1), vert(b, -1), vert(a, -1), vert(c, -1), vert(d, -1)); // back (mirrored)
  }
  let g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setIndex(idx);
  g = mergeVertices(g, 1e-4); // weld front and back along the rim so the edge shades as one round surface
  g.computeVertexNormals();
  return g;
}

// ---- reflections: a dark studio with light strips (this is what the chrome mirrors) ----
function studio(): { scene: Scene; dispose: () => void } {
  const scene = new Scene();
  const made: { dispose: () => void }[] = [];
  const panel = (color: number, power: number, size: [number, number, number], at: [number, number, number]) => {
    const geo = new BoxGeometry(...size), mat = new MeshBasicMaterial({ color: new Color(color).multiplyScalar(power), toneMapped: false });
    const m = new Mesh(geo, mat); m.position.set(...at); m.lookAt(0, 0, 0); scene.add(m); made.push(geo, mat);
  };
  const roomGeo = new BoxGeometry(40, 40, 40), roomMat = new MeshBasicMaterial({ color: 0x25262e, side: BackSide });
  scene.add(new Mesh(roomGeo, roomMat)); made.push(roomGeo, roomMat);
  // A dim room with a few soft white sources (broad silver patches on satin chrome) and thin
  // blue/violet strips (the narrow coloured streaks along the folds).
  panel(0xffffff, 2.6, [9, 6, 0.4], [4, 6, 10]);         // key softbox, front upper right
  panel(0xffffff, 2.6, [9, 6, 0.4], [-4, 6, -10]);       // the same behind, for the back of the star
  panel(0xffffff, 6, [8, 1.2, 1.2], [0, 10, 3]);         // overhead
  panel(0xffffff, 5, [0.8, 9, 0.8], [-10, 2, 4]);        // left strip
  panel(0xffffff, 5, [0.8, 9, 0.8], [10, 2, -4]);        // right strip, slightly behind
  panel(0x8d96ff, 3, [0.45, 9, 0.45], [9, -2, 6]);      // thin blue, right
  panel(0x8d96ff, 3, [0.45, 9, 0.45], [-9, -2, -6]);    // thin blue, back left
  panel(0xa79aff, 2.5, [8, 0.45, 0.45], [-3, -8, 5]);     // thin violet, below
  panel(0xa79aff, 2.5, [8, 0.45, 0.45], [3, -8, -5]);     // thin violet, below behind
  panel(0x8d96ff, 2, [0.4, 7, 0.4], [-7, 4, 8]);        // thin blue, upper left
  return { scene, dispose: () => made.forEach((x) => x.dispose()) };
}

const LOOP = 6; // seconds: two wide swings, then one full spin
const ease = (x: number) => x * x * (3 - 2 * x);

/**
 * Builds the star scene on a new WebGL canvas. `pose(p, t)` sets the star for a point in the
 * loop (p: 0..1) and the moving glints for a time (t: seconds since the start).
 * Also used once, offline, to render the still image shown while this code loads
 * (public/art/chrome-star-poster.webp is exactly pose(0, 0)).
 */
export function createStar(opts: { preserveDrawingBuffer?: boolean } = {}) {
  const renderer = new WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance', preserveDrawingBuffer: opts.preserveDrawingBuffer });
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.1;

  const scene = new Scene();
  const pmrem = new PMREMGenerator(renderer);
  const room = studio();
  const env = pmrem.fromScene(room.scene, 0.04).texture;
  scene.environment = env;

  const camera = new PerspectiveCamera(28, 1, 0.1, 50);
  camera.position.set(0, 0, 6.4);

  // Small hot lights add the white glints that slide along the edges.
  const hot = new PointLight(0xffffff, 45, 14); hot.position.set(0, 2.2, 3);
  const hot2 = new PointLight(0xdfe2ff, 30, 14); hot2.position.set(-2, 2, 3);
  scene.add(hot, hot2);

  const geometry = starGeometry();
  const chrome = new MeshStandardMaterial({ color: 0xc4c6d2, metalness: 1, roughness: 0.17 });
  const star = new Mesh(geometry, chrome);
  star.scale.setScalar(1.3);
  const pivot = new Group();
  pivot.add(star);
  scene.add(pivot);

  return {
    renderer,
    resize(w: number, h: number) {
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    },
    pose(p: number, t: number) {
      const turn = p > 0.72 ? ease((p - 0.72) / 0.28) : 0;
      pivot.rotation.y = Math.sin(p * Math.PI * 4) * 0.62 * (1 - turn) + turn * Math.PI * 2;
      pivot.rotation.x = Math.sin(p * Math.PI * 2) * 0.2;
      pivot.rotation.z = Math.sin(p * Math.PI * 2 + 1) * 0.06;
      pivot.position.y = Math.sin(p * Math.PI * 2) * 0.06;
      hot.position.x = Math.sin(t / 0.9) * 2.5;
      hot2.position.y = Math.cos(t / 1.3) * 2;
    },
    render: () => renderer.render(scene, camera),
    dispose() {
      geometry.dispose(); chrome.dispose(); env.dispose(); pmrem.dispose(); room.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
}

export default function ChromeStar3D({ onReady, onFail }: { onReady: () => void; onFail: () => void }) {
  const host = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = host.current!;
    let star: ReturnType<typeof createStar>;
    try {
      star = createStar();
    } catch {
      onFail();
      return;
    }
    star.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    el.appendChild(star.renderer.domElement);

    const resize = () => { if (el.clientWidth && el.clientHeight) star.resize(el.clientWidth, el.clientHeight); };
    const ro = new ResizeObserver(resize);
    ro.observe(el);
    resize();

    let visible = true, ready = false, raf = 0;
    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; });
    io.observe(el);

    // The loop starts from pose(0, 0), the same pose as the still image it replaces, so the
    // swap is invisible. With reduced motion the star simply stays in that pose.
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let t0 = 0;
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      if (!visible || document.hidden) return;
      if (!t0) t0 = now;
      const t = reduce ? 0 : (now - t0) / 1000;
      star.pose((t % LOOP) / LOOP, t);
      star.render();
      if (!ready) { ready = true; onReady(); }
    };
    raf = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
      star.dispose();
    };
  }, [onReady, onFail]);

  return <div ref={host} className="splash__gl" role="img" aria-label="Chrome shooting star" />;
}
