/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import {
  Compass,
  Footprints,
  Bus,
  Train,
  Play,
  Pause,
  RotateCcw,
  Navigation,
  Crosshair,
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  X,
  MapPin,
  Clock,
  ShieldCheck,
  CornerUpLeft,
  CornerUpRight,
  ArrowUp,
  ExternalLink,
} from 'lucide-react';
import { ManeuverType, ManeuverDetails } from '../utils/navigationGuidance';
import { LiveLocation, TrackingStatus, OffRouteInfo } from '../utils/useLiveJourneyTracking';
import { formatDistance, formatDuration } from '../utils/format';

interface BottomNavigationPanelProps {
  trackingStatus: TrackingStatus;
  userLocation: LiveLocation | null;
  statusMessage: string | null;
  autoRecenter: boolean;
  activeStepIndex: number;
  totalSteps: number;
  distanceTravelledMeters: number;
  totalDistanceMeters: number;
  remainingDistanceMeters: number;
  progressPercent: number;
  currentManeuver: ManeuverDetails | null;
  nextManeuver: ManeuverDetails | null;
  offRouteInfo: OffRouteInfo;
  transportNotice: string;
  transportMode: 'WALK' | 'BUS' | 'METRO' | null;
  onPause: () => void;
  onResume: () => void;
  onEndJourney: () => void;
  onRecenter: () => void;
  onPrevStep: () => void;
  onNextStep: () => void;
  onOpenGoogleMaps?: () => void;
}

function renderManeuverIcon(type?: ManeuverType, className = 'w-5 h-5') {
  switch (type) {
    case 'turn_left':
    case 'slight_left':
      return <CornerUpLeft className={className} />;
    case 'turn_right':
    case 'slight_right':
      return <CornerUpRight className={className} />;
    case 'straight':
      return <ArrowUp className={className} />;
    case 'board_metro':
      return <Train className={className} />;
    case 'board_bus':
      return <Bus className={className} />;
    case 'arrive':
      return <MapPin className={className} />;
    default:
      return <Footprints className={className} />;
  }
}

export const BottomNavigationPanel: React.FC<BottomNavigationPanelProps> = ({
  trackingStatus,
  userLocation,
  statusMessage,
  autoRecenter,
  activeStepIndex,
  totalSteps,
  distanceTravelledMeters,
  totalDistanceMeters,
  remainingDistanceMeters,
  progressPercent,
  currentManeuver,
  nextManeuver,
  offRouteInfo,
  transportNotice,
  transportMode,
  onPause,
  onResume,
  onEndJourney,
  onRecenter,
  onPrevStep,
  onNextStep,
  onOpenGoogleMaps,
}) => {
  const isTracking = trackingStatus === 'tracking';
  const isPaused = trackingStatus === 'paused';

  return (
    <div className="w-full bg-slate-900/95 backdrop-blur-md text-white rounded-2xl border border-slate-700/80 shadow-2xl p-4 sm:p-5 space-y-3.5 z-20 transition-all">
      {/* Top Banner: Off-Route Warning or GPS Status */}
      {offRouteInfo.isOffRoute ? (
        <div className="flex items-center justify-between gap-2.5 px-3 py-2 bg-amber-500/20 border border-amber-500/40 rounded-xl text-amber-200 text-xs font-semibold animate-pulse">
          <div className="flex items-center gap-2 min-w-0">
            <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
            <span className="truncate">
              Off-route warning: You are ~{offRouteInfo.distanceMeters}m from planned path. Rejoin corridor.
            </span>
          </div>
          <button
            type="button"
            onClick={onRecenter}
            className="px-2 py-0.5 bg-amber-500 text-slate-950 rounded text-[11px] font-bold shrink-0 hover:bg-amber-400 cursor-pointer"
          >
            Locate
          </button>
        </div>
      ) : trackingStatus === 'denied' || trackingStatus === 'unavailable' ? (
        <div className="flex items-center gap-2 px-3 py-2 bg-rose-500/20 border border-rose-500/40 rounded-xl text-rose-200 text-xs font-semibold">
          <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
          <span className="truncate">{statusMessage || 'GPS location unavailable. Step manually.'}</span>
        </div>
      ) : null}

      {/* Primary Maneuver Guidance Row */}
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0 flex-1">
          {/* Turn / Mode Icon Container */}
          <div
            className={`w-11 h-11 sm:w-12 sm:h-12 rounded-xl flex items-center justify-center shrink-0 shadow-md ${
              transportMode === 'METRO'
                ? 'bg-purple-600 text-white'
                : transportMode === 'BUS'
                ? 'bg-blue-600 text-white'
                : 'bg-emerald-600 text-white'
            }`}
          >
            {renderManeuverIcon(currentManeuver?.type, 'w-6 h-6 stroke-[2.5]')}
          </div>

          {/* Action Instruction & Subtitle */}
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 mb-0.5 flex-wrap">
              {currentManeuver?.distanceToTurnText && (
                <span className="text-xs font-bold text-emerald-400 uppercase tracking-wide">
                  in {currentManeuver.distanceToTurnText}
                </span>
              )}
              <span className="text-slate-500 text-xs hidden sm:inline">·</span>
              <span
                className={`text-[10px] font-bold px-2 py-0.5 rounded uppercase tracking-wider ${
                  transportMode === 'METRO'
                    ? 'bg-purple-950 text-purple-300 border border-purple-700/60'
                    : transportMode === 'BUS'
                    ? 'bg-blue-950 text-blue-300 border border-blue-700/60'
                    : 'bg-slate-800 text-emerald-300 border border-slate-700'
                }`}
              >
                {transportMode === 'METRO'
                  ? 'Namma Metro'
                  : transportMode === 'BUS'
                  ? 'BMTC Bus'
                  : 'Walking'}
              </span>
              <span className="text-[11px] text-slate-400">
                Step {activeStepIndex + 1} of {totalSteps}
              </span>
            </div>

            <h4 className="text-sm sm:text-base font-bold text-white leading-snug line-clamp-2">
              {currentManeuver?.actionTitle || 'Follow planned route path'}
            </h4>

            {currentManeuver?.subTitle && (
              <p className="text-xs text-slate-300 mt-0.5 line-clamp-1 font-medium">
                {currentManeuver.subTitle}
              </p>
            )}
          </div>
        </div>

        {/* Stepper controls (Prev / Next) */}
        <div className="flex items-center gap-1.5 shrink-0 self-center">
          <button
            type="button"
            onClick={onPrevStep}
            disabled={activeStepIndex === 0}
            className={`p-1.5 rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${
              activeStepIndex === 0
                ? 'bg-slate-800/40 text-slate-600 border-slate-800 cursor-not-allowed'
                : 'bg-slate-800 hover:bg-slate-700 text-slate-200 border-slate-700'
            }`}
            title="Previous step"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onNextStep}
            disabled={activeStepIndex >= totalSteps - 1}
            className={`p-1.5 rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${
              activeStepIndex >= totalSteps - 1
                ? 'bg-slate-800/40 text-slate-600 border-slate-800 cursor-not-allowed'
                : 'bg-slate-800 hover:bg-slate-700 text-slate-200 border-slate-700'
            }`}
            title="Next step"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Progress Bar */}
      <div className="space-y-1">
        <div className="flex items-center justify-between text-[11px] text-slate-400 font-medium">
          <span>Journey Progress</span>
          <span className="font-bold text-white">{progressPercent}%</span>
        </div>
        <div className="w-full h-2 bg-slate-800 rounded-full overflow-hidden border border-slate-700/50">
          <div
            className="h-full bg-linear-to-r from-emerald-500 via-teal-400 to-cyan-400 rounded-full transition-all duration-500 ease-out"
            style={{ width: `${Math.max(4, Math.min(100, progressPercent))}%` }}
          />
        </div>
      </div>

      {/* 4-Item Live Metrics Grid (Requirement 3) */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
        {/* Metric 1: Distance Travelled */}
        <div className="bg-slate-800/70 p-2.5 rounded-xl border border-slate-700/60">
          <span className="text-[10px] text-slate-400 uppercase tracking-wider block font-semibold">
            Travelled
          </span>
          <span className="text-xs sm:text-sm font-bold text-emerald-400">
            {formatDistance(distanceTravelledMeters)}
          </span>
        </div>

        {/* Metric 2: Remaining Distance */}
        <div className="bg-slate-800/70 p-2.5 rounded-xl border border-slate-700/60">
          <span className="text-[10px] text-slate-400 uppercase tracking-wider block font-semibold">
            Remaining
          </span>
          <span className="text-xs sm:text-sm font-bold text-cyan-400">
            {formatDistance(remainingDistanceMeters)}
          </span>
        </div>

        {/* Metric 3: Total Distance */}
        <div className="bg-slate-800/70 p-2.5 rounded-xl border border-slate-700/60">
          <span className="text-[10px] text-slate-400 uppercase tracking-wider block font-semibold">
            Total Route
          </span>
          <span className="text-xs sm:text-sm font-bold text-slate-200">
            {formatDistance(totalDistanceMeters)}
          </span>
        </div>

        {/* Metric 4: GPS Accuracy / Status */}
        <div className="bg-slate-800/70 p-2.5 rounded-xl border border-slate-700/60">
          <span className="text-[10px] text-slate-400 uppercase tracking-wider block font-semibold">
            GPS Status
          </span>
          <div className="flex items-center gap-1.5 mt-0.5 truncate">
            <span
              className={`w-2 h-2 rounded-full shrink-0 ${
                isTracking ? 'bg-blue-400 animate-pulse' : isPaused ? 'bg-amber-400' : 'bg-slate-500'
              }`}
            />
            <span className="text-xs font-bold text-white truncate">
              {isTracking
                ? userLocation
                  ? `±${userLocation.accuracy}m`
                  : 'Acquiring...'
                : isPaused
                ? 'Paused'
                : 'Standby'}
            </span>
          </div>
        </div>
      </div>

      {/* Transport-Specific Notice (Requirement 5) */}
      {transportNotice && (
        <div className="text-[11px] text-slate-400 bg-slate-800/50 px-3 py-1.5 rounded-lg border border-slate-700/40 flex items-center gap-2">
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
          <span className="leading-tight">{transportNotice}</span>
        </div>
      )}

      {/* Live Journey Action Controls Row (Requirement 6) */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-800">
        <div className="flex items-center gap-2">
          {/* Pause / Resume Button */}
          {isTracking ? (
            <button
              type="button"
              onClick={onPause}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-amber-300 rounded-xl text-xs font-bold border border-slate-700 transition-colors cursor-pointer"
            >
              <Pause className="w-3.5 h-3.5 fill-amber-300" />
              <span>Pause Tracking</span>
            </button>
          ) : isPaused ? (
            <button
              type="button"
              onClick={onResume}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold shadow-xs transition-colors cursor-pointer"
            >
              <Play className="w-3.5 h-3.5 fill-white" />
              <span>Resume Tracking</span>
            </button>
          ) : null}

          {/* Recenter Button */}
          <button
            type="button"
            onClick={onRecenter}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
              autoRecenter
                ? 'bg-blue-600/30 text-blue-300 border-blue-500/50'
                : 'bg-slate-800 hover:bg-slate-700 text-slate-200 border-slate-700'
            }`}
            title="Recenter camera on your GPS location"
          >
            <Crosshair className="w-3.5 h-3.5 text-blue-400" />
            <span>Recenter Map</span>
          </button>
        </div>

        <div className="flex items-center gap-2">
          {onOpenGoogleMaps && (
            <button
              type="button"
              onClick={onOpenGoogleMaps}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-400 hover:text-white transition-colors cursor-pointer"
              title="Open Google Maps app"
            >
              <ExternalLink className="w-3.5 h-3.5 text-emerald-400" />
              <span className="hidden sm:inline">Google Maps</span>
            </button>
          )}

          {/* End Journey Button */}
          <button
            type="button"
            onClick={onEndJourney}
            className="inline-flex items-center gap-1 px-3 py-1.5 bg-rose-950/80 hover:bg-rose-900 text-rose-300 rounded-xl text-xs font-bold border border-rose-800/80 transition-colors cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
            <span>End Journey</span>
          </button>
        </div>
      </div>
    </div>
  );
};
