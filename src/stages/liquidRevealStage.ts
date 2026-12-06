import * as THREE from 'three';

export interface StageHandle {
  setTextures?: (topSrc: string, bottomSrc: string) => void;
  setActiveIndex?: (index: number) => void;
  triggerAction?: () => void;
  setAnimate: (enabled: boolean) => void;
  dispose: () => void;
}

const VERTEX_SHADER = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position, 1.0);
  }
`;

const FRAGMENT_SHADER = `
  uniform sampler2D uTopTex;
  uniform sampler2D uBottomTex;
  uniform vec2 uMouse;
  uniform vec2 uVelocity;
  uniform float uRadius;
  uniform float uTime;
  uniform float uAspect;
  uniform float uRipple;

  varying vec2 vUv;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
      mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }

  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < 3; i++) {
      v += a * noise(p);
      p = p * 2.03 + vec2(1.7, 9.2);
      a *= 0.5;
    }
    return v;
  }

  void main() {
    vec2 diff = vUv - uMouse;
    diff.x *= uAspect;

    // Velocity-stretched organic coordinate space
    vec2 vel = vec2(uVelocity.x * uAspect, uVelocity.y);
    float speed = clamp(length(vel) * 18.0, 0.0, 1.0);
    float flow = fbm(vUv * 5.2 + vec2(uTime * 0.42, -uTime * 0.35) - vel * 1.4);
    float rippleWave = sin(length(diff) * 26.0 - uTime * 8.0) * uRipple * 0.035;

    float dist = length(diff) - (flow - 0.5) * (0.095 + speed * 0.04) + rippleWave;
    float revealMask = 1.0 - smoothstep(uRadius - 0.035, uRadius + 0.035, dist);

    // Subtle refraction along liquid edge meniscus
    float edgeBand = smoothstep(uRadius + 0.06, uRadius, dist) * (1.0 - smoothstep(uRadius, uRadius - 0.06, dist));
    vec2 warpOffset = normalize(diff + 0.0001) * edgeBand * (0.018 + speed * 0.02);

    vec4 topCol = texture2D(uTopTex, clamp(vUv - warpOffset * 0.65, 0.001, 0.999));
    vec4 botCol = texture2D(uBottomTex, clamp(vUv + warpOffset, 0.001, 0.999));

    vec3 mixed = mix(topCol.rgb, botCol.rgb, revealMask);
    mixed += vec3(0.18, 0.85, 0.62) * edgeBand * 0.14;

    gl_FragColor = vec4(mixed, 1.0);
  }
`;

export function createLiquidRevealStage(
  container: HTMLElement,
  initialTop: string,
  initialBottom: string,
  initialAnimate: boolean
): StageHandle {
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(container.clientWidth, container.clientHeight);
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

  const loader = new THREE.TextureLoader();
  const configureTex = (tex: THREE.Texture) => {
    tex.minFilter = THREE.LinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.colorSpace = THREE.SRGBColorSpace;
  };

  let topTex = loader.load(initialTop, () => configureTex(topTex));
  let bottomTex = loader.load(initialBottom, () => configureTex(bottomTex));

  const uniforms = {
    uTopTex: { value: topTex },
    uBottomTex: { value: bottomTex },
    uMouse: { value: new THREE.Vector2(0.5, 0.5) },
    uVelocity: { value: new THREE.Vector2(0, 0) },
    uRadius: { value: 0.0 },
    uTime: { value: 0.0 },
    uAspect: { value: Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight) },
    uRipple: { value: 0.0 },
  };

  const geo = new THREE.PlaneGeometry(2, 2);
  const mat = new THREE.ShaderMaterial({
    vertexShader: VERTEX_SHADER,
    fragmentShader: FRAGMENT_SHADER,
    uniforms,
  });
  scene.add(new THREE.Mesh(geo, mat));

  let shouldAnimate = initialAnimate;
  let targetMouseX = 0.5;
  let targetMouseY = 0.5;
  let hovering = false;
  let locked = false;
  let targetRadius = 0;

  const dom = renderer.domElement;
  dom.style.cursor = 'crosshair';

  const onMove = (e: PointerEvent) => {
    const r = dom.getBoundingClientRect();
    targetMouseX = (e.clientX - r.left) / Math.max(1, r.width);
    targetMouseY = 1.0 - (e.clientY - r.top) / Math.max(1, r.height);
    hovering = true;
    if (!shouldAnimate) {
      uniforms.uMouse.value.set(targetMouseX, targetMouseY);
      uniforms.uRadius.value = locked ? 0.36 : 0.24;
      renderer.render(scene, camera);
    }
  };

  const onLeave = () => {
    hovering = false;
  };

  const onClick = () => {
    locked = !locked;
    uniforms.uRipple.value = 1.0;
    if (!shouldAnimate) {
      uniforms.uRadius.value = locked ? 0.42 : 0.0;
      renderer.render(scene, camera);
    }
  };

  dom.addEventListener('pointermove', onMove);
  dom.addEventListener('pointerleave', onLeave);
  dom.addEventListener('click', onClick);

  const resizeObserver = new ResizeObserver(() => {
    const w = Math.max(1, container.clientWidth);
    const h = Math.max(1, container.clientHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(w, h);
    uniforms.uAspect.value = w / h;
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

    uniforms.uTime.value += dt;
    const prevX = uniforms.uMouse.value.x;
    const prevY = uniforms.uMouse.value.y;
    const nx = prevX + (targetMouseX - prevX) * 0.16;
    const ny = prevY + (targetMouseY - prevY) * 0.16;

    uniforms.uVelocity.value.set(
      (nx - prevX) * 0.8 + uniforms.uVelocity.value.x * 0.45,
      (ny - prevY) * 0.8 + uniforms.uVelocity.value.y * 0.45
    );
    uniforms.uMouse.value.set(nx, ny);

    targetRadius = locked ? 0.44 : hovering ? 0.27 : 0.0;
    uniforms.uRadius.value += (targetRadius - uniforms.uRadius.value) * 0.12;
    uniforms.uRipple.value *= 0.93;

    renderer.render(scene, camera);
  };
  rafId = requestAnimationFrame(tick);

  return {
    setTextures(topSrc: string, bottomSrc: string) {
      const nextTop = loader.load(topSrc, () => {
        configureTex(nextTop);
        if (!shouldAnimate) renderer.render(scene, camera);
      });
      const nextBot = loader.load(bottomSrc, () => {
        configureTex(nextBot);
        if (!shouldAnimate) renderer.render(scene, camera);
      });
      topTex.dispose();
      bottomTex.dispose();
      topTex = nextTop;
      bottomTex = nextBot;
      uniforms.uTopTex.value = topTex;
      uniforms.uBottomTex.value = bottomTex;
    },
    triggerAction() {
      onClick();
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
      geo.dispose();
      mat.dispose();
      topTex.dispose();
      bottomTex.dispose();
      renderer.dispose();
      if (dom.parentNode === container) container.removeChild(dom);
    },
  };
}
