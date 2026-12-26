/**
 * ExoScope Global Zustand Store (`useCosmosStore.ts`)
 * Manages Star Log bookmarks (persisted in localStorage), Solar System 3D controls,
 * Exoplanet Star Map warp state, active comparison pair, and smart search state.
 */

import { create } from 'zustand';

const STORAGE_KEY = 'exoscope_star_log_v1';

function loadSavedWorlds(): string[] {
  if (typeof window === 'undefined') return ['trappist-1-e', 'saturn', 'k2-18-b'];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return ['trappist-1-e', 'saturn', 'k2-18-b'];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return ['trappist-1-e', 'saturn', 'k2-18-b'];
  }
}

function persistSavedWorlds(ids: string[]) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(ids));
  } catch {
    // ignore storage quota errors
  }
}

export type ExplorerViewMode = 'solar-system' | 'exoplanet-map';

interface CosmosState {
  // Saved Star Log (persisted in localStorage)
  savedWorldIds: string[];
  starLogOpen: boolean;

  // 3D Solar System & Exoplanet Star Map controls
  isPlaying: boolean;
  timeSpeed: 1 | 10 | 100;
  showLabels: boolean;
  showHabitableZone: boolean;
  explorerMode: ExplorerViewMode;
  activeSystemId: string;
  selectedWorldId: string | null;

  // Compare Arena pair
  compareLeftId: string;
  compareRightId: string;

  // Actions
  toggleSaveWorld: (id: string) => void;
  setStarLogOpen: (open: boolean) => void;
  setIsPlaying: (playing: boolean) => void;
  setTimeSpeed: (speed: 1 | 10 | 100) => void;
  setShowLabels: (show: boolean) => void;
  setShowHabitableZone: (show: boolean) => void;
  setExplorerMode: (mode: ExplorerViewMode) => void;
  setActiveSystemId: (systemId: string) => void;
  warpToStarSystem: (systemId: string) => void;
  setSelectedWorldId: (worldId: string | null) => void;
  setComparePair: (leftId: string, rightId: string) => void;
  setCompareLeftId: (id: string) => void;
  setCompareRightId: (id: string) => void;
}

export const useCosmosStore = create<CosmosState>((set) => ({
  savedWorldIds: loadSavedWorlds(),
  starLogOpen: false,

  isPlaying: true,
  timeSpeed: 10,
  showLabels: true,
  showHabitableZone: true,
  explorerMode: 'solar-system',
  activeSystemId: 'solar-system',
  selectedWorldId: null,

  compareLeftId: 'earth',
  compareRightId: 'trappist-1-e',

  toggleSaveWorld: (id) =>
    set((state) => {
      const exists = state.savedWorldIds.includes(id);
      const next = exists
        ? state.savedWorldIds.filter((item) => item !== id)
        : [id, ...state.savedWorldIds];
      persistSavedWorlds(next);
      return { savedWorldIds: next };
    }),
  setStarLogOpen: (starLogOpen) => set({ starLogOpen }),
  setIsPlaying: (isPlaying) => set({ isPlaying }),
  setTimeSpeed: (timeSpeed) => set({ timeSpeed }),
  setShowLabels: (showLabels) => set({ showLabels }),
  setShowHabitableZone: (showHabitableZone) => set({ showHabitableZone }),
  setExplorerMode: (explorerMode) =>
    set({
      explorerMode,
      selectedWorldId: null,
    }),
  setActiveSystemId: (activeSystemId) => set({ activeSystemId, selectedWorldId: null }),
  warpToStarSystem: (systemId) =>
    set({
      activeSystemId: systemId,
      explorerMode: 'solar-system',
      selectedWorldId: null,
    }),
  setSelectedWorldId: (selectedWorldId) => set({ selectedWorldId }),
  setComparePair: (compareLeftId, compareRightId) => set({ compareLeftId, compareRightId }),
  setCompareLeftId: (compareLeftId) => set({ compareLeftId }),
  setCompareRightId: (compareRightId) => set({ compareRightId }),
}));
