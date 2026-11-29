/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { Compass, ExternalLink } from 'lucide-react';
import { AppSection } from './Navbar';
import { GuideTab } from './TravelGuideModal';

interface FooterProps {
  onSelectSection: (section: AppSection) => void;
  onOpenGuide: (tab: GuideTab) => void;
}

export const Footer: React.FC<FooterProps> = ({ onSelectSection, onOpenGuide }) => {
  const handleNav = (section: AppSection) => {
    onSelectSection(section);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <footer className="bg-slate-900 text-slate-400 pt-8 pb-24 md:pb-8 border-t border-slate-800">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 pb-6 border-b border-slate-800">
          {/* Brand Area */}
          <div className="space-y-2.5">
            <div className="flex items-center gap-2 text-white">
              <div className="w-7 h-7 rounded-lg bg-emerald-600 flex items-center justify-center text-white">
                <Compass className="w-4 h-4" />
              </div>
              <span className="text-base font-bold tracking-tight">Namma Route</span>
            </div>
            <p className="text-xs text-slate-400 max-w-sm leading-relaxed">
              Your Bengaluru travel companion for planning journeys by BMTC bus, Namma Metro, and safe walking routes.
            </p>
          </div>

          {/* App Sections & Guides */}
          <div>
            <h4 className="text-xs font-semibold text-slate-200 uppercase tracking-wider mb-2.5">
              Explore App
            </h4>
            <ul className="grid grid-cols-2 gap-y-2 gap-x-4 text-xs">
              <li>
                <button
                  type="button"
                  onClick={() => handleNav('plan')}
                  className="hover:text-emerald-400 transition-colors cursor-pointer"
                >
                  Plan Journey
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => handleNav('nearby')}
                  className="hover:text-emerald-400 transition-colors cursor-pointer"
                >
                  Nearby Stops
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => handleNav('saved')}
                  className="hover:text-emerald-400 transition-colors cursor-pointer"
                >
                  Saved Places
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => handleNav('history')}
                  className="hover:text-emerald-400 transition-colors cursor-pointer"
                >
                  Travel History
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onOpenGuide('how-to-use')}
                  className="hover:text-emerald-400 transition-colors cursor-pointer"
                >
                  How to Use
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onOpenGuide('transport')}
                  className="hover:text-emerald-400 transition-colors cursor-pointer"
                >
                  Transport Guide
                </button>
              </li>
            </ul>
          </div>

          {/* Official Transit Resources */}
          <div>
            <h4 className="text-xs font-semibold text-slate-200 uppercase tracking-wider mb-2.5">
              Official Transit Resources
            </h4>
            <ul className="space-y-2 text-xs text-slate-400">
              <li>
                <a
                  href="https://mybmtc.karnataka.gov.in/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 hover:text-emerald-400 transition-colors"
                >
                  <span>BMTC (Bus Corporation)</span>
                  <ExternalLink className="w-3 h-3 text-slate-500" />
                </a>
              </li>
              <li>
                <a
                  href="https://english.bmrc.co.in/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 hover:text-emerald-400 transition-colors"
                >
                  <span>BMRCL (Namma Metro)</span>
                  <ExternalLink className="w-3 h-3 text-slate-500" />
                </a>
              </li>
            </ul>
          </div>
        </div>

        {/* Copyright */}
        <div className="pt-4 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500">
          <p>© 2026 Namma Route — Bengaluru Travel Assistant.</p>
        </div>
      </div>
    </footer>
  );
};
