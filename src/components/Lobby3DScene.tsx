import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';

interface Lobby3DSceneProps {
  mode: 'auth' | 'lobby';
  characterId: string;
  characterRarity: 'common' | 'epic' | 'legendary' | 'mythic';
  characterCutout: string;
  weaponSkin?: string | null;
  bgImage?: string;
}

function getRimColors(characterId: string, rarity: Lobby3DSceneProps['characterRarity']) {
  if (characterId === 'char_mythic_frost' || characterId === 'char_mythic_seaspirit' || characterId === 'char_mythic_siren') {
    return { primary: new THREE.Color(0xf5a623), accent: new THREE.Color(0x38bdf8) };
  }
  if (characterId === 'char_mythic_templar' || rarity === 'mythic') {
    return { primary: new THREE.Color(0xf5a623), accent: new THREE.Color(0xef4444) };
  }
  if (rarity === 'legendary') {
    return { primary: new THREE.Color(0xf5a623), accent: new THREE.Color(0xfbbf24) };
  }
  return { primary: new THREE.Color(0xf5a623), accent: new THREE.Color(0x94a3b8) };
}

function createRadialGlowTexture(innerRgba: string, midRgba: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(128, 128, 2, 128, 128, 126);
  grad.addColorStop(0, innerRgba);
  grad.addColorStop(0.38, midRgba);
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const BACKDROP_VERT = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const BACKDROP_FRAG = `
  uniform sampler2D uTex;
  uniform float uTime;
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
    for (int i = 0; i < 4; i++) {
      v += a * noise(p);
      p = p * 2.04 + vec2(13.2, 7.1);
      a *= 0.5;
    }
    return v;
  }

  void main() {
    // Gentle atmospheric heat-haze drift on distant sunset clouds only
    vec2 sampleUv = vUv;
    float skyMask = smoothstep(0.42, 0.85, vUv.y);
    sampleUv.x += sin(uTime * 0.25 + vUv.y * 4.0) * 0.0018 * skyMask;

    vec4 base = texture2D(uTex, clamp(sampleUv, 0.002, 0.998));
    vec3 col = base.rgb;

    // 1. Slow drifting volumetric dusk clouds & sun-shaft rays on upper-left horizon
    float cloud = fbm(vec2(vUv.x * 3.2 - uTime * 0.032, vUv.y * 4.5 + 1.4));
    float sunProximity = exp(-distance(vUv, vec2(0.18, 0.62)) * 2.5);
    float godRay = sin((vUv.x - 0.16) * 14.0 - (vUv.y - 0.6) * 9.0 + uTime * 0.35) * 0.5 + 0.5;
    col += vec3(1.0, 0.72, 0.36) * sunProximity * (0.08 + 0.09 * godRay) * skyMask;
    col += vec3(0.95, 0.76, 0.52) * smoothstep(0.45, 0.85, cloud) * sunProximity * 0.14 * skyMask;

    // 2. Warm flickering outpost lantern glow on right stone house
    float lanternDist = exp(-distance(vUv, vec2(0.84, 0.56)) * 6.5);
    float flicker = 0.88 + 0.12 * sin(uTime * 6.5) * sin(uTime * 2.7);
    col += vec3(1.0, 0.62, 0.22) * lanternDist * 0.16 * flicker;

    // 3. Rolling evening mist along horizon & ground track
    float horizonBand = exp(-pow((vUv.y - 0.34) * 5.0, 2.0));
    float mist = fbm(vec2(vUv.x * 4.0 + uTime * 0.045, vUv.y * 6.0));
    col = mix(col, col + vec3(0.58, 0.64, 0.72) * 0.18, horizonBand * mist * 0.55);

    // 4. Subtle edge vignette so HUD labels sit crisply without heavy dark boxes
    float edgeLeft = smoothstep(0.0, 0.24, vUv.x);
    float edgeRight = smoothstep(1.0, 0.76, vUv.x);
    float edgeTop = smoothstep(1.0, 0.86, vUv.y);
    float edgeBottom = smoothstep(0.0, 0.18, vUv.y);
    float vig = mix(0.66, 1.0, edgeLeft * edgeRight * edgeTop * edgeBottom);
    col *= vig;

    gl_FragColor = vec4(col, 1.0);
  }
`;

const OPERATOR_VERT = `
  uniform float uTime;
  varying vec2 vUv;

  void main() {
    vUv = uv;
    vec3 pos = position;

    // Lock boots 100% to ground (uv.y < 0.14)
    float groundLock = smoothstep(0.12, 0.32, uv.y);

    // Subtle heroic breathing expansion on chest & shoulders (uv.y 0.45..0.85)
    float chestBand = smoothstep(0.42, 0.62, uv.y) * (1.0 - smoothstep(0.76, 0.90, uv.y));
    float breath = sin(uTime * 1.65);
    pos.y += breath * 0.014 * groundLock;
    pos.x += (uv.x - 0.5) * breath * 0.018 * chestBand;

    // Very subtle tactical stance sway (upper torso only)
    pos.x += sin(uTime * 0.82) * 0.008 * smoothstep(0.35, 0.95, uv.y);

    // Gentle wind ripple on tattered cloak / coat sides away from centerline
    float capeMask = smoothstep(0.18, 0.42, abs(uv.x - 0.5)) * (1.0 - smoothstep(0.58, 0.78, uv.y)) * groundLock;
    float wave = sin(uTime * 2.4 - uv.y * 7.5 + uv.x * 6.0);
    pos.z += wave * 0.032 * capeMask;
    pos.x += wave * 0.014 * capeMask;

    gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
  }
`;

const OPERATOR_FRAG = `
  uniform sampler2D uTex;
  uniform vec2 uTexelSize;
  uniform vec3 uRimPrimary;
  uniform vec3 uRimAccent;
  uniform float uTime;
  varying vec2 vUv;

  void main() {
    vec4 tex = texture2D(uTex, vUv);
    if (tex.a < 0.03) discard;

    vec3 col = tex.rgb;

    // Sample alpha horizontally & upward to detect true silhouette edges for golden sunset rim lighting
    float aLeft1 = texture2D(uTex, clamp(vUv - vec2(uTexelSize.x * 3.0, 0.0), 0.0, 1.0)).a;
    float aLeft2 = texture2D(uTex, clamp(vUv - vec2(uTexelSize.x * 7.0, 0.0), 0.0, 1.0)).a;
    float aRight = texture2D(uTex, clamp(vUv + vec2(uTexelSize.x * 4.0, 0.0), 0.0, 1.0)).a;
    float aTop = texture2D(uTex, clamp(vUv + vec2(0.0, uTexelSize.y * 4.0), 0.0, 1.0)).a;

    float leftEdge = clamp((tex.a - min(aLeft1, aLeft2)) * 1.4, 0.0, 1.0);
    float rightEdge = clamp((tex.a - aRight) * 1.3, 0.0, 1.0);
    float topEdge = clamp((tex.a - aTop) * 1.3, 0.0, 1.0);

    // Golden dusk sunset catches the left silhouette edge and upper shoulders/helmet
    float upperFade = smoothstep(0.15, 0.92, vUv.y);
    col += uRimPrimary * (leftEdge * 0.38 + topEdge * 0.22) * upperFade;
    col += uRimAccent * rightEdge * 0.16 * upperFade;

    // Gentle color harmonization with warm dusk twilight & slight ground AO near boots
    float bootAo = mix(0.84, 1.0, smoothstep(0.0, 0.18, vUv.y));
    col *= bootAo;

    // Subtle armor/visor energy shimmer on already-bright saturated highlights
    float lum = dot(col, vec3(0.299, 0.587, 0.114));
    float hi = smoothstep(0.68, 0.96, lum);
    float pulse = 0.5 + 0.5 * sin(uTime * 2.8);
    col += uRimAccent * hi * pulse * 0.08;

    gl_FragColor = vec4(col, tex.a);
  }
`;

export default function Lobby3DScene({
  mode,
  characterId,
  characterRarity,
  characterCutout,
  bgImage = '/assets/codm_dusk_outpost_bg.jpg',
}: Lobby3DSceneProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [webglFailed, setWebglFailed] = useState(false);

  const modeRef = useRef(mode);
  modeRef.current = mode;

  // Refs for swapping cutout texture & rim colors cleanly without rebuilding WebGL
  const operatorUniformsRef = useRef<{
    uTex: { value: THREE.Texture };
    uTexelSize: { value: THREE.Vector2 };
    uRimPrimary: { value: THREE.Color };
    uRimAccent: { value: THREE.Color };
    uTime: { value: number };
  } | null>(null);
  const bgUniformsRef = useRef<{ uTex: { value: THREE.Texture }; uTime: { value: number } } | null>(null);
  const loadedBgTexRef = useRef<THREE.Texture | null>(null);
  const operatorMeshRef = useRef<THREE.Mesh | null>(null);
  const backHaloMatRef = useRef<THREE.SpriteMaterial | null>(null);
  const loadedCutoutTexRef = useRef<THREE.Texture | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: false,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglFailed(true);
      return;
    }

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';

    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#090d14');

    const camera = new THREE.PerspectiveCamera(38, width / height, 0.1, 40);
    const baseCamPos = new THREE.Vector3(0, 0.15, 5.2);
    camera.position.copy(baseCamPos);
    camera.lookAt(0, 0.06, 0);

    const texLoader = new THREE.TextureLoader();

    // ================== LAYER 1: LIVING 3D OUTPOST BACKDROP ==================
    const bgTex = texLoader.load(bgImage || '/assets/codm_dusk_outpost_bg.jpg');
    bgTex.colorSpace = THREE.SRGBColorSpace;
    bgTex.minFilter = THREE.LinearMipmapLinearFilter;
    bgTex.magFilter = THREE.LinearFilter;
    loadedBgTexRef.current = bgTex;

    const bgUniforms = {
      uTex: { value: bgTex },
      uTime: { value: 0 },
    };
    bgUniformsRef.current = bgUniforms;
    const bgMat = new THREE.ShaderMaterial({
      uniforms: bgUniforms,
      vertexShader: BACKDROP_VERT,
      fragmentShader: BACKDROP_FRAG,
      depthWrite: false,
    });
    const bgPlane = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), bgMat);
    bgPlane.position.set(0, 0.08, -3.8);
    scene.add(bgPlane);

    const updateBgCoverScale = (w: number, h: number) => {
      const dist = camera.position.z - bgPlane.position.z;
      const vH = 2 * dist * Math.tan(THREE.MathUtils.degToRad(camera.fov * 0.5));
      const vW = vH * (w / Math.max(1, h));
      const imgAspect = 16 / 9;
      const viewAspect = vW / vH;
      const pad = 1.07; // extra room for subtle mouse parallax without edge gaps
      if (viewAspect > imgAspect) {
        bgPlane.scale.set(vW * pad, (vW / imgAspect) * pad, 1);
      } else {
        bgPlane.scale.set(vH * imgAspect * pad, vH * pad, 1);
      }
    };
    updateBgCoverScale(width, height);

    // ================== LAYER 2: MIDGROUND MIST & GOLDEN BACKLIGHT HALO ==================
    const softMistTex = createRadialGlowTexture('rgba(255, 224, 178, 0.22)', 'rgba(180, 198, 218, 0.08)');
    const haloTex = createRadialGlowTexture('rgba(255, 198, 108, 0.42)', 'rgba(245, 166, 35, 0.14)');
    const snowTex = createRadialGlowTexture('rgba(240, 248, 255, 0.92)', 'rgba(210, 232, 250, 0.45)');
    const emberTex = createRadialGlowTexture('rgba(255, 214, 118, 1.0)', 'rgba(245, 130, 32, 0.55)');
    const shadowTex = createRadialGlowTexture('rgba(4, 7, 12, 0.82)', 'rgba(4, 7, 12, 0.35)');

    const rimColors = getRimColors(characterId, characterRarity);
    const backHaloMat = new THREE.SpriteMaterial({
      map: haloTex,
      color: rimColors.primary.clone().lerp(rimColors.accent, 0.3),
      transparent: true,
      opacity: 0.34,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    backHaloMatRef.current = backHaloMat;
    const backHalo = new THREE.Sprite(backHaloMat);
    backHalo.position.set(-0.18, 0.2, -1.2);
    backHalo.scale.set(3.4, 3.8, 1);
    scene.add(backHalo);

    const mistSprites: { sprite: THREE.Sprite; baseX: number; speed: number; phase: number }[] = [];
    for (let i = 0; i < 4; i++) {
      const mMat = new THREE.SpriteMaterial({
        map: softMistTex,
        color: i % 2 === 0 ? 0xffdfb8 : 0x9fb8d4,
        transparent: true,
        opacity: 0.18,
        depthWrite: false,
      });
      const mSprite = new THREE.Sprite(mMat);
      const bx = -3.2 + i * 2.1;
      mSprite.position.set(bx, -0.55 + (i % 2) * 0.25, -1.55 - i * 0.12);
      mSprite.scale.set(4.8, 1.8, 1);
      scene.add(mSprite);
      mistSprites.push({ sprite: mSprite, baseX: bx, speed: 0.12 + i * 0.03, phase: i * 1.7 });
    }

    // Contact shadow grounded right under operator boots
    const groundShadow = new THREE.Mesh(
      new THREE.PlaneGeometry(1.75, 0.52),
      new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, opacity: 0.78, depthWrite: false })
    );
    groundShadow.position.set(0, -1.55, -0.08);
    scene.add(groundShadow);

    // ================== LAYER 3: PHOTOREALISTIC ANIMATED OPERATOR CUTOUT ==================
    const initialTex = texLoader.load(characterCutout);
    initialTex.colorSpace = THREE.SRGBColorSpace;
    initialTex.minFilter = THREE.LinearMipmapLinearFilter;
    initialTex.magFilter = THREE.LinearFilter;
    loadedCutoutTexRef.current = initialTex;

    const opUniforms = {
      uTex: { value: initialTex },
      uTexelSize: { value: new THREE.Vector2(1 / 900, 1 / 1100) },
      uRimPrimary: { value: rimColors.primary.clone() },
      uRimAccent: { value: rimColors.accent.clone() },
      uTime: { value: 0 },
    };
    operatorUniformsRef.current = opUniforms;

    const opMat = new THREE.ShaderMaterial({
      uniforms: opUniforms,
      vertexShader: OPERATOR_VERT,
      fragmentShader: OPERATOR_FRAG,
      transparent: true,
      depthWrite: true,
    });
    const opMesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1, 32, 48), opMat);
    const targetHeroHeight = 2.86;
    const bottomAnchorY = -1.58;
    opMesh.scale.set(2.15, targetHeroHeight, 1);
    opMesh.position.set(0, bottomAnchorY + targetHeroHeight * 0.5, 0);
    operatorMeshRef.current = opMesh;
    scene.add(opMesh);

    // Adjust aspect ratio cleanly once initial texture loads
    const applyCutoutAspect = (tex: THREE.Texture) => {
      const img = tex.image as { width?: number; height?: number } | undefined;
      if (img?.width && img?.height) {
        const aspect = img.width / img.height;
        opMesh.scale.set(targetHeroHeight * aspect, targetHeroHeight, 1);
        opUniforms.uTexelSize.value.set(1 / img.width, 1 / img.height);
      }
    };
    const origOnLoad = initialTex.onUpdate;
    initialTex.onUpdate = () => {
      applyCutoutAspect(initialTex);
      initialTex.onUpdate = origOnLoad;
    };

    // ================== LAYER 4: 3D FALLING SNOW & WARM GOLDEN EMBERS ==================
    const SNOW_COUNT = 220;
    const snowPos = new Float32Array(SNOW_COUNT * 3);
    const snowVel = new Float32Array(SNOW_COUNT);
    for (let i = 0; i < SNOW_COUNT; i++) {
      snowPos[i * 3] = (Math.random() - 0.5) * 11.5;
      snowPos[i * 3 + 1] = (Math.random() - 0.5) * 5.2;
      snowPos[i * 3 + 2] = -2.2 + Math.random() * 4.4; // crosses behind & in front of operator
      snowVel[i] = 0.25 + Math.random() * 0.42;
    }
    const snowGeo = new THREE.BufferGeometry();
    snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPos, 3));
    const snowPoints = new THREE.Points(
      snowGeo,
      new THREE.PointsMaterial({
        map: snowTex,
        size: 0.085,
        transparent: true,
        opacity: 0.65,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    scene.add(snowPoints);

    const EMBER_COUNT = 90;
    const emberPos = new Float32Array(EMBER_COUNT * 3);
    const emberVel = new Float32Array(EMBER_COUNT);
    for (let i = 0; i < EMBER_COUNT; i++) {
      emberPos[i * 3] = (Math.random() - 0.5) * 9.5;
      emberPos[i * 3 + 1] = (Math.random() - 0.5) * 4.2;
      emberPos[i * 3 + 2] = -1.6 + Math.random() * 3.8;
      emberVel[i] = 0.16 + Math.random() * 0.32;
    }
    const emberGeo = new THREE.BufferGeometry();
    emberGeo.setAttribute('position', new THREE.BufferAttribute(emberPos, 3));
    const emberPoints = new THREE.Points(
      emberGeo,
      new THREE.PointsMaterial({
        map: emberTex,
        size: 0.075,
        transparent: true,
        opacity: 0.72,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    scene.add(emberPoints);

    // ================== POINTER PARALLAX (NO DIZZYING SPIN) ==================
    let targetPtrX = 0;
    let targetPtrY = 0;
    let currPtrX = 0;
    let currPtrY = 0;

    const onPointerMove = (e: PointerEvent) => {
      if (modeRef.current !== 'lobby') return;
      const rect = renderer.domElement.getBoundingClientRect();
      targetPtrX = ((e.clientX - rect.left) / Math.max(1, rect.width) - 0.5) * 2;
      targetPtrY = ((e.clientY - rect.top) / Math.max(1, rect.height) - 0.5) * 2;
    };
    window.addEventListener('pointermove', onPointerMove);

    const onResize = () => {
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      updateBgCoverScale(w, h);
    };
    window.addEventListener('resize', onResize);

    // ================== 60FPS ANIMATION LOOP ==================
    let rafId = 0;
    const clock = new THREE.Clock();

    const animate = () => {
      rafId = requestAnimationFrame(animate);
      const dt = Math.min(0.05, clock.getDelta());
      const t = clock.elapsedTime;

      bgUniforms.uTime.value = t;
      opUniforms.uTime.value = t;

      // Smooth damped pointer parallax
      const activePx = modeRef.current === 'lobby' ? targetPtrX : Math.sin(t * 0.35) * 0.35;
      const activePy = modeRef.current === 'lobby' ? targetPtrY : Math.cos(t * 0.28) * 0.25;
      currPtrX += (activePx - currPtrX) * Math.min(1, dt * 3.5);
      currPtrY += (activePy - currPtrY) * Math.min(1, dt * 3.5);

      // Subtle living handheld camera float (fixed hero front angle!)
      camera.position.x = currPtrX * 0.08 + Math.sin(t * 0.45) * 0.025;
      camera.position.y = 0.15 - currPtrY * 0.04 + Math.cos(t * 0.38) * 0.018;
      camera.lookAt(currPtrX * 0.03, 0.06 - currPtrY * 0.02, 0);

      // Layered depth offset between backdrop, operator, and mist
      bgPlane.position.x = -currPtrX * 0.14;
      bgPlane.position.y = 0.08 + currPtrY * 0.07;

      backHalo.position.x = -0.18 - currPtrX * 0.04;
      backHaloMat.opacity = 0.28 + 0.08 * Math.sin(t * 1.4);

      for (const m of mistSprites) {
        m.sprite.position.x = m.baseX + Math.sin(t * m.speed + m.phase) * 0.9 - currPtrX * 0.08;
      }

      // Snow particles drift diagonally like cold winter dusk breeze
      const sAttr = snowGeo.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < SNOW_COUNT; i++) {
        let x = sAttr.getX(i) + 0.18 * dt + Math.sin(t * 0.7 + i) * 0.06 * dt;
        let y = sAttr.getY(i) - snowVel[i] * dt;
        if (y < -2.6) {
          y = 2.6;
          x = (Math.random() - 0.5) * 11.5;
        }
        if (x > 6.0) x = -6.0;
        sAttr.setXY(i, x, y);
      }
      sAttr.needsUpdate = true;

      // Golden dusk embers rise gently
      const eAttr = emberGeo.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < EMBER_COUNT; i++) {
        let x = eAttr.getX(i) + Math.cos(t * 1.1 + i * 0.5) * 0.11 * dt;
        let y = eAttr.getY(i) + emberVel[i] * dt;
        if (y > 2.2) {
          y = -2.1;
          x = (Math.random() - 0.5) * 9.5;
        }
        eAttr.setXY(i, x, y);
      }
      eAttr.needsUpdate = true;

      renderer.render(scene, camera);
    };
    animate();

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('resize', onResize);

      bgPlane.geometry.dispose();
      bgMat.dispose();
      bgTex.dispose();
      opMesh.geometry.dispose();
      opMat.dispose();
      loadedCutoutTexRef.current?.dispose();
      loadedCutoutTexRef.current = null;
      groundShadow.geometry.dispose();
      (groundShadow.material as THREE.Material).dispose();
      softMistTex.dispose();
      haloTex.dispose();
      snowTex.dispose();
      emberTex.dispose();
      shadowTex.dispose();
      backHaloMat.dispose();
      mistSprites.forEach((m) => (m.sprite.material as THREE.Material).dispose());
      snowGeo.dispose();
      (snowPoints.material as THREE.Material).dispose();
      emberGeo.dispose();
      (emberPoints.material as THREE.Material).dispose();
      renderer.dispose();

      operatorUniformsRef.current = null;
      operatorMeshRef.current = null;
      backHaloMatRef.current = null;

      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  // Swap operator cutout & rim colors cleanly when equipped character changes
  useEffect(() => {
    const uniforms = operatorUniformsRef.current;
    const mesh = operatorMeshRef.current;
    const haloMat = backHaloMatRef.current;
    if (!uniforms || !mesh) return;

    const rim = getRimColors(characterId, characterRarity);
    uniforms.uRimPrimary.value.copy(rim.primary);
    uniforms.uRimAccent.value.copy(rim.accent);
    if (haloMat) {
      haloMat.color.copy(rim.primary.clone().lerp(rim.accent, 0.3));
    }

    let cancelled = false;
    const loader = new THREE.TextureLoader();
    loader.load(characterCutout, (nextTex) => {
      if (cancelled) {
        nextTex.dispose();
        return;
      }
      nextTex.colorSpace = THREE.SRGBColorSpace;
      nextTex.minFilter = THREE.LinearMipmapLinearFilter;
      nextTex.magFilter = THREE.LinearFilter;

      const prevTex = loadedCutoutTexRef.current;
      uniforms.uTex.value = nextTex;
      loadedCutoutTexRef.current = nextTex;

      const img = nextTex.image as { width?: number; height?: number } | undefined;
      if (img?.width && img?.height) {
        const aspect = img.width / img.height;
        const targetHeroHeight = 2.86;
        mesh.scale.set(targetHeroHeight * aspect, targetHeroHeight, 1);
        uniforms.uTexelSize.value.set(1 / img.width, 1 / img.height);
      }

      if (prevTex && prevTex !== nextTex) {
        prevTex.dispose();
      }
    });

    return () => {
      cancelled = true;
    };
  }, [characterCutout, characterId, characterRarity]);

  // Swap lobby background texture cleanly when Admin changes theme
  useEffect(() => {
    const bgUniforms = bgUniformsRef.current;
    if (!bgUniforms || !bgImage) return;
    let cancelled = false;
    const loader = new THREE.TextureLoader();
    loader.load(bgImage, (nextTex) => {
      if (cancelled) {
        nextTex.dispose();
        return;
      }
      nextTex.colorSpace = THREE.SRGBColorSpace;
      nextTex.minFilter = THREE.LinearMipmapLinearFilter;
      nextTex.magFilter = THREE.LinearFilter;
      const prevTex = loadedBgTexRef.current;
      bgUniforms.uTex.value = nextTex;
      loadedBgTexRef.current = nextTex;
      if (prevTex && prevTex !== nextTex) {
        prevTex.dispose();
      }
    });
    return () => {
      cancelled = true;
    };
  }, [bgImage]);

  if (webglFailed) {
    return (
      <div
        className="lobby-3d-canvas-wrap"
        style={{
          backgroundImage: `url(${bgImage || '/assets/codm_dusk_outpost_bg.jpg'})`,
          backgroundSize: 'cover',
          backgroundPosition: 'center',
          display: 'flex',
          alignItems: 'flex-end',
          justifyContent: 'center',
        }}
      >
        <img
          src={characterCutout}
          alt="operator"
          style={{ height: '82vh', width: 'auto', objectFit: 'contain', pointerEvents: 'none' }}
        />
      </div>
    );
  }

  return <div ref={containerRef} className="lobby-3d-canvas-wrap" />;
}
