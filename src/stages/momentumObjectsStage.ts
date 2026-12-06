import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { StageHandle } from './liquidRevealStage';

const COLOR_CYCLE = [0xf5f5f5, 0x34d399, 0xf0ad54, 0x38bdf8, 0xf87171];

interface PhysicsBody {
  mesh: THREE.Mesh;
  wire: THREE.LineSegments;
  mat: THREE.MeshStandardMaterial;
  vx: number;
  vy: number;
  avx: number;
  avy: number;
  scaleBoost: number;
  colorIdx: number;
  radius: number;
}

export function createMomentumObjectsStage(
  container: HTMLElement,
  initialActive: number,
  initialAnimate: boolean,
  onSelectIndex: (idx: number) => void
): StageHandle {
  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    alpha: true,
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(container.clientWidth, container.clientHeight);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.1;
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const roomEnv = new RoomEnvironment();
  const envRT = pmrem.fromScene(roomEnv, 0.04);
  scene.environment = envRT.texture;
  scene.environmentIntensity = 0.85;

  const camera = new THREE.PerspectiveCamera(
    42,
    Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight),
    0.1,
    100
  );
  camera.position.set(0, 0, 7.2);

  const keyLight = new THREE.DirectionalLight(0xffffff, 2.2);
  keyLight.position.set(4, 5, 6);
  const rimLight = new THREE.DirectionalLight(0x34d399, 1.0);
  rimLight.position.set(-5, -3, -3);
  scene.add(new THREE.AmbientLight(0xffffff, 0.4), keyLight, rimLight);

  const specs = [
    { geo: new THREE.OctahedronGeometry(0.88, 0), x: -2.15, colorIdx: 0 },
    { geo: new THREE.BoxGeometry(1.18, 1.18, 1.18), x: 0.0, colorIdx: 1 },
    { geo: new THREE.TorusKnotGeometry(0.62, 0.2, 84, 14), x: 2.15, colorIdx: 2 },
  ];

  const bodies: PhysicsBody[] = [];
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];

  specs.forEach((s, idx) => {
    const mat = new THREE.MeshStandardMaterial({
      color: COLOR_CYCLE[s.colorIdx],
      roughness: 0.25,
      metalness: 0.82,
      emissive: new THREE.Color(COLOR_CYCLE[s.colorIdx]),
      emissiveIntensity: idx === initialActive ? 0.22 : 0.06,
    });
    const mesh = new THREE.Mesh(s.geo, mat);
    mesh.position.set(s.x, idx === 1 ? 0.25 : -0.15, 0);

    const edgesGeo = new THREE.EdgesGeometry(s.geo);
    const edgesMat = new THREE.LineBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.24,
    });
    const wire = new THREE.LineSegments(edgesGeo, edgesMat);
    mesh.add(wire);
    scene.add(mesh);

    geometries.push(s.geo, edgesGeo);
    materials.push(mat, edgesMat);

    bodies.push({
      mesh,
      wire,
      mat,
      vx: 0,
      vy: 0,
      avx: 0.35 + idx * 0.12,
      avy: 0.55 - idx * 0.15,
      scaleBoost: 0,
      colorIdx: s.colorIdx,
      radius: 0.95,
    });
  });

  let shouldAnimate = initialAnimate;
  const raycaster = new THREE.Raycaster();
  const pointerNdc = new THREE.Vector2(-99, -99);
  const pointerWorld = new THREE.Vector3(-99, -99, 0);
  const worldPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
  let pointerInside = false;

  const dom = renderer.domElement;
  dom.style.cursor = 'pointer';

  const getBounds = () => {
    const halfH = Math.tan(THREE.MathUtils.degToRad(camera.fov * 0.5)) * camera.position.z;
    const halfW = halfH * camera.aspect;
    return { boundX: Math.max(2.4, halfW - 1.05), boundY: Math.max(1.5, halfH - 0.95) };
  };

  const impulseBody = (idx: number, strong = true) => {
    const b = bodies[idx];
    if (!b) return;
    b.colorIdx = (b.colorIdx + 1) % COLOR_CYCLE.length;
    const nextHex = COLOR_CYCLE[b.colorIdx];
    b.mat.color.setHex(nextHex);
    b.mat.emissive.setHex(nextHex);
    b.mat.emissiveIntensity = 0.35;

    const angle = Math.random() * Math.PI * 2;
    const speed = strong ? 0.11 + Math.random() * 0.08 : 0.06;
    b.vx += Math.cos(angle) * speed;
    b.vy += Math.sin(angle) * speed + 0.03;
    b.avx += (Math.random() - 0.5) * 3.8;
    b.avy += (Math.random() - 0.5) * 4.2;
    b.scaleBoost = 0.24;

    if (!shouldAnimate) {
      b.mesh.rotation.y += 0.5;
      renderer.render(scene, camera);
    }
  };

  const onMove = (e: PointerEvent) => {
    const r = dom.getBoundingClientRect();
    pointerNdc.x = ((e.clientX - r.left) / Math.max(1, r.width)) * 2 - 1;
    pointerNdc.y = -((e.clientY - r.top) / Math.max(1, r.height)) * 2 + 1;
    pointerInside = true;
    raycaster.setFromCamera(pointerNdc, camera);
    raycaster.ray.intersectPlane(worldPlane, pointerWorld);
  };

  const onLeave = () => {
    pointerInside = false;
  };

  const onClick = (e: MouseEvent) => {
    const r = dom.getBoundingClientRect();
    pointerNdc.x = ((e.clientX - r.left) / Math.max(1, r.width)) * 2 - 1;
    pointerNdc.y = -((e.clientY - r.top) / Math.max(1, r.height)) * 2 + 1;
    raycaster.setFromCamera(pointerNdc, camera);
    const hits = raycaster.intersectObjects(
      bodies.map((b) => b.mesh),
      false
    );
    if (hits.length > 0) {
      const hitIdx = bodies.findIndex((b) => b.mesh === hits[0].object);
      if (hitIdx >= 0) {
        impulseBody(hitIdx, true);
        onSelectIndex(hitIdx);
        return;
      }
    }
    // Empty space click applies gentle radial burst from pointer
    bodies.forEach((_, i) => impulseBody(i, false));
  };

  dom.addEventListener('pointermove', onMove);
  dom.addEventListener('pointerleave', onLeave);
  dom.addEventListener('click', onClick);

  const resizeObserver = new ResizeObserver(() => {
    const w = Math.max(1, container.clientWidth);
    const h = Math.max(1, container.clientHeight);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(w, h);
    renderer.render(scene, camera);
  });
  resizeObserver.observe(container);

  let rafId = 0;
  let last = performance.now();

  const tick = (now: number) => {
    rafId = requestAnimationFrame(tick);
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (!shouldAnimate) return;

    const { boundX, boundY } = getBounds();

    for (let i = 0; i < bodies.length; i++) {
      const b = bodies[i];

      // Repel cleanly when cursor approaches object
      if (pointerInside) {
        const dx = b.mesh.position.x - pointerWorld.x;
        const dy = b.mesh.position.y - pointerWorld.y;
        const dist = Math.hypot(dx, dy);
        if (dist < 2.2 && dist > 0.001) {
          const push = ((2.2 - dist) / 2.2) * 0.012;
          b.vx += (dx / dist) * push;
          b.vy += (dy / dist) * push;
          b.avx += (dy / dist) * 0.08;
          b.avy += (dx / dist) * 0.08;
        }
      }

      b.mesh.position.x += b.vx;
      b.mesh.position.y += b.vy;

      // Elastic wall bounces
      if (b.mesh.position.x > boundX) {
        b.mesh.position.x = boundX;
        b.vx = -Math.abs(b.vx) * 0.85;
      } else if (b.mesh.position.x < -boundX) {
        b.mesh.position.x = -boundX;
        b.vx = Math.abs(b.vx) * 0.85;
      }
      if (b.mesh.position.y > boundY) {
        b.mesh.position.y = boundY;
        b.vy = -Math.abs(b.vy) * 0.85;
      } else if (b.mesh.position.y < -boundY) {
        b.mesh.position.y = -boundY;
        b.vy = Math.abs(b.vy) * 0.85;
      }

      b.vx *= 0.968;
      b.vy *= 0.968;

      b.mesh.rotation.x += b.avx * dt;
      b.mesh.rotation.y += b.avy * dt;
      b.avx = b.avx * 0.97 + 0.25 * 0.03;
      b.avy = b.avy * 0.97 + 0.45 * 0.03;

      b.scaleBoost *= 0.86;
      const sc = 1 + b.scaleBoost;
      b.mesh.scale.set(sc, sc, sc);
      b.mat.emissiveIntensity += (0.12 - b.mat.emissiveIntensity) * 0.05;
    }

    // Object-to-object elastic separation
    for (let i = 0; i < bodies.length; i++) {
      for (let j = i + 1; j < bodies.length; j++) {
        const a = bodies[i];
        const b = bodies[j];
        const dx = b.mesh.position.x - a.mesh.position.x;
        const dy = b.mesh.position.y - a.mesh.position.y;
        const minDist = a.radius + b.radius + 0.15;
        const dist = Math.hypot(dx, dy);
        if (dist < minDist && dist > 0.001) {
          const nx = dx / dist;
          const ny = dy / dist;
          const overlap = (minDist - dist) * 0.5;
          a.mesh.position.x -= nx * overlap;
          a.mesh.position.y -= ny * overlap;
          b.mesh.position.x += nx * overlap;
          b.mesh.position.y += ny * overlap;

          const relVx = a.vx - b.vx;
          const relVy = a.vy - b.vy;
          const dot = relVx * nx + relVy * ny;
          if (dot > 0) {
            a.vx -= nx * dot * 0.85;
            a.vy -= ny * dot * 0.85;
            b.vx += nx * dot * 0.85;
            b.vy += ny * dot * 0.85;
          }
        }
      }
    }

    renderer.render(scene, camera);
  };
  rafId = requestAnimationFrame(tick);

  return {
    setActiveIndex(idx: number) {
      bodies.forEach((b, i) => {
        if (i === idx) b.scaleBoost = 0.14;
      });
    },
    triggerAction() {
      bodies.forEach((_, i) => impulseBody(i, true));
    },
    setAnimate(enabled: boolean) {
      shouldAnimate = enabled;
      if (!enabled) renderer.render(scene, camera);
    },
    dispose() {
      cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      dom.removeEventListener('pointermove', onMove);
      dom.removeEventListener('pointerleave', onLeave);
      dom.removeEventListener('click', onClick);
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      envRT.dispose();
      roomEnv.dispose();
      pmrem.dispose();
      renderer.dispose();
      if (dom.parentNode === container) container.removeChild(dom);
    },
  };
}
