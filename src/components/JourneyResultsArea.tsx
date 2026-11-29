/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Compass,
  Bus,
  Train,
  Footprints,
  GitFork,
  AlertTriangle,
  RotateCcw,
  ChevronRight,
  ChevronLeft,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  ShieldCheck,
  Star,
  Play,
  Camera,
  Map as MapIcon,
  Layers,
} from 'lucide-react';
import { LocationCoordinates } from '../types/transit';
import { TransitRoutesResponse, JourneyRoute, JourneyStage } from '../types/routes';
import {
  buildJourneyStages,
  calculateWalkingSegments,
  categorizeRoute,
  getVerifiedStepMode,
} from '../utils/transitStages';

type RouteSortOption =
  | 'recommended'
  | 'fastest'
  | 'least_walking'
  | 'fewest_transfers'
  | 'lowest_fare';
type RouteModeFilter = 'ALL' | 'BUS' | 'METRO' | 'BUS_METRO';

interface JourneyResultsAreaProps {
  routesResponse: TransitRoutesResponse | null;
  selectedRouteIndex: number;
  onSelectRouteIndex: (idx: number) => void;
  selectedStepIndex: number | null;
  onSelectStepIndex: (idx: number | null, preferredView?: 'map' | 'streetview') => void;
  activeViewMode?: 'map' | 'streetview';
  isNavigating: boolean;
  onStartJourney: () => void;
  isLoading: boolean;
  errorMessage: string | null;
  startLocation: string;
  destination: string;
  startCoords?: LocationCoordinates;
  destCoords?: LocationCoordinates;
  onResetSearch: () => void;
}

export const JourneyResultsArea: React.FC<JourneyResultsAreaProps> = ({
  routesResponse,
  selectedRouteIndex,
  onSelectRouteIndex,
  selectedStepIndex,
  onSelectStepIndex,
  activeViewMode = 'map',
  onStartJourney,
  isLoading,
  errorMessage,
  startLocation,
  destination,
  startCoords,
  destCoords,
  onResetSearch,
}) => {
  const [expandedRouteIndex, setExpandedRouteIndex] = useState<number | null>(null);
  const [detailTab, setDetailTab] = useState<'stages' | 'steps'>('stages');
  const [sortBy, setSortBy] = useState<RouteSortOption>('recommended');
  const [modeFilter, setModeFilter] = useState<RouteModeFilter>('ALL');

  // Collapse details cleanly whenever a fresh search response arrives
  useEffect(() => {
    setExpandedRouteIndex(null);
    setModeFilter('ALL');
  }, [routesResponse]);

  const googleMapsDirectionsUrl = useMemo(() => {
    const originParam = startCoords ? `${startCoords.lat},${startCoords.lng}` : startLocation;
    const destParam = destCoords ? `${destCoords.lat},${destCoords.lng}` : destination;
    return `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(originParam)}&destination=${encodeURIComponent(destParam)}&travelmode=transit`;
  }, [startCoords, startLocation, destCoords, destination]);

  const routes = routesResponse?.routes || [];

  const hasAnyValidFare = useMemo(
    () => routes.some((r) => r.fareInfo?.available && r.fareInfo.amount !== undefined),
    [routes]
  );

  // Reset lowest_fare sort if current route set lacks reliable fares
  useEffect(() => {
    if (sortBy === 'lowest_fare' && !hasAnyValidFare) {
      setSortBy('recommended');
    }
  }, [hasAnyValidFare, sortBy]);

  const busRoutesCount = routes.filter((r) => categorizeRoute(r).transportType === 'BUS').length;
  const metroRoutesCount = routes.filter((r) => categorizeRoute(r).transportType === 'METRO').length;
  const comboRoutesCount = routes.filter((r) => categorizeRoute(r).transportType === 'BUS_METRO').length;
  const distinctModesCount =
    (busRoutesCount > 0 ? 1 : 0) + (metroRoutesCount > 0 ? 1 : 0) + (comboRoutesCount > 0 ? 1 : 0);

  const sortedFilteredRoutes = useMemo(() => {
    if (routes.length === 0) return [];
    const entries = routes.map((route, originalIndex) => ({ route, originalIndex }));

    const filtered = entries.filter(({ route }) => {
      if (modeFilter === 'ALL') return true;
      const cat = categorizeRoute(route);
      return cat.transportType === modeFilter;
    });

    const listToSort = filtered.length > 0 ? filtered : entries;

    return [...listToSort].sort((a, b) => {
      if (sortBy === 'fastest') {
        return a.route.durationSeconds - b.route.durationSeconds;
      }
      if (sortBy === 'least_walking') {
        return a.route.walkingDistanceMeters - b.route.walkingDistanceMeters;
      }
      if (sortBy === 'fewest_transfers') {
        if (a.route.transferCount !== b.route.transferCount) {
          return a.route.transferCount - b.route.transferCount;
        }
        return a.route.durationSeconds - b.route.durationSeconds;
      }
      if (sortBy === 'lowest_fare' && hasAnyValidFare) {
        const fa =
          a.route.fareInfo?.available && a.route.fareInfo.amount !== undefined
            ? a.route.fareInfo.amount
            : Infinity;
        const fb =
          b.route.fareInfo?.available && b.route.fareInfo.amount !== undefined
            ? b.route.fareInfo.amount
            : Infinity;
        if (fa !== fb) return fa - fb;
        return a.route.durationSeconds - b.route.durationSeconds;
      }
      if (a.route.isRecommended && !b.route.isRecommended) return -1;
      if (!a.route.isRecommended && b.route.isRecommended) return 1;
      return a.originalIndex - b.originalIndex;
    });
  }, [routes, sortBy, modeFilter, hasAnyValidFare]);

  if (isLoading) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
        <div className="space-y-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-emerald-700">
            <Bus className="w-3.5 h-3.5 text-blue-600" />
            <Train className="w-3.5 h-3.5 text-purple-600" />
            <span>Comparing Bengaluru Transit Routes...</span>
          </div>
          <p className="text-xs text-slate-500">
            Checking BMTC buses, Namma Metro lines, and walking corridors between{' '}
            <strong className="text-slate-700">{startLocation}</strong> and{' '}
            <strong className="text-slate-700">{destination}</strong>.
          </p>
        </div>

        <div className="space-y-2.5" aria-hidden="true">
          {[0, 1].map((idx) => (
            <div key={idx} className="p-4 rounded-xl border border-slate-200 space-y-2.5">
              <div className="flex items-center justify-between">
                <div className="h-4 w-24 rounded nr-skeleton" />
                <div className="h-5 w-16 rounded nr-skeleton" />
              </div>
              <div className="h-4 w-3/4 rounded nr-skeleton" />
              <div className="h-3.5 w-1/2 rounded nr-skeleton" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (errorMessage || (routesResponse && !routesResponse.success)) {
    const errorText =
      errorMessage ||
      routesResponse?.error ||
      routesResponse?.dataNotice ||
      'No transit routes available for these locations.';

    return (
      <div className="bg-white rounded-2xl border border-amber-200 p-5 space-y-3">
        <div className="flex items-start gap-3">
          <div className="w-9 h-9 rounded-xl bg-amber-100 text-amber-800 flex items-center justify-center shrink-0">
            <AlertTriangle className="w-4.5 h-4.5" />
          </div>
          <div className="space-y-2 flex-1">
            <h3 className="text-sm font-bold text-slate-900">Transit Routing Notice</h3>
            <p className="text-xs text-slate-600 leading-relaxed">{errorText}</p>
            <p className="text-[11px] text-slate-500">
              Try picking a nearby arterial road, TTMC bus stand, or Namma Metro station.
            </p>
            <div className="pt-1 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={onResetSearch}
                className="nr-btn px-3 py-1.5 text-xs font-semibold bg-slate-900 text-white rounded-lg hover:bg-slate-800 cursor-pointer"
              >
                Reset Search
              </button>
              <a
                href={googleMapsDirectionsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="nr-btn inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-white border border-slate-300 text-slate-700 rounded-lg hover:bg-slate-50"
              >
                <ExternalLink className="w-3.5 h-3.5 text-emerald-600" />
                <span>Open Google Maps</span>
              </a>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (!routesResponse || !routesResponse.routes || routesResponse.routes.length === 0) {
    return (
      <div className="bg-slate-50/70 rounded-2xl border border-dashed border-slate-300 p-6 text-center space-y-2">
        <div className="w-10 h-10 rounded-xl bg-white border border-slate-200 text-emerald-700 flex items-center justify-center mx-auto">
          <Compass className="w-5 h-5" />
        </div>
        <h3 className="text-sm font-bold text-slate-900">Ready to Plan</h3>
        <p className="text-xs text-slate-500 max-w-sm mx-auto leading-relaxed">
          Enter your origin and destination above and tap <strong>Find Route</strong> to compare real BMTC bus, Namma Metro, and walking options.
        </p>
      </div>
    );
  }

  const handleToggleExpand = (originalIndex: number) => {
    if (expandedRouteIndex === originalIndex) {
      setExpandedRouteIndex(null);
    } else {
      onSelectRouteIndex(originalIndex);
      onSelectStepIndex(null, 'map');
      setExpandedRouteIndex(originalIndex);
    }
  };

  const renderExpandedDetails = (route: JourneyRoute) => {
    const steps = route.steps || [];
    const totalSteps = steps.length;
    const isStepSelected = selectedStepIndex !== null && selectedStepIndex !== undefined;
    const walkingBreakdown = calculateWalkingSegments(steps);
    const stages: JourneyStage[] =
      route.stages && route.stages.length > 0
        ? route.stages
        : buildJourneyStages(route, routesResponse.origin.name, routesResponse.destination.name);

    const transitLegs = stages.filter(
      (s) => s.stageType === 'TRANSIT_BUS' || s.stageType === 'TRANSIT_METRO'
    );
    const totalVerifiedStops = transitLegs.reduce((sum, leg) => sum + (leg.stopCount || 0), 0);

    return (
      <motion.div
        initial={{ opacity: 0, height: 0 }}
        animate={{ opacity: 1, height: 'auto' }}
        exit={{ opacity: 0, height: 0 }}
        transition={{ duration: 0.2 }}
        className="overflow-hidden border-t border-slate-200 bg-slate-50/50"
      >
        <div className="p-4 space-y-4">
          {/* Primary Route Action Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={onStartJourney}
              className="nr-btn inline-flex items-center gap-1.5 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold shadow-xs cursor-pointer"
            >
              <Play className="w-3.5 h-3.5 fill-white" />
              <span>Start Journey</span>
            </button>

            <a
              href={googleMapsDirectionsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="nr-btn inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-100 border border-slate-200 rounded-xl"
            >
              <ExternalLink className="w-3.5 h-3.5 text-emerald-600" />
              <span>Google Maps</span>
            </a>
          </div>

          {route.recommendationReason && (
            <p className="text-xs text-amber-950 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2 font-medium">
              <strong className="font-bold">Why recommended:</strong> {route.recommendationReason}
            </p>
          )}

          {/* Boarding, Getting-Down & Intermediate Stop Summary */}
          {route.startingStopName && route.destinationStopName && (
            <div className="bg-white rounded-xl border border-slate-200 p-3 space-y-2 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <span className="text-[10px] font-bold text-emerald-700 uppercase tracking-wider block">
                    Boarding Stop
                  </span>
                  <span className="font-bold text-slate-900 block mt-0.5">
                    {route.startingStopName}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] font-bold text-red-700 uppercase tracking-wider block">
                    Getting-Down Stop
                  </span>
                  <span className="font-bold text-slate-900 block mt-0.5">
                    {route.destinationStopName}
                  </span>
                </div>
              </div>

              {(totalVerifiedStops > 0 || transitLegs.length > 1) && (
                <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
                  {totalVerifiedStops > 0 && (
                    <span className="nr-tabular">
                      <strong className="text-slate-900">{totalVerifiedStops}</strong> verified ride stop
                      {totalVerifiedStops === 1 ? '' : 's'}
                    </span>
                  )}
                  {transitLegs.length > 1 && (
                    <span>
                      Interchange via{' '}
                      <strong className="text-slate-900">
                        {transitLegs.map((l) => l.lineIdentifier).join(' → ')}
                      </strong>
                    </span>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Walking Connections Breakdown */}
          <div className="bg-white rounded-xl border border-slate-200 p-3 space-y-2 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold text-slate-800 uppercase tracking-wider">
                Walking Connections
              </span>
              <span className="nr-tabular font-bold text-emerald-800">
                {walkingBreakdown.totalWalkText} ({walkingBreakdown.totalWalkDurationText})
              </span>
            </div>
            <div className="grid grid-cols-3 gap-2 pt-1 border-t border-slate-100 text-[11px]">
              <div>
                <span className="text-slate-500 block">First-Mile</span>
                <span className="nr-tabular font-bold text-slate-900">{walkingBreakdown.firstMileText}</span>
              </div>
              <div>
                <span className="text-slate-500 block">Transfer</span>
                <span className="nr-tabular font-bold text-slate-900">{walkingBreakdown.transferText}</span>
              </div>
              <div>
                <span className="text-slate-500 block">Last-Mile</span>
                <span className="nr-tabular font-bold text-slate-900">{walkingBreakdown.lastMileText}</span>
              </div>
            </div>
          </div>

          {/* Stages vs Step-by-Step Instructions Toggle */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex p-0.5 bg-slate-200/80 rounded-lg text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => setDetailTab('stages')}
                  className={`px-3 py-1 rounded-md cursor-pointer ${
                    detailTab === 'stages'
                      ? 'bg-white text-emerald-800 shadow-2xs font-bold'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Journey Stages ({stages.length})
                </button>
                <button
                  type="button"
                  onClick={() => setDetailTab('steps')}
                  className={`px-3 py-1 rounded-md cursor-pointer ${
                    detailTab === 'steps'
                      ? 'bg-white text-emerald-800 shadow-2xs font-bold'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  All Steps ({totalSteps})
                </button>
              </div>

              {isStepSelected && (
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => onSelectStepIndex(Math.max(0, selectedStepIndex - 1))}
                    disabled={selectedStepIndex === 0}
                    className="px-2 py-1 rounded-md text-xs font-semibold bg-white border border-slate-200 text-slate-700 disabled:opacity-40 cursor-pointer"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                  </button>
                  <span className="nr-tabular text-[11px] font-bold text-slate-700 px-1">
                    {selectedStepIndex + 1}/{totalSteps}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      onSelectStepIndex(Math.min(totalSteps - 1, selectedStepIndex + 1))
                    }
                    disabled={selectedStepIndex === totalSteps - 1}
                    className="px-2 py-1 rounded-md text-xs font-semibold bg-white border border-slate-200 text-slate-700 disabled:opacity-40 cursor-pointer"
                  >
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onSelectStepIndex(null, 'map')}
                    className="p-1 rounded-md text-slate-500 hover:text-slate-800 bg-white border border-slate-200 cursor-pointer"
                    title="Show full route on map"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>

            {detailTab === 'stages' ? (
              <div className="space-y-2.5">
                {stages.map((stage, sIdx) => {
                  const isMetro = stage.stageType === 'TRANSIT_METRO';
                  const isBus = stage.stageType === 'TRANSIT_BUS';
                  const isTransit = isMetro || isBus;
                  const isStageFocused = selectedStepIndex === stage.stepIndex;

                  return (
                    <div
                      key={sIdx}
                      className={`p-3 rounded-xl border bg-white space-y-2 ${
                        isStageFocused ? 'border-emerald-600 ring-1 ring-emerald-500' : 'border-slate-200'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="w-5 h-5 rounded bg-slate-900 text-white text-[11px] font-bold flex items-center justify-center shrink-0">
                            {stage.stageNumber}
                          </span>
                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 rounded uppercase ${
                              isMetro
                                ? 'bg-purple-100 text-purple-900'
                                : isBus
                                ? 'bg-blue-100 text-blue-900'
                                : 'bg-slate-100 text-slate-800'
                            }`}
                          >
                            {stage.stageBadge}
                          </span>
                          <span className="nr-tabular text-[11px] text-slate-500 font-medium">
                            {stage.durationText}
                          </span>
                        </div>

                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => onSelectStepIndex(stage.stepIndex, 'map')}
                            className={`px-2 py-1 rounded-md text-[11px] font-semibold border cursor-pointer inline-flex items-center gap-1 ${
                              isStageFocused && activeViewMode === 'map'
                                ? 'bg-emerald-700 text-white border-emerald-700'
                                : 'bg-white text-emerald-800 border-emerald-200 hover:bg-emerald-50'
                            }`}
                          >
                            <MapIcon className="w-3 h-3" />
                            <span>Map</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => onSelectStepIndex(stage.stepIndex, 'streetview')}
                            className={`px-2 py-1 rounded-md text-[11px] font-semibold border cursor-pointer inline-flex items-center gap-1 ${
                              isStageFocused && activeViewMode === 'streetview'
                                ? 'bg-slate-900 text-emerald-400 border-slate-900'
                                : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                            }`}
                          >
                            <Camera className="w-3 h-3" />
                            <span>Street View</span>
                          </button>
                        </div>
                      </div>

                      {isTransit ? (
                        <div className="text-xs space-y-1">
                          <div className="font-bold text-slate-900 flex items-center gap-1.5 flex-wrap">
                            <span>
                              {isMetro ? 'Namma Metro' : 'BMTC Bus'} {stage.lineIdentifier}
                            </span>
                            {stage.directionHeadsign && (
                              <span className="font-normal text-slate-600">
                                ({stage.directionHeadsign})
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-600 space-y-0.5">
                            <div>
                              <strong className="text-emerald-700">Board:</strong> {stage.departureStopName}
                              {stage.departureTimeFormatted ? ` · ${stage.departureTimeFormatted}` : ''}
                            </div>
                            <div>
                              <strong className="text-red-700">Get down:</strong> {stage.arrivalStopName}
                              {stage.arrivalTimeFormatted ? ` · ${stage.arrivalTimeFormatted}` : ''}
                            </div>
                            <div className="nr-tabular text-slate-500">
                              {stage.stopCount || 1} stop{(stage.stopCount || 1) === 1 ? '' : 's'} ·{' '}
                              {stage.agencyName}
                            </div>
                          </div>
                        </div>
                      ) : (
                        <div className="text-xs space-y-1.5">
                          <div className="font-bold text-slate-900 flex items-center justify-between gap-2">
                            <span>{stage.title}</span>
                            <span className="nr-tabular text-[11px] text-emerald-700">
                              {stage.walkingDistanceText}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-600 leading-relaxed">
                            {stage.instructions}
                          </p>
                          {stage.pedestrianSafetySummary && (
                            <div className="flex flex-wrap gap-1.5 pt-0.5">
                              {stage.pedestrianSafetySummary.footbridgesOrUnderpassesCount > 0 && (
                                <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded bg-teal-50 text-teal-800 border border-teal-200">
                                  <ShieldCheck className="w-3 h-3" />
                                  {stage.pedestrianSafetySummary.footbridgesOrUnderpassesCount} Mapped Footbridge/Underpass
                                </span>
                              )}
                              {stage.pedestrianSafetySummary.mappedCrossingsCount > 0 && (
                                <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded bg-teal-50 text-teal-800 border border-teal-200">
                                  <ShieldCheck className="w-3 h-3" />
                                  {stage.pedestrianSafetySummary.mappedCrossingsCount} Mapped Crossing
                                </span>
                              )}
                              {stage.pedestrianSafetySummary.unverifiedCrossingsCount > 0 && (
                                <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded bg-amber-50 text-amber-900 border border-amber-200">
                                  <AlertTriangle className="w-3 h-3 shrink-0" />
                                  Crossing unverified in map data — follow signals &amp; traffic
                                </span>
                              )}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="space-y-2">
                {steps.map((step, sIdx) => {
                  const isTransit = step.travelMode === 'TRANSIT';
                  const stepMode = getVerifiedStepMode(step);
                  const isMetro = isTransit && stepMode === 'METRO';
                  const isFocused = selectedStepIndex === sIdx;

                  return (
                    <div
                      key={sIdx}
                      className={`p-3 rounded-xl border bg-white text-xs space-y-1.5 ${
                        isFocused ? 'border-emerald-600 ring-1 ring-emerald-500' : 'border-slate-200'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          <span className="nr-tabular text-[11px] font-bold text-slate-500">
                            Step {sIdx + 1}
                          </span>
                          <span
                            className={`text-[10px] font-bold px-1.5 py-0.5 rounded uppercase ${
                              isMetro
                                ? 'bg-purple-100 text-purple-900'
                                : isTransit
                                ? 'bg-blue-100 text-blue-900'
                                : 'bg-slate-100 text-slate-700'
                            }`}
                          >
                            {isTransit ? (isMetro ? 'Metro' : 'BMTC') : 'Walk'}
                          </span>
                          <span className="nr-tabular text-[11px] text-slate-500">
                            {step.distanceText} · {step.durationText}
                          </span>
                        </div>

                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => onSelectStepIndex(isFocused ? null : sIdx, 'map')}
                            className="px-2 py-0.5 rounded text-[11px] font-semibold border border-emerald-200 text-emerald-800 hover:bg-emerald-50 cursor-pointer"
                          >
                            {isFocused ? 'Reset' : 'Map'}
                          </button>
                          <button
                            type="button"
                            onClick={() => onSelectStepIndex(sIdx, 'streetview')}
                            className="px-2 py-0.5 rounded text-[11px] font-semibold border border-slate-200 text-slate-700 hover:bg-slate-100 cursor-pointer"
                          >
                            Street View
                          </button>
                        </div>
                      </div>

                      {isTransit && step.transitDetails ? (
                        <div className="text-[11px] text-slate-700 space-y-0.5">
                          <div className="font-bold text-slate-900">
                            {step.transitDetails.line.shortName || step.transitDetails.line.name}{' '}
                            {step.transitDetails.headsign ? `towards ${step.transitDetails.headsign}` : ''}
                          </div>
                          <div>
                            Board at <strong>{step.transitDetails.departureStop.name}</strong> → Alight at{' '}
                            <strong>{step.transitDetails.arrivalStop.name}</strong> ({step.transitDetails.stopCount}{' '}
                            stops)
                          </div>
                        </div>
                      ) : (
                        <div className="space-y-1">
                          <p className="text-[11px] text-slate-700 font-medium">{step.instructions}</p>
                          {step.pedestrianAdvisory?.crossingLabel && (
                            <span
                              className={`inline-flex items-center gap-1 text-[10px] font-semibold px-1.5 py-0.5 rounded border ${
                                step.pedestrianAdvisory.crossingVerified
                                  ? 'bg-teal-50 text-teal-800 border-teal-200'
                                  : 'bg-amber-50 text-amber-900 border-amber-200'
                              }`}
                            >
                              {step.pedestrianAdvisory.crossingVerified ? (
                                <ShieldCheck className="w-3 h-3" />
                              ) : (
                                <AlertTriangle className="w-3 h-3" />
                              )}
                              {step.pedestrianAdvisory.crossingLabel}
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Honest Pedestrian Safety Summary */}
          {route.pedestrianSafetySummary && route.pedestrianSafetySummary.totalWalkingSteps > 0 && (
            <div className="flex items-start gap-2 text-[11px] bg-amber-50/80 border border-amber-200 text-amber-950 rounded-xl p-3">
              <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
              <p className="leading-relaxed">
                <strong>Pedestrian Safety:</strong> {route.pedestrianSafetySummary.safetyNotice}
              </p>
            </div>
          )}
        </div>
      </motion.div>
    );
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-2xs space-y-4">
      {/* Results Header */}
      <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
        <div>
          <h3 className="text-sm font-bold text-slate-900">
            Route Options ({sortedFilteredRoutes.length})
          </h3>
          <p className="text-[11px] text-slate-500">
            Select a route to preview on map or expand stops
          </p>
        </div>

        <button
          type="button"
          onClick={onResetSearch}
          className="nr-btn inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-slate-600 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
        >
          <RotateCcw className="w-3 h-3" />
          <span>Clear</span>
        </button>
      </div>

      {/* Route Preferences: Real Supported Sort & Mode Filters */}
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'recommended', label: 'Recommended' },
              { id: 'fastest', label: 'Fastest' },
              { id: 'least_walking', label: 'Least walking' },
              { id: 'fewest_transfers', label: 'Fewest transfers' },
              ...(hasAnyValidFare ? [{ id: 'lowest_fare' as const, label: 'Lowest fare' }] : []),
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setSortBy(opt.id)}
              className={`nr-btn px-2.5 py-1 rounded-lg text-[11px] font-semibold border cursor-pointer ${
                sortBy === opt.id
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        {distinctModesCount > 1 && (
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setModeFilter('ALL')}
              className={`px-2 py-0.5 rounded-md text-[11px] font-semibold cursor-pointer ${
                modeFilter === 'ALL'
                  ? 'bg-emerald-100 text-emerald-900'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              All ({routes.length})
            </button>
            {busRoutesCount > 0 && (
              <button
                type="button"
                onClick={() => setModeFilter('BUS')}
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold cursor-pointer ${
                  modeFilter === 'BUS'
                    ? 'bg-blue-100 text-blue-900'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                <Bus className="w-3 h-3 text-blue-600" />
                <span>Bus ({busRoutesCount})</span>
              </button>
            )}
            {metroRoutesCount > 0 && (
              <button
                type="button"
                onClick={() => setModeFilter('METRO')}
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold cursor-pointer ${
                  modeFilter === 'METRO'
                    ? 'bg-purple-100 text-purple-900'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                <Train className="w-3 h-3 text-purple-600" />
                <span>Metro ({metroRoutesCount})</span>
              </button>
            )}
            {comboRoutesCount > 0 && (
              <button
                type="button"
                onClick={() => setModeFilter('BUS_METRO')}
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold cursor-pointer ${
                  modeFilter === 'BUS_METRO'
                    ? 'bg-indigo-100 text-indigo-900'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                <Layers className="w-3 h-3 text-indigo-600" />
                <span>Bus + Metro ({comboRoutesCount})</span>
              </button>
            )}
          </div>
        )}
      </div>

      {/* Structured Scannable Route List (Collapsed by Default) */}
      <div className="space-y-3">
        {sortedFilteredRoutes.map(({ route, originalIndex }) => {
          const isSelected = selectedRouteIndex === originalIndex;
          const isExpanded = expandedRouteIndex === originalIndex;
          const cat = categorizeRoute(route);
          const isMetro = cat.transportType === 'METRO';
          const isBus = cat.transportType === 'BUS';
          const isBusMetro = cat.transportType === 'BUS_METRO';
          const isWalk = cat.transportType === 'WALK';

          return (
            <div
              key={route.id}
              className={`rounded-xl border overflow-hidden transition-all ${
                isSelected
                  ? 'border-emerald-600 ring-2 ring-emerald-600/25 bg-emerald-50/20'
                  : 'border-slate-200 bg-white hover:border-slate-300'
              }`}
            >
              {/* Scannable Summary Header (Clickable to select on map) */}
              <div
                role="button"
                tabIndex={0}
                onClick={() => {
                  onSelectRouteIndex(originalIndex);
                  onSelectStepIndex(null, 'map');
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelectRouteIndex(originalIndex);
                    onSelectStepIndex(null, 'map');
                  }
                }}
                className="p-3.5 sm:p-4 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-emerald-600"
              >
                {/* Top Row: Transport Type Badge + Recommended + Duration */}
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span
                      className={`inline-flex items-center gap-1 text-xs font-semibold px-2 py-0.5 rounded-md ${
                        isMetro
                          ? 'bg-purple-100 text-purple-900'
                          : isBusMetro
                          ? 'bg-indigo-100 text-indigo-900'
                          : isBus
                          ? 'bg-blue-100 text-blue-900'
                          : 'bg-emerald-100 text-emerald-900'
                      }`}
                    >
                      {isMetro ? (
                        <Train className="w-3.5 h-3.5 text-purple-700" />
                      ) : isBusMetro ? (
                        <Layers className="w-3.5 h-3.5 text-indigo-700" />
                      ) : isBus ? (
                        <Bus className="w-3.5 h-3.5 text-blue-700" />
                      ) : (
                        <Footprints className="w-3.5 h-3.5 text-emerald-700" />
                      )}
                      <span>{route.categoryLabel || cat.categoryLabel}</span>
                    </span>

                    {route.isRecommended && (
                      <span className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-900 bg-amber-100/80 px-2 py-0.5 rounded-md">
                        <Star className="w-3 h-3 fill-amber-500 text-amber-600" />
                        Recommended
                      </span>
                    )}
                  </div>

                  {route.durationText && (
                    <span className="nr-tabular text-lg font-extrabold text-slate-900 shrink-0 leading-none">
                      {route.durationText}
                    </span>
                  )}
                </div>

                {/* Verified BMTC Bus Numbers / Namma Metro Lines */}
                {route.transitLines && route.transitLines.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 mt-2.5">
                    {route.transitLines.map((line, lIdx) => (
                      <span
                        key={lIdx}
                        className={`inline-flex items-center gap-1 text-xs font-bold px-2 py-0.5 rounded border ${
                          line.vehicleType === 'SUBWAY'
                            ? 'bg-purple-50 text-purple-900 border-purple-200'
                            : 'bg-blue-50 text-blue-900 border-blue-200'
                        }`}
                      >
                        {line.vehicleType === 'SUBWAY' ? (
                          <Train className="w-3 h-3 text-purple-600" />
                        ) : (
                          <Bus className="w-3 h-3 text-blue-600" />
                        )}
                        <span>{line.shortName || line.name}</span>
                      </span>
                    ))}
                  </div>
                )}

                {/* Metrics Row: Transfers · Walking Distance · Fare Estimate */}
                <div className="nr-tabular mt-2.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-600 font-medium">
                  <span className="text-slate-800 font-semibold">
                    {isWalk
                      ? 'Direct Walk'
                      : route.transferCount === 0
                      ? 'Direct'
                      : `${route.transferCount} transfer${route.transferCount > 1 ? 's' : ''}`}
                  </span>

                  {!isWalk && route.walkingDistanceText && (
                    <>
                      <span aria-hidden="true" className="text-slate-300">
                        ·
                      </span>
                      <span>{route.walkingDistanceText} walk</span>
                    </>
                  )}

                  {route.fareInfo?.available && route.fareInfo.formattedText && (
                    <>
                      <span aria-hidden="true" className="text-slate-300">
                        ·
                      </span>
                      <span className="font-bold text-emerald-800">
                        {route.fareInfo.formattedText}
                      </span>
                    </>
                  )}
                </div>

                {/* Card Footer: Selected state + Expand Route Details Trigger */}
                <div className="mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleToggleExpand(originalIndex);
                    }}
                    className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 hover:text-emerald-800 cursor-pointer"
                  >
                    <span>{isExpanded ? 'Hide route details' : 'Expand route details'}</span>
                    {isExpanded ? (
                      <ChevronUp className="w-3.5 h-3.5" />
                    ) : (
                      <ChevronDown className="w-3.5 h-3.5" />
                    )}
                  </button>

                  {isSelected && (
                    <span className="text-[11px] font-bold text-emerald-700">
                      Shown on map
                    </span>
                  )}
                </div>
              </div>

              {/* Expanded Details (Only shown when expanded) */}
              <AnimatePresence>
                {isExpanded && renderExpandedDetails(route)}
              </AnimatePresence>
            </div>
          );
        })}
      </div>
    </div>
  );
};
