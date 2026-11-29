/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useMemo } from 'react';
import { APIProvider } from '@vis.gl/react-google-maps';
import { motion, AnimatePresence, MotionConfig } from 'motion/react';
import { Navbar, AppSection } from './components/Navbar';
import { RouteSearchForm } from './components/RouteSearchForm';
import { InteractiveTransitMap } from './components/InteractiveTransitMap';
import { JourneyResultsArea } from './components/JourneyResultsArea';
import { BottomNavigationPanel } from './components/BottomNavigationPanel';
import { Footer } from './components/Footer';
import { MapsConfigGuideModal } from './components/MapsConfigGuideModal';
import { TravelGuideModal, GuideTab } from './components/TravelGuideModal';
import { NearbyStopsPanel } from './components/NearbyStopsPanel';
import { SavedPlacesAndHistoryPanel } from './components/SavedPlacesAndHistoryPanel';
import { LocationCoordinates } from './types/transit';
import { TransitRoutesResponse, NearbyTransitStop, JourneyRoute } from './types/routes';
import { SavedPlace, SavedPlaceCategory, TravelHistoryItem } from './types/storage';
import {
  getSavedPlaces,
  saveNewPlace,
  updateSavedPlace,
  deleteSavedPlace,
  getTravelHistory,
  recordJourneyHistory,
  deleteHistoryItem,
  clearAllTravelHistory,
} from './utils/storage';
import { useLiveJourneyTracking } from './utils/useLiveJourneyTracking';
import { parseStepManeuver } from './utils/navigationGuidance';
import { getVerifiedStepMode } from './utils/transitStages';
import {
  Map as MapIcon,
  List,
  ArrowRight,
  Navigation,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';

const GOOGLE_MAPS_API_KEY = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '').trim();
const isApiKeyConfigured = Boolean(GOOGLE_MAPS_API_KEY.length > 0);

export default function App() {
  const [activeSection, setActiveSection] = useState<AppSection>('plan');
  const [mobilePlanPane, setMobilePlanPane] = useState<'panel' | 'map'>('panel');
  const [mobileNearbyPane, setMobileNearbyPane] = useState<'list' | 'map'>('list');

  const [startLocation, setStartLocation] = useState<string>('');
  const [startCoords, setStartCoords] = useState<LocationCoordinates | undefined>(undefined);
  const [destination, setDestination] = useState<string>('');
  const [destCoords, setDestCoords] = useState<LocationCoordinates | undefined>(undefined);

  const [routingPreference, setRoutingPreference] = useState<
    'DEFAULT' | 'FEWER_TRANSFERS' | 'LESS_WALKING'
  >('DEFAULT');

  const [nearbyStops, setNearbyStops] = useState<NearbyTransitStop[]>([]);
  const [nearbyReferenceCoords, setNearbyReferenceCoords] = useState<
    LocationCoordinates | undefined
  >(undefined);
  const [focusedNearbyStop, setFocusedNearbyStop] = useState<NearbyTransitStop | null>(null);
  const [isLoadingNearbyStops, setIsLoadingNearbyStops] = useState<boolean>(false);

  const [savedPlaces, setSavedPlaces] = useState<SavedPlace[]>(() => getSavedPlaces());
  const [travelHistory, setTravelHistory] = useState<TravelHistoryItem[]>(() => getTravelHistory());

  const [routesResponse, setRoutesResponse] = useState<TransitRoutesResponse | null>(null);
  const [selectedRouteIndex, setSelectedRouteIndex] = useState<number>(0);
  const [selectedStepIndex, setSelectedStepIndex] = useState<number | null>(null);
  const [isNavigating, setIsNavigating] = useState<boolean>(false);
  const [viewMode, setViewMode] = useState<'map' | 'streetview'>('map');
  const [showLiveUpcomingSteps, setShowLiveUpcomingSteps] = useState<boolean>(false);

  const [isLoadingRoutes, setIsLoadingRoutes] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [isConfigGuideOpen, setIsConfigGuideOpen] = useState<boolean>(false);
  const [guideModalState, setGuideModalState] = useState<{ open: boolean; tab: GuideTab }>({
    open: false,
    tab: 'how-to-use',
  });
  const [quotaExceeded, setQuotaExceeded] = useState<boolean>(false);

  useEffect(() => {
    const handleQuota = () => setQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', handleQuota);
    return () => window.removeEventListener('gmp-quota-exceeded', handleQuota);
  }, []);

  const activeRoute: JourneyRoute | null = useMemo(
    () => routesResponse?.routes?.[selectedRouteIndex] || null,
    [routesResponse, selectedRouteIndex]
  );

  // Single unified Live Journey GPS tracking instance across the entire app
  const tracking = useLiveJourneyTracking(
    activeRoute,
    selectedStepIndex,
    (idx) => setSelectedStepIndex(idx)
  );

  const liveSteps = activeRoute?.steps || [];
  const effectiveLiveStepIndex =
    selectedStepIndex !== null && selectedStepIndex !== undefined ? selectedStepIndex : 0;
  const currentLiveStep = liveSteps[effectiveLiveStepIndex];
  const nextLiveStep =
    effectiveLiveStepIndex < liveSteps.length - 1 ? liveSteps[effectiveLiveStepIndex + 1] : null;
  const afterNextLiveStep =
    effectiveLiveStepIndex + 1 < liveSteps.length - 1 ? liveSteps[effectiveLiveStepIndex + 2] : null;

  const currentLiveManeuver = useMemo(
    () =>
      currentLiveStep
        ? parseStepManeuver(
            currentLiveStep,
            effectiveLiveStepIndex,
            liveSteps.length,
            tracking.userLocation,
            nextLiveStep
          )
        : null,
    [currentLiveStep, effectiveLiveStepIndex, liveSteps.length, tracking.userLocation, nextLiveStep]
  );

  const nextLiveManeuver = useMemo(
    () =>
      nextLiveStep
        ? parseStepManeuver(
            nextLiveStep,
            effectiveLiveStepIndex + 1,
            liveSteps.length,
            tracking.userLocation,
            afterNextLiveStep
          )
        : null,
    [nextLiveStep, effectiveLiveStepIndex, liveSteps.length, tracking.userLocation, afterNextLiveStep]
  );

  const activeSegmentMode = useMemo(
    () => getVerifiedStepMode(currentLiveStep),
    [currentLiveStep]
  );

  const handleSwapLocations = () => {
    const tempLoc = startLocation;
    const tempCoords = startCoords;
    setStartLocation(destination);
    setStartCoords(destCoords);
    setDestination(tempLoc);
    setDestCoords(tempCoords);
    if (errorMessage) setErrorMessage(null);
  };

  const handleStartLocationChange = (val: string, coords?: LocationCoordinates) => {
    setStartLocation(val);
    setStartCoords(coords);
  };

  const handleDestinationChange = (val: string, coords?: LocationCoordinates) => {
    setDestination(val);
    setDestCoords(coords);
  };

  const handleFetchNearbyStops = async (lat: number, lng: number) => {
    try {
      setIsLoadingNearbyStops(true);
      setNearbyReferenceCoords({ lat, lng });
      setFocusedNearbyStop(null);
      const res = await fetch('/api/places/nearby-transit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ lat, lng, radius: 2000 }),
      });
      if (!res.ok) throw new Error('Failed to fetch nearby transit stops');
      const data = await res.json();
      setNearbyStops(data.stops || []);
    } catch (err) {
      console.error('Error fetching nearby transit:', err);
    } finally {
      setIsLoadingNearbyStops(false);
    }
  };

  const handleSearchNearbyStops = async (query: string) => {
    try {
      setIsLoadingNearbyStops(true);
      setFocusedNearbyStop(null);
      const res = await fetch('/api/places/nearby-transit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          lat: nearbyReferenceCoords?.lat ?? startCoords?.lat,
          lng: nearbyReferenceCoords?.lng ?? startCoords?.lng,
          query,
        }),
      });
      if (!res.ok) throw new Error('Failed to search transit stops');
      const data = await res.json();
      setNearbyStops(data.stops || []);
    } catch (err) {
      console.error('Error searching nearby transit:', err);
    } finally {
      setIsLoadingNearbyStops(false);
    }
  };

  const executeFindRoutes = async (params?: {
    originName?: string;
    originCoords?: LocationCoordinates;
    destName?: string;
    destCoords?: LocationCoordinates;
  }) => {
    const trimmedStart = (params?.originName ?? startLocation).trim();
    const trimmedDest = (params?.destName ?? destination).trim();
    const effStartCoords = params?.originName !== undefined ? params.originCoords : startCoords;
    const effDestCoords = params?.destName !== undefined ? params.destCoords : destCoords;

    if (!trimmedStart && !trimmedDest) {
      setErrorMessage(
        'Please enter both your starting location and destination to plan your journey.'
      );
      return;
    }
    if (!trimmedStart) {
      setErrorMessage('Please enter your starting location.');
      return;
    }
    if (!trimmedDest) {
      setErrorMessage('Please enter your destination.');
      return;
    }
    if (trimmedStart.toLowerCase() === trimmedDest.toLowerCase()) {
      setErrorMessage(
        'Your starting location and destination are the same. Please choose different locations.'
      );
      return;
    }

    setErrorMessage(null);
    setIsLoadingRoutes(true);
    setIsNavigating(false);
    tracking.endTracking();

    try {
      const response = await fetch('/api/routes/transit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          origin: {
            lat: effStartCoords?.lat,
            lng: effStartCoords?.lng,
            name: trimmedStart,
          },
          destination: {
            lat: effDestCoords?.lat,
            lng: effDestCoords?.lng,
            name: trimmedDest,
          },
          routingPreference,
        }),
      });

      if (!response.ok) {
        const errJson = await response.json().catch(() => ({}));
        throw new Error(errJson.error || errJson.details || 'Unable to compute transit routes');
      }

      const data: TransitRoutesResponse = await response.json();
      setRoutesResponse(data);

      const resolvedOriginCoords = data.origin
        ? { lat: data.origin.lat, lng: data.origin.lng }
        : effStartCoords;
      const resolvedDestCoords = data.destination
        ? { lat: data.destination.lat, lng: data.destination.lng }
        : effDestCoords;

      if (resolvedOriginCoords) setStartCoords(resolvedOriginCoords);
      if (resolvedDestCoords) setDestCoords(resolvedDestCoords);

      if (data.routes && data.routes.length > 0) {
        const recIndex = data.routes.findIndex((r) => r.isRecommended);
        const chosenIdx = recIndex >= 0 ? recIndex : 0;
        setSelectedRouteIndex(chosenIdx);
        setSelectedStepIndex(null);

        const chosenRoute: JourneyRoute = data.routes[chosenIdx];
        const nextHistory = recordJourneyHistory({
          originName: trimmedStart,
          originCoords: resolvedOriginCoords,
          destinationName: trimmedDest,
          destinationCoords: resolvedDestCoords,
          route: chosenRoute,
        });
        setTravelHistory(nextHistory);
      }
    } catch (err: any) {
      console.error('Route calculation error:', err);
      setErrorMessage(err.message || 'Error occurred while contacting Google Routes service.');
    } finally {
      setIsLoadingRoutes(false);
    }
  };

  const handleFindRoutes = () => executeFindRoutes();

  const handleRepeatHistoryTrip = (item: TravelHistoryItem) => {
    setStartLocation(item.originName);
    setStartCoords(item.originCoords);
    setDestination(item.destinationName);
    setDestCoords(item.destinationCoords);
    setIsNavigating(false);
    setSelectedStepIndex(null);
    setActiveSection('plan');
    setMobilePlanPane('panel');
    executeFindRoutes({
      originName: item.originName,
      originCoords: item.originCoords,
      destName: item.destinationName,
      destCoords: item.destinationCoords,
    });
  };

  const handleSavePlace = (input: {
    label: string;
    category: SavedPlaceCategory;
    address: string;
    coordinates?: LocationCoordinates;
  }) => {
    setSavedPlaces(saveNewPlace(input));
  };

  const handleUpdatePlace = (
    id: string,
    updates: Partial<Pick<SavedPlace, 'label' | 'category' | 'address' | 'coordinates'>>
  ) => {
    setSavedPlaces(updateSavedPlace(id, updates));
  };

  const handleDeletePlace = (id: string) => {
    setSavedPlaces(deleteSavedPlace(id));
  };

  const handleDeleteHistoryItem = (id: string) => {
    setTravelHistory(deleteHistoryItem(id));
  };

  const handleClearAllHistory = () => {
    setTravelHistory(clearAllTravelHistory());
  };

  const handleResetSearch = () => {
    tracking.endTracking();
    setRoutesResponse(null);
    setSelectedStepIndex(null);
    setIsNavigating(false);
    setViewMode('map');
    setErrorMessage(null);
    setShowLiveUpcomingSteps(false);
  };

  const handleStartJourney = () => {
    setIsNavigating(true);
    setSelectedStepIndex(0);
    setViewMode('map');
    tracking.startTracking();
    if (activeRoute) {
      setTravelHistory(
        recordJourneyHistory({
          originName: startLocation,
          originCoords: startCoords,
          destinationName: destination,
          destinationCoords: destCoords,
          route: activeRoute,
        })
      );
    }
  };

  const handleEndJourney = () => {
    tracking.endTracking();
    setIsNavigating(false);
    setSelectedStepIndex(null);
    setShowLiveUpcomingSteps(false);
  };

  const handleSelectStep = (idx: number | null, preferredView?: 'map' | 'streetview') => {
    setSelectedStepIndex(idx);
    if (preferredView) {
      setViewMode(preferredView);
      if (window.innerWidth < 1024 && idx !== null) {
        setMobilePlanPane('map');
      }
    }
  };

  const handleUseStopAsOrigin = (name: string, coords?: LocationCoordinates) => {
    handleStartLocationChange(name, coords);
    setActiveSection('plan');
    setMobilePlanPane('panel');
  };

  const handleUseStopAsDestination = (name: string, coords?: LocationCoordinates) => {
    handleDestinationChange(name, coords);
    setActiveSection('plan');
    setMobilePlanPane('panel');
  };

  const googleMapsDirectionsUrl = useMemo(() => {
    const originParam = startCoords ? `${startCoords.lat},${startCoords.lng}` : startLocation;
    const destParam = destCoords ? `${destCoords.lat},${destCoords.lng}` : destination;
    if (!originParam && !destParam) return 'https://www.google.com/maps';
    return `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(originParam)}&destination=${encodeURIComponent(destParam)}&travelmode=transit`;
  }, [startCoords, startLocation, destCoords, destination]);

  const content = (
    <div className="min-h-screen bg-[#F6F8FC] text-slate-900 flex flex-col font-['Plus_Jakarta_Sans',sans-serif]">
      {/* Top Quota Warning Banner (only if triggered) */}
      {quotaExceeded && (
        <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2 text-xs text-center sticky top-0 z-50">
          <span>
            Google Maps Platform quota reached. App owners can review account quota on the{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold"
            >
              maps developer site
            </a>
            .
          </span>
        </div>
      )}

      <Navbar
        activeSection={activeSection}
        onSelectSection={(sec) => {
          setActiveSection(sec);
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
        onOpenGuide={(tab) => setGuideModalState({ open: true, tab })}
        onOpenMapsConfig={() => setIsConfigGuideOpen(true)}
        isNavigating={isNavigating}
        savedCount={savedPlaces.length}
        historyCount={travelHistory.length}
        nearbyCount={nearbyStops.length}
      />

      <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-6">
        <AnimatePresence mode="wait">
          {/* 1. PLAN JOURNEY VIEW (DEFAULT) */}
          {activeSection === 'plan' && (
            <motion.div
              key="section-plan"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.2 }}
              className="space-y-4"
            >
              {/* Mobile View Switcher (< lg): Planner/Routes vs Map */}
              <div className="lg:hidden flex items-center justify-between gap-2 bg-white p-1 rounded-xl border border-slate-200">
                <button
                  type="button"
                  onClick={() => setMobilePlanPane('panel')}
                  className={`flex-1 min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                    mobilePlanPane === 'panel'
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <List className="w-3.5 h-3.5" />
                  <span>
                    {isNavigating
                      ? 'Live Navigation'
                      : routesResponse?.routes?.length
                      ? `Routes (${routesResponse.routes.length})`
                      : 'Plan Route'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setMobilePlanPane('map')}
                  className={`flex-1 min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                    mobilePlanPane === 'map'
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <MapIcon className="w-3.5 h-3.5" />
                  <span>{viewMode === 'streetview' ? 'Street View' : 'Map View'}</span>
                </button>
              </div>

              {/* Desktop Split Workspace (Left: Controls & Routes / Live Mode · Right: Persistent Map) */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                {/* Left Column */}
                <div
                  className={`lg:col-span-5 space-y-4 ${
                    mobilePlanPane === 'panel' ? 'block' : 'hidden lg:block'
                  }`}
                >
                  {isNavigating && activeRoute ? (
                    /* Dedicated LIVE JOURNEY MODE Panel */
                    <div className="space-y-3">
                      <div className="bg-white rounded-2xl border border-emerald-200 px-4 py-3 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-700 block">
                            Live Journey Active · {activeRoute.categoryLabel}
                          </span>
                          <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900 truncate mt-0.5">
                            <span className="truncate">{startLocation}</span>
                            <ArrowRight className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                            <span className="truncate">{destination}</span>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => setMobilePlanPane('map')}
                          className="lg:hidden nr-btn px-2.5 py-1.5 rounded-lg bg-emerald-50 text-emerald-800 border border-emerald-200 text-xs font-bold shrink-0 cursor-pointer"
                        >
                          Map
                        </button>
                      </div>

                      <BottomNavigationPanel
                        trackingStatus={tracking.trackingStatus}
                        userLocation={tracking.userLocation}
                        statusMessage={tracking.statusMessage}
                        autoRecenter={tracking.autoRecenter}
                        activeStepIndex={effectiveLiveStepIndex}
                        totalSteps={liveSteps.length}
                        distanceTravelledMeters={tracking.distanceTravelledMeters}
                        totalDistanceMeters={tracking.totalDistanceMeters}
                        remainingDistanceMeters={tracking.remainingDistanceMeters}
                        progressPercent={tracking.progressPercent}
                        currentManeuver={currentLiveManeuver}
                        nextManeuver={nextLiveManeuver}
                        offRouteInfo={tracking.offRouteInfo}
                        transportNotice={tracking.transportNotice}
                        transportMode={activeSegmentMode}
                        voiceSupported={tracking.voiceSupported}
                        voiceEnabled={tracking.voiceEnabled}
                        onToggleVoice={tracking.toggleVoiceGuidance}
                        onSpeakCurrentStep={tracking.speakCurrentStep}
                        getDownCandidates={tracking.getDownCandidates}
                        getDownAlert={tracking.getDownAlert}
                        onEnableGetDownAlert={tracking.enableGetDownAlert}
                        onDisableGetDownAlert={tracking.disableGetDownAlert}
                        onSelectGetDownStop={tracking.selectGetDownStop}
                        onChangeGetDownThreshold={tracking.setGetDownThreshold}
                        onDismissGetDownBanner={tracking.dismissGetDownBanner}
                        onPause={tracking.pauseTracking}
                        onResume={tracking.resumeTracking}
                        onEndJourney={handleEndJourney}
                        onRecenter={tracking.recenter}
                        onPrevStep={tracking.prevStep}
                        onNextStep={tracking.nextStep}
                        googleMapsUrl={googleMapsDirectionsUrl}
                      />

                      {/* Collapsible Live Step Jump List */}
                      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
                        <button
                          type="button"
                          onClick={() => setShowLiveUpcomingSteps((prev) => !prev)}
                          className="w-full px-4 py-3 flex items-center justify-between text-xs font-bold text-slate-800 hover:bg-slate-50 cursor-pointer"
                        >
                          <span className="inline-flex items-center gap-2">
                            <Navigation className="w-3.5 h-3.5 text-emerald-600" />
                            <span>All Journey Steps ({liveSteps.length})</span>
                          </span>
                          {showLiveUpcomingSteps ? (
                            <ChevronUp className="w-4 h-4 text-slate-400" />
                          ) : (
                            <ChevronDown className="w-4 h-4 text-slate-400" />
                          )}
                        </button>

                        {showLiveUpcomingSteps && (
                          <div className="border-t border-slate-100 divide-y divide-slate-100 max-h-64 overflow-y-auto">
                            {liveSteps.map((step, sIdx) => {
                              const isCurrent = sIdx === effectiveLiveStepIndex;
                              return (
                                <button
                                  key={sIdx}
                                  type="button"
                                  onClick={() => handleSelectStep(sIdx, 'map')}
                                  className={`w-full text-left px-4 py-2.5 text-xs flex items-start justify-between gap-2 cursor-pointer ${
                                    isCurrent
                                      ? 'bg-emerald-50 text-emerald-950 font-semibold'
                                      : 'hover:bg-slate-50 text-slate-700'
                                  }`}
                                >
                                  <span className="truncate">
                                    {sIdx + 1}.{' '}
                                    {step.transitDetails
                                      ? `${step.transitDetails.line.shortName || step.transitDetails.line.name}: ${step.transitDetails.departureStop.name} → ${step.transitDetails.arrivalStop.name}`
                                      : step.instructions}
                                  </span>
                                  <span className="nr-tabular text-[11px] text-slate-500 shrink-0">
                                    {step.durationText}
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    </div>
                  ) : (
                    /* Standard Planning View: Search + Route Comparison */
                    <>
                      <RouteSearchForm
                        startLocation={startLocation}
                        startCoords={startCoords}
                        destination={destination}
                        destCoords={destCoords}
                        onStartLocationChange={handleStartLocationChange}
                        onDestinationChange={handleDestinationChange}
                        onSwapLocations={handleSwapLocations}
                        onSubmitSearch={handleFindRoutes}
                        isLoading={isLoadingRoutes}
                        errorMessage={errorMessage}
                        onClearError={() => setErrorMessage(null)}
                        isGoogleMapsLoaded={isApiKeyConfigured}
                        routingPreference={routingPreference}
                        onChangeRoutingPreference={setRoutingPreference}
                        onFetchNearbyStops={handleFetchNearbyStops}
                        savedPlaces={savedPlaces}
                        nearbyStopsCount={nearbyStops.length}
                        onOpenNearbyTab={() => setActiveSection('nearby')}
                      />

                      <JourneyResultsArea
                        routesResponse={routesResponse}
                        selectedRouteIndex={selectedRouteIndex}
                        onSelectRouteIndex={setSelectedRouteIndex}
                        selectedStepIndex={selectedStepIndex}
                        onSelectStepIndex={handleSelectStep}
                        activeViewMode={viewMode}
                        isNavigating={isNavigating}
                        onStartJourney={handleStartJourney}
                        isLoading={isLoadingRoutes}
                        errorMessage={null}
                        startLocation={startLocation}
                        destination={destination}
                        startCoords={startCoords}
                        destCoords={destCoords}
                        onResetSearch={handleResetSearch}
                      />
                    </>
                  )}
                </div>

                {/* Right Column: Persistent Spacious Google Map */}
                <div
                  id="visual-journey-workspace"
                  className={`lg:col-span-7 ${
                    mobilePlanPane === 'map' ? 'block' : 'hidden lg:block'
                  }`}
                >
                  <div className="lg:sticky lg:top-20">
                    <InteractiveTransitMap
                      originName={startLocation}
                      destinationName={destination}
                      originCoords={startCoords}
                      destinationCoords={destCoords}
                      isApiKeyConfigured={isApiKeyConfigured}
                      selectedRoute={activeRoute}
                      selectedStepIndex={selectedStepIndex}
                      onSelectStepIndex={(idx) => handleSelectStep(idx)}
                      isNavigating={isNavigating}
                      onToggleNavigation={() => {
                        if (isNavigating) {
                          handleEndJourney();
                        } else {
                          handleStartJourney();
                        }
                      }}
                      activeViewMode={viewMode}
                      onChangeViewMode={setViewMode}
                      nearbyStops={nearbyStops}
                      focusedNearbyStop={focusedNearbyStop}
                      onSelectNearbyOrigin={handleUseStopAsOrigin}
                      onSelectNearbyDestination={handleUseStopAsDestination}
                      externalTracking={tracking}
                      hideNavigationDock={true}
                    />
                  </div>
                </div>
              </div>
            </motion.div>
          )}

          {/* 2. NEARBY STOPS VIEW (SEPARATE TAB/PAGE) */}
          {activeSection === 'nearby' && (
            <motion.div
              key="section-nearby"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.2 }}
              className="space-y-4"
            >
              {/* Mobile List/Map Toggle */}
              <div className="lg:hidden flex items-center justify-between gap-2 bg-white p-1 rounded-xl border border-slate-200">
                <button
                  type="button"
                  onClick={() => setMobileNearbyPane('list')}
                  className={`flex-1 min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                    mobileNearbyPane === 'list'
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <List className="w-3.5 h-3.5" />
                  <span>Nearby List ({nearbyStops.length})</span>
                </button>
                <button
                  type="button"
                  onClick={() => setMobileNearbyPane('map')}
                  className={`flex-1 min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                    mobileNearbyPane === 'map'
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <MapIcon className="w-3.5 h-3.5" />
                  <span>Stops Map</span>
                </button>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                <div
                  className={`lg:col-span-5 ${
                    mobileNearbyPane === 'list' ? 'block' : 'hidden lg:block'
                  }`}
                >
                  <NearbyStopsPanel
                    stops={nearbyStops}
                    isLoading={isLoadingNearbyStops}
                    referenceCoords={nearbyReferenceCoords}
                    onDiscoverByGPS={(coords) => handleFetchNearbyStops(coords.lat, coords.lng)}
                    onSearchStops={handleSearchNearbyStops}
                    onSetOrigin={handleUseStopAsOrigin}
                    onSetDestination={handleUseStopAsDestination}
                    onFocusStopOnMap={(stop) => {
                      setFocusedNearbyStop(stop);
                      if (window.innerWidth < 1024) {
                        setMobileNearbyPane('map');
                      }
                    }}
                  />
                </div>

                <div
                  className={`lg:col-span-7 ${
                    mobileNearbyPane === 'map' ? 'block' : 'hidden lg:block'
                  }`}
                >
                  <div className="lg:sticky lg:top-20">
                    <InteractiveTransitMap
                      originName={startLocation}
                      destinationName={destination}
                      originCoords={nearbyReferenceCoords || startCoords}
                      destinationCoords={destCoords}
                      isApiKeyConfigured={isApiKeyConfigured}
                      selectedRoute={null}
                      selectedStepIndex={null}
                      onSelectStepIndex={() => {}}
                      isNavigating={false}
                      nearbyStops={nearbyStops}
                      focusedNearbyStop={focusedNearbyStop}
                      onSelectNearbyOrigin={handleUseStopAsOrigin}
                      onSelectNearbyDestination={handleUseStopAsDestination}
                      hideNavigationDock={true}
                      mapTitle="Nearby BMTC & Metro Map"
                      mapSubtitle="Tap any stop marker to set as From or To"
                    />
                  </div>
                </div>
              </div>
            </motion.div>
          )}

          {/* 3. SAVED PLACES VIEW (SEPARATE TAB/PAGE) */}
          {activeSection === 'saved' && (
            <motion.div
              key="section-saved"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.2 }}
              className="max-w-4xl mx-auto"
            >
              <SavedPlacesAndHistoryPanel
                view="places"
                savedPlaces={savedPlaces}
                travelHistory={travelHistory}
                currentOriginName={startLocation}
                currentOriginCoords={startCoords}
                currentDestName={destination}
                currentDestCoords={destCoords}
                onSavePlace={handleSavePlace}
                onUpdatePlace={handleUpdatePlace}
                onDeletePlace={handleDeletePlace}
                onSetOrigin={handleUseStopAsOrigin}
                onSetDestination={handleUseStopAsDestination}
                onRepeatHistoryTrip={handleRepeatHistoryTrip}
                onDeleteHistoryItem={handleDeleteHistoryItem}
                onClearAllHistory={handleClearAllHistory}
              />
            </motion.div>
          )}

          {/* 4. TRAVEL HISTORY VIEW (SEPARATE TAB/PAGE) */}
          {activeSection === 'history' && (
            <motion.div
              key="section-history"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.2 }}
              className="max-w-4xl mx-auto"
            >
              <SavedPlacesAndHistoryPanel
                view="history"
                savedPlaces={savedPlaces}
                travelHistory={travelHistory}
                currentOriginName={startLocation}
                currentOriginCoords={startCoords}
                currentDestName={destination}
                currentDestCoords={destCoords}
                onSavePlace={handleSavePlace}
                onUpdatePlace={handleUpdatePlace}
                onDeletePlace={handleDeletePlace}
                onSetOrigin={handleUseStopAsOrigin}
                onSetDestination={handleUseStopAsDestination}
                onRepeatHistoryTrip={handleRepeatHistoryTrip}
                onDeleteHistoryItem={handleDeleteHistoryItem}
                onClearAllHistory={handleClearAllHistory}
              />
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      <Footer
        onSelectSection={(sec) => setActiveSection(sec)}
        onOpenGuide={(tab) => setGuideModalState({ open: true, tab })}
      />

      <TravelGuideModal
        isOpen={guideModalState.open}
        initialTab={guideModalState.tab}
        onClose={() => setGuideModalState((prev) => ({ ...prev, open: false }))}
        onPlanJourney={() => setActiveSection('plan')}
      />

      <MapsConfigGuideModal
        isOpen={isConfigGuideOpen}
        onClose={() => setIsConfigGuideOpen(false)}
        isApiKeyConfigured={isApiKeyConfigured}
      />
    </div>
  );

  if (isApiKeyConfigured) {
    return (
      <MotionConfig reducedMotion="user">
        <APIProvider apiKey={GOOGLE_MAPS_API_KEY} solutionChannel="GMP_aistudio">
          {content}
        </APIProvider>
      </MotionConfig>
    );
  }

  return <MotionConfig reducedMotion="user">{content}</MotionConfig>;
}
