/**
 * Full-Screen Live 3D Hero Scene (`HeroOrbitScene.tsx`)
 * Renders a luminous host star with corona glow, an orbiting habitable ocean-emerald exoplanet
 * with Fresnel atmosphere and illuminated orbital track, plus subtle cursor-linked camera parallax.
 */

import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  createAfterDraw,
  createFresnelAtmosphereMaterial,
  detectSoftwareGl,
  getProceduralPlanetTextures,
  getStarGlowTexture,
} from './planetTextures.ts';
import { getWorldById } from '../../data/cosmosData.ts';

export const HeroOrbitScene: React.FC = () => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [webglFailed, setWebglFailed] = useState(false);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglFailed(true);
      return;
    }

    const gl = renderer.getContext();
    const isSoftwareGl = detectSoftwareGl(gl);
    const afterDraw = createAfterDraw(gl, isSoftwareGl);

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isSoftwareGl ? 1.25 : 1.5));
    renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(
      42,
      (container.clientWidth || window.innerWidth) / Math.max(1, container.clientHeight || window.innerHeight),
      0.1,
      200
    );
    camera.position.set(0.6, 1.5, 10.6);

    // Subtle PBR environment reflections
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    scene.environmentIntensity = 0.25;

    // Deep multi-depth starfield points
    const starCount = isSoftwareGl ? 420 : 900;
    const starPos = new Float32Array(starCount * 3);
    const starColors = new Float32Array(starCount * 3);
    const palette = [
      new THREE.Color('#E2E8F0'),
      new THREE.Color('#BAE6FD'),
      new THREE.Color('#FDE68A'),
      new THREE.Color('#A7F3D0'),
    ];
    for (let i = 0; i < starCount; i++) {
      const r = 24 + Math.random() * 58;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      starPos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      starPos[i * 3 + 1] = r * Math.cos(phi);
      starPos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta) - 10;
      const col = palette[i % palette.length];
      starColors[i * 3] = col.r;
      starColors[i * 3 + 1] = col.g;
      starColors[i * 3 + 2] = col.b;
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    starGeo.setAttribute('color', new THREE.BufferAttribute(starColors, 3));
    const starMat = new THREE.PointsMaterial({
      size: 0.16,
      vertexColors: true,
      transparent: true,
      opacity: 0.85,
      sizeAttenuation: true,
    });
    const starField = new THREE.Points(starGeo, starMat);
    scene.add(starField);

    // Offset system group slightly right so editorial hero copy reads effortlessly on the left
    const systemGroup = new THREE.Group();
    systemGroup.position.set(2.4, 0.15, -1.2);
    systemGroup.rotation.z = -0.14;
    systemGroup.rotation.x = 0.24;
    scene.add(systemGroup);

    const disposables: { dispose: () => void }[] = [starGeo, starMat];

    // Host Star (golden-amber warm glow)
    const sunWorld = getWorldById('sun')!;
    const sunMaps = getProceduralPlanetTextures(sunWorld, renderer.capabilities.getMaxAnisotropy());
    const starGeoSphere = new THREE.SphereGeometry(1.75, 32, 32);
    const starMeshMat = new THREE.MeshBasicMaterial({ map: sunMaps.map });
    disposables.push(starGeoSphere, starMeshMat);
    const starMesh = new THREE.Mesh(starGeoSphere, starMeshMat);
    systemGroup.add(starMesh);

    // Multi-layered star corona sprites
    const glowTex = getStarGlowTexture();
    const innerCoronaMat = new THREE.SpriteMaterial({
      map: glowTex,
      color: '#FBBF24',
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    disposables.push(innerCoronaMat);
    const innerCorona = new THREE.Sprite(innerCoronaMat);
    innerCorona.scale.set(6.4, 6.4, 1);
    systemGroup.add(innerCorona);

    const outerCoronaMat = new THREE.SpriteMaterial({
      map: glowTex,
      color: '#F97316',
      transparent: true,
      opacity: 0.35,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    disposables.push(outerCoronaMat);
    const outerCorona = new THREE.Sprite(outerCoronaMat);
    outerCorona.scale.set(11.5, 11.5, 1);
    systemGroup.add(outerCorona);

    // Starlight illuminating the orbiting planets
    const starLight = new THREE.PointLight('#FFF3D6', 18, 40, 1.3);
    systemGroup.add(starLight);
    scene.add(new THREE.AmbientLight('#1E293B', 0.45));
    const rimFill = new THREE.DirectionalLight('#38BDF8', 0.45);
    rimFill.position.set(-8, 4, 6);
    scene.add(rimFill);

    // Glowing Habitable Zone subtle emerald band
    const hzGeo = new THREE.RingGeometry(4.15, 5.2, 64);
    const hzMat = new THREE.MeshBasicMaterial({
      color: '#10B981',
      transparent: true,
      opacity: 0.08,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    disposables.push(hzGeo, hzMat);
    const hzRing = new THREE.Mesh(hzGeo, hzMat);
    hzRing.rotation.x = Math.PI / 2;
    systemGroup.add(hzRing);

    // Crisp orbital ring paths
    const createOrbitRing = (radius: number, color: string, opacity: number) => {
      const pts: THREE.Vector3[] = [];
      const segs = 96;
      for (let i = 0; i <= segs; i++) {
        const a = (i / segs) * Math.PI * 2;
        pts.push(new THREE.Vector3(Math.cos(a) * radius, 0, Math.sin(a) * radius));
      }
      const geo = new THREE.BufferGeometry().setFromPoints(pts);
      const mat = new THREE.LineBasicMaterial({ color, transparent: true, opacity });
      disposables.push(geo, mat);
      return new THREE.Line(geo, mat);
    };
    systemGroup.add(createOrbitRing(4.65, '#38BDF8', 0.36));
    systemGroup.add(createOrbitRing(6.8, '#F59E0B', 0.2));

    // Hero Featured Exoplanet (TRAPPIST-1 e — ocean emerald atmosphere)
    const heroPlanetWorld = getWorldById('trappist-1-e')!;
    const planetMaps = getProceduralPlanetTextures(heroPlanetWorld, renderer.capabilities.getMaxAnisotropy());
    const planetPivot = new THREE.Group();
    const planetGeo = new THREE.SphereGeometry(0.68, 32, 32);
    const planetMat = new THREE.MeshStandardMaterial({
      map: planetMaps.map,
      bumpMap: planetMaps.bumpMap,
      bumpScale: 0.025,
      roughness: 0.62,
      metalness: 0.06,
    });
    const atmoGeo = new THREE.SphereGeometry(0.76, 32, 32);
    const atmoMat = createFresnelAtmosphereMaterial('#38BDF8', 1.25);
    disposables.push(planetGeo, planetMat, atmoGeo, atmoMat);
    const planetMesh = new THREE.Mesh(planetGeo, planetMat);
    const atmoMesh = new THREE.Mesh(atmoGeo, atmoMat);
    planetPivot.add(planetMesh);
    planetPivot.add(atmoMesh);
    systemGroup.add(planetPivot);

    // Distant ringed gas giant on outer orbit
    const saturnWorld = getWorldById('saturn')!;
    const outerMaps = getProceduralPlanetTextures(saturnWorld, renderer.capabilities.getMaxAnisotropy());
    const outerPivot = new THREE.Group();
    const outerGeo = new THREE.SphereGeometry(0.42, 32, 32);
    const outerMat = new THREE.MeshStandardMaterial({
      map: outerMaps.map,
      roughness: 0.72,
      metalness: 0.04,
    });
    const outerRingGeo = new THREE.RingGeometry(0.58, 0.96, 48);
    const outerRingMat = new THREE.MeshBasicMaterial({
      color: '#FDE68A',
      transparent: true,
      opacity: 0.42,
      side: THREE.DoubleSide,
    });
    disposables.push(outerGeo, outerMat, outerRingGeo, outerRingMat);
    const outerMesh = new THREE.Mesh(outerGeo, outerMat);
    const outerRing = new THREE.Mesh(outerRingGeo, outerRingMat);
    outerRing.rotation.x = Math.PI / 2.25;
    outerPivot.add(outerMesh);
    outerPivot.add(outerRing);
    systemGroup.add(outerPivot);

    // Mouse parallax state (ref-only, zero React state)
    const pointer = { x: 0, y: 0 };
    const onPointerMove = (e: PointerEvent) => {
      pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
      pointer.y = (e.clientY / window.innerHeight) * 2 - 1;
    };
    window.addEventListener('pointermove', onPointerMove, { passive: true });

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      camera.aspect = w / Math.max(1, h);
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      systemGroup.position.x = w < 768 ? 0 : 2.4;
      systemGroup.position.y = w < 768 ? 1.55 : 0.15;
    };
    onResize();
    window.addEventListener('resize', onResize, { passive: true });

    // Initial synchronous Frame 1 render so headless capture always paints immediately
    let orbitAngle = 0.52;
    let outerAngle = 3.85;
    planetPivot.position.set(Math.cos(orbitAngle) * 4.65, 0, Math.sin(orbitAngle) * 4.65);
    outerPivot.position.set(Math.cos(outerAngle) * 6.8, 0, Math.sin(outerAngle) * 6.8);
    renderer.render(scene, camera);

    let lastTime = performance.now();
    let disposed = false;
    let isNearViewport = true;
    let loopActive = true;

    const tick = () => {
      if (disposed || !isNearViewport) {
        loopActive = false;
        return;
      }
      const now = performance.now();
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;

      orbitAngle += dt * 0.22;
      outerAngle += dt * 0.09;
      planetPivot.position.set(Math.cos(orbitAngle) * 4.65, 0, Math.sin(orbitAngle) * 4.65);
      outerPivot.position.set(Math.cos(outerAngle) * 6.8, 0, Math.sin(outerAngle) * 6.8);

      starMesh.rotation.y += dt * 0.08;
      planetMesh.rotation.y += dt * 0.35;
      outerMesh.rotation.y += dt * 0.25;
      starField.rotation.y += dt * 0.008;

      // Smooth cursor camera parallax
      camera.position.x = THREE.MathUtils.damp(camera.position.x, 0.6 + pointer.x * 0.85, 3.2, dt);
      camera.position.y = THREE.MathUtils.damp(camera.position.y, 1.5 - pointer.y * 0.55, 3.2, dt);
      camera.lookAt(0.9, 0.05, -1.2);

      renderer.render(scene, camera);
      afterDraw(tick);
    };
    afterDraw(tick);

    // Only pause WebGL rendering when hero is scrolled completely >300px off-screen
    let observer: IntersectionObserver | null = null;
    if (typeof IntersectionObserver !== 'undefined') {
      observer = new IntersectionObserver(
        (entries) => {
          const entry = entries[0];
          if (!entry) return;
          isNearViewport = entry.isIntersecting;
          if (isNearViewport && !loopActive && !disposed) {
            loopActive = true;
            lastTime = performance.now();
            afterDraw(tick);
          }
        },
        { rootMargin: '300px 0px 300px 0px' }
      );
      observer.observe(container);
    }

    return () => {
      disposed = true;
      observer?.disconnect();
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('resize', onResize);
      pmrem.dispose();
      envTarget.dispose();
      disposables.forEach((d) => d.dispose());
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  if (webglFailed) {
    return (
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'radial-gradient(circle at 72% 45%, rgba(251,191,36,0.28), rgba(56,189,248,0.12) 34%, rgba(5,7,14,0) 68%)',
        }}
      />
    );
  }

  return <div ref={containerRef} className="absolute inset-0 w-full h-full" aria-hidden="true" />;
};
