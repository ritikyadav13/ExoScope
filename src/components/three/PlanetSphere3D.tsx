/**
 * Frameless Interactive 3D Planet Hero (`PlanetSphere3D.tsx`)
 * Floats directly in pure black space with:
 * - High-res procedural surface + bump + glowing magma/star maps
 * - Separate gently drifting 3D cloud atmosphere shell (for worlds with skies!)
 * - Multi-layer Fresnel atmospheric halo + translucent rings (if ringed)
 * - Scroll-linked choreography (`scrollProgress` 0..1 smoothly tilts & rotates the planet as you read!)
 * - 3 camera presets (`orbit`, `surface`, `compare-earth` spawning a proportionally scaled 3D Earth!)
 */

import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { CosmicWorld, getWorldById } from '../../data/cosmosData.ts';
import {
  createAfterDraw,
  createFresnelAtmosphereMaterial,
  createRingTexture,
  detectSoftwareGl,
  getPlanetTheme,
  getProceduralPlanetTextures,
  getStarGlowTexture,
} from './planetTextures.ts';
import { PlanetOrbVisual } from '../ui/MagneticPlanetCard.tsx';

export type PlanetCameraPreset = 'orbit' | 'surface' | 'compare-earth';

interface PlanetSphere3DProps {
  world: CosmicWorld;
  preset: PlanetCameraPreset;
}

export const PlanetSphere3D: React.FC<PlanetSphere3DProps> = ({
  world,
  preset,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const presetRef = useRef<PlanetCameraPreset>(preset);
  const [webglFailed, setWebglFailed] = useState(false);

  presetRef.current = preset;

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

    const width = container.clientWidth || 560;
    const height = container.clientHeight || 520;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isSoftwareGl ? 1.25 : 1.5));
    renderer.setSize(width, height);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.18;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(38, width / Math.max(1, height), 0.1, 100);
    camera.position.set(0, 0.42, world.hasRings ? 8.0 : 6.1);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.enablePan = false;
    controls.enableZoom = false; // Keep vertical page scrolling silky smooth!
    controls.minDistance = 2.6;
    controls.maxDistance = 9.5;

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    scene.environmentIntensity = 0.22;

    const theme = getPlanetTheme(world);
    const disposables: { dispose: () => void }[] = [];

    // Subtle deep-space dust motes floating around the planet
    const starCount = isSoftwareGl ? 160 : 340;
    const starPositions = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      const r = 10 + Math.random() * 26;
      const th = Math.random() * Math.PI * 2;
      const ph = Math.acos(2 * Math.random() - 1);
      starPositions[i * 3] = r * Math.sin(ph) * Math.cos(th);
      starPositions[i * 3 + 1] = r * Math.cos(ph);
      starPositions[i * 3 + 2] = r * Math.sin(ph) * Math.sin(th);
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
    const starMat = new THREE.PointsMaterial({ color: '#CBD5E1', size: 0.075, transparent: true, opacity: 0.65 });
    disposables.push(starGeo, starMat);
    const starPoints = new THREE.Points(starGeo, starMat);
    scene.add(starPoints);

    // Dramatic planetary key light tinted by host star + dual colored rim lights
    const keyLight = new THREE.DirectionalLight(world.hostStar.color || '#FFF7E6', 3.1);
    keyLight.position.set(5.8, 2.2, 4.4);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(theme.auraPrimary, 1.35);
    rimLight.position.set(-5.6, -1.6, -3.4);
    scene.add(rimLight);

    const topRim = new THREE.DirectionalLight(theme.auraSecondary, 0.55);
    topRim.position.set(0, 6, -4);
    scene.add(topRim);

    scene.add(new THREE.AmbientLight('#172033', 0.36));

    // Main Planet Group
    const mainGroup = new THREE.Group();
    scene.add(mainGroup);

    const maps = getProceduralPlanetTextures(world, renderer.capabilities.getMaxAnisotropy());
    const isStar = world.textureStyle === 'star';

    const planetMat = isStar
      ? new THREE.MeshBasicMaterial({ map: maps.map })
      : new THREE.MeshStandardMaterial({
          map: maps.map,
          bumpMap: maps.bumpMap,
          bumpScale: 0.04,
          roughness: world.textureStyle === 'ocean' || world.textureStyle === 'ice' ? 0.42 : 0.74,
          metalness: world.textureStyle === 'lava' ? 0.14 : 0.06,
          emissive: maps.emissiveMap ? new THREE.Color('#FF5A1F') : new THREE.Color('#000000'),
          emissiveMap: maps.emissiveMap ?? null,
          emissiveIntensity: maps.emissiveMap ? 1.65 : 0,
        });

    const planetRadius = 1.48;
    const planetGeo = new THREE.SphereGeometry(planetRadius, 32, 32);
    disposables.push(planetGeo, planetMat);
    const planetMesh = new THREE.Mesh(planetGeo, planetMat);
    mainGroup.add(planetMesh);

    // Separate drifting 3D cloud shell for living atmosphere depth
    let cloudMesh: THREE.Mesh | null = null;
    if (theme.hasClouds && maps.cloudMap) {
      const cloudGeo = new THREE.SphereGeometry(planetRadius * 1.018, 32, 32);
      const cloudMat = new THREE.MeshStandardMaterial({
        map: maps.cloudMap,
        color: theme.cloudTint,
        transparent: true,
        opacity: theme.cloudOpacity,
        depthWrite: false,
        roughness: 0.85,
      });
      disposables.push(cloudGeo, cloudMat);
      cloudMesh = new THREE.Mesh(cloudGeo, cloudMat);
      mainGroup.add(cloudMesh);
    }

    if (isStar) {
      const coronaMat = new THREE.SpriteMaterial({
        map: getStarGlowTexture(),
        color: world.colors.primary,
        transparent: true,
        opacity: 0.9,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      disposables.push(coronaMat);
      const corona = new THREE.Sprite(coronaMat);
      corona.scale.set(6.2, 6.2, 1);
      mainGroup.add(corona);
    } else {
      const innerAtmoGeo = new THREE.SphereGeometry(planetRadius * 1.065, 32, 32);
      const innerAtmoMat = createFresnelAtmosphereMaterial(theme.auraPrimary, theme.rimIntensity);
      const outerHaloGeo = new THREE.SphereGeometry(planetRadius * 1.13, 32, 32);
      const outerHaloMat = createFresnelAtmosphereMaterial(theme.auraSecondary, theme.rimIntensity * 0.48);
      disposables.push(innerAtmoGeo, innerAtmoMat, outerHaloGeo, outerHaloMat);
      mainGroup.add(new THREE.Mesh(innerAtmoGeo, innerAtmoMat));
      mainGroup.add(new THREE.Mesh(outerHaloGeo, outerHaloMat));
    }

    if (world.hasRings) {
      const ringTex = createRingTexture(world.ringColor || theme.auraPrimary);
      const ringGeo = new THREE.RingGeometry(planetRadius * 1.32, planetRadius * 2.34, 64);
      const posAttr = ringGeo.attributes.position;
      const uvAttr = ringGeo.attributes.uv;
      for (let i = 0; i < posAttr.count; i++) {
        const vx = posAttr.getX(i);
        const vy = posAttr.getY(i);
        const dist = Math.sqrt(vx * vx + vy * vy);
        uvAttr.setXY(i, (dist - planetRadius * 1.32) / (planetRadius * 1.02), 0.5);
      }
      const ringMat = new THREE.MeshBasicMaterial({
        map: ringTex,
        transparent: true,
        opacity: 0.9,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      disposables.push(ringGeo, ringMat);
      const ringMesh = new THREE.Mesh(ringGeo, ringMat);
      ringMesh.rotation.x = Math.PI / 2.35;
      ringMesh.rotation.y = 0.18;
      mainGroup.add(ringMesh);
    }

    // Companion Scaled 3D Earth for 'compare-earth'
    const earthWorld = getWorldById('earth')!;
    const earthMaps = getProceduralPlanetTextures(earthWorld, renderer.capabilities.getMaxAnisotropy());
    const earthGroup = new THREE.Group();
    const rawRatio = 1 / Math.max(0.18, world.radiusEarth);
    const earthDisplayRadius = Math.max(0.26, Math.min(1.52, planetRadius * Math.pow(rawRatio, 0.6)));

    const earthGeo = new THREE.SphereGeometry(earthDisplayRadius, 32, 32);
    const earthMat = new THREE.MeshStandardMaterial({
      map: earthMaps.map,
      bumpMap: earthMaps.bumpMap,
      bumpScale: 0.025,
      roughness: 0.46,
      metalness: 0.05,
    });
    const earthAtmoGeo = new THREE.SphereGeometry(earthDisplayRadius * 1.07, 32, 32);
    const earthAtmoMat = createFresnelAtmosphereMaterial('#38BDF8', 1.2);
    disposables.push(earthGeo, earthMat, earthAtmoGeo, earthAtmoMat);
    const earthMesh = new THREE.Mesh(earthGeo, earthMat);
    const earthAtmo = new THREE.Mesh(earthAtmoGeo, earthAtmoMat);
    earthGroup.add(earthMesh);
    earthGroup.add(earthAtmo);
    if (earthMaps.cloudMap) {
      const earthCloudsGeo = new THREE.SphereGeometry(earthDisplayRadius * 1.018, 32, 32);
      const earthCloudsMat = new THREE.MeshStandardMaterial({
        map: earthMaps.cloudMap,
        transparent: true,
        opacity: 0.45,
        depthWrite: false,
      });
      disposables.push(earthCloudsGeo, earthCloudsMat);
      earthGroup.add(new THREE.Mesh(earthCloudsGeo, earthCloudsMat));
    }
    earthGroup.position.set(planetRadius + earthDisplayRadius + 0.95, 0, 0);
    earthGroup.scale.setScalar(0.001);
    earthGroup.visible = false;
    scene.add(earthGroup);

    let userDragging = false;
    let lastPreset: PlanetCameraPreset = presetRef.current;
    let transitioningPreset = true;
    const onControlStart = () => {
      userDragging = true;
      transitioningPreset = false;
    };
    const onControlEnd = () => {
      userDragging = false;
    };
    controls.addEventListener('start', onControlStart);
    controls.addEventListener('end', onControlEnd);

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth || 560;
      const h = container.clientHeight || 520;
      camera.aspect = w / Math.max(1, h);
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', onResize, { passive: true });

    renderer.render(scene, camera);

    let lastTime = performance.now();
    let elapsed = 0;
    let disposed = false;

    const tick = () => {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;
      elapsed += dt;

      const currentPreset = presetRef.current;
      if (currentPreset !== lastPreset) {
        lastPreset = currentPreset;
        transitioningPreset = true;
      }

      // 100% continuous time-driven rotation & cloud drift — never stops or stalls during scroll
      planetMesh.rotation.y += dt * (world.tidallyLocked ? 0.14 : 0.28);
      if (cloudMesh) {
        cloudMesh.rotation.y += dt * (world.tidallyLocked ? 0.2 : 0.36);
      }
      mainGroup.rotation.z = -0.1 + Math.sin(elapsed * 0.42) * 0.045;
      mainGroup.rotation.x = 0.08 + Math.cos(elapsed * 0.34) * 0.035;

      earthMesh.rotation.y += dt * 0.34;
      starPoints.rotation.y += dt * 0.008;

      const isCompare = currentPreset === 'compare-earth' && world.id !== 'earth';
      const targetMainX = isCompare ? -1.25 : 0;
      mainGroup.position.x = THREE.MathUtils.damp(mainGroup.position.x, targetMainX, 5, dt);

      if (isCompare) {
        earthGroup.visible = true;
        const s = THREE.MathUtils.damp(earthGroup.scale.x, 1, 6, dt);
        earthGroup.scale.setScalar(s);
        earthGroup.position.x = THREE.MathUtils.damp(
          earthGroup.position.x,
          targetMainX + planetRadius + earthDisplayRadius + 0.6,
          5,
          dt
        );
      } else {
        const s = THREE.MathUtils.damp(earthGroup.scale.x, 0.001, 7, dt);
        earthGroup.scale.setScalar(s);
        if (s < 0.02) earthGroup.visible = false;
      }

      // Smooth camera transition only when switching presets (respects user orbit drag)
      if (!userDragging && transitioningPreset) {
        let tx = 0;
        let ty = 0.42;
        let tz = world.hasRings ? 8.0 : 6.1;
        let lookX = 0;

        if (currentPreset === 'surface') {
          tx = -1.75;
          ty = 0.3;
          tz = 3.6;
          lookX = 0.18;
        } else if (currentPreset === 'compare-earth') {
          tx = 0.15;
          ty = 0.45;
          tz = world.hasRings ? 9.2 : 7.8;
          lookX = 0.15;
        }

        camera.position.x = THREE.MathUtils.damp(camera.position.x, tx, 4.5, dt);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, ty, 4.5, dt);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, tz, 4.5, dt);
        controls.target.x = THREE.MathUtils.damp(controls.target.x, lookX, 4.5, dt);
        controls.target.y = THREE.MathUtils.damp(controls.target.y, 0, 4.5, dt);
        controls.target.z = THREE.MathUtils.damp(controls.target.z, 0, 4.5, dt);

        if (
          Math.abs(camera.position.x - tx) < 0.01 &&
          Math.abs(camera.position.y - ty) < 0.01 &&
          Math.abs(camera.position.z - tz) < 0.01
        ) {
          transitioningPreset = false;
        }
      }

      controls.update();
      renderer.render(scene, camera);
      afterDraw(tick);
    };
    afterDraw(tick);

    return () => {
      disposed = true;
      controls.removeEventListener('start', onControlStart);
      controls.removeEventListener('end', onControlEnd);
      controls.dispose();
      window.removeEventListener('resize', onResize);
      pmrem.dispose();
      envTarget.dispose();
      disposables.forEach((d) => d.dispose());
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [world]);

  if (webglFailed) {
    return (
      <div className="w-full h-full flex items-center justify-center">
        <PlanetOrbVisual world={world} size={260} />
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      className="w-full h-full cursor-grab active:cursor-grabbing"
      aria-label={`Interactive 3D view of ${world.name}. Drag to spin.`}
    />
  );
};
