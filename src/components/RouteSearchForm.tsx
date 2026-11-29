/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  MapPin,
  Navigation,
  ArrowUpDown,
  Search,
  X,
  AlertCircle,
  Loader2,
  Crosshair,
  ChevronDown,
  ChevronUp,
  Home,
  GraduationCap,
  Briefcase,
  Star,
  Radar,
} from 'lucide-react';
import { POPULAR_LOCATIONS } from '../data/bengaluruLocations';
import { usePlaceAutocomplete } from '../hooks/usePlaceAutocomplete';
import { LocationCoordinates } from '../types/transit';
import { SavedPlace } from '../types/storage';

interface RouteSearchFormProps {
  startLocation: string;
  startCoords?: LocationCoordinates;
  destination: string;
  destCoords?: LocationCoordinates;
  onStartLocationChange: (val: string, coords?: LocationCoordinates) => void;
  onDestinationChange: (val: string, coords?: LocationCoordinates) => void;
  onSwapLocations: () => void;
  onSubmitSearch: () => void;
  isLoading: boolean;
  errorMessage: string | null;
  onClearError: () => void;
  isGoogleMapsLoaded: boolean;
  routingPreference: 'DEFAULT' | 'FEWER_TRANSFERS' | 'LESS_WALKING';
  onChangeRoutingPreference: (pref: 'DEFAULT' | 'FEWER_TRANSFERS' | 'LESS_WALKING') => void;
  onFetchNearbyStops: (lat: number, lng: number) => void;
  savedPlaces?: SavedPlace[];
  nearbyStopsCount?: number;
  onOpenNearbyTab?: () => void;
}

export const RouteSearchForm: React.FC<RouteSearchFormProps> = ({
  startLocation,
  startCoords,
  destination,
  destCoords,
  onStartLocationChange,
  onDestinationChange,
  onSwapLocations,
  onSubmitSearch,
  isLoading,
  errorMessage,
  onClearError,
  isGoogleMapsLoaded,
  routingPreference,
  onChangeRoutingPreference,
  onFetchNearbyStops,
  savedPlaces = [],
  nearbyStopsCount = 0,
  onOpenNearbyTab,
}) => {
  const [quickTarget, setQuickTarget] = useState<'start' | 'destination'>('destination');
  const [activeDropdown, setActiveDropdown] = useState<'start' | 'destination' | null>(null);
  const [isLocating, setIsLocating] = useState<boolean>(false);
  const [locationNotice, setLocationNotice] = useState<{ type: 'error' | 'success'; message: string } | null>(null);
  const [showPopularHubs, setShowPopularHubs] = useState<boolean>(false);

  const startAutocomplete = usePlaceAutocomplete(isGoogleMapsLoaded);
  const destAutocomplete = usePlaceAutocomplete(isGoogleMapsLoaded);

  const startContainerRef = useRef<HTMLDivElement>(null);
  const destContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (activeDropdown !== 'start') return;
    const timer = setTimeout(() => {
      startAutocomplete.searchPlaces(startLocation);
    }, 250);
    return () => clearTimeout(timer);
  }, [startLocation, activeDropdown]);

  useEffect(() => {
    if (activeDropdown !== 'destination') return;
    const timer = setTimeout(() => {
      destAutocomplete.searchPlaces(destination);
    }, 250);
    return () => clearTimeout(timer);
  }, [destination, activeDropdown]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (
        startContainerRef.current &&
        !startContainerRef.current.contains(e.target as Node) &&
        destContainerRef.current &&
        !destContainerRef.current.contains(e.target as Node)
      ) {
        setActiveDropdown(null);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleUseCurrentLocation = () => {
    if (!navigator.geolocation) {
      setLocationNotice({
        type: 'error',
        message: 'Geolocation is not supported by your browser. Please type an address manually.',
      });
      return;
    }

    setIsLocating(true);
    setLocationNotice(null);
    onClearError();

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setIsLocating(false);
        const { latitude, longitude } = pos.coords;
        const coords = { lat: latitude, lng: longitude };

        onStartLocationChange('My Current Location (GPS)', coords);
        setQuickTarget('destination');
        setLocationNotice({
          type: 'success',
          message: 'Current GPS location pinned as starting point.',
        });

        onFetchNearbyStops(latitude, longitude);
      },
      (err) => {
        setIsLocating(false);
        let msg = 'Unable to retrieve location. Please type an address or pick a hub.';
        if (err.code === err.PERMISSION_DENIED) {
          msg = 'Location permission was denied. Please enter an address manually.';
        } else if (err.code === err.TIMEOUT) {
          msg = 'Location request timed out. Please enter an address manually.';
        }
        setLocationNotice({ type: 'error', message: msg });
      },
      {
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 60000,
      }
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setActiveDropdown(null);
    onSubmitSearch();
  };

  const handleSelectStartSuggestion = async (
    suggestion: google.maps.places.AutocompleteSuggestion
  ) => {
    const result = await startAutocomplete.resolvePlaceDetails(suggestion);
    if (result) {
      onStartLocationChange(result.name, result.coordinates);
      if (result.coordinates) {
        onFetchNearbyStops(result.coordinates.lat, result.coordinates.lng);
      }
    } else {
      const fallbackName =
        suggestion.placePrediction?.mainText?.text ||
        suggestion.placePrediction?.text?.text ||
        '';
      onStartLocationChange(fallbackName);
    }
    setActiveDropdown(null);
    onClearError();
  };

  const handleSelectDestSuggestion = async (
    suggestion: google.maps.places.AutocompleteSuggestion
  ) => {
    const result = await destAutocomplete.resolvePlaceDetails(suggestion);
    if (result) {
      onDestinationChange(result.name, result.coordinates);
    } else {
      const fallbackName =
        suggestion.placePrediction?.mainText?.text ||
        suggestion.placePrediction?.text?.text ||
        '';
      onDestinationChange(fallbackName);
    }
    setActiveDropdown(null);
    onClearError();
  };

  const handleFillLocation = (name: string, coords?: LocationCoordinates) => {
    if (quickTarget === 'start' || !startLocation.trim()) {
      onStartLocationChange(name, coords);
      setQuickTarget('destination');
    } else {
      onDestinationChange(name, coords);
    }
    onClearError();
  };

  const getSavedIcon = (category: SavedPlace['category']) => {
    if (category === 'home') return <Home className="w-3 h-3 text-emerald-600 shrink-0" />;
    if (category === 'college') return <GraduationCap className="w-3 h-3 text-blue-600 shrink-0" />;
    if (category === 'office') return <Briefcase className="w-3 h-3 text-purple-600 shrink-0" />;
    return <Star className="w-3 h-3 text-amber-500 shrink-0" />;
  };

  return (
    <div id="route-finder" className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-2xs">
      <form onSubmit={handleSubmit} noValidate className="space-y-3">
        {/* Location Feedback Notice */}
        <AnimatePresence>
          {locationNotice && (
            <motion.div
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.18 }}
              className={`px-3 py-2 rounded-xl text-xs flex items-center justify-between gap-2 ${
                locationNotice.type === 'error'
                  ? 'bg-amber-50 border border-amber-200 text-amber-900'
                  : 'bg-emerald-50 border border-emerald-200 text-emerald-900'
              }`}
            >
              <span className="font-medium">{locationNotice.message}</span>
              <button
                type="button"
                onClick={() => setLocationNotice(null)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer shrink-0"
                aria-label="Dismiss location notice"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Origin & Destination Inputs */}
        <div className="space-y-2.5">
          {/* From (Starting Location) */}
          <div className="relative" ref={startContainerRef}>
            <div className="flex items-center justify-between mb-1">
              <label
                htmlFor="start-location-input"
                className="text-[11px] font-bold text-slate-600 uppercase tracking-wider flex items-center gap-1.5"
              >
                <span>From</span>
                {startCoords && (
                  <span className="nr-tabular text-[10px] text-emerald-700 font-mono font-semibold">
                    (GPS Pinned)
                  </span>
                )}
              </label>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleUseCurrentLocation}
                  disabled={isLocating}
                  className="nr-btn inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-md cursor-pointer disabled:opacity-50"
                >
                  {isLocating ? (
                    <Loader2 className="w-3 h-3 animate-spin" />
                  ) : (
                    <Crosshair className="w-3 h-3 text-emerald-600" />
                  )}
                  <span>{isLocating ? 'Locating...' : 'Use Current Location'}</span>
                </button>
              </div>
            </div>

            <div className="relative flex items-center">
              <div className="absolute left-3 text-emerald-600 pointer-events-none">
                <Navigation className="w-4 h-4 fill-emerald-600/15" />
              </div>
              <input
                id="start-location-input"
                type="text"
                autoComplete="off"
                value={startLocation}
                onFocus={() => {
                  setQuickTarget('start');
                  setActiveDropdown('start');
                  if (errorMessage) onClearError();
                }}
                onChange={(e) => {
                  onStartLocationChange(e.target.value);
                  setActiveDropdown('start');
                  if (errorMessage) onClearError();
                }}
                placeholder="Starting point (e.g., Majestic, Indiranagar, or GPS)"
                className="w-full pl-9 pr-9 py-2.5 text-sm text-slate-900 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:border-transparent transition-all placeholder:text-slate-400 font-medium"
              />
              {startAutocomplete.isLoading ? (
                <div className="absolute right-3 pointer-events-none">
                  <Loader2 className="w-4 h-4 animate-spin text-emerald-600" />
                </div>
              ) : startLocation ? (
                <button
                  type="button"
                  onClick={() => onStartLocationChange('')}
                  aria-label="Clear starting location"
                  className="absolute right-2.5 p-1 text-slate-400 hover:text-slate-700 rounded cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              ) : null}
            </div>

            {/* Autocomplete Dropdown (Origin) */}
            <AnimatePresence>
              {activeDropdown === 'start' && isGoogleMapsLoaded && startLocation.trim().length >= 2 && (
                <motion.div
                  initial={{ opacity: 0, y: -4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.14 }}
                  className="absolute z-30 left-0 right-0 mt-1 bg-white rounded-xl border border-slate-200 shadow-lg overflow-hidden max-h-56 overflow-y-auto"
                >
                  {startAutocomplete.suggestions.length > 0 ? (
                    <ul className="divide-y divide-slate-100">
                      {startAutocomplete.suggestions.map((item, idx) => {
                        const mainText =
                          item.placePrediction?.mainText?.text ||
                          item.placePrediction?.text?.text ||
                          '';
                        const secondaryText = item.placePrediction?.secondaryText?.text;
                        return (
                          <li key={idx}>
                            <button
                              type="button"
                              onClick={() => handleSelectStartSuggestion(item)}
                              className="w-full text-left px-3.5 py-2 hover:bg-emerald-50/70 flex items-start gap-2.5 cursor-pointer"
                            >
                              <MapPin className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                              <div className="flex-1 min-w-0">
                                <span className="text-xs font-semibold text-slate-900 block truncate">
                                  {mainText}
                                </span>
                                {secondaryText && (
                                  <span className="text-[11px] text-slate-500 block truncate">
                                    {secondaryText}
                                  </span>
                                )}
                              </div>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  ) : !startAutocomplete.isLoading ? (
                    <div className="p-3 text-center text-xs text-slate-500">
                      No matching places found for "{startLocation}".
                    </div>
                  ) : null}
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* Slim Divider + Swap Button */}
          <div className="flex items-center justify-between gap-2">
            <div className="h-px bg-slate-100 flex-1" />
            <button
              type="button"
              onClick={onSwapLocations}
              aria-label="Swap starting location and destination"
              className="nr-btn px-2.5 py-1 rounded-lg border border-slate-200 bg-white text-slate-600 hover:text-emerald-700 hover:border-emerald-300 hover:bg-emerald-50 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
            >
              <ArrowUpDown className="w-3 h-3" />
              <span>Swap</span>
            </button>
            <div className="h-px bg-slate-100 flex-1" />
          </div>

          {/* To (Destination) */}
          <div className="relative" ref={destContainerRef}>
            <div className="flex items-center justify-between mb-1">
              <label
                htmlFor="destination-input"
                className="text-[11px] font-bold text-slate-600 uppercase tracking-wider flex items-center gap-1.5"
              >
                <span>To</span>
                {destCoords && (
                  <span className="nr-tabular text-[10px] text-red-700 font-mono font-semibold">
                    (Pinned)
                  </span>
                )}
              </label>

              {startCoords && nearbyStopsCount > 0 && onOpenNearbyTab && (
                <button
                  type="button"
                  onClick={onOpenNearbyTab}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 hover:text-emerald-800 cursor-pointer"
                >
                  <Radar className="w-3 h-3" />
                  <span>{nearbyStopsCount} nearby stops</span>
                </button>
              )}
            </div>

            <div className="relative flex items-center">
              <div className="absolute left-3 text-red-600 pointer-events-none">
                <MapPin className="w-4 h-4 fill-red-600/15" />
              </div>
              <input
                id="destination-input"
                type="text"
                autoComplete="off"
                value={destination}
                onFocus={() => {
                  setQuickTarget('destination');
                  setActiveDropdown('destination');
                  if (errorMessage) onClearError();
                }}
                onChange={(e) => {
                  onDestinationChange(e.target.value);
                  setActiveDropdown('destination');
                  if (errorMessage) onClearError();
                }}
                placeholder="Destination (e.g., Whitefield ITPL, Silk Board, IISc)"
                className="w-full pl-9 pr-9 py-2.5 text-sm text-slate-900 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:border-transparent transition-all placeholder:text-slate-400 font-medium"
              />
              {destAutocomplete.isLoading ? (
                <div className="absolute right-3 pointer-events-none">
                  <Loader2 className="w-4 h-4 animate-spin text-red-600" />
                </div>
              ) : destination ? (
                <button
                  type="button"
                  onClick={() => onDestinationChange('')}
                  aria-label="Clear destination"
                  className="absolute right-2.5 p-1 text-slate-400 hover:text-slate-700 rounded cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              ) : null}
            </div>

            {/* Autocomplete Dropdown (Destination) */}
            <AnimatePresence>
              {activeDropdown === 'destination' && isGoogleMapsLoaded && destination.trim().length >= 2 && (
                <motion.div
                  initial={{ opacity: 0, y: -4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.14 }}
                  className="absolute z-30 left-0 right-0 mt-1 bg-white rounded-xl border border-slate-200 shadow-lg overflow-hidden max-h-56 overflow-y-auto"
                >
                  {destAutocomplete.suggestions.length > 0 ? (
                    <ul className="divide-y divide-slate-100">
                      {destAutocomplete.suggestions.map((item, idx) => {
                        const mainText =
                          item.placePrediction?.mainText?.text ||
                          item.placePrediction?.text?.text ||
                          '';
                        const secondaryText = item.placePrediction?.secondaryText?.text;
                        return (
                          <li key={idx}>
                            <button
                              type="button"
                              onClick={() => handleSelectDestSuggestion(item)}
                              className="w-full text-left px-3.5 py-2 hover:bg-emerald-50/70 flex items-start gap-2.5 cursor-pointer"
                            >
                              <MapPin className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                              <div className="flex-1 min-w-0">
                                <span className="text-xs font-semibold text-slate-900 block truncate">
                                  {mainText}
                                </span>
                                {secondaryText && (
                                  <span className="text-[11px] text-slate-500 block truncate">
                                    {secondaryText}
                                  </span>
                                )}
                              </div>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  ) : !destAutocomplete.isLoading ? (
                    <div className="p-3 text-center text-xs text-slate-500">
                      No matching places found for "{destination}".
                    </div>
                  ) : null}
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>

        {/* Saved Places Quick Chips + Collapsible Popular Hubs */}
        <div className="pt-1 space-y-2">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            {savedPlaces.length > 0 ? (
              <div className="flex items-center gap-1.5 flex-wrap flex-1 min-w-0">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                  Saved:
                </span>
                {savedPlaces.slice(0, 4).map((place) => (
                  <button
                    key={place.id}
                    type="button"
                    onClick={() => handleFillLocation(place.address, place.coordinates)}
                    title={`Fill ${quickTarget === 'start' ? 'From' : 'To'} with ${place.label}`}
                    className="nr-btn inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold bg-slate-50 hover:bg-emerald-50 text-slate-700 hover:text-emerald-800 border border-slate-200 hover:border-emerald-300 rounded-lg cursor-pointer"
                  >
                    {getSavedIcon(place.category)}
                    <span className="truncate max-w-[90px]">{place.label}</span>
                  </button>
                ))}
              </div>
            ) : (
              <span className="text-[11px] text-slate-500">
                Enter stops, landmarks, or metro stations
              </span>
            )}

            <button
              type="button"
              onClick={() => setShowPopularHubs((prev) => !prev)}
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-600 hover:text-emerald-700 cursor-pointer shrink-0"
            >
              <span>Popular Hubs</span>
              {showPopularHubs ? (
                <ChevronUp className="w-3.5 h-3.5" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5" />
              )}
            </button>
          </div>

          <AnimatePresence>
            {showPopularHubs && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                className="overflow-hidden"
              >
                <div className="p-2.5 bg-slate-50 rounded-xl border border-slate-200 space-y-2">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-semibold text-slate-600">
                      Tap a Bengaluru hub to fill:
                    </span>
                    <div className="inline-flex bg-white border border-slate-200 rounded-md p-0.5">
                      <button
                        type="button"
                        onClick={() => setQuickTarget('start')}
                        className={`px-2 py-0.5 rounded font-semibold cursor-pointer ${
                          quickTarget === 'start'
                            ? 'bg-emerald-600 text-white'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        From
                      </button>
                      <button
                        type="button"
                        onClick={() => setQuickTarget('destination')}
                        className={`px-2 py-0.5 rounded font-semibold cursor-pointer ${
                          quickTarget === 'destination'
                            ? 'bg-red-600 text-white'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        To
                      </button>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {POPULAR_LOCATIONS.slice(0, 8).map((loc) => {
                      const shortName = loc.name.split(' (')[0];
                      return (
                        <button
                          key={loc.name}
                          type="button"
                          onClick={() => handleFillLocation(loc.name)}
                          className="nr-btn px-2.5 py-1 bg-white hover:bg-emerald-50 border border-slate-200 hover:border-emerald-300 rounded-lg text-[11px] font-medium text-slate-700 cursor-pointer"
                        >
                          {shortName}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Routing Priority (Real Backend Preference) */}
        <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-100 flex-wrap">
          <span className="text-[11px] font-semibold text-slate-600">Preference:</span>
          <div className="inline-flex items-center p-0.5 bg-slate-100 rounded-lg border border-slate-200/80 gap-0.5">
            {(
              [
                { id: 'DEFAULT', label: 'Balanced' },
                { id: 'FEWER_TRANSFERS', label: 'Fewest Transfers' },
                { id: 'LESS_WALKING', label: 'Less Walking' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => onChangeRoutingPreference(opt.id)}
                className={`nr-btn px-2.5 py-1 rounded-md text-[11px] font-semibold cursor-pointer ${
                  routingPreference === opt.id
                    ? 'bg-white text-emerald-800 shadow-2xs font-bold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Validation Error Notice */}
        <AnimatePresence>
          {errorMessage && (
            <motion.div
              role="alert"
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs flex items-start gap-2"
            >
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
              <div className="flex-1 font-medium">{errorMessage}</div>
              <button
                type="button"
                onClick={onClearError}
                className="text-red-400 hover:text-red-700 cursor-pointer"
                aria-label="Dismiss error"
              >
                <X className="w-4 h-4" />
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Submit Search CTA */}
        <button
          type="submit"
          disabled={isLoading}
          className="nr-btn w-full py-3 px-5 rounded-xl text-white font-bold text-sm bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 disabled:bg-slate-400 disabled:cursor-not-allowed shadow-xs flex items-center justify-center gap-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-emerald-600 cursor-pointer"
        >
          {isLoading ? (
            <>
              <Loader2 className="animate-spin h-4 w-4 text-white" />
              <span>Finding Transit Routes...</span>
            </>
          ) : (
            <>
              <Search className="w-4 h-4 text-emerald-100" />
              <span>Find Route</span>
            </>
          )}
        </button>
      </form>
    </div>
  );
};
