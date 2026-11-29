/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useRef, useEffect } from 'react';
import {
  Compass,
  Navigation,
  Radar,
  Bookmark,
  History,
  HelpCircle,
  BookOpen,
  Bus,
  Key,
  ChevronDown,
} from 'lucide-react';
import { GuideTab } from './TravelGuideModal';

export type AppSection = 'plan' | 'nearby' | 'saved' | 'history';

interface NavbarProps {
  activeSection: AppSection;
  onSelectSection: (section: AppSection) => void;
  onOpenGuide: (tab: GuideTab) => void;
  onOpenMapsConfig: () => void;
  isNavigating?: boolean;
  savedCount?: number;
  historyCount?: number;
  nearbyCount?: number;
}

export const Navbar: React.FC<NavbarProps> = ({
  activeSection,
  onSelectSection,
  onOpenGuide,
  onOpenMapsConfig,
  isNavigating = false,
  savedCount = 0,
  historyCount = 0,
  nearbyCount = 0,
}) => {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  const navItems: {
    id: AppSection;
    label: string;
    mobileLabel: string;
    Icon: React.FC<{ className?: string }>;
    badge?: number;
  }[] = [
    { id: 'plan', label: 'Plan Journey', mobileLabel: 'Plan', Icon: Navigation },
    { id: 'nearby', label: 'Nearby', mobileLabel: 'Nearby', Icon: Radar, badge: nearbyCount },
    { id: 'saved', label: 'Saved Places', mobileLabel: 'Saved', Icon: Bookmark, badge: savedCount },
    { id: 'history', label: 'Travel History', mobileLabel: 'History', Icon: History, badge: historyCount },
  ];

  return (
    <>
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-14 flex items-center justify-between gap-4">
          {/* Zone 1: Brand Identity */}
          <button
            type="button"
            onClick={() => onSelectSection('plan')}
            className="flex items-center gap-2.5 text-slate-900 whitespace-nowrap shrink-0 group focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 rounded-lg cursor-pointer text-left"
          >
            <div className="w-8 h-8 rounded-lg bg-emerald-600 flex items-center justify-center text-white shadow-2xs transition-transform group-hover:scale-105">
              <Compass className="w-4.5 h-4.5" strokeWidth={2.2} />
            </div>
            <div className="flex flex-col">
              <span className="text-base font-bold tracking-tight text-slate-900 leading-none">
                Namma Route
              </span>
              <span className="text-[10px] font-medium text-emerald-700 tracking-wide mt-0.5">
                Bengaluru Travel Assistant
              </span>
            </div>
          </button>

          {/* Zone 2: 4 Primary App Destinations (Desktop) */}
          <nav
            className="hidden md:flex items-center gap-1 bg-slate-100/80 p-1 rounded-xl border border-slate-200/80"
            aria-label="Primary Navigation"
          >
            {navItems.map(({ id, label, Icon, badge }) => {
              const isActive = activeSection === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => onSelectSection(id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`nr-btn inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 cursor-pointer ${
                    isActive
                      ? 'bg-white text-emerald-800 shadow-2xs font-bold'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
                  }`}
                >
                  <Icon className={`w-3.5 h-3.5 ${isActive ? 'text-emerald-600' : 'text-slate-500'}`} />
                  <span>{label}</span>
                  {id === 'plan' && isNavigating && (
                    <span
                      className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"
                      title="Live Journey Active"
                    />
                  )}
                  {badge !== undefined && badge > 0 && id !== 'plan' && (
                    <span
                      className={`nr-tabular text-[10px] px-1.5 py-0.2 rounded-md font-bold ${
                        isActive ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200/80 text-slate-600'
                      }`}
                    >
                      {badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Compact Secondary Menu (Help, Transport Guide, Maps Config) */}
          <div className="relative shrink-0" ref={menuRef}>
            <button
              type="button"
              onClick={() => setMenuOpen((prev) => !prev)}
              aria-expanded={menuOpen}
              aria-haspopup="menu"
              className="nr-btn inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 cursor-pointer"
            >
              <HelpCircle className="w-3.5 h-3.5 text-emerald-600" />
              <span>Guide</span>
              <ChevronDown className={`w-3.5 h-3.5 text-slate-400 transition-transform ${menuOpen ? 'rotate-180' : ''}`} />
            </button>

            {menuOpen && (
              <div
                role="menu"
                className="absolute right-0 mt-1.5 w-56 bg-white rounded-xl border border-slate-200 shadow-lg py-1.5 z-50"
              >
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    onOpenGuide('how-to-use');
                  }}
                  className="w-full text-left px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 hover:text-emerald-800 flex items-center gap-2.5 cursor-pointer"
                >
                  <BookOpen className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>How to Use Namma Route</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    onOpenGuide('transport');
                  }}
                  className="w-full text-left px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 hover:text-emerald-800 flex items-center gap-2.5 cursor-pointer"
                >
                  <Bus className="w-4 h-4 text-blue-600 shrink-0" />
                  <span>Bengaluru Transport Guide</span>
                </button>
                <div className="my-1 border-t border-slate-100" />
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    onOpenMapsConfig();
                  }}
                  className="w-full text-left px-3.5 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50 hover:text-slate-900 flex items-center gap-2.5 cursor-pointer"
                >
                  <Key className="w-4 h-4 text-slate-500 shrink-0" />
                  <span>Maps Setup &amp; API Status</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Mobile Bottom Tab Bar (Single-row 4-destination navigation under 15% aggregate height) */}
      <nav
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200"
        aria-label="Mobile Navigation"
      >
        <div className="grid grid-cols-4 h-16 items-center">
          {navItems.map(({ id, mobileLabel, Icon }) => {
            const isActive = activeSection === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => onSelectSection(id)}
                aria-current={isActive ? 'page' : undefined}
                className={`min-h-[44px] h-full flex flex-col items-center justify-center gap-1 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 cursor-pointer transition-colors ${
                  isActive ? 'text-emerald-700 font-bold' : 'text-slate-500 hover:text-slate-800 font-medium'
                }`}
              >
                <div className="relative">
                  <Icon className={`w-5 h-5 ${isActive ? 'text-emerald-600' : 'text-slate-500'}`} />
                  {id === 'plan' && isNavigating && (
                    <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse absolute -top-0.5 -right-1.5" />
                  )}
                </div>
                <span className="text-[11px] leading-none tracking-tight">{mobileLabel}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </>
  );
};
