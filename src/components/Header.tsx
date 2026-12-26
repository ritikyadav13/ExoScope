import React from 'react';
import { Menu, X, Search } from 'lucide-react';
import { AppViewMode } from '../store/useWorkbenchStore.ts';

interface HeaderProps {
  currentTab: AppViewMode;
  onSelectTab: (tab: AppViewMode) => void;
  onOpenResolver: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  currentTab,
  onSelectTab,
  onOpenResolver,
}) => {
  const [mobileMenuOpen, setMobileMenuOpen] = React.useState(false);

  const navItems: { id: AppViewMode; label: string }[] = [
    { id: 'discovery', label: 'Discovery' },
    { id: 'workbench', label: 'Vetting Workbench' },
    { id: 'habitability', label: '3D Habitability' },
    { id: 'catalog', label: 'Live Catalog' },
  ];

  return (
    <header className="sticky top-0 z-40 bg-[#060911]/95 border-b border-[rgba(148,163,184,0.14)]">
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between gap-6 h-14">
          {/* Zone 1: Single wordmark */}
          <button
            type="button"
            onClick={() => onSelectTab('discovery')}
            style={{ fontFamily: 'var(--font-display)' }}
            className="text-lg font-bold tracking-[-0.03em] text-[#F8FAFC] hover:text-[#38BDF8] transition-colors whitespace-nowrap shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#38BDF8] rounded px-1 cursor-pointer"
          >
            ExoScope
          </button>

          {/* Zone 2: Clean single-line text navigation links */}
          <nav aria-label="Primary workspaces" className="hidden md:flex items-center gap-7 text-sm font-medium">
            {navItems.map((item) => {
              const isActive = currentTab === item.id;
              return (
                <button
                  type="button"
                  key={item.id}
                  onClick={() => onSelectTab(item.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`relative py-4 whitespace-nowrap shrink-0 transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#38BDF8] rounded-sm ${
                    isActive
                      ? 'text-[#F8FAFC] font-semibold'
                      : 'text-[#94A3B8] hover:text-[#F8FAFC]'
                  }`}
                >
                  {item.label}
                  {isActive && (
                    <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-[#38BDF8]" />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: 1 primary action (Command-Bar Target Resolver) */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onOpenResolver}
              className="inline-flex items-center gap-2 px-3.5 py-1.5 text-xs font-medium text-[#F8FAFC] bg-[#0D1320] hover:bg-[#162033] border border-[rgba(148,163,184,0.16)] hover:border-[rgba(56,189,248,0.45)] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#38BDF8]"
            >
              <Search className="w-3.5 h-3.5 text-[#38BDF8]" />
              <span>Resolve Target</span>
              <kbd className="hidden sm:inline-block ml-1 text-[10px] font-mono text-[#94A3B8]">⌘K</kbd>
            </button>

            <button
              type="button"
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="md:hidden p-2 rounded-lg text-[#94A3B8] hover:text-white hover:bg-[#0D1320] cursor-pointer"
              aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="md:hidden px-4 py-3 border-t border-[rgba(148,163,184,0.14)] bg-[#060911] space-y-1">
          {navItems.map((item) => (
            <button
              type="button"
              key={item.id}
              onClick={() => {
                onSelectTab(item.id);
                setMobileMenuOpen(false);
              }}
              className={`w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer ${
                currentTab === item.id
                  ? 'bg-[#0D1320] text-[#38BDF8]'
                  : 'text-[#94A3B8] hover:text-white hover:bg-[#0D1320]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      )}
    </header>
  );
};
