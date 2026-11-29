/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Footprints,
  Bus,
  Train,
  Play,
  Pause,
  Crosshair,
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  X,
  MapPin,
  ShieldCheck,
  CornerUpLeft,
  CornerUpRight,
  ArrowUp,
  ExternalLink,
  Bell,
  BellOff,
  BellRing,
  Volume2,
  VolumeX,
  RotateCcw,
} from 'lucide-react';
import { ManeuverType, ManeuverDetails } from '../utils/navigationGuidance';
import {
  LiveLocation,
  TrackingStatus,
  OffRouteInfo,
  GetDownStopCandidate,
  GetDownAlertState,
} from '../utils/useLiveJourneyTracking';
import { formatDistance } from '../utils/format';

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
  getDownCandidates?: GetDownStopCandidate[];
  getDownAlert?: GetDownAlertState;
  onEnableGetDownAlert?: (candidateId?: string, threshold?: 200 | 500 | 1000) => void;
  onDisableGetDownAlert?: () => void;
  onSelectGetDownStop?: (candidateId: string) => void;
  onChangeGetDownThreshold?: (threshold: 200 | 500 | 1000) => void;
  onDismissGetDownBanner?: () => void;
  onPause: () => void;
  onResume: () => void;
  onEndJourney: () => void;
  onRecenter: () => void;
  onPrevStep: () => void;
  onNextStep: () => void;
  onOpenGoogleMaps?: () => void;
  googleMapsUrl?: string;
  voiceSupported?: boolean;
  voiceEnabled?: boolean;
  onToggleVoice?: () => void;
  onSpeakCurrentStep?: () => void;
}

function renderManeuverIcon(type?: ManeuverType, className = 'w-5 h-5') {
  switch (type) {
    case 'turn_left':
    case 'slight_left':
      return <CornerUpLeft className={className} />;
    case 'turn_right':
    case 'slight_right':
      return <CornerUpRight className={className} />;
    case 'u_turn':
      return <RotateCcw className={className} />;
    case 'straight':
      return <ArrowUp className={className} />;
    case 'board_metro':
      return <Train className={className} />;
    case 'board_bus':
      return <Bus className={className} />;
    case 'arrive':
      return <MapPin className={className} />;
    case 'cross_road':
    case 'footbridge':
    case 'underpass':
      return <Footprints className={className} />;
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
  offRouteInfo,
  transportNotice,
  transportMode,
  getDownCandidates = [],
  getDownAlert,
  onEnableGetDownAlert,
  onDisableGetDownAlert,
  onSelectGetDownStop,
  onChangeGetDownThreshold,
  onDismissGetDownBanner,
  onPause,
  onResume,
  onEndJourney,
  onRecenter,
  onPrevStep,
  onNextStep,
  onOpenGoogleMaps,
  googleMapsUrl,
  voiceSupported = false,
  voiceEnabled = false,
  onToggleVoice,
  onSpeakCurrentStep,
}) => {
  const isTracking = trackingStatus === 'tracking';
  const isPaused = trackingStatus === 'paused';

  return (
    <div className="w-full bg-slate-900/95 backdrop-blur-md text-white rounded-2xl border border-slate-700/80 shadow-2xl p-4 sm:p-5 space-y-3.5 z-20 transition-all">
      {/* Triggered Get-Down Proximity Alert Banner (One-Shot In-App Fallback + Confirmation) */}
      <AnimatePresence>
        {getDownAlert?.hasTriggered && (
          <motion.div
            key={`getdown-${getDownAlert.targetStopName}`}
            role="alert"
            initial={{ opacity: 0, y: -8, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.98 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            className="flex items-start justify-between gap-3 px-3.5 py-3 bg-emerald-500 text-slate-950 rounded-xl border-2 border-emerald-200 shadow-lg"
          >
            <div className="flex items-start gap-2.5 min-w-0">
              <BellRing className="w-5 h-5 text-slate-950 shrink-0 mt-0.5 animate-pulse" />
              <div className="text-xs">
                <p className="font-extrabold uppercase tracking-wide text-slate-950">
                  Get-Down Alert: {getDownAlert.targetStopName}
                </p>
                <p className="font-semibold text-slate-900 mt-0.5">
                  {getDownAlert.triggeredMessage}
                </p>
              </div>
            </div>
            {onDismissGetDownBanner && (
              <button
                type="button"
                onClick={onDismissGetDownBanner}
                className="nr-btn px-2.5 py-1 bg-slate-900 text-white rounded-lg text-[11px] font-bold shrink-0 hover:bg-slate-800 cursor-pointer"
              >
                Dismiss
              </button>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Top Banner: Off-Route Warning or GPS Status */}
      <AnimatePresence mode="wait">
        {offRouteInfo.isOffRoute ? (
          <motion.div
            key="offroute-banner"
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.2 }}
            className="flex items-center justify-between gap-2.5 px-3 py-2 bg-amber-500/20 border border-amber-500/40 rounded-xl text-amber-200 text-xs font-semibold"
          >
            <div className="flex items-center gap-2 min-w-0">
              <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
              <span className="truncate">
                {offRouteInfo.isWalkingOffRoute
                  ? `Walking off-route: ~${offRouteInfo.distanceMeters}m from planned footpath. Check surroundings & rejoin path.`
                  : `Off-route warning: You are ~${offRouteInfo.distanceMeters}m from planned corridor.`}
              </span>
            </div>
            <button
              type="button"
              onClick={onRecenter}
              className="nr-btn px-2 py-0.5 bg-amber-500 text-slate-950 rounded text-[11px] font-bold shrink-0 hover:bg-amber-400 cursor-pointer"
            >
              Locate
            </button>
          </motion.div>
        ) : trackingStatus === 'denied' || trackingStatus === 'unavailable' ? (
          <motion.div
            key="gps-error-banner"
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.2 }}
            className="flex items-center gap-2 px-3 py-2 bg-rose-500/20 border border-rose-500/40 rounded-xl text-rose-200 text-xs font-semibold"
          >
            <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
            <span className="truncate">{statusMessage || 'GPS location unavailable. Step manually.'}</span>
          </motion.div>
        ) : null}
      </AnimatePresence>

      {/* Primary Maneuver Guidance Row */}
      <div className="flex items-start justify-between gap-3">
        <AnimatePresence mode="wait">
          <motion.div
            key={`step-${activeStepIndex}`}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            className="flex items-start gap-3 min-w-0 flex-1"
          >
            <div
              className={`w-11 h-11 sm:w-12 sm:h-12 rounded-xl flex items-center justify-center shrink-0 shadow-md transition-colors duration-200 ${
                transportMode === 'METRO'
                  ? 'bg-purple-600 text-white'
                  : transportMode === 'BUS'
                  ? 'bg-blue-600 text-white'
                  : 'bg-emerald-600 text-white'
              }`}
            >
              {renderManeuverIcon(currentManeuver?.type, 'w-6 h-6 stroke-[2.5]')}
            </div>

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
                <p className="text-xs text-slate-300 mt-0.5 line-clamp-2 font-medium">
                  {currentManeuver.subTitle}
                </p>
              )}

              {/* Pedestrian Crossing Verification Pill (Honest status from map data) */}
              {transportMode === 'WALK' && currentManeuver?.crossingLabel && (
                <div
                  className={`mt-1.5 inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[10px] font-bold border ${
                    currentManeuver.crossingVerified
                      ? 'bg-teal-950/90 text-teal-300 border-teal-700/70'
                      : 'bg-amber-950/80 text-amber-300 border-amber-700/70'
                  }`}
                >
                  {currentManeuver.crossingVerified ? (
                    <ShieldCheck className="w-3 h-3 text-teal-400 shrink-0" />
                  ) : (
                    <AlertTriangle className="w-3 h-3 text-amber-400 shrink-0" />
                  )}
                  <span>{currentManeuver.crossingLabel}</span>
                </div>
              )}
            </div>
          </motion.div>
        </AnimatePresence>

        {/* Stepper controls (Prev / Next) */}
        <div className="flex items-center gap-1.5 shrink-0 self-center">
          <button
            type="button"
            onClick={onPrevStep}
            disabled={activeStepIndex === 0}
            className={`nr-btn p-1.5 rounded-lg border text-xs font-semibold cursor-pointer ${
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
            className={`nr-btn p-1.5 rounded-lg border text-xs font-semibold cursor-pointer ${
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
          <span className="nr-tabular font-bold text-white">{progressPercent}%</span>
        </div>
        <div className="w-full h-2 bg-slate-800 rounded-full overflow-hidden border border-slate-700/50">
          <motion.div
            initial={false}
            animate={{ width: `${Math.max(4, Math.min(100, progressPercent))}%` }}
            transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
            className="h-full bg-linear-to-r from-emerald-500 via-teal-400 to-cyan-400 rounded-full"
          />
        </div>
      </div>

      {/* 4-Item Live Metrics Grid */}
      <div className="nr-tabular grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
        <div className="bg-slate-800/70 p-2.5 rounded-xl border border-slate-700/60">
          <span className="text-[10px] text-slate-400 uppercase tracking-wider block font-semibold">
            Travelled
          </span>
          <span className="text-xs sm:text-sm font-bold text-emerald-400">
            {formatDistance(distanceTravelledMeters)}
          </span>
        </div>

        <div className="bg-slate-800/70 p-2.5 rounded-xl border border-slate-700/60">
          <span className="text-[10px] text-slate-400 uppercase tracking-wider block font-semibold">
            Remaining
          </span>
          <span className="text-xs sm:text-sm font-bold text-cyan-400">
            {formatDistance(remainingDistanceMeters)}
          </span>
        </div>

        <div className="bg-slate-800/70 p-2.5 rounded-xl border border-slate-700/60">
          <span className="text-[10px] text-slate-400 uppercase tracking-wider block font-semibold">
            Total Route
          </span>
          <span className="text-xs sm:text-sm font-bold text-slate-200">
            {formatDistance(totalDistanceMeters)}
          </span>
        </div>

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

      {/* Feature 4: Get-Down Proximity Alert Control Card */}
      {getDownAlert && getDownCandidates.length > 0 && onEnableGetDownAlert && onDisableGetDownAlert && (
        <div className="bg-slate-800/80 border border-slate-700/80 rounded-xl p-3 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              {getDownAlert.enabled ? (
                <Bell className="w-4 h-4 text-emerald-400 shrink-0 animate-pulse" />
              ) : (
                <BellOff className="w-4 h-4 text-slate-400 shrink-0" />
              )}
              <div className="min-w-0">
                <span className="text-xs font-bold text-white block">
                  Get-Down Stop Alert
                </span>
                <span className="text-[11px] text-slate-400 block truncate">
                  {getDownAlert.enabled && getDownAlert.distanceToTargetMeters !== null
                    ? `Monitoring ${getDownAlert.targetStopName} (${formatDistance(getDownAlert.distanceToTargetMeters)} away)`
                    : 'Notifies you when approaching your alighting stop'}
                </span>
              </div>
            </div>

            {getDownAlert.enabled ? (
              <button
                type="button"
                onClick={onDisableGetDownAlert}
                className="nr-btn px-2.5 py-1 bg-rose-950/90 hover:bg-rose-900 text-rose-200 border border-rose-700/70 rounded-lg text-[11px] font-bold cursor-pointer shrink-0"
              >
                Disable Alert
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onEnableGetDownAlert(getDownAlert.targetStopId || undefined, getDownAlert.thresholdMeters)}
                className="nr-btn px-2.5 py-1 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-[11px] font-bold cursor-pointer shrink-0"
              >
                Enable Alert
              </button>
            )}
          </div>

          {/* Target Stop Selector + Threshold Selector */}
          <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-slate-700/60 text-[11px]">
            {getDownCandidates.length > 1 && onSelectGetDownStop && (
              <select
                aria-label="Select alighting stop for get-down alert"
                value={getDownAlert.targetStopId || ''}
                onChange={(e) => onSelectGetDownStop(e.target.value)}
                className="flex-1 min-w-[160px] bg-slate-900 text-slate-100 border border-slate-700 rounded-lg px-2 py-1 text-[11px] font-medium focus:outline-none focus:ring-1 focus:ring-emerald-500"
              >
                {getDownCandidates.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.stopName} ({c.lineLabel})
                  </option>
                ))}
              </select>
            )}

            {getDownCandidates.length === 1 && (
              <span className="text-slate-300 font-medium truncate flex-1">
                Stop: <strong className="text-white">{getDownCandidates[0].stopName}</strong>
              </span>
            )}

            {onChangeGetDownThreshold && (
              <div className="inline-flex items-center bg-slate-900 border border-slate-700 rounded-lg p-0.5 gap-0.5 shrink-0">
                {([200, 500, 1000] as const).map((th) => (
                  <button
                    key={th}
                    type="button"
                    onClick={() => onChangeGetDownThreshold(th)}
                    className={`nr-btn px-2 py-0.5 rounded text-[10px] font-bold cursor-pointer ${
                      getDownAlert.thresholdMeters === th
                        ? 'bg-emerald-600 text-white'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {th === 1000 ? '1 km' : `${th}m`}
                  </button>
                ))}
              </div>
            )}
          </div>

          <p className="text-[10px] text-slate-400 leading-snug">
            {getDownAlert.notificationPermission === 'denied'
              ? 'Browser notifications are blocked; an in-app alert banner will appear when you approach the stop. '
              : ''}
            Proximity alerts rely on device GPS accuracy; transit occupancy and real-time bus telemetry are not monitored.
          </p>
        </div>
      )}

      {/* Transport-Specific & Pedestrian Safety Notice */}
      {transportNotice && (
        <div className="text-[11px] text-slate-300 bg-slate-800/60 px-3 py-2 rounded-lg border border-slate-700/50 space-y-1">
          <div className="flex items-start gap-2">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
            <span className="leading-snug">{transportNotice}</span>
          </div>
          {transportMode === 'WALK' && (
            <p className="text-[10px] text-amber-300/90 pl-5 leading-snug">
              Safety reminder: GPS &amp; map guidance do not replace road signs, pedestrian signals, or observing oncoming traffic.
            </p>
          )}
        </div>
      )}

      {/* Live Journey Action Controls Row */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-800">
        <div className="flex flex-wrap items-center gap-2">
          {isTracking ? (
            <button
              type="button"
              onClick={onPause}
              className="nr-btn inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-amber-300 rounded-xl text-xs font-bold border border-slate-700 cursor-pointer"
            >
              <Pause className="w-3.5 h-3.5 fill-amber-300" />
              <span>Pause Tracking</span>
            </button>
          ) : isPaused ? (
            <button
              type="button"
              onClick={onResume}
              className="nr-btn inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold shadow-xs cursor-pointer"
            >
              <Play className="w-3.5 h-3.5 fill-white" />
              <span>Resume Tracking</span>
            </button>
          ) : null}

          <button
            type="button"
            onClick={onRecenter}
            className={`nr-btn inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer ${
              autoRecenter
                ? 'bg-blue-600/30 text-blue-300 border-blue-500/50'
                : 'bg-slate-800 hover:bg-slate-700 text-slate-200 border-slate-700'
            }`}
            title="Recenter camera on your GPS location"
          >
            <Crosshair className="w-3.5 h-3.5 text-blue-400" />
            <span>Recenter Map</span>
          </button>

          {voiceSupported && onToggleVoice && (
            <button
              type="button"
              onClick={onToggleVoice}
              className={`nr-btn inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer ${
                voiceEnabled
                  ? 'bg-emerald-600/30 text-emerald-300 border-emerald-500/60'
                  : 'bg-slate-800 hover:bg-slate-700 text-slate-300 border-slate-700'
              }`}
              title={voiceEnabled ? 'Mute voice guidance' : 'Enable voice walking & crossing instructions'}
            >
              {voiceEnabled ? (
                <Volume2 className="w-3.5 h-3.5 text-emerald-400" />
              ) : (
                <VolumeX className="w-3.5 h-3.5 text-slate-400" />
              )}
              <span>{voiceEnabled ? 'Voice On' : 'Voice Off'}</span>
            </button>
          )}

          {voiceSupported && voiceEnabled && onSpeakCurrentStep && (
            <button
              type="button"
              onClick={onSpeakCurrentStep}
              className="nr-btn inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 cursor-pointer"
              title="Repeat current step instruction"
            >
              <Volume2 className="w-3 h-3 text-emerald-400" />
              <span className="hidden sm:inline">Repeat</span>
            </button>
          )}
        </div>

        <div className="flex items-center gap-2">
          {googleMapsUrl ? (
            <a
              href={googleMapsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="nr-btn inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-400 hover:text-white cursor-pointer"
              title="Open Google Maps app"
            >
              <ExternalLink className="w-3.5 h-3.5 text-emerald-400" />
              <span className="hidden sm:inline">Google Maps</span>
            </a>
          ) : onOpenGoogleMaps ? (
            <button
              type="button"
              onClick={onOpenGoogleMaps}
              className="nr-btn inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-400 hover:text-white cursor-pointer"
              title="Open Google Maps app"
            >
              <ExternalLink className="w-3.5 h-3.5 text-emerald-400" />
              <span className="hidden sm:inline">Google Maps</span>
            </button>
          ) : null}

          <button
            type="button"
            onClick={onEndJourney}
            className="nr-btn inline-flex items-center gap-1 px-3 py-1.5 bg-rose-950/80 hover:bg-rose-900 text-rose-300 rounded-xl text-xs font-bold border border-rose-800/80 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
            <span>End Journey</span>
          </button>
        </div>
      </div>
    </div>
  );
};
