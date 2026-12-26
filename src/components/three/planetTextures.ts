/**
 * Procedural Planet Textures (High-Res Periodic fBm Noise + Separate Cloud Layer + Bespoke Per-Planet Themes)
 * Gives every planet a genuinely distinct artistic identity, surface geology, swirling atmospheric clouds,
 * specular highlights, rings, and custom Fresnel rim lighting.
 */

import * as THREE from 'three';
import { CosmicWorld, TextureStyle } from '../../data/cosmosData.ts';

export interface PlanetThemeProfile {
  name: string;
  auraPrimary: string;
  auraSecondary: string;
  textAccent: string;
  subtleBorder: string;
  rimIntensity: number;
  cloudTint: string;
  hasClouds: boolean;
  cloudOpacity: number;
}

/**
 * Curated per-world & per-style color theme so every Planet Space has its own atmospheric signature
 */
export function getPlanetTheme(world: CosmicWorld): PlanetThemeProfile {
  const { primary, secondary, atmosphere, accent } = world.colors;

  if (world.textureStyle === 'lava') {
    return {
      name: 'Volcanic Obsidian',
      auraPrimary: '#F97316',
      auraSecondary: '#DC2626',
      textAccent: '#FB923C',
      subtleBorder: 'rgba(249, 115, 22, 0.28)',
      rimIntensity: 1.45,
      cloudTint: '#FDBA74',
      hasClouds: world.id === 'venus',
      cloudOpacity: world.id === 'venus' ? 0.52 : 0,
    };
  }
  if (world.textureStyle === 'ringed') {
    return {
      name: 'Gilded Royal',
      auraPrimary: world.ringColor || '#F59E0B',
      auraSecondary: primary,
      textAccent: accent,
      subtleBorder: `${atmosphere}44`,
      rimIntensity: 1.15,
      cloudTint: '#FEF3C7',
      hasClouds: true,
      cloudOpacity: 0.22,
    };
  }
  if (world.textureStyle === 'hycean') {
    return {
      name: 'Abyssal Hycean',
      auraPrimary: '#38BDF8',
      auraSecondary: '#0284C7',
      textAccent: '#7DD3FC',
      subtleBorder: 'rgba(56, 189, 248, 0.30)',
      rimIntensity: 1.4,
      cloudTint: '#E0F2FE',
      hasClouds: true,
      cloudOpacity: 0.44,
    };
  }
  if (world.textureStyle === 'eyeball-tidally-locked') {
    return {
      name: 'Twilight Oasis',
      auraPrimary: atmosphere,
      auraSecondary: world.hostStar.color || '#FF6B4A',
      textAccent: accent,
      subtleBorder: `${atmosphere}44`,
      rimIntensity: 1.35,
      cloudTint: '#F8FAFC',
      hasClouds: true,
      cloudOpacity: 0.42,
    };
  }
  if (world.textureStyle === 'ice') {
    return {
      name: 'Cryo Glacier',
      auraPrimary: '#7DD3FC',
      auraSecondary: '#0369A1',
      textAccent: '#BAE6FD',
      subtleBorder: 'rgba(125, 211, 252, 0.28)',
      rimIntensity: 1.25,
      cloudTint: '#F0F9FF',
      hasClouds: world.id === 'neptune' || world.id === 'uranus',
      cloudOpacity: 0.28,
    };
  }
  if (world.textureStyle === 'gas-banded') {
    return {
      name: 'Storm Titan',
      auraPrimary: atmosphere,
      auraSecondary: secondary,
      textAccent: accent,
      subtleBorder: `${atmosphere}40`,
      rimIntensity: 1.2,
      cloudTint: '#FFF7ED',
      hasClouds: true,
      cloudOpacity: 0.24,
    };
  }
  if (world.textureStyle === 'ocean') {
    return {
      name: 'Living Biosphere',
      auraPrimary: '#10B981',
      auraSecondary: '#0EA5E9',
      textAccent: '#34D399',
      subtleBorder: 'rgba(16, 185, 129, 0.30)',
      rimIntensity: 1.32,
      cloudTint: '#FFFFFF',
      hasClouds: true,
      cloudOpacity: 0.48,
    };
  }
  if (world.textureStyle === 'star') {
    return {
      name: 'Solar Corona',
      auraPrimary: '#F59E0B',
      auraSecondary: '#EA580C',
      textAccent: '#FDE68A',
      subtleBorder: 'rgba(245, 158, 11, 0.34)',
      rimIntensity: 1.5,
      cloudTint: '#FFFBEB',
      hasClouds: false,
      cloudOpacity: 0,
    };
  }
  // Terrestrial rocky (Mars, Mercury, Kepler-186 f, Proxima b, etc.)
  return {
    name: 'Frontier Terrestrial',
    auraPrimary: atmosphere,
    auraSecondary: primary,
    textAccent: accent,
    subtleBorder: `${atmosphere}40`,
    rimIntensity: 1.22,
    cloudTint: '#F1F5F9',
    hasClouds: world.id !== 'mercury',
    cloudOpacity: world.id === 'mars' ? 0.16 : 0.34,
  };
}

export function detectSoftwareGl(gl: WebGLRenderingContext | WebGL2RenderingContext): boolean {
  try {
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const renderer = ext
      ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || '')
      : String(gl.getParameter(gl.RENDERER) || '');
    return /swiftshader|llvmpipe|software|mesa offscreen/i.test(renderer);
  } catch {
    return false;
  }
}

export function createAfterDraw(gl: WebGLRenderingContext | WebGL2RenderingContext, isSoftwareGl: boolean) {
  return (next: () => void) => {
    if (!isSoftwareGl || !('fenceSync' in gl)) {
      requestAnimationFrame(next);
      return;
    }
    const gl2 = gl as WebGL2RenderingContext;
    const sync = gl2.fenceSync(gl2.SYNC_GPU_COMMANDS_COMPLETE, 0);
    if (!sync) {
      requestAnimationFrame(next);
      return;
    }
    gl2.flush();
    let polls = 0;
    const poll = () => {
      polls++;
      const status = gl2.clientWaitSync(sync, 0, 0);
      if (status === gl2.TIMEOUT_EXPIRED && polls < 10) {
        setTimeout(poll, 16);
      } else {
        gl2.deleteSync(sync);
        requestAnimationFrame(next);
      }
    };
    setTimeout(poll, 16);
  };
}

function hashString(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function hash2D(ix: number, iy: number, seed: number): number {
  let n = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function periodicNoise(u: number, v: number, freqX: number, freqY: number, seed: number): number {
  const x = u * freqX;
  const y = v * freqY;
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const fx = x - x0;
  const fy = y - y0;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);

  const ix0 = ((x0 % freqX) + freqX) % freqX;
  const ix1 = (ix0 + 1) % freqX;
  const iy0 = Math.max(0, Math.min(freqY, y0));
  const iy1 = Math.max(0, Math.min(freqY, y0 + 1));

  const n00 = hash2D(ix0, iy0, seed);
  const n10 = hash2D(ix1, iy0, seed);
  const n01 = hash2D(ix0, iy1, seed);
  const n11 = hash2D(ix1, iy1, seed);

  const nx0 = n00 + (n10 - n00) * sx;
  const nx1 = n01 + (n11 - n01) * sx;
  return nx0 + (nx1 - nx0) * sy;
}

function fbm(u: number, v: number, baseFreqX: number, baseFreqY: number, seed: number, octaves = 4): number {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let fx = baseFreqX;
  let fy = baseFreqY;
  for (let o = 0; o < octaves; o++) {
    sum += amp * periodicNoise(u, v, fx, fy, seed + o * 97);
    norm += amp;
    amp *= 0.5;
    fx *= 2;
    fy *= 2;
  }
  return sum / norm;
}

function parseHexRgb(hex: string): [number, number, number] {
  const c = new THREE.Color(hex);
  return [Math.round(c.r * 255), Math.round(c.g * 255), Math.round(c.b * 255)];
}

function lerpRgb(
  a: [number, number, number],
  b: [number, number, number],
  t: number
): [number, number, number] {
  const k = Math.max(0, Math.min(1, t));
  return [
    Math.round(a[0] + (b[0] - a[0]) * k),
    Math.round(a[1] + (b[1] - a[1]) * k),
    Math.round(a[2] + (b[2] - a[2]) * k),
  ];
}

export interface ProceduralPlanetMaps {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  emissiveMap?: THREE.CanvasTexture;
  cloudMap?: THREE.CanvasTexture;
}

const textureCache = new Map<string, ProceduralPlanetMaps>();

export function getProceduralPlanetTextures(
  world: Pick<CosmicWorld, 'id' | 'textureStyle' | 'colors'>,
  maxAnisotropy = 4
): ProceduralPlanetMaps {
  const cached = textureCache.get(world.id);
  if (cached) return cached;

  const width = 320;
  const height = 160;
  const seed = hashString(world.id + ':v2:' + world.textureStyle);

  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = width;
  albedoCanvas.height = height;
  const ctx = albedoCanvas.getContext('2d')!;
  const imgData = ctx.createImageData(width, height);
  const data = imgData.data;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = width;
  bumpCanvas.height = height;
  const bctx = bumpCanvas.getContext('2d')!;
  const bumpImg = bctx.createImageData(width, height);
  const bdata = bumpImg.data;

  const isLava = world.textureStyle === 'lava';
  const needsClouds = world.textureStyle !== 'star' && world.id !== 'mercury';

  let emissiveCanvas: HTMLCanvasElement | undefined;
  let ectx: CanvasRenderingContext2D | undefined;
  let eImg: ImageData | undefined;
  let edata: Uint8ClampedArray | undefined;

  if (isLava) {
    emissiveCanvas = document.createElement('canvas');
    emissiveCanvas.width = width;
    emissiveCanvas.height = height;
    ectx = emissiveCanvas.getContext('2d')!;
    eImg = ectx.createImageData(width, height);
    edata = eImg.data;
  }

  let cloudCanvas: HTMLCanvasElement | undefined;
  let cctx: CanvasRenderingContext2D | undefined;
  let cImg: ImageData | undefined;
  let cdata: Uint8ClampedArray | undefined;

  if (needsClouds) {
    cloudCanvas = document.createElement('canvas');
    cloudCanvas.width = width;
    cloudCanvas.height = height;
    cctx = cloudCanvas.getContext('2d')!;
    cImg = cctx.createImageData(width, height);
    cdata = cImg.data;
  }

  const cPrimary = parseHexRgb(world.colors.primary);
  const cSecondary = parseHexRgb(world.colors.secondary);
  const cAtmo = parseHexRgb(world.colors.atmosphere);
  const cAccent = parseHexRgb(world.colors.accent);
  const cWhite: [number, number, number] = [245, 250, 255];
  const cDeepDark: [number, number, number] = [8, 12, 24];
  const cStarCore: [number, number, number] = [255, 252, 232];
  const cBasalt: [number, number, number] = [24, 17, 19];
  const cMagmaHot: [number, number, number] = [255, 244, 152];

  const style: TextureStyle = world.textureStyle;

  for (let y = 0; y < height; y++) {
    const v = y / (height - 1);
    const lat = Math.abs(v - 0.5) * 2;

    for (let x = 0; x < width; x++) {
      const u = x / width;
      const idx = (y * width + x) * 4;

      let rgb: [number, number, number] = cPrimary;
      let bumpVal = 128;
      let emRgb: [number, number, number] | null = null;

      if (style === 'star') {
        const warpX = fbm(u, v, 8, 4, seed + 13, 3) * 0.09;
        const warpY = fbm(u, v, 8, 4, seed + 41, 3) * 0.09;
        const n1 = fbm(u + warpX, Math.min(1, Math.max(0, v + warpY)), 16, 8, seed, 4);
        const fine = fbm(u, v, 32, 16, seed + 77, 3);
        const plasma = Math.min(1, Math.max(0, n1 * 0.72 + fine * 0.34));
        if (plasma > 0.65) {
          rgb = lerpRgb(cPrimary, cStarCore, (plasma - 0.65) / 0.35);
        } else if (plasma > 0.35) {
          rgb = lerpRgb(cSecondary, cPrimary, (plasma - 0.35) / 0.3);
        } else {
          rgb = lerpRgb([138, 38, 10], cSecondary, plasma / 0.35);
        }
        bumpVal = Math.round(plasma * 255);
      } else if (style === 'gas-banded' || style === 'ringed') {
        const turb = (fbm(u, v, 12, 6, seed + 19, 4) - 0.5) * 0.13;
        const bandCoord = (v + turb) * 10.5;
        const wave = 0.5 + 0.5 * Math.sin(bandCoord * Math.PI * 2);
        const fineStreak = fbm(u, v, 22, 6, seed + 55, 3);
        const mix = wave * 0.66 + fineStreak * 0.34;
        rgb = mix > 0.55
          ? lerpRgb(cPrimary, cAccent, (mix - 0.55) / 0.45)
          : lerpRgb(cSecondary, cPrimary, mix / 0.55);

        if (world.id === 'jupiter') {
          const dx = (u - 0.58) * 3.6;
          const dy = (v - 0.62) * 8.2;
          const d = Math.sqrt(dx * dx + dy * dy);
          if (d < 0.34) {
            const k = 1 - d / 0.34;
            rgb = lerpRgb(rgb, [204, 68, 30], k * 0.9);
          }
        }
        bumpVal = Math.round(98 + mix * 88);
      } else if (style === 'lava') {
        const warp = (fbm(u, v, 8, 4, seed + 7, 3) - 0.5) * 0.08;
        const ridge = Math.abs(fbm(u + warp, Math.min(1, Math.max(0, v + warp)), 12, 6, seed, 4) - 0.5) * 2;
        const crack = Math.pow(Math.max(0, 1 - ridge * 4.5), 2.0);
        const rock = fbm(u, v, 20, 10, seed + 31, 4);
        const crust = lerpRgb([14, 9, 12], cBasalt, rock);
        if (crack > 0.07) {
          const glow =
            crack > 0.58
              ? lerpRgb(cPrimary, cMagmaHot, (crack - 0.58) / 0.42)
              : lerpRgb(cSecondary, cPrimary, crack / 0.58);
          rgb = lerpRgb(crust, glow, Math.min(1, crack * 1.45));
          emRgb = lerpRgb([0, 0, 0], glow, Math.min(1, crack * 1.65));
        } else {
          rgb = crust;
          emRgb = [0, 0, 0];
        }
        bumpVal = Math.round(55 + rock * 180 - crack * 65);
      } else if (style === 'eyeball-tidally-locked') {
        const du = Math.min(Math.abs(u - 0.5), 1 - Math.abs(u - 0.5)) * 2;
        const dv = (v - 0.5) * 2;
        const dist = Math.sqrt(du * du * 1.1 + dv * dv * 0.96);
        const coastWarp = (fbm(u, v, 12, 6, seed, 5) - 0.5) * 0.28;
        const d = dist + coastWarp;

        if (d < 0.44) {
          const depth = fbm(u, v, 16, 8, seed + 29, 4);
          if (depth > 0.62) {
            // Emerald/golden sunlit archipelagos
            rgb = lerpRgb(cSecondary, cAccent, (depth - 0.62) / 0.38);
            bumpVal = Math.round(165 + (depth - 0.62) * 180);
          } else {
            // Rich sunlit turquoise ocean
            rgb = lerpRgb([10, 48, 88], cPrimary, depth / 0.62);
            bumpVal = 96;
          }
        } else if (d < 0.72) {
          // Soft icy twilight ring transitioning smoothly into frost
          const t = (d - 0.44) / 0.28;
          const iceN = fbm(u, v, 16, 8, seed + 71, 4);
          const frost = lerpRgb([148, 210, 236], cWhite, iceN * 0.75);
          rgb = lerpRgb(frost, [44, 62, 92], t * t * 0.85);
          bumpVal = Math.round(130 + iceN * 85);
        } else {
          const nightN = fbm(u, v, 12, 6, seed + 11, 4);
          rgb = lerpRgb(cDeepDark, [28, 42, 68], nightN);
          bumpVal = Math.round(110 + nightN * 65);
        }
      } else if (style === 'ocean' || style === 'hycean') {
        const elev = fbm(u, v, 8, 4, seed, 5);
        const detail = fbm(u, v, 24, 12, seed + 47, 3);

        if (style === 'ocean') {
          if (lat + (elev - 0.5) * 0.25 > 0.89) {
            rgb = lerpRgb([214, 238, 252], cWhite, detail);
            bumpVal = 152;
          } else if (elev > 0.52) {
            const landT = (elev - 0.52) / 0.48;
            rgb = lerpRgb(cSecondary, cAccent, Math.min(1, landT * 1.45));
            if (landT > 0.48) rgb = lerpRgb(rgb, [168, 152, 124], (landT - 0.48) * 0.78);
            bumpVal = Math.round(145 + landT * 108);
          } else {
            const seaT = elev / 0.52;
            rgb = lerpRgb([8, 34, 82], cPrimary, seaT);
            bumpVal = 88;
          }
        } else {
          const swirl = fbm(u + elev * 0.14, v, 12, 6, seed + 23, 4);
          rgb = lerpRgb(cSecondary, cPrimary, swirl);
          rgb = lerpRgb(rgb, cAtmo, Math.max(0, detail - 0.44) * 0.72);
          bumpVal = Math.round(108 + swirl * 62);
        }
      } else if (style === 'ice') {
        const baseN = fbm(u, v, 10, 5, seed, 4);
        const ridge1 = Math.abs(fbm(u, v, 16, 8, seed + 53, 4) - 0.5) * 2;
        const crack = Math.pow(Math.max(0, 1 - ridge1 * 5.6), 1.85);
        rgb = lerpRgb(cPrimary, cWhite, baseN * 0.55);
        rgb = lerpRgb(rgb, cAccent, crack * 0.78);
        bumpVal = Math.round(138 + baseN * 45 - crack * 90);
      } else {
        // Terrestrial rocky (Mars, Mercury, Kepler-186 f, Kepler-442 b, Proxima b)
        const terrain = fbm(u, v, 10, 5, seed, 5);
        const fine = fbm(u, v, 28, 14, seed + 61, 3);
        const h = terrain * 0.76 + fine * 0.24;
        rgb = h > 0.54
          ? lerpRgb(cPrimary, cAccent, (h - 0.54) / 0.46)
          : lerpRgb(cSecondary, cPrimary, h / 0.54);

        if ((world.id === 'mars' || world.id === 'kepler-186-f' || world.id === 'kepler-442-b') && lat + (terrain - 0.5) * 0.2 > 0.87) {
          rgb = lerpRgb(rgb, cWhite, 0.85);
        }
        bumpVal = Math.round(40 + h * 205);
      }

      data[idx] = rgb[0];
      data[idx + 1] = rgb[1];
      data[idx + 2] = rgb[2];
      data[idx + 3] = 255;

      const clampedBump = Math.max(0, Math.min(255, bumpVal));
      bdata[idx] = clampedBump;
      bdata[idx + 1] = clampedBump;
      bdata[idx + 2] = clampedBump;
      bdata[idx + 3] = 255;

      if (edata) {
        const er = emRgb ?? [0, 0, 0];
        edata[idx] = er[0];
        edata[idx + 1] = er[1];
        edata[idx + 2] = er[2];
        edata[idx + 3] = 255;
      }

      // Separate delicate swirling cloud shell texture
      if (cdata) {
        const cw = fbm(u + 0.27, v, 10, 5, seed + 131, 4);
        const cm = fbm(u + cw * 0.18, v, 14, 7, seed + 211, 4);
        const alpha = cm > 0.54 ? Math.min(255, Math.round(((cm - 0.54) / 0.36) * 235)) : 0;
        cdata[idx] = 248;
        cdata[idx + 1] = 252;
        cdata[idx + 2] = 255;
        cdata[idx + 3] = alpha;
      }
    }
  }

  ctx.putImageData(imgData, 0, 0);
  bctx.putImageData(bumpImg, 0, 0);
  if (ectx && eImg) ectx.putImageData(eImg, 0, 0);
  if (cctx && cImg) cctx.putImageData(cImg, 0, 0);

  const map = new THREE.CanvasTexture(albedoCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.ClampToEdgeWrapping;
  map.anisotropy = maxAnisotropy;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.ClampToEdgeWrapping;
  bumpMap.anisotropy = maxAnisotropy;

  let emissiveMap: THREE.CanvasTexture | undefined;
  if (emissiveCanvas) {
    emissiveMap = new THREE.CanvasTexture(emissiveCanvas);
    emissiveMap.colorSpace = THREE.SRGBColorSpace;
    emissiveMap.wrapS = THREE.RepeatWrapping;
    emissiveMap.wrapT = THREE.ClampToEdgeWrapping;
  }

  let cloudMap: THREE.CanvasTexture | undefined;
  if (cloudCanvas) {
    cloudMap = new THREE.CanvasTexture(cloudCanvas);
    cloudMap.colorSpace = THREE.SRGBColorSpace;
    cloudMap.wrapS = THREE.RepeatWrapping;
    cloudMap.wrapT = THREE.ClampToEdgeWrapping;
    cloudMap.anisotropy = maxAnisotropy;
  }

  const bundle: ProceduralPlanetMaps = { map, bumpMap, emissiveMap, cloudMap };
  textureCache.set(world.id, bundle);
  return bundle;
}

export function createFresnelAtmosphereMaterial(hexColor: string, intensity = 1.25): THREE.ShaderMaterial {
  const color = new THREE.Color(hexColor);
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.BackSide,
    uniforms: {
      uColor: { value: color },
      uIntensity: { value: intensity },
    },
    vertexShader: `
      varying vec3 vNormal;
      varying vec3 vViewDir;
      void main() {
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        vNormal = normalize(normalMatrix * normal);
        vViewDir = normalize(-mvPosition.xyz);
        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      uniform float uIntensity;
      varying vec3 vNormal;
      varying vec3 vViewDir;
      void main() {
        float rim = pow(clamp(1.0 - abs(dot(vNormal, vViewDir)), 0.0, 1.0), 2.4);
        gl_FragColor = vec4(uColor * uIntensity, rim * 0.85);
      }
    `,
  });
}

let cachedStarGlowTex: THREE.CanvasTexture | null = null;
export function getStarGlowTexture(): THREE.CanvasTexture {
  if (cachedStarGlowTex) return cachedStarGlowTex;
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
  grad.addColorStop(0.24, 'rgba(255, 245, 215, 0.84)');
  grad.addColorStop(0.54, 'rgba(255, 185, 95, 0.25)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedStarGlowTex = tex;
  return tex;
}

export function createRingTexture(baseHex: string): THREE.CanvasTexture {
  const width = 256;
  const height = 16;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  const col = new THREE.Color(baseHex);
  const r = Math.round(col.r * 255);
  const g = Math.round(col.g * 255);
  const b = Math.round(col.b * 255);

  for (let x = 0; x < width; x++) {
    const t = x / width;
    const edgeFade = Math.sin(t * Math.PI);
    const cassiniGap = t > 0.61 && t < 0.67 ? 0.14 : 1.0;
    const fineBands = 0.65 + 0.35 * Math.sin(t * 72) * Math.cos(t * 23);
    const alpha = Math.max(0, Math.min(0.92, edgeFade * cassiniGap * fineBands));
    ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${alpha.toFixed(3)})`;
    ctx.fillRect(x, 0, 1, height);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
