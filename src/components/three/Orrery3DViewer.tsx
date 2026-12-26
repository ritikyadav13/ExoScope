/**
 * Interactive 3D System & Kopparapu Habitable Zone Orrery (`Orrery3DViewer`)
 * Powers both the compact Right Inspector Rail viewport and the Expand Fullscreen modal.
 * Presets:
 *  - `edge_on`: Transit Edge-On chord view
 *  - `top_down`: Top-Down Kopparapu Conservative (Emerald #10B981) & Optimistic (Teal #14B8A6) HZ map
 *  - `scale_earth`: Side-by-side true-radius scale comparison against Earth (1.00 R⊕)
 */

import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { Maximize2, Minimize2 } from 'lucide-react';
import { KopparapuBounds } from '../../types.ts';
import { OrreryCameraPreset } from '../../store/useWorkbenchStore.ts';

interface Orrery3DViewerProps {
  planetName: string;
  starTeffK: number;
  planetRadiusRe: number;
  semiMajorAxisAu: number;
  eqTempK: number;
  hzBounds?: KopparapuBounds;
  impactParameter?: number;
  preset: OrreryCameraPreset;
  onPresetChange: (preset: OrreryCameraPreset) => void;
  compact?: boolean;
  onToggleFullscreen?: () => void;
  isFullscreen?: boolean;
}

function teffToHex(teffK: number): number {
  const t = Math.max(2400, Math.min(10000, teffK));
  if (t < 3500) return 0xff6b4a;
  if (t < 4800) return 0xffa45b;
  if (t < 6000) return 0xffe29a;
  if (t < 7200) return 0xf2f6ff;
  return 0xa8ccff;
}

function makeStarTex(teffK: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = `#${teffToHex(teffK).toString(16).padStart(6, '0')}`;
  ctx.fillRect(0, 0, 256, 128);
  for (let i = 0; i < 200; i++) {
    ctx.fillStyle = i % 3 === 0 ? 'rgba(255,255,255,0.22)' : 'rgba(120,40,10,0.16)';
    ctx.beginPath();
    ctx.arc((i * 73) % 256, (i * 41) % 128, 3 + (i % 8), 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makePlanetTex(eqTempK: number, radiusRe: number, isEarth = false): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, 128);
  if (isEarth) {
    grad.addColorStop(0, '#f1f5f9');
    grad.addColorStop(0.16, '#0284c7');
    grad.addColorStop(0.5, '#0369a1');
    grad.addColorStop(0.84, '#0284c7');
    grad.addColorStop(1, '#f1f5f9');
  } else if (radiusRe > 2.2) {
    grad.addColorStop(0, '#78350f');
    grad.addColorStop(0.35, '#d97706');
    grad.addColorStop(0.6, '#fde68a');
    grad.addColorStop(1, '#451a03');
  } else if (eqTempK > 420) {
    grad.addColorStop(0, '#450a0a');
    grad.addColorStop(0.5, '#dc2626');
    grad.addColorStop(1, '#7f1d1d');
  } else if (eqTempK < 195) {
    grad.addColorStop(0, '#0f172a');
    grad.addColorStop(0.5, '#38bdf8');
    grad.addColorStop(1, '#e0f2fe');
  } else {
    grad.addColorStop(0, '#cbd5e1');
    grad.addColorStop(0.22, '#0284c7');
    grad.addColorStop(0.5, '#0f766e');
    grad.addColorStop(0.78, '#0284c7');
    grad.addColorStop(1, '#cbd5e1');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 128);

  for (let i = 0; i < 38; i++) {
    ctx.fillStyle = isEarth
      ? i % 2 === 0
        ? 'rgba(16,185,129,0.72)'
        : 'rgba(255,255,255,0.28)'
      : radiusRe > 2.2
      ? 'rgba(255,255,255,0.14)'
      : 'rgba(255,255,255,0.2)';
    ctx.beginPath();
    ctx.ellipse((i * 59) % 256, 18 + ((i * 29) % 92), radiusRe > 2.2 ? 32 : 15, radiusRe > 2.2 ? 4 : 8, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const _targetPos = new THREE.Vector3();
const _targetLook = new THREE.Vector3();

export const Orrery3DViewer: React.FC<Orrery3DViewerProps> = ({
  planetName,
  starTeffK,
  planetRadiusRe,
  semiMajorAxisAu,
  eqTempK,
  hzBounds,
  impactParameter = 0.22,
  preset,
  onPresetChange,
  compact = false,
  onToggleFullscreen,
  isFullscreen = false,
}) => {
  const mountRef = useRef<HTMLDivElement>(null);
  const [webglFailed, setWebglFailed] = useState(false);

  const propsRef = useRef({
    starTeffK,
    planetRadiusRe,
    semiMajorAxisAu,
    eqTempK,
    hzBounds,
    impactParameter,
    preset,
  });
  propsRef.current = {
    starTeffK,
    planetRadiusRe,
    semiMajorAxisAu,
    eqTempK,
    hzBounds,
    impactParameter,
    preset,
  };

  const rebuildRef = useRef<(() => void) | null>(null);
  const transitionActiveRef = useRef(false);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = (() => {
      try {
        const gl = document.createElement('canvas').getContext('webgl2');
        if (!gl) return true;
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
        const gpu = String(gl.getParameter(param));
        gl.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglFailed(true);
      return;
    }

    const width = Math.max(240, container.clientWidth);
    const height = Math.max(200, container.clientHeight);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x060911);
    scene.fog = new THREE.FogExp2(0x060911, 0.015);

    const camera = new THREE.PerspectiveCamera(44, width / height, 0.1, 180);
    camera.position.set(0, 7.8, 14.5);

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = false;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmrem.dispose();

    scene.add(new THREE.HemisphereLight(0x93c5fd, 0x060911, 0.65));
    const starLight = new THREE.PointLight(0xffe8b6, 3.2, 55, 0.55);
    scene.add(starLight);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.07;
    controls.minDistance = 3.2;
    controls.maxDistance = 30;
    controls.addEventListener('start', () => {
      transitionActiveRef.current = false;
    });

    // Instanced stars
    const bgGeo = new THREE.SphereGeometry(0.045, 6, 6);
    const bgMat = new THREE.MeshBasicMaterial({ color: 0x94a3b8 });
    const bgMesh = new THREE.InstancedMesh(bgGeo, bgMat, 180);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < 180; i++) {
      const th = ((i * 137.5) % 360) * (Math.PI / 180);
      const ph = Math.acos(1 - (2 * (i + 0.5)) / 180);
      const r = 32 + (i % 12);
      dummy.position.set(r * Math.sin(ph) * Math.cos(th), r * Math.cos(ph), r * Math.sin(ph) * Math.sin(th));
      dummy.updateMatrix();
      bgMesh.setMatrixAt(i, dummy.matrix);
    }
    bgMesh.instanceMatrix.needsUpdate = true;
    bgMesh.computeBoundingSphere();
    scene.add(bgMesh);

    const systemGroup = new THREE.Group();
    const scaleCompareGroup = new THREE.Group();
    scene.add(systemGroup, scaleCompareGroup);

    let starGroup: THREE.Group | null = null;
    let planetGroup: THREE.Group | null = null;
    let scaleExoMesh: THREE.Mesh | null = null;
    let scaleEarthMesh: THREE.Mesh | null = null;
    let orbitR = 5.0;
    const disposables: Array<{ dispose: () => void }> = [];

    const buildScene = () => {
      while (systemGroup.children.length) systemGroup.remove(systemGroup.children[0]);
      while (scaleCompareGroup.children.length) scaleCompareGroup.remove(scaleCompareGroup.children[0]);
      while (disposables.length) disposables.pop()?.dispose();

      const p = propsRef.current;
      const starHex = teffToHex(p.starTeffK);
      starLight.color.setHex(starHex);

      const optOuter = p.hzBounds?.early_mars_au ?? Math.max(1.7, p.semiMajorAxisAu * 1.4);
      const refScale = Math.max(optOuter, p.semiMajorAxisAu, 0.05);
      const auToScene = (au: number) => 2.0 + (au / refScale) * 6.2;

      // 1. Host Star (3-part composite)
      starGroup = new THREE.Group();
      const sTex = makeStarTex(p.starTeffK);
      const sGeo = new THREE.SphereGeometry(1.1, 28, 28);
      const sMat = new THREE.MeshStandardMaterial({
        map: sTex,
        color: 0xffffff,
        emissive: new THREE.Color(starHex),
        emissiveIntensity: 1.3,
        roughness: 0.48,
      });
      starGroup.add(new THREE.Mesh(sGeo, sMat));

      const cGeo = new THREE.SphereGeometry(1.32, 24, 24);
      const cMat = new THREE.MeshBasicMaterial({ color: starHex, transparent: true, opacity: 0.2, depthWrite: false });
      starGroup.add(new THREE.Mesh(cGeo, cMat));

      const ringGeo = new THREE.TorusGeometry(1.42, 0.018, 8, 64);
      const ringMat = new THREE.MeshBasicMaterial({ color: starHex, transparent: true, opacity: 0.32, depthWrite: false });
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.rotation.x = Math.PI / 2.2;
      starGroup.add(ring);
      systemGroup.add(starGroup);
      disposables.push(sTex, sGeo, sMat, cGeo, cMat, ringGeo, ringMat);

      // 2. Conservative (Emerald #10B981) & Optimistic (Teal #14B8A6) Kopparapu HZ Bands
      if (p.hzBounds) {
        const rOptIn = Math.max(1.5, auToScene(p.hzBounds.recent_venus_au));
        const rConsIn = Math.max(1.65, auToScene(p.hzBounds.runaway_greenhouse_au));
        const rConsOut = Math.max(rConsIn + 0.45, auToScene(p.hzBounds.maximum_greenhouse_au));
        const rOptOut = Math.max(rConsOut + 0.25, auToScene(p.hzBounds.early_mars_au));

        const optGeo = new THREE.RingGeometry(rOptIn, rOptOut, 80);
        const optMat = new THREE.MeshBasicMaterial({
          color: 0x14b8a6,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.22,
          depthWrite: false,
        });
        const optMesh = new THREE.Mesh(optGeo, optMat);
        optMesh.rotation.x = -Math.PI / 2;
        optMesh.position.y = -0.04;
        systemGroup.add(optMesh);

        const consGeo = new THREE.RingGeometry(rConsIn, rConsOut, 80);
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

        const eInGeo = new THREE.TorusGeometry(rConsIn, 0.022, 8, 96);
        const eOutGeo = new THREE.TorusGeometry(rConsOut, 0.022, 8, 96);
        const eMat = new THREE.MeshBasicMaterial({ color: 0x34d399, transparent: true, opacity: 0.8 });
        const eIn = new THREE.Mesh(eInGeo, eMat);
        eIn.rotation.x = Math.PI / 2;
        const eOut = new THREE.Mesh(eOutGeo, eMat);
        eOut.rotation.x = Math.PI / 2;
        systemGroup.add(eIn, eOut);
        disposables.push(optGeo, optMat, consGeo, consMat, eInGeo, eOutGeo, eMat);
      }

      // 3. Orbit & Planet
      orbitR = auToScene(p.semiMajorAxisAu);
      const orbitPivot = new THREE.Group();
      orbitPivot.rotation.z = Math.min(0.28, (p.impactParameter ?? 0.2) * 0.14);

      const tGeo = new THREE.TorusGeometry(orbitR, 0.022, 8, 96);
      const tMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b, transparent: true, opacity: 0.72 });
      const tMesh = new THREE.Mesh(tGeo, tMat);
      tMesh.rotation.x = Math.PI / 2;
      orbitPivot.add(tMesh);

      planetGroup = new THREE.Group();
      const plVisR = Math.max(0.24, Math.min(0.65, 0.24 + Math.log10(Math.max(0.6, p.planetRadiusRe) + 0.5) * 0.34));
      const pTex = makePlanetTex(p.eqTempK, p.planetRadiusRe, false);
      const pGeo = new THREE.SphereGeometry(plVisR, 28, 28);
      const pMat = new THREE.MeshStandardMaterial({ map: pTex, color: 0xffffff, roughness: 0.65, metalness: 0.08 });
      planetGroup.add(new THREE.Mesh(pGeo, pMat));

      const aGeo = new THREE.SphereGeometry(plVisR * 1.12, 20, 20);
      const aMat = new THREE.MeshBasicMaterial({
        color: p.eqTempK > 420 ? 0xf43f5e : 0x38bdf8,
        transparent: true,
        opacity: 0.24,
        depthWrite: false,
      });
      planetGroup.add(new THREE.Mesh(aGeo, aMat));

      planetGroup.position.set(orbitR, 0, 0);
      orbitPivot.add(planetGroup);
      systemGroup.add(orbitPivot);

      // 4. True-Scale Side-by-Side Comparison Group (Exoplanet vs Earth 1.00 R⊕)
      const normMax = Math.max(1.2, Math.min(6.0, p.planetRadiusRe));
      const earthVis = Math.max(0.45, Math.min(1.5, 1.5 / Math.sqrt(normMax)));
      const exoVis = Math.max(0.35, Math.min(2.6, earthVis * Math.min(4.2, p.planetRadiusRe)));

      const scExoGeo = new THREE.SphereGeometry(exoVis, 32, 32);
      scaleExoMesh = new THREE.Mesh(scExoGeo, pMat);
      scaleExoMesh.position.set(-(exoVis + 0.55), 0, 0);

      const earthTex = makePlanetTex(255, 1.0, true);
      const scEarthGeo = new THREE.SphereGeometry(earthVis, 32, 32);
      const scEarthMat = new THREE.MeshStandardMaterial({ map: earthTex, color: 0xffffff, roughness: 0.68, metalness: 0.08 });
      scaleEarthMesh = new THREE.Mesh(scEarthGeo, scEarthMat);
      scaleEarthMesh.position.set(earthVis + 0.55, 0, 0);

      // Calibration baseline wire below planets
      const rulerGeo = new THREE.BoxGeometry(exoVis * 2 + earthVis * 2 + 2.4, 0.02, 0.02);
      const rulerMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.45 });
      const ruler = new THREE.Mesh(rulerGeo, rulerMat);
      ruler.position.set(0, -Math.max(exoVis, earthVis) - 0.55, 0);

      scaleCompareGroup.add(scaleExoMesh, scaleEarthMesh, ruler);

      const isScale = p.preset === 'scale_earth';
      systemGroup.visible = !isScale;
      scaleCompareGroup.visible = isScale;

      disposables.push(tGeo, tMat, pTex, pGeo, pMat, aGeo, aMat, scExoGeo, earthTex, scEarthGeo, scEarthMat, rulerGeo, rulerMat);
      renderer.render(scene, camera);
    };

    buildScene();
    rebuildRef.current = buildScene;

    let frameId = 0;
    let disposed = false;
    let angle = 0.72;
    let lastTs = performance.now();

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
      const dt = Math.min(0.1, (now - lastTs) / 1000);
      lastTs = now;

      const curPreset = propsRef.current.preset;
      const isScale = curPreset === 'scale_earth';
      systemGroup.visible = !isScale;
      scaleCompareGroup.visible = isScale;

      if (!isScale) {
        angle += dt * 0.45;
        if (planetGroup) {
          planetGroup.position.set(Math.cos(angle) * orbitR, 0, Math.sin(angle) * orbitR);
          planetGroup.rotation.y += dt * 0.8;
        }
        if (starGroup) starGroup.rotation.y += dt * 0.16;
      } else {
        if (scaleExoMesh) scaleExoMesh.rotation.y += dt * 0.45;
        if (scaleEarthMesh) scaleEarthMesh.rotation.y += dt * 0.45;
      }

      if (transitionActiveRef.current) {
        if (curPreset === 'top_down') {
          _targetPos.set(0, 18.5, 0.35);
          _targetLook.set(0, 0, 0);
        } else if (curPreset === 'scale_earth') {
          _targetPos.set(0, 0.8, 8.2);
          _targetLook.set(0, 0, 0);
        } else {
          _targetPos.set(0, 3.6, 15.8);
          _targetLook.set(0, 0, 0);
        }
        const alpha = 1 - Math.exp(-5.5 * dt);
        camera.position.lerp(_targetPos, alpha);
        controls.target.lerp(_targetLook, alpha);
        if (camera.position.distanceTo(_targetPos) < 0.08) {
          transitionActiveRef.current = false;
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
      const nw = Math.max(220, container.clientWidth);
      const nh = Math.max(180, container.clientHeight);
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
      bgGeo.dispose();
      bgMat.dispose();
      envTex.dispose();
      while (disposables.length) disposables.pop()?.dispose();
      renderer.dispose();
    };
  }, []);

  useEffect(() => {
    transitionActiveRef.current = true;
    rebuildRef.current?.();
  }, [
    starTeffK,
    planetRadiusRe,
    semiMajorAxisAu,
    eqTempK,
    impactParameter,
    preset,
    hzBounds?.runaway_greenhouse_au,
    hzBounds?.maximum_greenhouse_au,
  ]);

  if (webglFailed) {
    return (
      <div className="w-full h-56 rounded-lg bg-[#060911] border border-[rgba(148,163,184,0.14)] flex flex-col items-center justify-center p-4 text-center text-xs font-mono text-[#94A3B8]">
        <div>{planetName} · {planetRadiusRe.toFixed(2)} R⊕ · {semiMajorAxisAu.toFixed(3)} AU</div>
        <div className="mt-1 text-[11px] text-[#64748B]">WebGL hardware context unavailable — 2D telemetry remains active</div>
      </div>
    );
  }

  return (
    <div
      className={`relative w-full overflow-hidden rounded-lg border border-[rgba(148,163,184,0.14)] bg-[#060911] ${
        isFullscreen ? 'h-[76vh]' : compact ? 'h-56' : 'h-[400px]'
      }`}
    >
      <div ref={mountRef} data-testid="orrery-3d-canvas" className="w-full h-full" />

      {/* Minimal Top-Left Legend (solid dark surface — zero backdrop-filter over WebGL) */}
      <div className="absolute top-2.5 left-2.5 max-w-[calc(100%-3.5rem)] truncate px-2.5 py-1 rounded bg-[#060911]/90 border border-[rgba(148,163,184,0.16)] text-[10px] font-mono text-[#94A3B8] pointer-events-none">
        {preset === 'scale_earth' ? (
          <span>
            <span className="text-[#F8FAFC]">{planetName} ({planetRadiusRe.toFixed(2)} R⊕)</span>
            {' vs '}
            <span className="text-[#38BDF8]">Earth (1.00 R⊕)</span>
          </span>
        ) : (
          <span className="flex items-center gap-2">
            <span className="text-[#10B981]">■ Cons. HZ</span>
            <span className="text-[#14B8A6]">■ Opt. HZ</span>
            <span className="text-[#F59E0B]">— {semiMajorAxisAu.toFixed(3)} AU</span>
          </span>
        )}
      </div>

      {/* Top-Right Fullscreen Expand/Collapse Button */}
      {onToggleFullscreen && (
        <button
          type="button"
          onClick={onToggleFullscreen}
          aria-label={isFullscreen ? 'Exit fullscreen 3D orrery' : 'Expand 3D orrery fullscreen'}
          className="absolute top-2.5 right-2.5 p-1.5 rounded bg-[#0D1320]/95 hover:bg-[#162033] border border-[rgba(148,163,184,0.18)] text-[#94A3B8] hover:text-[#F8FAFC] transition-colors cursor-pointer"
        >
          {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
        </button>
      )}

      {/* Single-Row Bottom Camera Preset Bar */}
      <div className="absolute bottom-2.5 left-1/2 -translate-x-1/2 max-w-[96%]">
        <div className="flex flex-nowrap items-center gap-1 px-2 py-1 rounded-lg bg-[#0D1320]/95 border border-[rgba(148,163,184,0.18)] text-[10px] font-mono overflow-x-auto">
          {(
            [
              { id: 'edge_on', label: 'Transit Edge-On' },
              { id: 'top_down', label: 'Top-Down HZ' },
              { id: 'scale_earth', label: 'Scale vs. Earth' },
            ] as const
          ).map((btn) => (
            <button
              type="button"
              key={btn.id}
              onClick={() => onPresetChange(btn.id)}
              className={`px-2 py-1 rounded whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                preset === btn.id
                  ? 'bg-[#162033] text-[#38BDF8] border border-[#38BDF8]/40'
                  : 'text-[#94A3B8] hover:text-[#F8FAFC]'
              }`}
            >
              {btn.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};
