/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { X, Compass, BookOpen, Bus, Train, Footprints, MapPin, Layers, Navigation, ArrowRight } from 'lucide-react';

export type GuideTab = 'how-to-use' | 'transport';

interface TravelGuideModalProps {
  isOpen: boolean;
  initialTab?: GuideTab;
  onClose: () => void;
  onPlanJourney?: () => void;
}

const GUIDE_STEPS = [
  {
    num: 1,
    title: 'Enter Your Locations',
    desc: 'Enter your starting point (or tap Use GPS) and your Bengaluru destination. Use Swap anytime to reverse.',
    tag: 'Origin & destination',
    Icon: MapPin,
  },
  {
    num: 2,
    title: 'Choose Your Route',
    desc: 'Compare real BMTC bus, Namma Metro, combined Bus + Metro, and direct walking options sorted by speed, transfers, walking, or fare.',
    tag: 'Compare travel options',
    Icon: Layers,
  },
  {
    num: 3,
    title: 'Inspect Route Details',
    desc: 'Expand a route to verify boarding and getting-down stops, stop counts, walking connections, and pedestrian crossing advisories.',
    tag: 'Stops & walking safety',
    Icon: Navigation,
  },
  {
    num: 4,
    title: 'Start Live Journey',
    desc: 'Tap Start Journey to track your live GPS position on the map, enable Get-Down Alerts, and step through turn-by-turn or Street View guidance.',
    tag: 'Live GPS & Street View',
    Icon: Compass,
  },
];

export const TravelGuideModal: React.FC<TravelGuideModalProps> = ({
  isOpen,
  initialTab = 'how-to-use',
  onClose,
  onPlanJourney,
}) => {
  const [activeTab, setActiveTab] = useState<GuideTab>(initialTab);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab, isOpen]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="travel-guide-title"
    >
      <div className="bg-white rounded-2xl max-w-2xl w-full border border-slate-200 shadow-2xl overflow-hidden flex flex-col max-h-[88vh]">
        {/* Header */}
        <div className="px-5 sm:px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-3 bg-slate-50">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
              <BookOpen className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 id="travel-guide-title" className="font-bold text-slate-900 text-base truncate">
                Namma Route Travel Guide
              </h2>
              <p className="text-xs text-slate-500 truncate">
                Quick guide to navigating Bengaluru public transport
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 cursor-pointer"
            aria-label="Close travel guide"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Segmented Tabs */}
        <div className="px-5 sm:px-6 pt-3 pb-2 border-b border-slate-100 bg-white">
          <div className="inline-flex p-1 bg-slate-100 rounded-xl border border-slate-200/80 text-xs font-semibold">
            <button
              type="button"
              onClick={() => setActiveTab('how-to-use')}
              className={`px-3.5 py-1.5 rounded-lg transition-all cursor-pointer ${
                activeTab === 'how-to-use'
                  ? 'bg-white text-emerald-800 shadow-2xs font-bold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              How to Use Namma Route
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('transport')}
              className={`px-3.5 py-1.5 rounded-lg transition-all cursor-pointer ${
                activeTab === 'transport'
                  ? 'bg-white text-emerald-800 shadow-2xs font-bold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Bengaluru Public Transport
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-5 sm:p-6 overflow-y-auto space-y-4">
          {activeTab === 'how-to-use' ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {GUIDE_STEPS.map(({ num, title, desc, tag, Icon }) => (
                <div
                  key={num}
                  className="p-4 rounded-xl border border-slate-200 bg-slate-50/60 flex flex-col justify-between gap-3"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-2.5">
                      <span className="w-7 h-7 rounded-lg bg-emerald-600 text-white font-bold text-xs flex items-center justify-center">
                        {num}
                      </span>
                      <span className="text-[11px] font-medium text-emerald-700 inline-flex items-center gap-1">
                        <Icon className="w-3.5 h-3.5" />
                        <span>{tag}</span>
                      </span>
                    </div>
                    <h3 className="font-bold text-slate-900 text-sm mb-1">{title}</h3>
                    <p className="text-xs text-slate-600 leading-relaxed">{desc}</p>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="space-y-3">
              <div className="p-4 rounded-xl border border-slate-200 bg-white flex items-start gap-3.5">
                <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 ring-1 ring-blue-100 flex items-center justify-center shrink-0">
                  <Bus className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-slate-900 text-sm">BMTC Bus (Blue on Map)</h3>
                  <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                    Explore city bus services for local and longer journeys across Bengaluru arterial roads and TTMC hubs.
                  </p>
                </div>
              </div>

              <div className="p-4 rounded-xl border border-slate-200 bg-white flex items-start gap-3.5">
                <div className="w-10 h-10 rounded-xl bg-purple-50 text-purple-600 ring-1 ring-purple-100 flex items-center justify-center shrink-0">
                  <Train className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-slate-900 text-sm">Namma Metro (Purple on Map)</h3>
                  <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                    Travel quickly between connected BMRCL metro stations across Bengaluru, or combine Metro with BMTC feeder buses.
                  </p>
                </div>
              </div>

              <div className="p-4 rounded-xl border border-slate-200 bg-white flex items-start gap-3.5">
                <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 ring-1 ring-emerald-100 flex items-center justify-center shrink-0">
                  <Footprints className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-slate-900 text-sm">Walking Connections (Slate on Map)</h3>
                  <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                    First-mile, transfer, and last-mile pedestrian pathways connecting you safely to stops and stations, highlighting mapped crossings where available.
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 sm:px-6 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between gap-3">
          <span className="text-xs text-slate-500">Namma Route · Bengaluru Travel Assistant</span>
          <div className="flex items-center gap-2">
            {onPlanJourney && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onPlanJourney();
                }}
                className="nr-btn inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg cursor-pointer"
              >
                <span>Plan a Journey</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="nr-btn px-3.5 py-2 text-xs font-semibold bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 rounded-lg cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
