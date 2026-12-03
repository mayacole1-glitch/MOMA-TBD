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
  const N = 340, L = 1.04, step = (2 * L) / N; // grid over [-L, L]²
  const THICK = 0.22, R = 0.44; // half-thickness, and how far in from the edge it keeps swelling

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
  // Soften the ridges of the distance field so the surface flows like liquid (two small blurs).
  const blur = (src: Float32Array) => {
    const out = new Float32Array(src.length);
    for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) {
      let s = 0, c = 0;
      for (let b = -3; b <= 3; b++) for (let a = -3; a <= 3; a++) {
        const ii = i + a, jj = j + b;
        if (ii < 0 || jj < 0 || ii >= W || jj >= W) continue;
        s += src[jj * W + ii]; c++;
      }
      out[j * W + i] = s / c;
    }
    return out;
  };
  const soft = blur(dist);
  const height = (k: number) => {
    if (dist[k] <= 0) return 0;
    const t = Math.min(1, Math.max(0, Math.min(dist[k], soft[k] + 0.012)) / R);
    return THICK * Math.pow(1 - (1 - t) * (1 - t), 0.72); // round at the rim, still curving at the middle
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
  const roomGeo = new BoxGeometry(40, 40, 40), roomMat = new MeshBasicMaterial({ color: 0x34374f, side: BackSide });
  scene.add(new Mesh(roomGeo, roomMat)); made.push(roomGeo, roomMat);
  panel(0xffffff, 4.5, [14, 7, 0.4], [1.5, 3, 12]);    // big softbox in front: the silver body
  panel(0xffffff, 4.5, [14, 7, 0.4], [-1.5, 3, -12]);        // and one behind, for the back of the star
  panel(0xffffff, 16, [9, 0.6, 3], [0, 9, 5]);          // overhead strip: bright ridge highlights
  panel(0xffffff, 12, [0.5, 12, 0.5], [-9, 0, 5]);      // tall strip, left
  panel(0xffffff, 10, [0.5, 12, 0.5], [9, 2, -5]);      // tall strip, back right
  panel(0x4d5bff, 16, [0.8, 10, 0.8], [8, -1, 6]);      // blue strip, right
  panel(0x8f6dff, 14, [10, 0.7, 0.7], [0, -8, 5]);      // violet strip, below
  panel(0x4d5bff, 12, [8, 0.6, 0.6], [-4, -6, -7]);     // blue strip, behind
  panel(0x000000, 1, [2.2, 9, 0.4], [-7, -2, 10]);       // dark flag: a black band for contrast
  return { scene, dispose: () => made.forEach((x) => x.dispose()) };
}

export default function ChromeStar3D({ onReady, onFail }: { onReady: () => void; onFail: () => void }) {
  const host = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = host.current!;
    let renderer: WebGLRenderer;
    try {
      renderer = new WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    } catch {
      onFail();
      return;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = SRGBColorSpace;
    renderer.toneMapping = ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    el.appendChild(renderer.domElement);

    const scene = new Scene();
    const pmrem = new PMREMGenerator(renderer);
    const room = studio();
    const env = pmrem.fromScene(room.scene, 0.015).texture;
    scene.environment = env;

    const camera = new PerspectiveCamera(28, 1, 0.1, 50);
    camera.position.set(0, 0, 6.4);

    // Small hot lights add the white glints that slide along the edges.
    const hot = new PointLight(0xffffff, 60, 14); hot.position.set(0.5, 2.2, 3);
    const hot2 = new PointLight(0xcfd4ff, 40, 14); hot2.position.set(-2, -1.5, 3);
    scene.add(hot, hot2);

    const geometry = starGeometry();
    const chrome = new MeshStandardMaterial({ color: 0xdfe1ee, metalness: 1, roughness: 0.07 });
    const star = new Mesh(geometry, chrome);
    star.scale.setScalar(1.3);
    const pivot = new Group();
    pivot.add(star);
    scene.add(pivot);

    const resize = () => {
      const w = el.clientWidth, h = el.clientHeight;
      if (!w || !h) return;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    const ro = new ResizeObserver(resize);
    ro.observe(el);
    resize();

    let visible = true, ready = false, raf = 0;
    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; });
    io.observe(el);

    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const LOOP = 6; // seconds: two wide swings, then one full spin
    const ease = (x: number) => x * x * (3 - 2 * x);
    const t0 = performance.now();
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      if (!visible || document.hidden) return;
      const p = (((now - t0) / 1000) % LOOP) / LOOP;
      if (reduce) {
        pivot.rotation.set(0.12, -0.35, 0);
      } else {
        const turn = p > 0.72 ? ease((p - 0.72) / 0.28) : 0;
        pivot.rotation.y = Math.sin(p * Math.PI * 4) * 0.62 * (1 - turn) + turn * Math.PI * 2;
        pivot.rotation.x = Math.sin(p * Math.PI * 2) * 0.2;
        pivot.rotation.z = Math.sin(p * Math.PI * 2 + 1) * 0.06;
        pivot.position.y = Math.sin(p * Math.PI * 2) * 0.06;
        hot.position.x = Math.sin(now / 900) * 2.5;
        hot2.position.y = Math.cos(now / 1300) * 2;
      }
      renderer.render(scene, camera);
      if (!ready) { ready = true; onReady(); }
    };
    raf = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
      geometry.dispose(); chrome.dispose(); env.dispose(); pmrem.dispose(); room.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, [onReady, onFail]);

  return <div ref={host} className="splash__gl" role="img" aria-label="Chrome shooting star" />;
}
