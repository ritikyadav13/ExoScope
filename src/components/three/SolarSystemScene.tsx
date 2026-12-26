/**
 * Interactive 3D Solar System & Nearby Exoplanet Star Map (`SolarSystemScene.tsx`)
 * Mode 1 (`solar-system`): Full orbiting Solar System (Sun + Mercury through Neptune) OR any selected alien star system
 *   with illuminated orbital tracks, optional green Habitable Zone band, hover raycast highlighting,
 *   projected floating world labels, and smooth camera fly-to when clicking any planet.
 * Mode 2 (`exoplanet-map`): Interactive 3D Galactic Neighborhood Star Map displaying 8 nearby star systems;
 *   clicking any glowing star zooms smoothly into that alien system's planets!
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  CosmicWorld,
  getWorldById,
  STAR_SYSTEMS,
  StarSystemInfo,
} from '../../data/cosmosData.ts';
import { ExplorerViewMode } from '../../store/useCosmosStore.ts';
import {
  createAfterDraw,
  createFresnelAtmosphereMaterial,
  createRingTexture,
  detectSoftwareGl,
  getProceduralPlanetTextures,
  getStarGlowTexture,
} from './planetTextures.ts';

interface StaticLabelItem {
  id: string;
  name: string;
  subtitle: string;
  color: string;
  kind: 'world' | 'star-system';
}

interface SolarSystemSceneProps {
  explorerMode: ExplorerViewMode;
  activeSystemId: string;
  isPlaying: boolean;
  timeSpeed: 1 | 10 | 100;
  showLabels: boolean;
  showHabitableZone: boolean;
  selectedWorldId: string | null;
  onSelectWorld: (worldId: string | null) => void;
  onHoverWorld: (world: CosmicWorld | null) => void;
  onHoverPointerMove?: (pos: { x: number; y: number }) => void;
  onSelectStarSystem: (systemId: string) => void;
}

export const SolarSystemScene: React.FC<SolarSystemSceneProps> = ({
  explorerMode,
  activeSystemId,
  isPlaying,
  timeSpeed,
  showLabels,
  showHabitableZone,
  selectedWorldId,
  onSelectWorld,
  onHoverWorld,
  onHoverPointerMove,
  onSelectStarSystem,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const labelElsRef = useRef<Record<string, HTMLButtonElement | null>>({});
  const [webglFailed, setWebglFailed] = useState(false);

  // Static label descriptors derived once per system/mode — positions are updated directly via DOM refs (0 React re-renders in RAF!)
  const labelItems = useMemo<StaticLabelItem[]>(() => {
    if (explorerMode === 'exoplanet-map') {
      return STAR_SYSTEMS.map((sys) => ({
        id: sys.id,
        name: sys.name,
        subtitle: sys.distanceLabel,
        color: sys.starColor,
        kind: 'star-system',
      }));
    }
    const activeSystem = STAR_SYSTEMS.find((s) => s.id === activeSystemId) ?? STAR_SYSTEMS[0];
    return activeSystem.worldIds
      .map((id) => getWorldById(id))
      .filter((w): w is CosmicWorld => Boolean(w))
      .map((w) => ({
        id: w.id,
        name: w.name,
        subtitle: w.hzStatus === 'habitable' ? 'Habitable Zone' : w.worldType,
        color: w.colors.atmosphere,
        kind: 'world',
      }));
  }, [explorerMode, activeSystemId]);

  // Live refs so animation loop reads latest React controls without rebuilding WebGL context
  const stateRef = useRef({
    isPlaying,
    timeSpeed,
    showLabels,
    showHabitableZone,
    selectedWorldId,
    onSelectWorld,
    onHoverWorld,
    onHoverPointerMove,
    onSelectStarSystem,
  });
  stateRef.current = {
    isPlaying,
    timeSpeed,
    showLabels,
    showHabitableZone,
    selectedWorldId,
    onSelectWorld,
    onHoverWorld,
    onHoverPointerMove,
    onSelectStarSystem,
  };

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

    let viewW = container.clientWidth || window.innerWidth;
    let viewH = container.clientHeight || window.innerHeight;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isSoftwareGl ? 1.25 : 1.5));
    renderer.setSize(viewW, viewH);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(44, viewW / Math.max(1, viewH), 0.1, 350);

    const isMapMode = explorerMode === 'exoplanet-map';
    const activeSystem: StarSystemInfo =
      STAR_SYSTEMS.find((s) => s.id === activeSystemId) ?? STAR_SYSTEMS[0];

    camera.position.set(
      0,
      isMapMode ? 24 : activeSystem.id === 'solar-system' ? 22 : 13,
      isMapMode ? 44 : activeSystem.id === 'solar-system' ? 38 : 22
    );

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.minDistance = 5;
    controls.maxDistance = 95;
    controls.maxPolarAngle = Math.PI * 0.48;

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    scene.environmentIntensity = 0.22;

    scene.add(new THREE.AmbientLight('#334155', 0.65));
    const centerLight = new THREE.PointLight('#FFF5DB', 28, 130, 1.1);
    scene.add(centerLight);

    const disposables: { dispose: () => void }[] = [];

    // Deep starry sphere background
    const bgStarCount = isSoftwareGl ? 500 : 1200;
    const bgStarPos = new Float32Array(bgStarCount * 3);
    for (let i = 0; i < bgStarCount; i++) {
      const r = 80 + Math.random() * 140;
      const th = Math.random() * Math.PI * 2;
      const ph = Math.acos(2 * Math.random() - 1);
      bgStarPos[i * 3] = r * Math.sin(ph) * Math.cos(th);
      bgStarPos[i * 3 + 1] = r * Math.cos(ph);
      bgStarPos[i * 3 + 2] = r * Math.sin(ph) * Math.sin(th);
    }
    const bgStarGeo = new THREE.BufferGeometry();
    bgStarGeo.setAttribute('position', new THREE.BufferAttribute(bgStarPos, 3));
    const bgStarMat = new THREE.PointsMaterial({ color: '#CBD5E1', size: 0.35, transparent: true, opacity: 0.72 });
    disposables.push(bgStarGeo, bgStarMat);
    scene.add(new THREE.Points(bgStarGeo, bgStarMat));

    interface OrbitingBody {
      world: CosmicWorld;
      pivot: THREE.Group;
      mesh: THREE.Mesh;
      orbitLine: THREE.Line;
      orbitRadius: number;
      baseSpeed: number;
      angle: number;
      displayRadius: number;
      lastHighlighted: boolean;
    }
    const bodies: OrbitingBody[] = [];
    const pickMeshes: THREE.Object3D[] = [];
    let hzBandMesh: THREE.Mesh | null = null;

    interface StarNode {
      system: StarSystemInfo;
      group: THREE.Group;
      mesh: THREE.Mesh;
    }
    const starNodes: StarNode[] = [];

    const glowTex = getStarGlowTexture();

    if (isMapMode) {
      const gridHelper = new THREE.PolarGridHelper(32, 8, 5, 64, 0x1e293b, 0x0f172a);
      gridHelper.position.y = -4;
      scene.add(gridHelper);

      STAR_SYSTEMS.forEach((sys) => {
        const group = new THREE.Group();
        group.position.set(...sys.mapPosition);
        scene.add(group);

        const radius = sys.id === 'solar-system' ? 1.5 : 1.12;
        const sphereGeo = new THREE.SphereGeometry(radius, 32, 32);
        const sphereMat = new THREE.MeshBasicMaterial({ color: sys.starColor });
        disposables.push(sphereGeo, sphereMat);
        const mesh = new THREE.Mesh(sphereGeo, sphereMat);
        mesh.userData = { kind: 'star-system', systemId: sys.id };
        group.add(mesh);
        pickMeshes.push(mesh);

        const coronaMat = new THREE.SpriteMaterial({
          map: glowTex,
          color: sys.starColor,
          transparent: true,
          opacity: 0.92,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        disposables.push(coronaMat);
        const corona = new THREE.Sprite(coronaMat);
        corona.scale.set(radius * 5.2, radius * 5.2, 1);
        group.add(corona);

        const miniRingGeo = new THREE.RingGeometry(radius * 1.55, radius * 1.65, 48);
        const miniRingMat = new THREE.MeshBasicMaterial({
          color: sys.id === 'solar-system' ? '#38BDF8' : '#10B981',
          transparent: true,
          opacity: 0.55,
          side: THREE.DoubleSide,
        });
        disposables.push(miniRingGeo, miniRingMat);
        const miniRing = new THREE.Mesh(miniRingGeo, miniRingMat);
        miniRing.rotation.x = Math.PI / 2.3;
        group.add(miniRing);

        if (sys.id !== 'solar-system') {
          const lineGeo = new THREE.BufferGeometry().setFromPoints([
            new THREE.Vector3(0, 0, 0),
            new THREE.Vector3(...sys.mapPosition),
          ]);
          const lineMat = new THREE.LineBasicMaterial({ color: '#38BDF8', transparent: true, opacity: 0.22 });
          disposables.push(lineGeo, lineMat);
          scene.add(new THREE.Line(lineGeo, lineMat));
        }

        starNodes.push({ system: sys, group, mesh });
      });
    } else {
      const isSolar = activeSystem.id === 'solar-system';
      const starRadius = isSolar ? 2.55 : 2.1;

      const starTex = getProceduralPlanetTextures(
        {
          id: `star-${activeSystem.id}`,
          textureStyle: 'star',
          colors: {
            primary: activeSystem.starColor,
            secondary: '#EA580C',
            atmosphere: activeSystem.starColor,
            accent: '#FEF3C7',
          },
        },
        renderer.capabilities.getMaxAnisotropy()
      );
      const starGeo = new THREE.SphereGeometry(starRadius, 32, 32);
      const starMat = new THREE.MeshBasicMaterial({ map: starTex.map });
      disposables.push(starGeo, starMat);
      const starMesh = new THREE.Mesh(starGeo, starMat);
      if (isSolar) {
        starMesh.userData = { kind: 'world', worldId: 'sun' };
        pickMeshes.push(starMesh);
      }
      scene.add(starMesh);

      const starCoronaMat = new THREE.SpriteMaterial({
        map: glowTex,
        color: activeSystem.starColor,
        transparent: true,
        opacity: 0.9,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      disposables.push(starCoronaMat);
      const starCorona = new THREE.Sprite(starCoronaMat);
      starCorona.scale.set(starRadius * 4.5, starRadius * 4.5, 1);
      scene.add(starCorona);

      if (activeSystem.id === 'kepler-16') {
        const compTex = getProceduralPlanetTextures(
          {
            id: 'star-kepler-16-b-companion',
            textureStyle: 'star',
            colors: {
              primary: '#FF6B4A',
              secondary: '#B91C1C',
              atmosphere: '#FF6B4A',
              accent: '#FED7AA',
            },
          },
          renderer.capabilities.getMaxAnisotropy()
        );
        const compGroup = new THREE.Group();
        compGroup.position.set(2.85, 0, 1.05);
        const compGeo = new THREE.SphereGeometry(0.95, 32, 32);
        const compMat = new THREE.MeshBasicMaterial({ map: compTex.map });
        const compCoronaMat = new THREE.SpriteMaterial({
          map: glowTex,
          color: '#FF6B4A',
          transparent: true,
          opacity: 0.85,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        disposables.push(compGeo, compMat, compCoronaMat);
        const companion = new THREE.Mesh(compGeo, compMat);
        const compCorona = new THREE.Sprite(compCoronaMat);
        compCorona.scale.set(4.2, 4.2, 1);
        compGroup.add(companion);
        compGroup.add(compCorona);
        scene.add(compGroup);
      }

      const systemWorlds = activeSystem.worldIds
        .map((id) => getWorldById(id))
        .filter((w): w is CosmicWorld => Boolean(w));

      const spacing = isSolar ? 3.2 : 4.2;
      const startOrbit = isSolar ? 5.2 : 6.4;

      const hzInner = startOrbit + (activeSystem.hzInnerOrder - 1) * spacing;
      const hzOuter = startOrbit + (activeSystem.hzOuterOrder - 1) * spacing;
      const hzGeo = new THREE.RingGeometry(Math.max(starRadius + 0.8, hzInner), Math.max(starRadius + 2.2, hzOuter), 64);
      const hzMat = new THREE.MeshBasicMaterial({
        color: '#10B981',
        transparent: true,
        opacity: 0.16,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      disposables.push(hzGeo, hzMat);
      hzBandMesh = new THREE.Mesh(hzGeo, hzMat);
      hzBandMesh.rotation.x = Math.PI / 2;
      hzBandMesh.visible = stateRef.current.showHabitableZone;
      scene.add(hzBandMesh);

      systemWorlds.forEach((world, idx) => {
        const orbitRadius = startOrbit + idx * spacing;

        const pts: THREE.Vector3[] = [];
        const segs = 96;
        for (let i = 0; i <= segs; i++) {
          const a = (i / segs) * Math.PI * 2;
          pts.push(new THREE.Vector3(Math.cos(a) * orbitRadius, 0, Math.sin(a) * orbitRadius));
        }
        const orbitGeo = new THREE.BufferGeometry().setFromPoints(pts);
        const orbitMat = new THREE.LineBasicMaterial({
          color: world.hzStatus === 'habitable' ? '#10B981' : '#64748B',
          transparent: true,
          opacity: world.hzStatus === 'habitable' ? 0.44 : 0.28,
        });
        disposables.push(orbitGeo, orbitMat);
        const orbitLine = new THREE.Line(orbitGeo, orbitMat);
        scene.add(orbitLine);

        const pivot = new THREE.Group();
        scene.add(pivot);

        const displayRadius = Math.max(0.48, Math.min(1.55, 0.44 + Math.pow(world.radiusEarth, 0.34) * 0.38));
        const maps = getProceduralPlanetTextures(world, renderer.capabilities.getMaxAnisotropy());
        const meshGeo = new THREE.SphereGeometry(displayRadius, 32, 32);
        const meshMat = new THREE.MeshStandardMaterial({
          map: maps.map,
          bumpMap: maps.bumpMap,
          bumpScale: 0.02,
          roughness: 0.62,
          metalness: 0.05,
          emissive: maps.emissiveMap ? new THREE.Color('#FF5A1F') : new THREE.Color('#000000'),
          emissiveMap: maps.emissiveMap ?? null,
          emissiveIntensity: maps.emissiveMap ? 1.2 : 0,
        });
        disposables.push(meshGeo, meshMat);
        const mesh = new THREE.Mesh(meshGeo, meshMat);
        mesh.userData = { kind: 'world', worldId: world.id };
        pivot.add(mesh);
        pickMeshes.push(mesh);

        const atmoGeo = new THREE.SphereGeometry(displayRadius * 1.09, 32, 32);
        const atmoMat = createFresnelAtmosphereMaterial(world.colors.atmosphere, 1.05);
        disposables.push(atmoGeo, atmoMat);
        pivot.add(new THREE.Mesh(atmoGeo, atmoMat));

        if (world.hasRings) {
          const ringTex = createRingTexture(world.ringColor || world.colors.atmosphere);
          const ringGeo = new THREE.RingGeometry(displayRadius * 1.35, displayRadius * 2.25, 48);
          const posAttr = ringGeo.attributes.position;
          const uvAttr = ringGeo.attributes.uv;
          for (let i = 0; i < posAttr.count; i++) {
            const vx = posAttr.getX(i);
            const vy = posAttr.getY(i);
            const dist = Math.sqrt(vx * vx + vy * vy);
            uvAttr.setXY(i, (dist - displayRadius * 1.35) / (displayRadius * 0.9), 0.5);
          }
          const ringMat = new THREE.MeshBasicMaterial({
            map: ringTex,
            transparent: true,
            opacity: 0.85,
            side: THREE.DoubleSide,
            depthWrite: false,
          });
          disposables.push(ringGeo, ringMat);
          const ringMesh = new THREE.Mesh(ringGeo, ringMat);
          ringMesh.rotation.x = Math.PI / 2.3;
          pivot.add(ringMesh);
        }

        const startAngle = idx * 1.18 + 0.45;
        pivot.position.set(Math.cos(startAngle) * orbitRadius, 0, Math.sin(startAngle) * orbitRadius);

        const baseSpeed = 0.24 / Math.pow(idx + 1, 0.72);
        bodies.push({
          world,
          pivot,
          mesh,
          orbitLine,
          orbitRadius,
          baseSpeed,
          angle: startAngle,
          displayRadius,
          lastHighlighted: false,
        });
      });
    }

    // Raycasting for hover highlight & click selection (RAF-coalesced, notifies React only on world change)
    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2(-9, -9);
    let hoveredId: string | null = null;
    let pointerDownPos = { x: 0, y: 0 };
    let pendingPointer: { x: number; y: number } | null = null;
    let hoverRaf = 0;

    const updatePointerNdc = (clientX: number, clientY: number) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointerNdc.x = ((clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
      pointerNdc.y = -((clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1;
    };

    const runHoverRaycast = () => {
      hoverRaf = 0;
      if (!pendingPointer || disposed) return;
      const { x, y } = pendingPointer;
      pendingPointer = null;

      updatePointerNdc(x, y);
      raycaster.setFromCamera(pointerNdc, camera);
      const hits = raycaster.intersectObjects(pickMeshes, false);

      if (hits.length > 0) {
        const hit = hits[0].object;
        renderer.domElement.style.cursor = 'pointer';
        if (hit.userData.kind === 'world') {
          const wId = hit.userData.worldId as string;
          stateRef.current.onHoverPointerMove?.({ x, y });
          if (hoveredId !== wId) {
            hoveredId = wId;
            stateRef.current.onHoverWorld(getWorldById(wId) ?? null);
          }
        } else {
          const sId = hit.userData.systemId as string;
          if (hoveredId !== sId) {
            hoveredId = sId;
            stateRef.current.onHoverWorld(null);
          }
        }
      } else {
        renderer.domElement.style.cursor = 'grab';
        if (hoveredId !== null) {
          hoveredId = null;
          stateRef.current.onHoverWorld(null);
        }
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      pendingPointer = { x: e.clientX, y: e.clientY };
      if (!hoverRaf) {
        hoverRaf = requestAnimationFrame(runHoverRaycast);
      }
    };

    const onPointerDown = (e: PointerEvent) => {
      pointerDownPos = { x: e.clientX, y: e.clientY };
    };

    const onPointerUp = (e: PointerEvent) => {
      const moveDist = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
      if (moveDist > 6) return;
      updatePointerNdc(e.clientX, e.clientY);
      raycaster.setFromCamera(pointerNdc, camera);
      const hits = raycaster.intersectObjects(pickMeshes, false);
      if (hits.length > 0) {
        const data = hits[0].object.userData;
        if (data.kind === 'world') {
          stateRef.current.onSelectWorld(data.worldId);
        } else if (data.kind === 'star-system') {
          stateRef.current.onSelectStarSystem(data.systemId);
        }
      }
    };

    renderer.domElement.addEventListener('pointermove', onPointerMove, { passive: true });
    renderer.domElement.addEventListener('pointerdown', onPointerDown, { passive: true });
    renderer.domElement.addEventListener('pointerup', onPointerUp, { passive: true });

    const onResize = () => {
      if (!container) return;
      viewW = container.clientWidth || window.innerWidth;
      viewH = container.clientHeight || window.innerHeight;
      camera.aspect = viewW / Math.max(1, viewH);
      camera.updateProjectionMatrix();
      renderer.setSize(viewW, viewH);
    };
    window.addEventListener('resize', onResize, { passive: true });

    const tmpVec = new THREE.Vector3();

    // Direct GPU-composited DOM transform update for projected 3D labels (zero React state calls!)
    const updateLabelPositions = () => {
      const { showLabels: labelsOn } = stateRef.current;
      if (!labelsOn) return;

      if (isMapMode) {
        for (const node of starNodes) {
          const el = labelElsRef.current[node.system.id];
          if (!el) continue;
          tmpVec.copy(node.group.position);
          tmpVec.y += 2.1;
          tmpVec.project(camera);
          const x = (tmpVec.x * 0.5 + 0.5) * viewW;
          const y = (-tmpVec.y * 0.5 + 0.5) * viewH;
          const visible = tmpVec.z < 1 && x >= -60 && x <= viewW + 60 && y >= 68 && y <= viewH - 90;
          if (visible) {
            el.style.transform = `translate3d(${Math.round(x)}px, ${Math.round(y)}px, 0) translate(-50%, -100%)`;
            el.style.opacity = '1';
            el.style.pointerEvents = 'auto';
          } else {
            el.style.opacity = '0';
            el.style.pointerEvents = 'none';
          }
        }
      } else {
        for (const b of bodies) {
          const el = labelElsRef.current[b.world.id];
          if (!el) continue;
          tmpVec.copy(b.pivot.position);
          tmpVec.y += b.displayRadius + 0.75;
          tmpVec.project(camera);
          const x = (tmpVec.x * 0.5 + 0.5) * viewW;
          const y = (-tmpVec.y * 0.5 + 0.5) * viewH;
          const visible = tmpVec.z < 1 && x >= -60 && x <= viewW + 60 && y >= 68 && y <= viewH - 90;
          if (visible) {
            el.style.transform = `translate3d(${Math.round(x)}px, ${Math.round(y)}px, 0) translate(-50%, -100%)`;
            el.style.opacity = '1';
            el.style.pointerEvents = 'auto';
          } else {
            el.style.opacity = '0';
            el.style.pointerEvents = 'none';
          }
        }
      }
    };

    // Synchronous Frame 1 render & immediate label placement
    controls.update();
    renderer.render(scene, camera);
    updateLabelPositions();

    let lastTime = performance.now();
    let disposed = false;

    const tick = () => {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;
      const { isPlaying: playing, timeSpeed: speed, showHabitableZone: hzOn, selectedWorldId: selId } =
        stateRef.current;

      if (hzBandMesh) {
        hzBandMesh.visible = hzOn;
      }

      const speedMult = speed === 1 ? 0.35 : speed === 10 ? 1.0 : 3.2;

      for (const b of bodies) {
        if (playing) {
          b.angle += dt * b.baseSpeed * speedMult;
          b.pivot.position.set(Math.cos(b.angle) * b.orbitRadius, 0, Math.sin(b.angle) * b.orbitRadius);
        }
        b.mesh.rotation.y += dt * 0.45;

        const isHighlighted = hoveredId === b.world.id || selId === b.world.id;
        if (isHighlighted !== b.lastHighlighted) {
          b.lastHighlighted = isHighlighted;
          const lineMat = b.orbitLine.material as THREE.LineBasicMaterial;
          lineMat.opacity = isHighlighted ? 0.92 : b.world.hzStatus === 'habitable' ? 0.42 : 0.25;
          lineMat.color.set(
            isHighlighted
              ? b.world.colors.atmosphere
              : b.world.hzStatus === 'habitable'
                ? '#10B981'
                : '#64748B'
          );
        }
      }

      // Smoothly track selected planet with camera target when clicked
      if (!isMapMode && selId) {
        const targetBody = bodies.find((b) => b.world.id === selId);
        if (targetBody) {
          controls.target.x = THREE.MathUtils.damp(controls.target.x, targetBody.pivot.position.x, 4.5, dt);
          controls.target.y = THREE.MathUtils.damp(controls.target.y, targetBody.pivot.position.y, 4.5, dt);
          controls.target.z = THREE.MathUtils.damp(controls.target.z, targetBody.pivot.position.z, 4.5, dt);
        } else if (selId === 'sun') {
          controls.target.x = THREE.MathUtils.damp(controls.target.x, 0, 4.5, dt);
          controls.target.y = THREE.MathUtils.damp(controls.target.y, 0, 4.5, dt);
          controls.target.z = THREE.MathUtils.damp(controls.target.z, 0, 4.5, dt);
        }
      } else if (!isMapMode && !selId) {
        controls.target.x = THREE.MathUtils.damp(controls.target.x, 0, 3.0, dt);
        controls.target.y = THREE.MathUtils.damp(controls.target.y, 0, 3.0, dt);
        controls.target.z = THREE.MathUtils.damp(controls.target.z, 0, 3.0, dt);
      }

      controls.update();
      renderer.render(scene, camera);
      updateLabelPositions();

      afterDraw(tick);
    };
    afterDraw(tick);

    return () => {
      disposed = true;
      if (hoverRaf) cancelAnimationFrame(hoverRaf);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('resize', onResize);
      controls.dispose();
      pmrem.dispose();
      envTarget.dispose();
      disposables.forEach((d) => d.dispose());
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [explorerMode, activeSystemId]);

  if (webglFailed) {
    return (
      <div className="w-full h-full flex items-center justify-center text-slate-400 text-sm">
        Interactive 3D view requires WebGL. Use the quick system pills below to explore planets.
      </div>
    );
  }

  return (
    <div className="relative w-full h-full overflow-hidden">
      <div ref={containerRef} className="w-full h-full" />

      {/* Projected clickable 3D labels — positioned via GPU translate3d refs at 60 FPS with 0 React re-renders */}
      {showLabels && (
        <div className="pointer-events-none absolute inset-0 overflow-hidden">
          {labelItems.map((lbl) => {
            const isSelected =
              lbl.kind === 'star-system' ? activeSystemId === lbl.id : selectedWorldId === lbl.id;
            return (
              <button
                key={lbl.id}
                ref={(el) => {
                  labelElsRef.current[lbl.id] = el;
                }}
                type="button"
                onClick={() => {
                  if (lbl.kind === 'star-system') {
                    onSelectStarSystem(lbl.id);
                  } else {
                    onSelectWorld(lbl.id);
                  }
                }}
                style={{
                  opacity: 0,
                  borderColor: isSelected ? lbl.color : 'rgba(148,163,184,0.22)',
                  willChange: 'transform',
                }}
                className="pointer-events-none absolute top-0 left-0 px-2.5 py-1 rounded-lg cosmic-hud border text-left transition-colors hover:border-[#38BDF8] cursor-pointer"
              >
                <div className="flex items-center gap-1.5">
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: lbl.color }}
                  />
                  <span className="text-[11px] font-semibold text-white whitespace-nowrap">
                    {lbl.name}
                  </span>
                </div>
                {lbl.kind === 'star-system' && (
                  <div className="text-[10px] font-mono text-slate-400 pl-3.5 whitespace-nowrap">
                    {lbl.subtitle}
                  </div>
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
