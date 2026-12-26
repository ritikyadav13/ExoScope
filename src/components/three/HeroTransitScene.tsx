/**
 * Full-Bleed Hero 3D Transit Scene + Real-Time Synchronized Live Light-Curve Strip
 * Renders a physically colored blackbody star (composite 3-part mesh) with an orbiting
 * transiting exoplanet casting a live transit dip onto the synchronized Canvas light-curve strip.
 * Follows strict software-WebGL safeguards (isSoftwareGl, RoomEnvironment, afterDraw pacing, zero React setState in rAF).
 */

import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { mandelAgolFluxAtZ } from '../../ml/signalProcessing.ts';

interface HeroTransitSceneProps {
  starTeffK?: number;
  planetRadiusRatio?: number; // Rp / R* visual transit depth ratio
}

function createStarPhotosphereTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, '#c2410c');
  grad.addColorStop(0.25, '#ea580c');
  grad.addColorStop(0.5, '#fb923c');
  grad.addColorStop(0.75, '#ea580c');
  grad.addColorStop(1, '#9a3412');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 256);

  // Convective granulation & quiet magnetic plages
  for (let i = 0; i < 480; i++) {
    const x = (i * 107) % 512;
    const y = (i * 53) % 256;
    const r = 3 + (i % 12);
    ctx.fillStyle = i % 3 === 0 ? 'rgba(255, 237, 213, 0.24)' : 'rgba(124, 45, 18, 0.22)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function createExoplanetTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 256, 128);
  grad.addColorStop(0, '#0f172a');
  grad.addColorStop(0.45, '#1e293b');
  grad.addColorStop(0.8, '#0c4a6e');
  grad.addColorStop(1, '#0284c7');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 128);

  for (let i = 0; i < 40; i++) {
    const x = (i * 61) % 256;
    const y = 18 + ((i * 29) % 92);
    ctx.fillStyle = i % 2 === 0 ? 'rgba(56, 189, 248, 0.24)' : 'rgba(16, 185, 129, 0.22)';
    ctx.beginPath();
    ctx.ellipse(x, y, 22, 6, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export const HeroTransitScene: React.FC<HeroTransitSceneProps> = ({
  planetRadiusRatio = 0.145,
}) => {
  const mountRef = useRef<HTMLDivElement>(null);
  const lcCanvasRef = useRef<HTMLCanvasElement>(null);
  const fluxReadoutRef = useRef<HTMLSpanElement>(null);
  const statusReadoutRef = useRef<HTMLSpanElement>(null);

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

    const width = Math.max(320, container.clientWidth);
    const height = Math.max(360, container.clientHeight);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x060911);
    scene.fog = new THREE.FogExp2(0x060911, 0.018);

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 160);
    // Offset camera so the glowing star & transiting planet sit gracefully on the right-center flank
    camera.position.set(-1.8, 0.65, 11.2);
    camera.lookAt(-0.4, -0.1, 0);

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = false;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmrem.dispose();

    // Lighting rig: warm blackbody key + cool celestial hemisphere fill
    const hemi = new THREE.HemisphereLight(0x38bdf8, 0x060911, 0.45);
    scene.add(hemi);
    const starLight = new THREE.PointLight(0xfb923c, 4.0, 45, 0.5);
    starLight.position.set(2.2, 0.1, 0);
    scene.add(starLight);

    // Instanced deep-space background starfield (1 draw call)
    const starDotGeo = new THREE.SphereGeometry(0.035, 6, 6);
    const starDotMat = new THREE.MeshBasicMaterial({ color: 0x94a3b8 });
    const bgField = new THREE.InstancedMesh(starDotGeo, starDotMat, 260);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < 260; i++) {
      const th = ((i * 137.5) % 360) * (Math.PI / 180);
      const ph = Math.acos(1 - (2 * (i + 0.5)) / 260);
      const r = 24 + (i % 16);
      dummy.position.set(r * Math.sin(ph) * Math.cos(th), r * Math.cos(ph), r * Math.sin(ph) * Math.sin(th));
      dummy.scale.setScalar(0.55 + (i % 4) * 0.28);
      dummy.updateMatrix();
      bgField.setMatrixAt(i, dummy.matrix);
    }
    bgField.instanceMatrix.needsUpdate = true;
    bgField.computeBoundingSphere();
    scene.add(bgField);

    // System anchor positioned on the right flank for clean editorial composition
    const systemRoot = new THREE.Group();
    systemRoot.position.set(2.2, 0.15, 0);
    scene.add(systemRoot);

    // 1. Composite 3-part Host Star (photosphere + limb corona + subtle equatorial prominence ring)
    const starGroup = new THREE.Group();
    const starRadius = 2.05;
    const starTex = createStarPhotosphereTexture();
    starTex.anisotropy = renderer.capabilities.getMaxAnisotropy();

    const starGeo = new THREE.SphereGeometry(starRadius, 40, 40);
    const starMat = new THREE.MeshStandardMaterial({
      map: starTex,
      color: 0xffffff,
      emissive: new THREE.Color(0xf97316),
      emissiveIntensity: 1.25,
      roughness: 0.55,
      metalness: 0.0,
    });
    const starCore = new THREE.Mesh(starGeo, starMat);
    starGroup.add(starCore);

    const coronaGeo = new THREE.SphereGeometry(starRadius * 1.16, 32, 32);
    const coronaMat = new THREE.MeshBasicMaterial({
      color: 0xfb923c,
      transparent: true,
      opacity: 0.16,
      depthWrite: false,
    });
    starGroup.add(new THREE.Mesh(coronaGeo, coronaMat));

    const outerHaloGeo = new THREE.SphereGeometry(starRadius * 1.38, 28, 28);
    const outerHaloMat = new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.06,
      depthWrite: false,
    });
    starGroup.add(new THREE.Mesh(outerHaloGeo, outerHaloMat));
    systemRoot.add(starGroup);

    // 2. Subtle Orbital Trajectory Ring
    const orbitR = 4.55;
    const orbitRingGeo = new THREE.TorusGeometry(orbitR, 0.012, 8, 128);
    const orbitRingMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.24,
    });
    const orbitRing = new THREE.Mesh(orbitRingGeo, orbitRingMat);
    orbitRing.rotation.x = Math.PI / 2 - 0.09; // Slightly inclined transit chord
    systemRoot.add(orbitRing);

    // 3. Composite 3-part Transiting Exoplanet (body + backlit atmospheric crescent + transit shadow marker)
    const planetGroup = new THREE.Group();
    const plRad = starRadius * planetRadiusRatio * 1.35;
    const plTex = createExoplanetTexture();
    const plGeo = new THREE.SphereGeometry(plRad, 28, 28);
    const plMat = new THREE.MeshStandardMaterial({
      map: plTex,
      color: 0xffffff,
      roughness: 0.72,
      metalness: 0.08,
    });
    planetGroup.add(new THREE.Mesh(plGeo, plMat));

    const rimGeo = new THREE.SphereGeometry(plRad * 1.14, 24, 24);
    const rimMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
    });
    planetGroup.add(new THREE.Mesh(rimGeo, rimMat));

    const eqBandGeo = new THREE.TorusGeometry(plRad * 1.35, 0.012, 8, 48);
    const eqBandMat = new THREE.MeshBasicMaterial({
      color: 0x94a3b8,
      transparent: true,
      opacity: 0.2,
      depthWrite: false,
    });
    const eqBand = new THREE.Mesh(eqBandGeo, eqBandMat);
    eqBand.rotation.x = Math.PI / 2.2;
    planetGroup.add(eqBand);
    systemRoot.add(planetGroup);

    // Rolling real-time light-curve ring buffer (180 samples)
    const HISTORY_LEN = 180;
    const modelHistory = new Float32Array(HISTORY_LEN).fill(1.0);
    const obsHistory = new Float32Array(HISTORY_LEN).fill(1.0);
    let histCursor = 0;

    // Seed initial history right around an active transit so first paint immediately shows the iconic U-dip!
    let orbitAngle = Math.PI / 2 - 0.12; // Starts right entering transit in front of the star!
    const preStep = 0.028;
    for (let k = HISTORY_LEN - 1; k >= 0; k--) {
      const ang = orbitAngle - k * preStep;
      const px = Math.cos(ang) * orbitR;
      const pz = Math.sin(ang) * orbitR;
      const py = Math.sin(ang) * orbitR * 0.09;
      let flux = 1.0;
      if (pz > 0) {
        const zSep = Math.hypot(px, py) / starRadius;
        flux = mandelAgolFluxAtZ(zSep, planetRadiusRatio, 0.36, 0.22);
      }
      const jitter = Math.sin(k * 12.9898) * 0.00055;
      modelHistory[histCursor] = flux;
      obsHistory[histCursor] = flux + jitter;
      histCursor = (histCursor + 1) % HISTORY_LEN;
    }

    const drawMiniLightCurve = (currentFlux: number, inTransit: boolean) => {
      const lc = lcCanvasRef.current;
      if (!lc) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = lc.clientWidth || 640;
      const h = lc.clientHeight || 56;
      if (lc.width !== Math.round(w * dpr) || lc.height !== Math.round(h * dpr)) {
        lc.width = Math.round(w * dpr);
        lc.height = Math.round(h * dpr);
      }
      const ctx = lc.getContext('2d');
      if (!ctx) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      ctx.clearRect(0, 0, w, h);

      const padX = 8;
      const padY = 8;
      const pw = w - padX * 2;
      const ph = h - padY * 2;
      const yMin = 0.972;
      const yMax = 1.004;
      const yOf = (f: number) => padY + ((yMax - f) / (yMax - yMin)) * ph;

      // Baseline 1.000 dashed line
      ctx.save();
      ctx.setLineDash([3, 4]);
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.22)';
      ctx.lineWidth = 1;
      const y1 = yOf(1.0);
      ctx.beginPath();
      ctx.moveTo(padX, y1);
      ctx.lineTo(padX + pw, y1);
      ctx.stroke();
      ctx.restore();

      // Observed Cyan Photometry Points
      ctx.fillStyle = 'rgba(56, 189, 248, 0.72)';
      for (let i = 0; i < HISTORY_LEN; i++) {
        const idx = (histCursor + i) % HISTORY_LEN;
        const x = padX + (i / (HISTORY_LEN - 1)) * pw;
        const y = yOf(obsHistory[idx]);
        ctx.fillRect(x - 1, y - 1, 2, 2);
      }

      // Mandel-Agol Amber Fit Curve
      ctx.strokeStyle = '#F59E0B';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      for (let i = 0; i < HISTORY_LEN; i++) {
        const idx = (histCursor + i) % HISTORY_LEN;
        const x = padX + (i / (HISTORY_LEN - 1)) * pw;
        const y = yOf(modelHistory[idx]);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();

      // Current live sample cursor dot
      const lastX = padX + pw;
      const lastY = yOf(currentFlux);
      ctx.fillStyle = inTransit ? '#F59E0B' : '#38BDF8';
      ctx.beginPath();
      ctx.arc(lastX, lastY, 3.2, 0, Math.PI * 2);
      ctx.fill();

      // Update numeric DOM refs without triggering React re-renders
      if (fluxReadoutRef.current) {
        fluxReadoutRef.current.textContent = currentFlux.toFixed(5);
      }
      if (statusReadoutRef.current) {
        statusReadoutRef.current.textContent = inTransit ? 'ECLIPSE INGRESS / TRANSIT' : 'OUT-OF-TRANSIT BASELINE';
        statusReadoutRef.current.style.color = inTransit ? '#F59E0B' : '#38BDF8';
      }
    };

    let frameId = 0;
    let disposed = false;
    let lastTs = performance.now();
    let sampleAccum = 0;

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

      orbitAngle += dt * 0.52;
      const px = Math.cos(orbitAngle) * orbitR;
      const pz = Math.sin(orbitAngle) * orbitR;
      const py = Math.sin(orbitAngle) * orbitR * 0.09;

      planetGroup.position.set(px, py, pz);
      planetGroup.rotation.y += dt * 0.8;
      starGroup.rotation.y += dt * 0.12;

      // Real-time Mandel-Agol transit eclipse calculation when planet passes in front of star (pz > 0)
      let currentFlux = 1.0;
      let inTransit = false;
      if (pz > 0) {
        const zSep = Math.hypot(px, py) / starRadius;
        if (zSep < 1 + planetRadiusRatio) {
          currentFlux = mandelAgolFluxAtZ(zSep, planetRadiusRatio, 0.36, 0.22);
          inTransit = currentFlux < 0.9992;
        }
      }

      // Subtle real-time stellar luminance dimming during eclipse
      starMat.emissiveIntensity = 1.25 - (1.0 - currentFlux) * 8.0;

      sampleAccum += dt;
      if (sampleAccum >= 0.045 || isSoftwareGl) {
        sampleAccum = 0;
        const jitter = (Math.sin(now * 0.031) * 0.5 + Math.cos(now * 0.073) * 0.5) * 0.00075;
        modelHistory[histCursor] = currentFlux;
        obsHistory[histCursor] = currentFlux + jitter;
        histCursor = (histCursor + 1) % HISTORY_LEN;
        drawMiniLightCurve(currentFlux, inTransit);
      }

      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    }

    drawMiniLightCurve(modelHistory[(histCursor - 1 + HISTORY_LEN) % HISTORY_LEN], true);
    tick();

    const ro = new ResizeObserver(() => {
      if (!container || disposed) return;
      const nw = Math.max(300, container.clientWidth);
      const nh = Math.max(300, container.clientHeight);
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
      starDotGeo.dispose();
      starDotMat.dispose();
      starTex.dispose();
      starGeo.dispose();
      starMat.dispose();
      coronaGeo.dispose();
      coronaMat.dispose();
      outerHaloGeo.dispose();
      outerHaloMat.dispose();
      orbitRingGeo.dispose();
      orbitRingMat.dispose();
      plTex.dispose();
      plGeo.dispose();
      plMat.dispose();
      rimGeo.dispose();
      rimMat.dispose();
      eqBandGeo.dispose();
      eqBandMat.dispose();
      envTex.dispose();
      renderer.dispose();
    };
  }, [planetRadiusRatio]);

  return (
    <div className="absolute inset-0 overflow-hidden">
      {/* Isolated WebGL canvas mount */}
      <div ref={mountRef} data-testid="hero-3d-canvas" className="w-full h-full" />

      {/* Measured contrast gradient scrim for crisp editorial legibility over left flank */}
      <div
        aria-hidden="true"
        className="absolute inset-0 pointer-events-none bg-gradient-to-r from-[#060911] via-[#060911]/80 to-transparent"
      />
      <div
        aria-hidden="true"
        className="absolute inset-x-0 bottom-0 h-44 pointer-events-none bg-gradient-to-t from-[#060911] via-[#060911]/80 to-transparent"
      />

      {/* Synchronized Mini Live Light-Curve Telemetry Strip (solid dark surface — no backdrop-filter over WebGL) */}
      <div className="absolute bottom-5 left-4 right-4 sm:left-8 sm:right-8 max-w-[1440px] mx-auto z-20">
        <div className="rounded-xl bg-[#0D1320]/95 border border-[rgba(148,163,184,0.16)] px-4 py-2.5 flex flex-col sm:flex-row sm:items-center gap-3">
          <div className="shrink-0 sm:w-56">
            <div className="flex items-center gap-2 text-[10px] font-mono uppercase tracking-wider text-[#94A3B8]">
              <span>Live Synthetic Transit Photometry</span>
            </div>
            <div className="mt-0.5 flex items-baseline gap-2.5 font-mono tabular-nums">
              <span ref={fluxReadoutRef} className="text-sm font-semibold text-[#F8FAFC]">
                0.98140
              </span>
              <span ref={statusReadoutRef} className="text-[10px] font-medium text-[#F59E0B]">
                ECLIPSE INGRESS / TRANSIT
              </span>
            </div>
          </div>

          <div className="flex-1 h-12 min-w-0">
            <canvas
              ref={lcCanvasRef}
              data-testid="hero-live-lightcurve"
              className="w-full h-full block"
            />
          </div>

          <div className="hidden lg:flex items-center gap-3 text-[11px] font-mono text-[#94A3B8] shrink-0">
            <span className="text-[#38BDF8]">● Observed</span>
            <span className="text-[#F59E0B]">— Mandel-Agol</span>
          </div>
        </div>
      </div>
    </div>
  );
};
