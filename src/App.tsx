/**
 * ExoScope Root Router & Shell (`App.tsx`)
 * Connects all interactive cosmic pages with the persistent Top Command & Smart Search Navbar.
 */

import React, { useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { TopSearchNavbar } from './components/layout/TopSearchNavbar.tsx';
import { LandingPage } from './pages/LandingPage.tsx';
import { SolarSystemExplorer } from './pages/SolarSystemExplorer.tsx';
import { LifeWorldsPage } from './pages/LifeWorldsPage.tsx';
import { PlanetSpacePage } from './pages/PlanetSpacePage.tsx';
import { ExoplanetTrackerPage } from './pages/ExoplanetTrackerPage.tsx';
import { CompareWorldsPage } from './pages/CompareWorldsPage.tsx';

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, [pathname]);
  return null;
}

const AppShell: React.FC = () => {
  const { pathname } = useLocation();
  const isFullViewport3D = pathname === '/solar-system';
  const isPlanetSpace = pathname.startsWith('/planet/');

  return (
    <div
      className={`${
        isPlanetSpace ? 'bg-[#000000]' : 'cosmic-canvas'
      } min-h-screen flex flex-col text-slate-50`}
    >
      <ScrollToTop />
      <TopSearchNavbar />

      <main className="flex-1">
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/solar-system" element={<SolarSystemExplorer />} />
          <Route path="/life" element={<LifeWorldsPage />} />
          <Route path="/tracker" element={<ExoplanetTrackerPage />} />
          <Route path="/compare" element={<CompareWorldsPage />} />
          <Route path="/planet/:id" element={<PlanetSpacePage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>

      {!isFullViewport3D && (
        <footer
          className={`border-t border-white/10 py-8 mt-auto ${
            isPlanetSpace ? 'bg-[#000000]' : 'bg-[#05070E]/90'
          }`}
        >
          <div className="max-w-[1380px] mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500">
            <div className="font-display font-semibold tracking-[0.14em] text-slate-300">
              EXOSCOPE
            </div>
            <p className="text-center sm:text-right">
              Real Solar System & confirmed exoplanet data inspired by NASA Exoplanet Archive, TESS,
              Kepler & JWST discoveries.
            </p>
          </div>
        </footer>
      )}
    </div>
  );
};

export default function App() {
  return (
    <BrowserRouter>
      <AppShell />
    </BrowserRouter>
  );
}
