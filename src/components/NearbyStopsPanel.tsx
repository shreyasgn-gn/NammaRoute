/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Crosshair,
  Search,
  Bus,
  Train,
  MapPin,
  Loader2,
  AlertCircle,
  Navigation,
  ExternalLink,
  X,
} from 'lucide-react';
import { NearbyTransitStop } from '../types/routes';
import { LocationCoordinates } from '../types/transit';

interface NearbyStopsPanelProps {
  stops: NearbyTransitStop[];
  isLoading: boolean;
  referenceCoords?: LocationCoordinates;
  onDiscoverByGPS: (coords: LocationCoordinates) => void;
  onSearchStops: (query: string) => void;
  onSetOrigin: (name: string, coords: LocationCoordinates) => void;
  onSetDestination: (name: string, coords: LocationCoordinates) => void;
  onFocusStopOnMap?: (stop: NearbyTransitStop) => void;
}

export const NearbyStopsPanel: React.FC<NearbyStopsPanelProps> = ({
  stops,
  isLoading,
  referenceCoords,
  onDiscoverByGPS,
  onSearchStops,
  onSetOrigin,
  onSetDestination,
  onFocusStopOnMap,
}) => {
  const [searchText, setSearchText] = useState<string>('');
  const [modeFilter, setModeFilter] = useState<'ALL' | 'BUS' | 'METRO'>('ALL');
  const [isLocating, setIsLocating] = useState<boolean>(false);
  const [geoError, setGeoError] = useState<string | null>(null);

  const handleFindNearbyGPS = () => {
    if (!navigator.geolocation) {
      setGeoError('Geolocation is not supported by your browser. Try searching a Bengaluru area below.');
      return;
    }

    setIsLocating(true);
    setGeoError(null);

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setIsLocating(false);
        onDiscoverByGPS({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
        });
      },
      (err) => {
        setIsLocating(false);
        if (err.code === err.PERMISSION_DENIED) {
          setGeoError('Location permission denied. Search any Bengaluru area or hub below to find bus stops and Metro stations.');
        } else if (err.code === err.POSITION_UNAVAILABLE) {
          setGeoError('Device GPS position unavailable. Search a locality name below instead.');
        } else {
          setGeoError('Location request timed out. Please try again or search by area name.');
        }
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 }
    );
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchText.trim().length < 2) return;
    setGeoError(null);
    onSearchStops(searchText.trim());
  };

  const filteredStops = stops.filter((s) => {
    if (modeFilter === 'BUS') return s.type === 'BUS' || s.type === 'TRAIN';
    if (modeFilter === 'METRO') return s.type === 'METRO';
    return true;
  });

  const busCount = stops.filter((s) => s.type !== 'METRO').length;
  const metroCount = stops.filter((s) => s.type === 'METRO').length;

  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-xs space-y-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <span className="text-[11px] font-bold text-emerald-700 uppercase tracking-wider block">
            Nearby Transit Explorer
          </span>
          <h3 className="text-sm sm:text-base font-bold text-slate-900">
            BMTC Bus Stops &amp; Namma Metro Stations
          </h3>
        </div>

        <button
          type="button"
          onClick={handleFindNearbyGPS}
          disabled={isLocating || isLoading}
          className="nr-btn inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-slate-900 hover:bg-emerald-700 disabled:bg-slate-300 rounded-lg cursor-pointer shrink-0"
        >
          {isLocating ? (
            <>
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              <span>Locating...</span>
            </>
          ) : (
            <>
              <Crosshair className="w-3.5 h-3.5 text-emerald-400" />
              <span>Find Nearby (GPS)</span>
            </>
          )}
        </button>
      </div>

      {/* Area / Stop Search Input */}
      <form onSubmit={handleSearchSubmit} className="flex items-center gap-2">
        <div className="relative flex-1">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            placeholder="Search stops near Indiranagar, Majestic, Whitefield..."
            className="w-full pl-8 pr-7 py-2 text-xs text-slate-900 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:border-transparent"
          />
          {searchText && (
            <button
              type="button"
              onClick={() => setSearchText('')}
              aria-label="Clear stop search"
              className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
        <button
          type="submit"
          disabled={searchText.trim().length < 2 || isLoading}
          className="nr-btn px-3 py-2 text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-200 disabled:text-slate-400 text-white rounded-xl cursor-pointer shrink-0"
        >
          Search Stops
        </button>
      </form>

      {/* Geolocation Notice if permission denied / failed */}
      <AnimatePresence>
        {geoError && (
          <motion.div
            role="alert"
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-start gap-2"
          >
            <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <span className="flex-1 font-medium">{geoError}</span>
            <button
              type="button"
              onClick={() => setGeoError(null)}
              className="text-amber-500 hover:text-amber-800 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Mode Tabs */}
      {stops.length > 0 && (
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="inline-flex items-center p-0.5 bg-slate-100 rounded-lg border border-slate-200/80 text-[11px] font-semibold">
            <button
              type="button"
              onClick={() => setModeFilter('ALL')}
              className={`px-2.5 py-1 rounded-md transition-all cursor-pointer ${
                modeFilter === 'ALL' ? 'bg-white text-slate-900 shadow-2xs font-bold' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              All ({stops.length})
            </button>
            <button
              type="button"
              onClick={() => setModeFilter('BUS')}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md transition-all cursor-pointer ${
                modeFilter === 'BUS' ? 'bg-white text-blue-800 shadow-2xs font-bold' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Bus className="w-3 h-3 text-blue-600" />
              <span>Bus ({busCount})</span>
            </button>
            <button
              type="button"
              onClick={() => setModeFilter('METRO')}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md transition-all cursor-pointer ${
                modeFilter === 'METRO' ? 'bg-white text-purple-800 shadow-2xs font-bold' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Train className="w-3 h-3 text-purple-600" />
              <span>Metro ({metroCount})</span>
            </button>
          </div>

          {referenceCoords && (
            <span className="text-[10px] text-slate-500 font-medium">
              Shown on map as blue &amp; purple pins
            </span>
          )}
        </div>
      )}

      {/* Results List */}
      {isLoading ? (
        <div className="space-y-2.5" aria-busy="true">
          <div className="flex items-center gap-2 text-xs text-emerald-700 font-medium">
            <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
            <span>Discovering nearby BMTC bus stops &amp; Metro stations...</span>
          </div>
          <div className="space-y-2" aria-hidden="true">
            {[0, 1, 2].map((skIdx) => (
              <div
                key={skIdx}
                className="p-2.5 rounded-xl border border-slate-200 bg-slate-50/70 space-y-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-start gap-2 flex-1">
                    <div className="w-7 h-7 rounded-lg nr-skeleton shrink-0" />
                    <div className="space-y-1.5 flex-1">
                      <div className="h-3.5 w-3/4 rounded nr-skeleton" />
                      <div className="h-2.5 w-1/2 rounded nr-skeleton" />
                    </div>
                  </div>
                  <div className="h-5 w-12 rounded-md nr-skeleton shrink-0" />
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : filteredStops.length > 0 ? (
        <div className="space-y-2 max-h-[290px] overflow-y-auto pr-1">
          {filteredStops.map((stop, idx) => {
            const isMetro = stop.type === 'METRO';
            return (
              <motion.div
                key={stop.id}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{
                  duration: 0.2,
                  delay: Math.min(idx * 0.035, 0.22),
                  ease: [0.22, 1, 0.36, 1],
                }}
                className="nr-card-hover p-2.5 rounded-xl border border-slate-200 bg-slate-50/70 hover:bg-white hover:border-slate-300 flex flex-col gap-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-start gap-2 min-w-0">
                    <div
                      className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${
                        isMetro ? 'bg-purple-100 text-purple-700' : 'bg-blue-100 text-blue-700'
                      }`}
                    >
                      {isMetro ? <Train className="w-4 h-4" /> : <Bus className="w-4 h-4" />}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-xs font-bold text-slate-900 truncate">
                          {stop.name}
                        </span>
                        <span
                          className={`text-[10px] font-bold px-1.5 py-0.5 rounded uppercase ${
                            isMetro
                              ? 'bg-purple-100 text-purple-800'
                              : 'bg-blue-100 text-blue-800'
                          }`}
                        >
                          {isMetro ? 'Namma Metro' : 'BMTC Stop'}
                        </span>
                      </div>
                      {stop.address && (
                        <p className="text-[11px] text-slate-500 truncate mt-0.5">
                          {stop.address}
                        </p>
                      )}
                    </div>
                  </div>

                  {stop.distanceMeters !== undefined && (
                    <span className="text-[11px] font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-md shrink-0">
                      {stop.distanceMeters < 1000
                        ? `${stop.distanceMeters} m`
                        : `${(stop.distanceMeters / 1000).toFixed(1)} km`}
                    </span>
                  )}
                </div>

                <div className="flex items-center justify-between gap-1.5 pt-1 border-t border-slate-200/60">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onSetOrigin(stop.name, { lat: stop.lat, lng: stop.lng })}
                      className="nr-btn text-[11px] font-semibold px-2 py-0.5 rounded-md bg-white text-emerald-700 border border-emerald-300 hover:bg-emerald-50 cursor-pointer"
                    >
                      + Origin
                    </button>
                    <button
                      type="button"
                      onClick={() => onSetDestination(stop.name, { lat: stop.lat, lng: stop.lng })}
                      className="nr-btn text-[11px] font-semibold px-2 py-0.5 rounded-md bg-white text-red-700 border border-red-300 hover:bg-red-50 cursor-pointer"
                    >
                      + Dest
                    </button>
                  </div>

                  <div className="flex items-center gap-1.5">
                    {onFocusStopOnMap && (
                      <button
                        type="button"
                        onClick={() => onFocusStopOnMap(stop)}
                        className="nr-btn inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-md bg-slate-900 text-white hover:bg-slate-700 cursor-pointer"
                      >
                        <MapPin className="w-3 h-3 text-emerald-400" />
                        <span>Map</span>
                      </button>
                    )}
                    {stop.googleMapsUri && (
                      <a
                        href={stop.googleMapsUri}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-[11px] font-medium text-slate-500 hover:text-slate-800 inline-flex items-center gap-0.5"
                        title="Open in Google Maps"
                      >
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </div>
                </div>
              </motion.div>
            );
          })}
        </div>
      ) : (
        <div className="p-4 rounded-xl bg-slate-50 border border-dashed border-slate-200 text-center text-xs text-slate-500">
          <Navigation className="w-4 h-4 text-slate-400 mx-auto mb-1" />
          {stops.length > 0
            ? 'No stops match the selected filter.'
            : 'Click "Find Nearby (GPS)" or search any Bengaluru locality to discover nearby BMTC bus stops and Namma Metro stations.'}
        </div>
      )}
    </div>
  );
};
