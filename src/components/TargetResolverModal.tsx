import React, { useEffect, useRef, useState } from 'react';
import { Search, X, ArrowRight, AlertTriangle } from 'lucide-react';
import { TargetSummary } from '../types.ts';
import { resolveTargetsV2 } from '../services/exoscopeApi.ts';

interface TargetResolverModalProps {
  open: boolean;
  onClose: () => void;
  onSelectTarget: (target: TargetSummary) => void;
}

export const TargetResolverModal: React.FC<TargetResolverModalProps> = ({
  open,
  onClose,
  onSelectTarget,
}) => {
  const [query, setQuery] = useState('');
  const [activeList, setActiveList] = useState<'search' | 'queue'>('search');
  const [matches, setMatches] = useState<TargetSummary[]>([]);
  const [queue, setQueue] = useState<TargetSummary[]>([]);
  const [loading, setLoading] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setTimeout(() => inputRef.current?.focus(), 30);
    setLoading(true);
    resolveTargetsV2(query, 12)
      .then((res) => {
        setMatches(res.matches);
        setQueue(res.needs_vetting_queue);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [open, query]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const displayed = activeList === 'queue' ? queue : matches;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Command-Bar Target Resolver"
      className="fixed inset-0 z-50 flex items-start justify-center pt-16 sm:pt-24 px-4 bg-[#060911]/82"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-2xl rounded-xl obs-glass shadow-2xl overflow-hidden">
        {/* Search Input Row */}
        <div className="flex items-center gap-3 px-4 py-3.5 border-b border-[rgba(148,163,184,0.14)]">
          <Search className="w-4 h-4 text-[#38BDF8] shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActiveList('search');
            }}
            placeholder="Search by planet (TOI-700 d, Grazing EB), TIC/KIC ID, or RA/Dec..."
            aria-label="Search exoplanet targets by name, TIC ID, or sky coordinates"
            className="flex-1 bg-transparent text-sm text-[#F8FAFC] placeholder-[#64748B] focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close target resolver"
            className="p-1 text-[#94A3B8] hover:text-white rounded cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Mode Switcher */}
        <div className="flex items-center justify-between px-4 py-2 border-b border-[rgba(148,163,184,0.14)] bg-[#060911]/70 text-xs">
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setActiveList('search')}
              className={`px-2.5 py-1 rounded-md font-medium transition-colors cursor-pointer ${
                activeList === 'search'
                  ? 'bg-[#162033] text-[#38BDF8]'
                  : 'text-[#94A3B8] hover:text-white'
              }`}
            >
              Resolved Targets ({matches.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveList('queue')}
              className={`px-2.5 py-1 rounded-md font-medium transition-colors cursor-pointer ${
                activeList === 'queue'
                  ? 'bg-[#162033] text-[#F59E0B]'
                  : 'text-[#94A3B8] hover:text-white'
              }`}
            >
              Unvetted TESS Candidates ({queue.length})
            </button>
          </div>
          <span className="font-mono text-[11px] text-[#64748B]">NASA TAP · Gaia DR3</span>
        </div>

        {/* Results List */}
        <div className="max-h-96 overflow-y-auto divide-y divide-[rgba(148,163,184,0.1)]">
          {loading && displayed.length === 0 && (
            <div className="px-4 py-8 text-center text-xs font-mono text-[#94A3B8]">
              Querying NASA Exoplanet Archive &amp; TIC index...
            </div>
          )}

          {!loading && displayed.length === 0 && (
            <div className="px-4 py-8 text-center text-xs text-[#94A3B8]">
              No targets matched &ldquo;{query}&rdquo;. Try a planet name (e.g. TOI-700 d), TIC ID (e.g. TIC 307210830), or coordinates.
            </div>
          )}

          {displayed.map((t) => (
            <button
              type="button"
              key={`${t.tic_id}-${t.target_name}`}
              onClick={() => {
                onSelectTarget(t);
                onClose();
              }}
              onMouseMove={(e) => {
                const rect = e.currentTarget.getBoundingClientRect();
                e.currentTarget.style.setProperty('--spot-x', `${e.clientX - rect.left}px`);
                e.currentTarget.style.setProperty('--spot-y', `${e.clientY - rect.top}px`);
              }}
              className="spotlight-surface w-full px-4 py-3 text-left hover:bg-[#162033]/75 transition-colors flex items-center justify-between gap-4 cursor-pointer group"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2 text-sm">
                  <span className="font-semibold text-[#F8FAFC] group-hover:text-[#38BDF8] truncate">
                    {t.target_name}
                  </span>
                  <span className="font-mono text-xs text-[#94A3B8] tabular-nums">{t.tic_id}</span>
                  {(t.gaia_ruwe_alert || t.gaia_ruwe >= 1.4) && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-mono text-[#F43F5E] tabular-nums">
                      <AlertTriangle className="w-3 h-3" />
                      RUWE {t.gaia_ruwe.toFixed(2)}
                    </span>
                  )}
                </div>
                <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs font-mono text-[#94A3B8] tabular-nums">
                  <span
                    className={
                      t.disposition === 'FP' || t.disposition === 'FA'
                        ? 'text-[#F43F5E]'
                        : t.disposition === 'PC'
                          ? 'text-[#F59E0B]'
                          : 'text-[#10B981]'
                    }
                  >
                    {t.disposition}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>P = {t.orbital_period.toFixed(2)} d</span>
                  <span aria-hidden="true">·</span>
                  <span>Rp = {t.planet_radius_re.toFixed(2)} R⊕</span>
                  <span aria-hidden="true">·</span>
                  <span>Teff = {t.star_teff_k} K</span>
                  {t.cached && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="text-[#38BDF8]">Cached</span>
                    </>
                  )}
                </div>
              </div>
              <ArrowRight className="w-4 h-4 text-[#64748B] group-hover:text-[#38BDF8] shrink-0" />
            </button>
          ))}
        </div>

        {/* Footer Hints */}
        <div className="px-4 py-2 bg-[#060911]/90 border-t border-[rgba(148,163,184,0.14)] flex items-center justify-between text-[11px] font-mono text-[#64748B]">
          <span>Click any target to launch async SSE vetting pipeline</span>
          <span>ESC to close</span>
        </div>
      </div>
    </div>
  );
};
