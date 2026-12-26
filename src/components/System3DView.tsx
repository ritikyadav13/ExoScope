/**
 * ExoScope v2 Module 4: 3D System & Kopparapu Habitable Zone View (Three.js)
 * Features:
 * - Star colored physically by effective temperature (Teff blackbody approximation) with composite corona + prominence ring
 * - Animated transiting planet with inclination matching impact parameter + procedural CanvasTexture surface
 * - Conservative (Runaway -> Max Greenhouse) & Optimistic (Recent Venus -> Early Mars) Kopparapu (2014) HZ bands
 * - Full software-WebGL guard (`isSoftwareGl`, RoomEnvironment, afterDraw pacing, isolated ref mount, collapsible bottom dock)
 */

import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { KopparapuBounds } from '../types.ts';

interface System3DViewProps {
  planetName: string;
  starTeffK: number;
  planetRadiusRe: number;
  semiMajorAxisAu: number;
  eqTempK: number;
  hzBounds?: KopparapuBounds;
  impactParameter?: number;
}

type CameraPreset = 'oblique' | 'top' | 'transit';

/** Blackbody RGB approximation for stellar Teff (2400K - 10000K) */
function teffToColorHex(teffK: number): number {
  const t = Math.max(2400, Math.min(10000, teffK));
  if (t < 3500) return 0xff6b4a; // M-dwarf red-orange
  if (t < 4800) return 0xffa45b; // K-dwarf amber
  if (t < 6000) return 0xffe29a; // G-dwarf warm solar yellow-white
  if (t < 7200) return 0xf2f6ff; // F-dwarf crisp white
  return 0xa8ccff; // A-type blue-white
}

function createStarTexture(teffK: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const baseHex = `#${teffToColorHex(teffK).toString(16).padStart(6, '0')}`;
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 128);

  // Granulation & convective starspots
  for (let i = 0; i < 240; i++) {
    const x = (i * 73) % 256;
    const y = (i * 41) % 128;
    const r = 3 + (i % 9);
    ctx.fillStyle = i % 3 === 0 ? 'rgba(255,255,255,0.22)' : 'rgba(120,40,10,0.16)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function createPlanetTexture(eqTempK: number, radiusRe: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  const isGas = radiusRe > 2.2;
  const isHot = eqTempK > 420;
  const isCold = eqTempK < 195;

  const grad = ctx.createLinearGradient(0, 0, 0, 128);
  if (isGas) {
    grad.addColorStop(0, '#78350f');
    grad.addColorStop(0.35, '#d97706');
    grad.addColorStop(0.55, '#fde68a');
    grad.addColorStop(0.8, '#b45309');
    grad.addColorStop(1, '#451a03');
  } else if (isHot) {
    grad.addColorStop(0, '#450a0a');
    grad.addColorStop(0.5, '#dc2626');
    grad.addColorStop(1, '#7f1d1d');
  } else if (isCold) {
    grad.addColorStop(0, '#0f172a');
    grad.addColorStop(0.5, '#38bdf8');
    grad.addColorStop(1, '#e0f2fe');
  } else {
    // Temperate ocean / continental palette
    grad.addColorStop(0, '#e2e8f0');
    grad.addColorStop(0.18, '#0284c7');
    grad.addColorStop(0.5, '#0369a1');
    grad.addColorStop(0.82, '#0284c7');
    grad.addColorStop(1, '#e2e8f0');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 128);

  // Cloud bands or continents
  for (let i = 0; i < 42; i++) {
    const x = (i * 59) % 256;
    const y = 16 + ((i * 29) % 96);
    ctx.fillStyle = isGas
      ? 'rgba(255,255,255,0.14)'
      : !isHot && !isCold && i % 2 === 0
      ? 'rgba(16,185,129,0.55)'
      : 'rgba(255,255,255,0.18)';
    ctx.beginPath();
    ctx.ellipse(x, y, isGas ? 34 : 16, isGas ? 5 : 8, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

export const System3DView: React.FC<System3DViewProps> = ({
  planetName,
  starTeffK,
  planetRadiusRe,
  semiMajorAxisAu,
  eqTempK,
  hzBounds,
  impactParameter = 0.22,
}) => {
  const mountRef = useRef<HTMLDivElement>(null);
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('oblique');
  const [paused, setPaused] = useState(false);
  const [dockOpen, setDockOpen] = useState(true);

  // Store latest props in refs so WebGL scene never tears down on state changes
  const propsRef = useRef({
    starTeffK,
    planetRadiusRe,
    semiMajorAxisAu,
    eqTempK,
    hzBounds,
    impactParameter,
    paused,
    cameraPreset,
  });
  propsRef.current = {
    starTeffK,
    planetRadiusRe,
    semiMajorAxisAu,
    eqTempK,
    hzBounds,
    impactParameter,
    paused,
    cameraPreset,
  };

  const sceneRebuildRef = useRef<(() => void) | null>(null);
  const cameraPresetTargetRef = useRef<THREE.Vector3 | null>(null);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    // Detect software WebGL (SwiftShader / llvmpipe / WARP)
    const isSoftwareGl = (() => {
      try {
        const probe = document.createElement('canvas').getContext('webgl2');
        if (!probe) return true;
        const ext = probe.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
        const gpu = String(probe.getParameter(param));
        probe.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    const width = Math.max(300, container.clientWidth);
    const height = Math.max(260, container.clientHeight);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x090d16);
    scene.fog = new THREE.FogExp2(0x090d16, 0.016);

    const camera = new THREE.PerspectiveCamera(44, width / height, 0.1, 200);
    camera.position.set(0, 9.2, 16.0);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = false;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    // Studio environment reflection for realistic planet speculars
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmrem.dispose();

    // Warm star point light + cool hemisphere fill
    const hemi = new THREE.HemisphereLight(0x93c5fd, 0x0f172a, 0.55);
    scene.add(hemi);
    const starLight = new THREE.PointLight(0xffe8b6, 3.2, 55, 0.6);
    starLight.position.set(0, 0, 0);
    scene.add(starLight);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.07;
    controls.minDistance = 4;
    controls.maxDistance = 30;
    controls.target.set(0, 0, 0);
    controls.addEventListener('start', () => {
      cameraPresetTargetRef.current = null;
    });

    // Instanced starfield backdrop (240 background stars in 1 draw call)
    const bgStarGeo = new THREE.SphereGeometry(0.055, 6, 6);
    const bgStarMat = new THREE.MeshBasicMaterial({ color: 0xcbd5e1 });
    const bgStars = new THREE.InstancedMesh(bgStarGeo, bgStarMat, 240);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < 240; i++) {
      const theta = ((i * 137.508) % 360) * (Math.PI / 180);
      const phi = Math.acos(1 - (2 * (i + 0.5)) / 240);
      const rad = 36 + (i % 14);
      dummy.position.set(
        rad * Math.sin(phi) * Math.cos(theta),
        rad * Math.cos(phi),
        rad * Math.sin(phi) * Math.sin(theta)
      );
      const sc = 0.6 + (i % 5) * 0.25;
      dummy.scale.setScalar(sc);
      dummy.updateMatrix();
      bgStars.setMatrixAt(i, dummy.matrix);
    }
    bgStars.instanceMatrix.needsUpdate = true;
    bgStars.computeBoundingSphere();
    scene.add(bgStars);

    // Dynamic system group rebuilt whenever planet/star parameters change
    const systemGroup = new THREE.Group();
    scene.add(systemGroup);

    let starGroup: THREE.Group | null = null;
    let orbitPivot: THREE.Group | null = null;
    let planetGroup: THREE.Group | null = null;
    let orbitRadiusScene = 5.0;
    const disposableAssets: Array<{ dispose: () => void }> = [];

    const buildSystem = () => {
      while (systemGroup.children.length > 0) {
        systemGroup.remove(systemGroup.children[0]);
      }
      while (disposableAssets.length > 0) {
        disposableAssets.pop()?.dispose();
      }

      const p = propsRef.current;
      const starHex = teffToColorHex(p.starTeffK);
      starLight.color.setHex(starHex);

      // Map AU into visually readable scene radii [2.4 .. 9.0]
      const optOuterAu = p.hzBounds?.early_mars_au ?? Math.max(1.7, p.semiMajorAxisAu * 1.4);
      const refScaleAu = Math.max(optOuterAu, p.semiMajorAxisAu, 0.05);
      const auToScene = (au: number) => 2.1 + (au / refScaleAu) * 6.4;

      // 1. Composite 3-part Host Star Group (photosphere + corona halo + equatorial magnetic ring)
      starGroup = new THREE.Group();
      const starTex = createStarTexture(p.starTeffK);
      starTex.anisotropy = renderer.capabilities.getMaxAnisotropy();
      const starGeo = new THREE.SphereGeometry(1.15, 28, 28);
      const starMat = new THREE.MeshStandardMaterial({
        map: starTex,
        color: 0xffffff,
        emissive: new THREE.Color(starHex),
        emissiveIntensity: 1.35,
        roughness: 0.45,
        metalness: 0.0,
      });
      const starCore = new THREE.Mesh(starGeo, starMat);
      starGroup.add(starCore);

      const coronaGeo = new THREE.SphereGeometry(1.38, 24, 24);
      const coronaMat = new THREE.MeshBasicMaterial({
        color: starHex,
        transparent: true,
        opacity: 0.22,
        depthWrite: false,
      });
      const coronaMesh = new THREE.Mesh(coronaGeo, coronaMat);
      starGroup.add(coronaMesh);

      const flareRingGeo = new THREE.TorusGeometry(1.48, 0.02, 10, 64);
      const flareRingMat = new THREE.MeshBasicMaterial({
        color: starHex,
        transparent: true,
        opacity: 0.35,
        depthWrite: false,
      });
      const flareRing = new THREE.Mesh(flareRingGeo, flareRingMat);
      flareRing.rotation.x = Math.PI / 2.2;
      starGroup.add(flareRing);
      systemGroup.add(starGroup);
      disposableAssets.push(starTex, starGeo, starMat, coronaGeo, coronaMat, flareRingGeo, flareRingMat);

      // 2. Kopparapu (2014) Conservative & Optimistic Habitable Zone Rings
      if (p.hzBounds) {
        const rOptIn = Math.max(1.6, auToScene(p.hzBounds.recent_venus_au));
        const rConsIn = Math.max(1.75, auToScene(p.hzBounds.runaway_greenhouse_au));
        const rConsOut = Math.max(rConsIn + 0.5, auToScene(p.hzBounds.maximum_greenhouse_au));
        const rOptOut = Math.max(rConsOut + 0.25, auToScene(p.hzBounds.early_mars_au));

        // Optimistic HZ band (Recent Venus -> Early Mars, Cyan #38BDF8)
        const optGeo = new THREE.RingGeometry(rOptIn, rOptOut, 84);
        const optMat = new THREE.MeshBasicMaterial({
          color: 0x38bdf8,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.22,
          depthWrite: false,
        });
        const optMesh = new THREE.Mesh(optGeo, optMat);
        optMesh.rotation.x = -Math.PI / 2;
        optMesh.position.y = -0.04;
        systemGroup.add(optMesh);

        // Conservative HZ band (Runaway Greenhouse -> Maximum Greenhouse, Emerald #10B981)
        const consGeo = new THREE.RingGeometry(rConsIn, rConsOut, 84);
        const consMat = new THREE.MeshBasicMaterial({
          color: 0x10b981,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.42,
          depthWrite: false,
        });
        const consMesh = new THREE.Mesh(consGeo, consMat);
        consMesh.rotation.x = -Math.PI / 2;
        consMesh.position.y = -0.01;
        systemGroup.add(consMesh);

        // Crisp boundary outlines for Runaway Greenhouse (inner) and Maximum Greenhouse (outer)
        const innerEdgeGeo = new THREE.TorusGeometry(rConsIn, 0.025, 8, 96);
        const outerEdgeGeo = new THREE.TorusGeometry(rConsOut, 0.025, 8, 96);
        const edgeMat = new THREE.MeshBasicMaterial({ color: 0x34d399, transparent: true, opacity: 0.85 });
        const innerEdge = new THREE.Mesh(innerEdgeGeo, edgeMat);
        innerEdge.rotation.x = Math.PI / 2;
        const outerEdge = new THREE.Mesh(outerEdgeGeo, edgeMat);
        outerEdge.rotation.x = Math.PI / 2;
        systemGroup.add(innerEdge, outerEdge);

        disposableAssets.push(optGeo, optMat, consGeo, consMat, innerEdgeGeo, outerEdgeGeo, edgeMat);
      }

      // 3. Orbital Path Ring & Inclined Transit Plane
      orbitRadiusScene = auToScene(p.semiMajorAxisAu);
      orbitPivot = new THREE.Group();
      // Tilt orbit slightly by impact parameter b so edge-on view shows transit chord
      const inclRad = Math.min(0.28, (p.impactParameter ?? 0.2) * 0.14);
      orbitPivot.rotation.z = inclRad;

      const trailGeo = new THREE.TorusGeometry(orbitRadiusScene, 0.024, 10, 96);
      const trailMat = new THREE.MeshBasicMaterial({
        color: 0xf59e0b,
        transparent: true,
        opacity: 0.65,
      });
      const trailMesh = new THREE.Mesh(trailGeo, trailMat);
      trailMesh.rotation.x = Math.PI / 2;
      orbitPivot.add(trailMesh);

      // 4. Composite 3-part Planet Group (textured globe + atmospheric Fresnel shell + axial ring if giant)
      planetGroup = new THREE.Group();
      const plVisualRad = Math.max(0.24, Math.min(0.68, 0.22 + Math.log10(Math.max(0.6, p.planetRadiusRe) + 0.5) * 0.35));
      const plTex = createPlanetTexture(p.eqTempK, p.planetRadiusRe);
      plTex.anisotropy = renderer.capabilities.getMaxAnisotropy();
      const plGeo = new THREE.SphereGeometry(plVisualRad, 28, 28);
      const plMat = new THREE.MeshStandardMaterial({
        map: plTex,
        color: 0xffffff,
        roughness: p.planetRadiusRe > 2.2 ? 0.55 : 0.72,
        metalness: 0.08,
      });
      const plMesh = new THREE.Mesh(plGeo, plMat);
      planetGroup.add(plMesh);

      const atmoGeo = new THREE.SphereGeometry(plVisualRad * 1.12, 20, 20);
      const atmoMat = new THREE.MeshBasicMaterial({
        color: p.eqTempK > 420 ? 0xf43f5e : 0x38bdf8,
        transparent: true,
        opacity: 0.22,
        depthWrite: false,
      });
      const atmoMesh = new THREE.Mesh(atmoGeo, atmoMat);
      planetGroup.add(atmoMesh);

      // Subtle polar meridian marker for rotational read
      const eqRingGeo = new THREE.TorusGeometry(plVisualRad * 1.38, 0.014, 8, 48);
      const eqRingMat = new THREE.MeshBasicMaterial({
        color: 0x94a3b8,
        transparent: true,
        opacity: p.planetRadiusRe > 3.5 ? 0.5 : 0.16,
        depthWrite: false,
      });
      const eqRing = new THREE.Mesh(eqRingGeo, eqRingMat);
      eqRing.rotation.x = Math.PI / 2.4;
      planetGroup.add(eqRing);

      planetGroup.position.set(orbitRadiusScene, 0, 0);
      orbitPivot.add(planetGroup);
      systemGroup.add(orbitPivot);

      disposableAssets.push(trailGeo, trailMat, plTex, plGeo, plMat, atmoGeo, atmoMat, eqRingGeo, eqRingMat);
      // Immediately render updated system geometry so prop/slider updates reflect on the next paint
      renderer.render(scene, camera);
    };

    buildSystem();
    sceneRebuildRef.current = buildSystem;

    // Software WebGL safe pacing loop (`afterDraw` waits for SwiftShader completion with bounded fallback)
    let frameId = 0;
    let disposed = false;
    let orbitAngle = 0.65;
    let lastTime = performance.now();

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
      gl.flush();
      let polls = 0;
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        polls++;
        const st = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
        if (st === gl.UNSIGNALED && polls < 10) {
          frameId = window.setTimeout(poll, 10);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 85);
        }
      };
      frameId = window.setTimeout(poll, 10);
    }

    function tick() {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min(0.1, (now - lastTime) / 1000);
      lastTime = now;

      if (!propsRef.current.paused) {
        orbitAngle += dt * 0.48;
        if (planetGroup) {
          planetGroup.position.set(
            Math.cos(orbitAngle) * orbitRadiusScene,
            0,
            Math.sin(orbitAngle) * orbitRadiusScene
          );
          planetGroup.rotation.y += dt * 0.9;
        }
        if (starGroup) {
          starGroup.rotation.y += dt * 0.18;
        }
      }

      // Smooth exponential camera preset transition
      if (cameraPresetTargetRef.current) {
        const alpha = 1 - Math.exp(-5.0 * dt);
        camera.position.lerp(cameraPresetTargetRef.current, alpha);
        camera.lookAt(0, 0, 0);
        if (camera.position.distanceTo(cameraPresetTargetRef.current) < 0.08) {
          cameraPresetTargetRef.current = null;
        }
      }

      controls.update();
      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    }

    tick();

    const ro = new ResizeObserver(() => {
      if (!container || disposed) return;
      const nw = Math.max(280, container.clientWidth);
      const nh = Math.max(240, container.clientHeight);
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
      renderer.setSize(nw, nh);
    });
    ro.observe(container);

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      ro.disconnect();
      controls.dispose();
      bgStarGeo.dispose();
      bgStarMat.dispose();
      envTex.dispose();
      while (disposableAssets.length > 0) disposableAssets.pop()?.dispose();
      renderer.dispose();
    };
  }, []);

  // Rebuild dynamic meshes in-place when astronomical parameters update
  useEffect(() => {
    sceneRebuildRef.current?.();
  }, [starTeffK, planetRadiusRe, semiMajorAxisAu, eqTempK, impactParameter, hzBounds?.runaway_greenhouse_au, hzBounds?.maximum_greenhouse_au]);

  const applyCameraPreset = (preset: CameraPreset) => {
    setCameraPreset(preset);
    if (preset === 'top') {
      cameraPresetTargetRef.current = new THREE.Vector3(0, 19.0, 0.25);
    } else if (preset === 'transit') {
      cameraPresetTargetRef.current = new THREE.Vector3(0, 0.45, 17.0);
    } else {
      cameraPresetTargetRef.current = new THREE.Vector3(0, 9.2, 16.0);
    }
  };

  return (
    <div className="relative w-full h-[380px] sm:h-[420px] rounded-xl overflow-hidden border border-[#1E293B] bg-[#090D16]">
      {/* Isolated WebGL canvas mount */}
      <div ref={mountRef} data-testid="system-3d-canvas" className="w-full h-full" />

      {/* Minimal Top-Left Legend (solid dark surface — zero backdrop-filter over WebGL!) */}
      <div className="absolute top-3 left-3 px-3 py-1.5 rounded-lg bg-[#090D16]/90 border border-[#1E293B] text-[11px] font-mono text-[#CBD5E1] pointer-events-none">
        <div className="font-semibold text-[#F8FAFC]">{planetName} · 3D Orbital &amp; HZ View</div>
        <div className="flex items-center gap-3 mt-0.5 text-[10px]">
          <span className="text-[#10B981]">■ Conservative HZ</span>
          <span className="text-[#38BDF8]">■ Optimistic HZ</span>
          <span className="text-[#F59E0B]">— Orbit ({semiMajorAxisAu.toFixed(3)} AU)</span>
        </div>
      </div>

      {/* Collapsible Bottom Control Dock (Zero Viewport Occlusion) */}
      <div className="absolute bottom-3 left-1/2 -translate-x-1/2 flex flex-col items-center gap-1.5 max-w-[95%]">
        <button
          type="button"
          onClick={() => setDockOpen(!dockOpen)}
          className="px-2.5 py-0.5 rounded bg-[#111827] border border-[#1E293B] text-[10px] font-mono text-[#94A3B8] hover:text-white cursor-pointer"
        >
          {dockOpen ? '▾ Hide Controls' : '▴ Show Controls'}
        </button>

        {dockOpen && (
          <div className="flex flex-nowrap items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#111827] border border-[#1E293B] text-[11px] font-mono overflow-x-auto max-w-full">
            {([
              { id: 'oblique', label: 'Oblique' },
              { id: 'top', label: 'Top-Down HZ' },
              { id: 'transit', label: 'Edge-On' },
            ] as const).map((preset) => (
              <button
                type="button"
                key={preset.id}
                onClick={() => applyCameraPreset(preset.id)}
                className={`px-2 py-1 rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  cameraPreset === preset.id
                    ? 'bg-[#162033] text-[#38BDF8] border border-[#38BDF8]/40'
                    : 'text-[#94A3B8] hover:text-white'
                }`}
              >
                {preset.label}
              </button>
            ))}
            <span className="text-[#334155] px-0.5 shrink-0">|</span>
            <button
              type="button"
              onClick={() => setPaused(!paused)}
              className="px-2 py-1 rounded text-[#E6EAF5] hover:bg-[#162033] whitespace-nowrap shrink-0 cursor-pointer"
            >
              {paused ? 'Resume' : 'Pause'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
