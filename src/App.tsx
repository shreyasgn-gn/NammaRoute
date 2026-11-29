/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { APIProvider } from '@vis.gl/react-google-maps';
import { motion, AnimatePresence, MotionConfig } from 'motion/react';
import { Navbar } from './components/Navbar';
import { RouteSearchForm } from './components/RouteSearchForm';
import { TravelModeSelector } from './components/TravelModeSelector';
import { InteractiveTransitMap } from './components/InteractiveTransitMap';
import { JourneyResultsArea } from './components/JourneyResultsArea';
import { NavigationGuidancePanel } from './components/NavigationGuidancePanel';
import { HowToUseSection } from './components/HowToUseSection';
import { TransitEssentials } from './components/TransitEssentials';
import { Footer } from './components/Footer';
import { MapsConfigGuideModal } from './components/MapsConfigGuideModal';
import { NearbyStopsPanel } from './components/NearbyStopsPanel';
import { SavedPlacesAndHistoryPanel } from './components/SavedPlacesAndHistoryPanel';
import { TravelMode, LocationCoordinates } from './types/transit';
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
import {
  ChevronDown,
  ChevronUp,
  MapPin,
  Navigation,
  ExternalLink,
  Layers,
  Sparkles,
  ArrowRight,
  Play,
  RotateCcw,
} from 'lucide-react';

const GOOGLE_MAPS_API_KEY = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '').trim();
const isApiKeyConfigured = Boolean(GOOGLE_MAPS_API_KEY.length > 0);

export default function App() {
  const [startLocation, setStartLocation] = useState<string>('');
  const [startCoords, setStartCoords] = useState<LocationCoordinates | undefined>(undefined);
  const [destination, setDestination] = useState<string>('');
  const [destCoords, setDestCoords] = useState<LocationCoordinates | undefined>(undefined);

  const [selectedMode, setSelectedMode] = useState<TravelMode>('combined');
  const [routingPreference, setRoutingPreference] = useState<'DEFAULT' | 'FEWER_TRANSFERS' | 'LESS_WALKING'>('DEFAULT');

  const [nearbyStops, setNearbyStops] = useState<NearbyTransitStop[]>([]);
  const [nearbyReferenceCoords, setNearbyReferenceCoords] = useState<LocationCoordinates | undefined>(undefined);
  const [focusedNearbyStop, setFocusedNearbyStop] = useState<NearbyTransitStop | null>(null);
  const [isLoadingNearbyStops, setIsLoadingNearbyStops] = useState<boolean>(false);

  const [savedPlaces, setSavedPlaces] = useState<SavedPlace[]>(() => getSavedPlaces());
  const [travelHistory, setTravelHistory] = useState<TravelHistoryItem[]>(() => getTravelHistory());

  const [routesResponse, setRoutesResponse] = useState<TransitRoutesResponse | null>(null);
  const [selectedRouteIndex, setSelectedRouteIndex] = useState<number>(0);
  const [selectedStepIndex, setSelectedStepIndex] = useState<number | null>(null);
  const [isNavigating, setIsNavigating] = useState<boolean>(false);
  const [viewMode, setViewMode] = useState<'map' | 'streetview'>('map');

  // Mobile expandable instructions drawer state (Requirement 10)
  const [isMobilePanelExpanded, setIsMobilePanelExpanded] = useState<boolean>(true);

  const [isLoadingRoutes, setIsLoadingRoutes] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [isConfigGuideOpen, setIsConfigGuideOpen] = useState<boolean>(false);
  const [quotaExceeded, setQuotaExceeded] = useState<boolean>(false);

  // Client-side quota event listener per Google Maps Platform guidelines
  useEffect(() => {
    const handleQuota = () => setQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', handleQuota);
    return () => window.removeEventListener('gmp-quota-exceeded', handleQuota);
  }, []);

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

  // Fetch nearby transit stops around specified coordinates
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

      if (!res.ok) {
        throw new Error('Failed to fetch nearby transit stops');
      }

      const data = await res.json();
      setNearbyStops(data.stops || []);
    } catch (err) {
      console.error('Error fetching nearby transit:', err);
    } finally {
      setIsLoadingNearbyStops(false);
    }
  };

  // Search transit stops/stations in Bengaluru by name or area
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

      if (!res.ok) {
        throw new Error('Failed to search transit stops');
      }

      const data = await res.json();
      setNearbyStops(data.stops || []);
    } catch (err) {
      console.error('Error searching nearby transit:', err);
    } finally {
      setIsLoadingNearbyStops(false);
    }
  };

  // Helper: Execute route search with explicit overrides (used by both form submit & Repeat History)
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
      setErrorMessage('Please enter both your starting location and destination to plan your journey.');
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
      setErrorMessage('Your starting location and destination are the same. Please choose different locations.');
      return;
    }

    setErrorMessage(null);
    setIsLoadingRoutes(true);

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

      if (resolvedOriginCoords) {
        setStartCoords(resolvedOriginCoords);
      }
      if (resolvedDestCoords) {
        setDestCoords(resolvedDestCoords);
      }

      // Default selection to recommended route index and log to Travel History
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

      setTimeout(() => {
        const resultsEl = document.getElementById('visual-journey-workspace');
        if (resultsEl) {
          resultsEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      }, 100);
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
    setRoutesResponse(null);
    setSelectedStepIndex(null);
    setIsNavigating(false);
    setViewMode('map');
    setErrorMessage(null);
  };

  const handleStartJourney = () => {
    setIsNavigating(true);
    if (selectedStepIndex === null) {
      setSelectedStepIndex(0);
    }
    setViewMode('map');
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
    setIsNavigating(false);
    setSelectedStepIndex(null);
  };

  const scrollToSection = (id: string) => {
    const targetId = id === 'transport-guide' ? 'transit-essentials' : id;
    const element = document.getElementById(targetId);
    if (element) {
      element.scrollIntoView({ behavior: 'smooth' });
    }
  };

  const activeRoute = routesResponse?.routes?.[selectedRouteIndex] || null;

  // Step selection handler: Keep Map as default, never automatically switch to Street View (Requirement 1)
  const handleSelectStep = (idx: number | null, preferredView?: 'map' | 'streetview') => {
    setSelectedStepIndex(idx);
    if (preferredView) {
      setViewMode(preferredView);
    }
  };

  // External Google Maps directions URL (Requirement 9)
  const googleMapsDirectionsUrl = React.useMemo(() => {
    const originParam = startCoords ? `${startCoords.lat},${startCoords.lng}` : startLocation;
    const destParam = destCoords ? `${destCoords.lat},${destCoords.lng}` : destination;
    if (!originParam && !destParam) return 'https://www.google.com/maps';
    return `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(originParam)}&destination=${encodeURIComponent(destParam)}&travelmode=transit`;
  }, [startCoords, startLocation, destCoords, destination]);

  const content = (
    <div className="min-h-screen bg-white text-slate-900 flex flex-col font-['Plus_Jakarta_Sans',sans-serif]">
      {/* Top Bar Quota Warning Banner (if triggered) */}
      {quotaExceeded && (
        <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </div>
      )}

      {/* Top Bar Navigation */}
      <Navbar onScrollTo={scrollToSection} />

      <main className="flex-1">
        {/* Hero Section */}
        <section className="bg-gradient-to-b from-slate-50 to-white pt-10 pb-8 sm:pt-12 sm:pb-10 border-b border-slate-100 overflow-hidden">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 text-center sm:text-left">
            <div className="max-w-3xl">
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
                className="flex items-center justify-center sm:justify-start gap-2 mb-2.5 text-xs text-slate-500 font-medium"
              >
                <span className="font-semibold text-emerald-700 tracking-wide uppercase">
                  Bengaluru Travel Assistant
                </span>
                <span aria-hidden="true" className="text-slate-300">·</span>
                <span>BMTC Bus</span>
                <span aria-hidden="true" className="text-slate-300">·</span>
                <span>Namma Metro</span>
                <span aria-hidden="true" className="text-slate-300">·</span>
                <span>Walking Routes</span>
              </motion.div>
              <motion.h1
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.42, delay: 0.06, ease: [0.22, 1, 0.36, 1] }}
                className="text-3xl sm:text-4xl lg:text-5xl font-extrabold text-[#0B1E3F] tracking-tight text-balance leading-tight"
              >
                Find Your Way Around Bengaluru
              </motion.h1>
              <motion.p
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.42, delay: 0.12, ease: [0.22, 1, 0.36, 1] }}
                className="text-base sm:text-lg text-slate-600 mt-2.5 font-medium text-balance"
              >
                Simple, reliable travel guidance for everyone.
              </motion.p>
              <motion.p
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.42, delay: 0.18, ease: [0.22, 1, 0.36, 1] }}
                className="text-xs sm:text-sm text-slate-500 mt-2 leading-relaxed max-w-2xl"
              >
                Depart from your current location or enter any Bengaluru address to discover verified BMTC bus connections, Namma Metro corridors, and first-mile/last-mile walking directions.
              </motion.p>
            </div>
          </div>
        </section>

        {/* Search & Planner Section */}
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10">
          <AnimatePresence mode="wait">
          {/* If NO routes yet: Standard Clean Planning View */}
          {!routesResponse || !routesResponse.success ? (
            <motion.div
              key="planning-view"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.26, ease: [0.22, 1, 0.36, 1] }}
              className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start"
            >
              {/* Left Column: Route Search Form + Saved Places & Travel History */}
              <div className="lg:col-span-6 space-y-6">
                <div>
                  <h2 className="text-xl font-bold text-slate-900 tracking-tight mb-1">
                    Plan Your Journey
                  </h2>
                  <p className="text-xs text-slate-500">
                    Use your current GPS location or type an origin and destination to calculate real transit itineraries.
                  </p>
                </div>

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
                  nearbyStops={nearbyStops}
                  isLoadingNearbyStops={isLoadingNearbyStops}
                  onFetchNearbyStops={handleFetchNearbyStops}
                />

                {/* Route Loading Skeleton / Empty Transit Response Notice when searching from Planning View */}
                <AnimatePresence>
                  {(isLoadingRoutes || (routesResponse && !routesResponse.success)) && (
                    <motion.div
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -6 }}
                      transition={{ duration: 0.24 }}
                    >
                      <JourneyResultsArea
                        routesResponse={routesResponse}
                        selectedRouteIndex={selectedRouteIndex}
                        onSelectRouteIndex={setSelectedRouteIndex}
                        selectedStepIndex={selectedStepIndex}
                        onSelectStepIndex={handleSelectStep}
                        activeViewMode={viewMode}
                        onChangeViewMode={setViewMode}
                        isNavigating={isNavigating}
                        onToggleNavigation={() => setIsNavigating((prev) => !prev)}
                        isLoading={isLoadingRoutes}
                        errorMessage={null}
                        startLocation={startLocation}
                        destination={destination}
                        startCoords={startCoords}
                        destCoords={destCoords}
                        onResetSearch={handleResetSearch}
                        selectedMode={selectedMode}
                        onChangeMode={setSelectedMode}
                      />
                    </motion.div>
                  )}
                </AnimatePresence>

                <SavedPlacesAndHistoryPanel
                  savedPlaces={savedPlaces}
                  travelHistory={travelHistory}
                  currentOriginName={startLocation}
                  currentOriginCoords={startCoords}
                  currentDestName={destination}
                  currentDestCoords={destCoords}
                  onSavePlace={handleSavePlace}
                  onUpdatePlace={handleUpdatePlace}
                  onDeletePlace={handleDeletePlace}
                  onSetOrigin={handleStartLocationChange}
                  onSetDestination={handleDestinationChange}
                  onRepeatHistoryTrip={handleRepeatHistoryTrip}
                  onDeleteHistoryItem={handleDeleteHistoryItem}
                  onClearAllHistory={handleClearAllHistory}
                />
              </div>

              {/* Right Column: Interactive Map Preview + Nearby Bus Stops & Metro Stations */}
              <div className="lg:col-span-6 space-y-6">
                <InteractiveTransitMap
                  originName={startLocation}
                  destinationName={destination}
                  originCoords={startCoords}
                  destinationCoords={destCoords}
                  isApiKeyConfigured={isApiKeyConfigured}
                  selectedRoute={null}
                  selectedStepIndex={null}
                  onSelectStepIndex={() => {}}
                  isNavigating={false}
                  onToggleNavigation={() => {}}
                  nearbyStops={nearbyStops}
                  focusedNearbyStop={focusedNearbyStop}
                  onSelectNearbyOrigin={handleStartLocationChange}
                  onSelectNearbyDestination={handleDestinationChange}
                />

                <NearbyStopsPanel
                  stops={nearbyStops}
                  isLoading={isLoadingNearbyStops}
                  referenceCoords={nearbyReferenceCoords}
                  onDiscoverByGPS={(coords) => handleFetchNearbyStops(coords.lat, coords.lng)}
                  onSearchStops={handleSearchNearbyStops}
                  onSetOrigin={handleStartLocationChange}
                  onSetDestination={handleDestinationChange}
                  onFocusStopOnMap={(stop) => setFocusedNearbyStop(stop)}
                />
              </div>
            </motion.div>
          ) : (
            /* When Routes ARE available: Immersive Google Maps-Style Visual Journey Experience (Requirements 1, 5, 6, 7, 8, 9, 10) */
            <motion.div
              key="active-journey-view"
              id="visual-journey-workspace"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
              className="space-y-6 scroll-mt-20"
            >
              {/* Quick Route Header Bar */}
              <div className="flex flex-wrap items-center justify-between gap-3 p-4 bg-slate-50 border border-slate-200 rounded-2xl shadow-2xs">
                <div className="flex items-center gap-2">
                  <span className="w-3 h-3 rounded-full bg-emerald-600 animate-pulse" />
                  <div>
                    <div className="flex items-center gap-1.5 text-xs text-emerald-800 font-bold uppercase tracking-wider">
                      <span>Active Journey Route</span>
                      <span>·</span>
                      <span>{routesResponse.routes.length} Alternatives</span>
                    </div>
                    <div className="flex items-center gap-2 text-sm sm:text-base font-bold text-slate-900">
                      <span>{startLocation}</span>
                      <ArrowRight className="w-4 h-4 text-emerald-600 shrink-0" />
                      <span>{destination}</span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  {isNavigating ? (
                    <button
                      type="button"
                      onClick={handleEndJourney}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 rounded-lg shadow-2xs transition-colors cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5 text-red-600" />
                      <span>End Journey</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={handleStartJourney}
                      className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg shadow-xs transition-colors active:scale-[0.98] cursor-pointer"
                    >
                      <Play className="w-3.5 h-3.5 fill-white" />
                      <span>Start Journey</span>
                    </button>
                  )}

                  <a
                    href={googleMapsDirectionsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-white hover:bg-slate-100 text-slate-700 rounded-lg border border-slate-300 shadow-2xs transition-colors cursor-pointer"
                  >
                    <ExternalLink className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Open in Google Maps</span>
                  </a>

                  <button
                    type="button"
                    onClick={handleResetSearch}
                    className="px-3 py-1.5 text-xs font-semibold bg-slate-200 hover:bg-slate-300 text-slate-800 rounded-lg transition-colors cursor-pointer"
                  >
                    Change Route
                  </button>
                </div>
              </div>

              {/* Responsive Layout: Side by Side on Desktop, Map + Expandable Panel on Mobile (Requirement 10) */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
                {/* On Mobile: Map at Top. On Desktop: Right Column Sticky Map */}
                <div className="order-1 lg:order-2 lg:col-span-6 xl:col-span-7">
                  <div className="lg:sticky lg:top-20 space-y-3">
                    <InteractiveTransitMap
                      originName={startLocation}
                      destinationName={destination}
                      originCoords={startCoords}
                      destinationCoords={destCoords}
                      isApiKeyConfigured={isApiKeyConfigured}
                      selectedRoute={activeRoute}
                      selectedStepIndex={selectedStepIndex}
                      onSelectStepIndex={handleSelectStep}
                      isNavigating={isNavigating}
                      onToggleNavigation={() => setIsNavigating((prev) => !prev)}
                      activeViewMode={viewMode}
                      onChangeViewMode={setViewMode}
                      nearbyStops={nearbyStops}
                      focusedNearbyStop={focusedNearbyStop}
                      onSelectNearbyOrigin={handleStartLocationChange}
                      onSelectNearbyDestination={handleDestinationChange}
                    />

                    {/* Mobile Expand / Collapse Toggle Bar (visible only on mobile screens < lg) */}
                    <div className="lg:hidden">
                      <button
                        type="button"
                        onClick={() => setIsMobilePanelExpanded((prev) => !prev)}
                        className="w-full py-2.5 px-4 bg-slate-900 text-white rounded-xl text-xs font-bold flex items-center justify-between shadow-md active:scale-[0.99] transition-all"
                      >
                        <span className="flex items-center gap-2">
                          <Navigation className="w-3.5 h-3.5 text-emerald-400" />
                          <span>
                            {isMobilePanelExpanded
                              ? 'Collapse Journey Instructions'
                              : `View Journey Instructions (${activeRoute?.steps.length || 0} Steps)`}
                          </span>
                        </span>
                        {isMobilePanelExpanded ? (
                          <ChevronUp className="w-4 h-4 text-slate-400" />
                        ) : (
                          <ChevronDown className="w-4 h-4 text-slate-400" />
                        )}
                      </button>
                    </div>
                  </div>
                </div>

                {/* Instructions & Alternatives Panel: On Mobile collapsible, on Desktop scrollable Left Column */}
                <div
                  className={`order-2 lg:order-1 lg:col-span-6 xl:col-span-5 space-y-6 ${
                    isMobilePanelExpanded ? 'block' : 'hidden lg:block'
                  }`}
                >
                  {isNavigating && activeRoute && (
                    <NavigationGuidancePanel
                      route={activeRoute}
                      currentStepIndex={selectedStepIndex ?? 0}
                      onSelectStepIndex={(idx) => handleSelectStep(idx)}
                      onExitNavigation={() => setIsNavigating(false)}
                      originName={startLocation}
                      destinationName={destination}
                      onOpenGoogleMaps={() => window.open(googleMapsDirectionsUrl, '_blank')}
                      onOpenStreetView={() => setViewMode('streetview')}
                    />
                  )}

                  <JourneyResultsArea
                    routesResponse={routesResponse}
                    selectedRouteIndex={selectedRouteIndex}
                    onSelectRouteIndex={(idx) => {
                      setSelectedRouteIndex(idx);
                      setSelectedStepIndex(null);
                      setIsNavigating(false);
                      setViewMode('map');
                    }}
                    selectedStepIndex={selectedStepIndex}
                    onSelectStepIndex={handleSelectStep}
                    activeViewMode={viewMode}
                    onChangeViewMode={setViewMode}
                    isNavigating={isNavigating}
                    onToggleNavigation={() => {
                      setIsNavigating((prev) => {
                        const next = !prev;
                        if (next && selectedStepIndex === null) {
                          setSelectedStepIndex(0);
                        }
                        setViewMode('map');
                        return next;
                      });
                    }}
                    isLoading={isLoadingRoutes}
                    errorMessage={errorMessage}
                    startLocation={startLocation}
                    destination={destination}
                    startCoords={startCoords}
                    destCoords={destCoords}
                    onResetSearch={handleResetSearch}
                    selectedMode={selectedMode}
                    onChangeMode={setSelectedMode}
                  />
                </div>
              </div>

              {/* Saved Places & Travel History accessible below Active Route Workspace */}
              <SavedPlacesAndHistoryPanel
                savedPlaces={savedPlaces}
                travelHistory={travelHistory}
                currentOriginName={startLocation}
                currentOriginCoords={startCoords}
                currentDestName={destination}
                currentDestCoords={destCoords}
                onSavePlace={handleSavePlace}
                onUpdatePlace={handleUpdatePlace}
                onDeletePlace={handleDeletePlace}
                onSetOrigin={handleStartLocationChange}
                onSetDestination={handleDestinationChange}
                onRepeatHistoryTrip={handleRepeatHistoryTrip}
                onDeleteHistoryItem={handleDeleteHistoryItem}
                onClearAllHistory={handleClearAllHistory}
              />
            </motion.div>
          )}
          </AnimatePresence>

          {/* Travel Mode Selector (Full Width) */}
          <div className="mt-12">
            <TravelModeSelector
              selectedMode={selectedMode}
              onSelectMode={(mode) => {
                setSelectedMode(mode);
              }}
            />
          </div>
        </section>

        {/* First-Time Visitor Guide Section */}
        <HowToUseSection />

        {/* Bengaluru Public Transport Overview Section */}
        <TransitEssentials onScrollTo={scrollToSection} />
      </main>

      {/* Footer */}
      <Footer onScrollTo={scrollToSection} />

      {/* Maps Configuration Guide Modal */}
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
