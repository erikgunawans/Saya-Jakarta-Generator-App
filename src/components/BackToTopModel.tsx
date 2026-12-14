import { useEffect, useRef, useState } from 'react';
import {
  AmbientLight, Box3, DirectionalLight, Group, PerspectiveCamera, Scene, Vector3, WebGLRenderer,
} from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

export default function BackToTopModel({ tone }: { tone: 'black' | 'white' }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let renderer: WebGLRenderer;
    try {
      renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true });
    } catch {
      return;
    }
    const scene = new Scene();
    const camera = new PerspectiveCamera(31, 1, 0.01, 100);
    scene.add(new AmbientLight(0xffffff, 2.2));
    const key = new DirectionalLight(0xffffff, 3.3);
    key.position.set(-3, 4, 5);
    scene.add(key);
    const controller = new AbortController();
    let releaseModel: (() => void) | undefined;
    let frame = 0;
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const button = canvas.closest('button');
    const pivot = new Group();
    scene.add(pivot);
    const draw = () => {
      if (!releaseModel) return;
      const { clientWidth, clientHeight } = canvas;
      if (!clientWidth || !clientHeight) return;
      renderer.setSize(clientWidth, clientHeight, false);
      camera.aspect = clientWidth / clientHeight;
      camera.updateProjectionMatrix();
      renderer.render(scene, camera);
    };
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    const observer = new ResizeObserver(draw);
    observer.observe(canvas);
    const onContextLost = () => setReady(false);
    canvas.addEventListener('webglcontextlost', onContextLost);

    const load = async () => {
      const response = await fetch(`/assets/back-to-top-5abad-${tone}.glb`, { signal: controller.signal });
      if (!response.ok) throw new Error('Unable to load campaign model');
      const model = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(await response.arrayBuffer(), '');
      const release = () => {
        for (const mesh of model.scene.getObjectsByProperty('isMesh', true)) {
          if ('geometry' in mesh) (mesh.geometry as import('three').BufferGeometry).dispose();
          if ('material' in mesh) {
            const material = mesh.material as import('three').Material | import('three').Material[];
            for (const item of Array.isArray(material) ? material : [material]) item.dispose();
          }
        }
      };
      if (controller.signal.aborted) {
        release();
        return;
      }
      const bounds = new Box3().setFromObject(model.scene);
      const size = bounds.getSize(new Vector3());
      model.scene.position.sub(bounds.getCenter(new Vector3()));
      pivot.add(model.scene);
      const distance = Math.max(size.y, size.x / 1.73) / (2 * Math.tan(Math.PI * 31 / 360)) * 1.12 + size.z / 2;
      camera.position.set(distance * 0.12, distance * 0.08, distance);
      camera.lookAt(0, 0, 0);
      releaseModel = release;
      draw();
      setReady(true);

      const cycle = 5200;
      const turnDuration = 1500;
      let start = performance.now();
      let lastProgress = 0;
      const animate = (now: number) => {
        frame = requestAnimationFrame(animate);
        const paused = motion.matches || document.hidden || button?.matches(':hover, :focus-visible');
        const elapsed = (now - start) % cycle;
        if (paused) start = now;
        const progress = paused || elapsed < cycle - turnDuration
          ? 0
          : (elapsed - (cycle - turnDuration)) / turnDuration;
        if (progress === lastProgress) return;
        lastProgress = progress;
        const eased = progress * progress * (3 - 2 * progress);
        pivot.rotation.y = eased * 2 * Math.PI;
        pivot.rotation.z = -Math.sin(progress * 2 * Math.PI) * 0.12;
        pivot.position.y = Math.sin(progress * Math.PI) * size.y * 0.14;
        renderer.render(scene, camera);
      };
      frame = requestAnimationFrame(animate);
    };
    void load().catch(() => {});
    return () => {
      controller.abort();
      cancelAnimationFrame(frame);
      observer.disconnect();
      canvas.removeEventListener('webglcontextlost', onContextLost);
      releaseModel?.();
      renderer.dispose();
    };
  }, [tone]);

  return <canvas ref={canvasRef} className="studio-back-to-top-canvas" data-ready={ready} aria-hidden="true" />;
}
