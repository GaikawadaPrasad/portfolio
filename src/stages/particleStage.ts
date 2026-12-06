import * as THREE from 'three';
import type { StageHandle } from './liquidRevealStage';

const VERTEX_SHADER = `
  attribute vec3 color;
  varying vec3 vColor;
  uniform float uPointSize;

  void main() {
    vColor = color;
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = uPointSize * (4.8 / max(0.5, -mvPos.z));
    gl_Position = projectionMatrix * mvPos;
  }
`;

const FRAGMENT_SHADER = `
  varying vec3 vColor;
  void main() {
    vec2 c = gl_PointCoord - vec2(0.5);
    float d = dot(c, c);
    if (d > 0.25) discard;
    float alpha = smoothstep(0.25, 0.12, d);
    gl_FragColor = vec4(vColor, alpha);
  }
`;

export function createParticleStage(
  container: HTMLElement,
  initialImageSrc: string,
  initialAnimate: boolean
): StageHandle {
  const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  renderer.setPixelRatio(dpr);
  renderer.setSize(container.clientWidth, container.clientHeight);
  renderer.setClearColor(0x0a0a0a, 1);
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(
    42,
    Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight),
    0.1,
    100
  );
  camera.position.set(0, 0, 5.2);

  const cols = 96;
  const rows = 60;
  const count = cols * rows;

  const positions = new Float32Array(count * 3);
  const origins = new Float32Array(count * 3);
  const velocities = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);

  const geometry = new THREE.BufferGeometry();
  const posAttr = new THREE.BufferAttribute(positions, 3);
  const colAttr = new THREE.BufferAttribute(colors, 3);
  geometry.setAttribute('position', posAttr);
  geometry.setAttribute('color', colAttr);

  const uniforms = {
    uPointSize: { value: 4.4 * dpr },
  };

  const material = new THREE.ShaderMaterial({
    vertexShader: VERTEX_SHADER,
    fragmentShader: FRAGMENT_SHADER,
    uniforms,
    transparent: true,
    depthWrite: false,
  });

  const points = new THREE.Points(geometry, material);
  scene.add(points);

  let shouldAnimate = initialAnimate;
  let scattered = false;
  let cancelled = false;

  const sampleImage = (src: string, burstOnLoad = false) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      if (cancelled) return;
      const off = document.createElement('canvas');
      off.width = cols;
      off.height = rows;
      const ctx = off.getContext('2d', { willReadFrequently: true });
      if (!ctx) return;

      ctx.drawImage(img, 0, 0, cols, rows);
      const data = ctx.getImageData(0, 0, cols, rows).data;

      const worldW = 5.4;
      const worldH = worldW * (rows / cols);

      for (let y = 0; y < rows; y++) {
        for (let x = 0; x < cols; x++) {
          const i = y * cols + x;
          const pxIdx = i * 4;
          const r = data[pxIdx] / 255;
          const g = data[pxIdx + 1] / 255;
          const b = data[pxIdx + 2] / 255;
          const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;

          const ox = (x / (cols - 1) - 0.5) * worldW;
          const oy = -(y / (rows - 1) - 0.5) * worldH;

          // Slightly lift bright pixels in z so UI structure gets subtle relief
          const oz = lum * 0.16;

          origins[i * 3] = ox;
          origins[i * 3 + 1] = oy;
          origins[i * 3 + 2] = oz;

          if (burstOnLoad || positions[i * 3] === 0 && positions[i * 3 + 1] === 0) {
            positions[i * 3] = ox;
            positions[i * 3 + 1] = oy;
            positions[i * 3 + 2] = oz;
          }

          // Preserve vivid UI accents while ensuring dark backgrounds still softly glimmer
          const boost = lum < 0.06 ? 0.14 : 1.08;
          colors[i * 3] = Math.min(1, r * boost + 0.04);
          colors[i * 3 + 1] = Math.min(1, g * boost + 0.04);
          colors[i * 3 + 2] = Math.min(1, b * boost + 0.04);
        }
      }

      if (burstOnLoad) {
        for (let i = 0; i < count; i++) {
          const a = (i * 2.39996) % (Math.PI * 2);
          velocities[i * 3] += Math.cos(a) * 0.045;
          velocities[i * 3 + 1] += Math.sin(a) * 0.045;
          velocities[i * 3 + 2] += ((i % 7) - 3) * 0.015;
        }
      }

      posAttr.needsUpdate = true;
      colAttr.needsUpdate = true;
      renderer.render(scene, camera);
    };
    img.src = src;
  };

  sampleImage(initialImageSrc, false);

  const raycaster = new THREE.Raycaster();
  const pointerNdc = new THREE.Vector2(-99, -99);
  const pointerWorld = new THREE.Vector3(-99, -99, 0);
  const worldPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
  let pointerActive = false;

  const dom = renderer.domElement;
  dom.style.cursor = 'crosshair';

  const onMove = (e: PointerEvent) => {
    const r = dom.getBoundingClientRect();
    pointerNdc.x = ((e.clientX - r.left) / Math.max(1, r.width)) * 2 - 1;
    pointerNdc.y = -((e.clientY - r.top) / Math.max(1, r.height)) * 2 + 1;
    pointerActive = true;
    raycaster.setFromCamera(pointerNdc, camera);
    raycaster.ray.intersectPlane(worldPlane, pointerWorld);
  };

  const onLeave = () => {
    pointerActive = false;
  };

  const triggerBlast = () => {
    scattered = !scattered;
    if (scattered) {
      for (let i = 0; i < count; i++) {
        const i3 = i * 3;
        const a = (i * 2.39996) % (Math.PI * 2);
        const speed = 0.03 + (i % 9) * 0.008;
        velocities[i3] += Math.cos(a) * speed;
        velocities[i3 + 1] += Math.sin(a) * speed;
        velocities[i3 + 2] += ((i % 11) - 5) * 0.014;
      }
    }
    if (!shouldAnimate) {
      renderer.render(scene, camera);
    }
  };

  dom.addEventListener('pointermove', onMove);
  dom.addEventListener('pointerleave', onLeave);
  dom.addEventListener('click', triggerBlast);

  const resizeObserver = new ResizeObserver(() => {
    const w = Math.max(1, container.clientWidth);
    const h = Math.max(1, container.clientHeight);
    const curDpr = Math.min(window.devicePixelRatio || 1, 2);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(curDpr);
    renderer.setSize(w, h);
    uniforms.uPointSize.value = 4.4 * curDpr;
    renderer.render(scene, camera);
  });
  resizeObserver.observe(container);

  let rafId = 0;
  let elapsed = 0;
  let last = performance.now();

  const tick = (now: number) => {
    rafId = requestAnimationFrame(tick);
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (!shouldAnimate) return;

    elapsed += dt;
    const radius = 0.92;
    const radiusSq = radius * radius;

    for (let i = 0; i < count; i++) {
      const i3 = i * 3;
      let px = positions[i3];
      let py = positions[i3 + 1];
      let pz = positions[i3 + 2];

      let vx = velocities[i3];
      let vy = velocities[i3 + 1];
      let vz = velocities[i3 + 2];

      if (scattered) {
        vx += Math.sin(elapsed * 1.8 + i * 0.13) * 0.0022;
        vy += Math.cos(elapsed * 1.5 + i * 0.17) * 0.0022;
        vz += Math.sin(elapsed * 1.2 + i * 0.09) * 0.0012;
      } else {
        // Spring smoothly back to origin pixel
        vx += (origins[i3] - px) * 0.075;
        vy += (origins[i3 + 1] - py) * 0.075;
        vz += (origins[i3 + 2] - pz) * 0.075;
      }

      if (pointerActive) {
        const dx = px - pointerWorld.x;
        const dy = py - pointerWorld.y;
        const distSq = dx * dx + dy * dy;
        if (distSq < radiusSq && distSq > 0.0001) {
          const dist = Math.sqrt(distSq);
          const force = ((radius - dist) / radius) * 0.085;
          vx += (dx / dist) * force - (dy / dist) * force * 0.35;
          vy += (dy / dist) * force + (dx / dist) * force * 0.35;
          vz += force * 0.75;
        }
      }

      vx *= 0.86;
      vy *= 0.86;
      vz *= 0.86;

      px += vx;
      py += vy;
      pz += vz;

      positions[i3] = px;
      positions[i3 + 1] = py;
      positions[i3 + 2] = pz;

      velocities[i3] = vx;
      velocities[i3 + 1] = vy;
      velocities[i3 + 2] = vz;
    }

    posAttr.needsUpdate = true;
    renderer.render(scene, camera);
  };
  rafId = requestAnimationFrame(tick);

  return {
    setTextures(topSrc: string) {
      scattered = false;
      sampleImage(topSrc, true);
    },
    triggerAction() {
      triggerBlast();
    },
    setAnimate(enabled: boolean) {
      shouldAnimate = enabled;
      if (!enabled) renderer.render(scene, camera);
    },
    dispose() {
      cancelled = true;
      cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      dom.removeEventListener('pointermove', onMove);
      dom.removeEventListener('pointerleave', onLeave);
      dom.removeEventListener('click', triggerBlast);
      geometry.dispose();
      material.dispose();
      renderer.dispose();
      if (dom.parentNode === container) container.removeChild(dom);
    },
  };
}
