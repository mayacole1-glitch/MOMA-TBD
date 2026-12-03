import { useEffect, useRef } from 'react';
import {
  ACESFilmicToneMapping, Box3, Color, DirectionalLight, Group, Mesh, MeshStandardMaterial, PerspectiveCamera,
  PMREMGenerator, PointLight, Scene, SRGBColorSpace, Texture, Vector3, WebGLRenderer,
} from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

/**
 * The chrome star as a real 3D object (public/art/chrome-star.glb): mirror chrome that
 * reflects a studio environment, swinging and spinning like a charm on a thread.
 * Loaded lazily; calls onReady once the first frame is drawn so the PNG can fade out.
 */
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
    renderer.toneMappingExposure = 1.0;
    el.appendChild(renderer.domElement);

    const scene = new Scene();
    const pmrem = new PMREMGenerator(renderer);
    const env = pmrem.fromScene(new RoomEnvironment(), 0.01).texture;
    scene.environment = env;
    scene.environmentIntensity = 0.6;

    const camera = new PerspectiveCamera(28, 1, 0.1, 50);
    camera.position.set(0, 0, 6.2);

    // Coloured lights give the blue-violet streaks; the small hot ones make the glints.
    const key = new DirectionalLight(0xffffff, 3.2); key.position.set(2, 3, 4);
    const blue = new PointLight(0x5560ff, 140, 20); blue.position.set(-3, 1, 2.5);
    const violet = new PointLight(0x9a7dff, 90, 20); violet.position.set(3, -2, 2);
    const hot = new PointLight(0xffffff, 80, 12); hot.position.set(0.5, 2.2, 3);
    scene.add(key, blue, violet, hot);

    const pivot = new Group(); // animated
    scene.add(pivot);
    let disposed = false, ready = false, raf = 0, visible = true;
    const disposables: { dispose: () => void }[] = [env, pmrem];

    const loader = new GLTFLoader();
    loader.setMeshoptDecoder(MeshoptDecoder);
    loader.load(
      `${import.meta.env.BASE_URL}art/chrome-star.glb`,
      (gltf) => {
        if (disposed) return;
        const model = gltf.scene;
        model.rotation.x = Math.PI / 2; // the star lies flat in the file; stand it up to face the camera
        const holder = new Group();
        holder.add(model);
        // Centre it and scale to a fixed size.
        const box = new Box3().setFromObject(holder);
        const size = box.getSize(new Vector3()), centre = box.getCenter(new Vector3());
        model.position.sub(centre);
        holder.scale.setScalar(2.5 / Math.max(size.x, size.y));
        pivot.add(holder);

        model.traverse((o) => {
          const mesh = o as Mesh;
          if (!mesh.isMesh) return;
          const old = mesh.material as MeshStandardMaterial & { map?: Texture | null };
          const painted = old.map ?? null; // the front carries the painted chrome highlights
          const chrome = new MeshStandardMaterial({
            color: new Color(painted ? 0xffffff : 0xb9bccb), metalness: 1, roughness: 0.05,
            map: painted, emissive: new Color(0xffffff), emissiveMap: painted, emissiveIntensity: painted ? 0.08 : 0,
          });
          mesh.material = chrome;
          disposables.push(mesh.geometry, chrome, old);
          if (painted) disposables.push(painted);
        });
      },
      undefined,
      () => { if (!disposed) onFail(); },
    );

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

    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; });
    io.observe(el);

    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const LOOP = 6; // seconds: swing, swing, then one full spin
    const ease = (x: number) => x * x * (3 - 2 * x);
    const t0 = performance.now();
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      if (!visible || document.hidden || !pivot.children.length) return;
      const t = ((now - t0) / 1000) % LOOP, p = t / LOOP;
      if (reduce) {
        pivot.rotation.set(0.12, -0.35, 0);
      } else {
        const swing = Math.sin(p * Math.PI * 4) * 0.62; // two wide swings per loop
        const spin = p > 0.72 ? ease((p - 0.72) / 0.28) * Math.PI * 2 : 0; // then a full turn
        pivot.rotation.y = swing * (p > 0.72 ? 1 - ease((p - 0.72) / 0.28) : 1) + spin;
        pivot.rotation.x = Math.sin(p * Math.PI * 2) * 0.2;
        pivot.rotation.z = Math.sin(p * Math.PI * 2 + 1) * 0.06;
        pivot.position.y = Math.sin(p * Math.PI * 2) * 0.06;
        hot.position.x = Math.sin(now / 900) * 2.5; // a moving glint
      }
      renderer.render(scene, camera);
      if (!ready) { ready = true; onReady(); }
    };
    raf = requestAnimationFrame(frame);

    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
      disposables.forEach((d) => d.dispose());
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, [onReady, onFail]);

  return <div ref={host} className="splash__gl" role="img" aria-label="Chrome shooting star" />;
}
