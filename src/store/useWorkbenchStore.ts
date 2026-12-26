/**
 * ExoScope v2 Global Zustand Store
 * Synchronizes cross-chart Linked Brushing state, active workspace mode,
 * diagnostic tab selection, collapsible inspector rail, and telemetry connectivity mode.
 */

import { create } from 'zustand';
import { RefoldResult, VettingAnalysisPayload } from '../types.ts';

export type AppViewMode = 'discovery' | 'workbench' | 'habitability' | 'catalog';
export type FluxChannelMode = 'pdcsap' | 'sap' | 'detrended';
export type DiagnosticTab = 'odd_even' | 'secondary' | 'tpf';
export type TelemetryMode = 'live' | 'simulated';
export type OrreryCameraPreset = 'edge_on' | 'top_down' | 'scale_earth';

interface WorkbenchState {
  viewMode: AppViewMode;
  activeTargetId: string;
  habitabilityPlanet: string;
  resolverOpen: boolean;

  // Linked Brushing & Photometry State
  fluxMode: FluxChannelMode;
  periodogramMode: 'tls' | 'bls';
  detrendWindowMult: number;
  diagnosticTab: DiagnosticTab;

  // Synchronized Payload & Active Fold (updated live on periodogram click!)
  payload: VettingAnalysisPayload | null;
  activeFold: RefoldResult | null;
  refoldMs: number | null;
  refolding: boolean;

  // Inspector Rail & 3D Orrery Controls
  inspectorCollapsed: boolean;
  orreryFullscreen: boolean;
  orreryPreset: OrreryCameraPreset;

  // Telemetry connectivity indicator
  telemetryMode: TelemetryMode;

  // Actions
  setViewMode: (mode: AppViewMode) => void;
  setActiveTargetId: (id: string) => void;
  setHabitabilityPlanet: (name: string) => void;
  setResolverOpen: (open: boolean) => void;
  openTargetInWorkbench: (id: string) => void;
  setFluxMode: (mode: FluxChannelMode) => void;
  setPeriodogramMode: (mode: 'tls' | 'bls') => void;
  setDetrendWindowMult: (mult: number) => void;
  setDiagnosticTab: (tab: DiagnosticTab) => void;
  setPayload: (payload: VettingAnalysisPayload | null) => void;
  setActiveFold: (fold: RefoldResult | null, computeMs?: number | null) => void;
  setRefolding: (val: boolean) => void;
  setInspectorCollapsed: (collapsed: boolean) => void;
  setOrreryFullscreen: (open: boolean) => void;
  setOrreryPreset: (preset: OrreryCameraPreset) => void;
  setTelemetryMode: (mode: TelemetryMode) => void;
}

function getInitialViewMode(): AppViewMode {
  if (typeof window !== 'undefined') {
    const sp = new URLSearchParams(window.location.search);
    if (sp.get('autostart') === '1' || sp.get('view') === 'workbench') return 'workbench';
    if (sp.get('view') === 'habitability') return 'habitability';
    if (sp.get('view') === 'catalog') return 'catalog';
  }
  return 'discovery';
}

export const useWorkbenchStore = create<WorkbenchState>((set) => ({
  viewMode: getInitialViewMode(),
  activeTargetId: 'TOI-700 d',
  habitabilityPlanet: 'TOI-700 d',
  resolverOpen: false,

  fluxMode: 'pdcsap',
  periodogramMode: 'tls',
  detrendWindowMult: 3.0,
  diagnosticTab: 'odd_even',

  payload: null,
  activeFold: null,
  refoldMs: null,
  refolding: false,

  inspectorCollapsed: false,
  orreryFullscreen: false,
  orreryPreset: 'edge_on',

  telemetryMode: 'live',

  setViewMode: (viewMode) => set({ viewMode }),
  setActiveTargetId: (activeTargetId) => set({ activeTargetId }),
  setHabitabilityPlanet: (habitabilityPlanet) => set({ habitabilityPlanet }),
  setResolverOpen: (resolverOpen) => set({ resolverOpen }),
  openTargetInWorkbench: (id) =>
    set({
      activeTargetId: id,
      habitabilityPlanet: id,
      viewMode: 'workbench',
      resolverOpen: false,
    }),
  setFluxMode: (fluxMode) => set({ fluxMode }),
  setPeriodogramMode: (periodogramMode) => set({ periodogramMode }),
  setDetrendWindowMult: (detrendWindowMult) => set({ detrendWindowMult }),
  setDiagnosticTab: (diagnosticTab) => set({ diagnosticTab }),
  setPayload: (payload) =>
    set({
      payload,
      activeFold: payload?.active_fold ?? null,
      refoldMs: null,
    }),
  setActiveFold: (activeFold, refoldMs = null) => set({ activeFold, refoldMs }),
  setRefolding: (refolding) => set({ refolding }),
  setInspectorCollapsed: (inspectorCollapsed) => set({ inspectorCollapsed }),
  setOrreryFullscreen: (orreryFullscreen) => set({ orreryFullscreen }),
  setOrreryPreset: (orreryPreset) => set({ orreryPreset }),
  setTelemetryMode: (telemetryMode) => set({ telemetryMode }),
}));
