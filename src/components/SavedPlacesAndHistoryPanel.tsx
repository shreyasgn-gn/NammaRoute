/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Bookmark,
  History,
  Home,
  GraduationCap,
  Briefcase,
  Star,
  Plus,
  Pencil,
  Trash2,
  Search,
  RotateCcw,
  ArrowRight,
  Bus,
  Train,
  Layers,
  Footprints,
  X,
  Check,
} from 'lucide-react';
import { SavedPlace, SavedPlaceCategory, TravelHistoryItem } from '../types/storage';
import { LocationCoordinates } from '../types/transit';

interface SavedPlacesAndHistoryPanelProps {
  view?: 'places' | 'history' | 'both';
  savedPlaces: SavedPlace[];
  travelHistory: TravelHistoryItem[];
  currentOriginName?: string;
  currentOriginCoords?: LocationCoordinates;
  currentDestName?: string;
  currentDestCoords?: LocationCoordinates;
  onSavePlace: (input: {
    label: string;
    category: SavedPlaceCategory;
    address: string;
    coordinates?: LocationCoordinates;
  }) => void;
  onUpdatePlace: (
    id: string,
    updates: Partial<Pick<SavedPlace, 'label' | 'category' | 'address' | 'coordinates'>>
  ) => void;
  onDeletePlace: (id: string) => void;
  onSetOrigin: (name: string, coords?: LocationCoordinates) => void;
  onSetDestination: (name: string, coords?: LocationCoordinates) => void;
  onRepeatHistoryTrip: (item: TravelHistoryItem) => void;
  onDeleteHistoryItem: (id: string) => void;
  onClearAllHistory: () => void;
}

function getCategoryIcon(cat: SavedPlaceCategory, className = 'w-4 h-4') {
  switch (cat) {
    case 'home':
      return <Home className={className} />;
    case 'college':
      return <GraduationCap className={className} />;
    case 'office':
      return <Briefcase className={className} />;
    default:
      return <Star className={className} />;
  }
}

function formatHistoryTime(ts: number): string {
  try {
    return new Date(ts).toLocaleString('en-IN', {
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    });
  } catch {
    return '';
  }
}

export const SavedPlacesAndHistoryPanel: React.FC<SavedPlacesAndHistoryPanelProps> = ({
  view = 'both',
  savedPlaces,
  travelHistory,
  currentOriginName,
  currentOriginCoords,
  currentDestName,
  currentDestCoords,
  onSavePlace,
  onUpdatePlace,
  onDeletePlace,
  onSetOrigin,
  onSetDestination,
  onRepeatHistoryTrip,
  onDeleteHistoryItem,
  onClearAllHistory,
}) => {
  const [internalTab, setInternalTab] = useState<'places' | 'history'>('places');
  const activeTab = view === 'both' ? internalTab : view;
  const [isFormOpen, setIsFormOpen] = useState<boolean>(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [labelInput, setLabelInput] = useState<string>('');
  const [categoryInput, setCategoryInput] = useState<SavedPlaceCategory>('home');
  const [addressInput, setAddressInput] = useState<string>('');
  const [coordsInput, setCoordsInput] = useState<LocationCoordinates | undefined>(undefined);
  const [formError, setFormError] = useState<string | null>(null);

  const [historySearch, setHistorySearch] = useState<string>('');
  const [confirmClearAll, setConfirmClearAll] = useState<boolean>(false);

  const openAddForm = (presetCategory?: SavedPlaceCategory) => {
    setEditingId(null);
    const cat = presetCategory || 'home';
    setCategoryInput(cat);
    setLabelInput(
      cat === 'home' ? 'Home' : cat === 'college' ? 'College' : cat === 'office' ? 'Office' : ''
    );
    setAddressInput('');
    setCoordsInput(undefined);
    setFormError(null);
    setIsFormOpen(true);
  };

  const openEditForm = (place: SavedPlace) => {
    setEditingId(place.id);
    setCategoryInput(place.category);
    setLabelInput(place.label);
    setAddressInput(place.address);
    setCoordsInput(place.coordinates);
    setFormError(null);
    setIsFormOpen(true);
  };

  const handleSubmitPlace = (e: React.FormEvent) => {
    e.preventDefault();
    if (!labelInput.trim() || !addressInput.trim()) {
      setFormError('Both a label and an address are required.');
      return;
    }

    if (editingId) {
      onUpdatePlace(editingId, {
        label: labelInput.trim(),
        category: categoryInput,
        address: addressInput.trim(),
        coordinates: coordsInput,
      });
    } else {
      onSavePlace({
        label: labelInput.trim(),
        category: categoryInput,
        address: addressInput.trim(),
        coordinates: coordsInput,
      });
    }

    setIsFormOpen(false);
    setEditingId(null);
    setFormError(null);
  };

  const filteredHistory = travelHistory.filter((item) => {
    if (!historySearch.trim()) return true;
    const q = historySearch.toLowerCase();
    return (
      item.originName.toLowerCase().includes(q) ||
      item.destinationName.toLowerCase().includes(q) ||
      item.routeSummary.toLowerCase().includes(q) ||
      item.categoryLabel.toLowerCase().includes(q)
    );
  });

  return (
    <div id="saved-history" className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-2xs space-y-4">
      {/* Header & Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100">
        {view === 'both' ? (
          <div className="inline-flex items-center p-1 bg-slate-100 rounded-xl border border-slate-200/80 text-xs font-semibold">
            <button
              type="button"
              onClick={() => setInternalTab('places')}
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg transition-all cursor-pointer ${
                activeTab === 'places'
                  ? 'bg-white text-emerald-800 shadow-2xs font-bold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Bookmark className="w-3.5 h-3.5 text-emerald-600" />
              <span>Saved Places ({savedPlaces.length})</span>
            </button>

            <button
              type="button"
              onClick={() => setInternalTab('history')}
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg transition-all cursor-pointer ${
                activeTab === 'history'
                  ? 'bg-white text-emerald-800 shadow-2xs font-bold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <History className="w-3.5 h-3.5 text-emerald-600" />
              <span>Travel History ({travelHistory.length})</span>
            </button>
          </div>
        ) : (
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center">
              {activeTab === 'places' ? (
                <Bookmark className="w-4 h-4" />
              ) : (
                <History className="w-4 h-4" />
              )}
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">
                {activeTab === 'places'
                  ? `Saved Places (${savedPlaces.length})`
                  : `Travel History (${travelHistory.length})`}
              </h2>
              <p className="text-xs text-slate-500">
                {activeTab === 'places'
                  ? 'Save Home, College, Office, or favourite Bengaluru stops for quick route planning.'
                  : 'Review past Bengaluru searches and repeat any journey in one tap.'}
              </p>
            </div>
          </div>
        )}

        {activeTab === 'places' && (
          <button
            type="button"
            onClick={() => openAddForm('custom')}
            className="nr-btn inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Place</span>
          </button>
        )}

        {activeTab === 'history' && travelHistory.length > 0 && (
          <div>
            {confirmClearAll ? (
              <div className="inline-flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    onClearAllHistory();
                    setConfirmClearAll(false);
                  }}
                  className="nr-btn px-3 py-1.5 text-xs font-bold bg-red-600 hover:bg-red-700 text-white rounded-lg cursor-pointer"
                >
                  Confirm Clear All
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClearAll(false)}
                  className="nr-btn px-2.5 py-1.5 text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmClearAll(true)}
                className="nr-btn inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-red-700 bg-red-50 hover:bg-red-100 border border-red-200 rounded-xl cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Clear History</span>
              </button>
            )}
          </div>
        )}
      </div>

      {/* TAB CONTENT WITH SMOOTH TRANSITION */}
      <AnimatePresence mode="wait">
        {activeTab === 'places' && (
          <motion.div
            key="places-tab"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            className="space-y-3"
          >
            {/* Quick Category Presets */}
            {!isFormOpen && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-medium text-slate-500 mr-1">Quick Add:</span>
                {(['home', 'college', 'office'] as SavedPlaceCategory[]).map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => openAddForm(cat)}
                    className="nr-btn inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold bg-slate-50 hover:bg-emerald-50 text-slate-700 hover:text-emerald-800 border border-slate-200 hover:border-emerald-300 rounded-lg capitalize cursor-pointer"
                  >
                    {getCategoryIcon(cat, 'w-3 h-3 text-emerald-600')}
                    <span>+ {cat}</span>
                  </button>
                ))}
              </div>
            )}

            {/* Add / Edit Form */}
            <AnimatePresence>
              {isFormOpen && (
                <motion.form
                  initial={{ opacity: 0, y: -8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                  onSubmit={handleSubmitPlace}
                  className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-800">
                      {editingId ? 'Edit Saved Place' : 'Save a Favourite Bengaluru Place'}
                    </span>
                    <button
                      type="button"
                      onClick={() => setIsFormOpen(false)}
                      className="text-slate-400 hover:text-slate-700 cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div>
                  <label className="text-[11px] font-semibold text-slate-600 block mb-1">
                    Label
                  </label>
                  <input
                    type="text"
                    value={labelInput}
                    onChange={(e) => setLabelInput(e.target.value)}
                    placeholder="e.g., Home, RV College, Office"
                    className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-semibold text-slate-600 block mb-1">
                    Category
                  </label>
                  <select
                    value={categoryInput}
                    onChange={(e) => setCategoryInput(e.target.value as SavedPlaceCategory)}
                    className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  >
                    <option value="home">Home</option>
                    <option value="college">College</option>
                    <option value="office">Office</option>
                    <option value="custom">Custom Favourite</option>
                  </select>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <label className="text-[11px] font-semibold text-slate-600">
                    Address / Area in Bengaluru
                  </label>
                  <div className="flex items-center gap-1.5">
                    {currentOriginName && (
                      <button
                        type="button"
                        onClick={() => {
                          setAddressInput(currentOriginName);
                          setCoordsInput(currentOriginCoords);
                        }}
                        className="text-[10px] font-semibold text-emerald-700 hover:underline cursor-pointer"
                      >
                        Use Origin
                      </button>
                    )}
                    {currentDestName && (
                      <button
                        type="button"
                        onClick={() => {
                          setAddressInput(currentDestName);
                          setCoordsInput(currentDestCoords);
                        }}
                        className="text-[10px] font-semibold text-blue-700 hover:underline cursor-pointer"
                      >
                        Use Destination
                      </button>
                    )}
                  </div>
                </div>
                <input
                  type="text"
                  value={addressInput}
                  onChange={(e) => {
                    setAddressInput(e.target.value);
                    setCoordsInput(undefined);
                  }}
                  placeholder="e.g., Indiranagar 100 Feet Road, Bengaluru"
                  className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>

              {formError && (
                <p className="text-[11px] text-red-700 font-medium">{formError}</p>
              )}

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setIsFormOpen(false)}
                  className="nr-btn px-3 py-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900 bg-white border border-slate-200 rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="nr-btn inline-flex items-center gap-1 px-3 py-1.5 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg cursor-pointer"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>{editingId ? 'Save Changes' : 'Save Place'}</span>
                </button>
              </div>
                </motion.form>
              )}
            </AnimatePresence>

          {/* Saved Places List */}
          {savedPlaces.length > 0 ? (
            <div className={view === 'both' ? 'space-y-2 max-h-[260px] overflow-y-auto pr-1' : 'grid grid-cols-1 md:grid-cols-2 gap-3'}>
              {savedPlaces.map((place) => (
                <div
                  key={place.id}
                  className="p-3.5 rounded-xl border border-slate-200 bg-white hover:border-slate-300 flex flex-col justify-between gap-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-2.5 min-w-0">
                      <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0 mt-0.5">
                        {getCategoryIcon(place.category, 'w-4 h-4')}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs font-bold text-slate-900 truncate">
                            {place.label}
                          </span>
                          <span className="text-[10px] font-semibold uppercase text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded">
                            {place.category}
                          </span>
                        </div>
                        <p className="text-xs text-slate-600 truncate mt-0.5">
                          {place.address}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => openEditForm(place)}
                        aria-label={`Edit ${place.label}`}
                        className="p-1.5 text-slate-400 hover:text-slate-700 rounded cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeletePlace(place.id)}
                        aria-label={`Delete ${place.label}`}
                        className="p-1.5 text-slate-400 hover:text-red-600 rounded cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 pt-2 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() => onSetOrigin(place.address, place.coordinates)}
                      className="nr-btn text-[11px] font-semibold px-2.5 py-1 rounded-lg bg-white text-emerald-700 border border-emerald-300 hover:bg-emerald-50 cursor-pointer"
                    >
                      Use as From
                    </button>
                    <button
                      type="button"
                      onClick={() => onSetDestination(place.address, place.coordinates)}
                      className="nr-btn text-[11px] font-semibold px-2.5 py-1 rounded-lg bg-white text-red-700 border border-red-300 hover:bg-red-50 cursor-pointer"
                    >
                      Use as To
                    </button>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="p-4 rounded-xl bg-slate-50 border border-dashed border-slate-200 text-center text-xs text-slate-500">
              No saved places yet. Save Home, College, Office, or frequent Bengaluru hubs for one-click routing.
            </div>
          )}
          </motion.div>
        )}

        {/* TAB 2: TRAVEL HISTORY */}
        {activeTab === 'history' && (
          <motion.div
            key="history-tab"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            className="space-y-3"
          >
            {travelHistory.length > 0 && (
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={historySearch}
                  onChange={(e) => setHistorySearch(e.target.value)}
                  placeholder="Search travel history by place, bus, or Metro..."
                  className="w-full pl-8 pr-7 py-2 text-xs text-slate-900 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
                {historySearch && (
                  <button
                    type="button"
                    onClick={() => setHistorySearch('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            )}

            {filteredHistory.length > 0 ? (
              <div className={view === 'both' ? 'space-y-2 max-h-[290px] overflow-y-auto pr-1' : 'space-y-2.5'}>
                {filteredHistory.map((item) => {
                  const isMetro = item.transportType === 'METRO';
                  const isBusMetro = item.transportType === 'BUS_METRO';
                  const isWalk = item.transportType === 'WALK';

                  return (
                    <div
                      key={item.id}
                      className="p-3.5 rounded-xl border border-slate-200 bg-white hover:border-slate-300 space-y-2.5"
                    >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap mb-1">
                          <span
                            className={`inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded ${
                              isMetro
                                ? 'bg-purple-100 text-purple-800'
                                : isBusMetro
                                ? 'bg-indigo-100 text-indigo-800'
                                : isWalk
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-blue-100 text-blue-800'
                            }`}
                          >
                            {isMetro ? (
                              <Train className="w-3 h-3" />
                            ) : isBusMetro ? (
                              <Layers className="w-3 h-3" />
                            ) : isWalk ? (
                              <Footprints className="w-3 h-3" />
                            ) : (
                              <Bus className="w-3 h-3" />
                            )}
                            <span>{item.categoryLabel}</span>
                          </span>
                          <span className="nr-tabular text-[11px] text-slate-500 font-medium">
                            {formatHistoryTime(item.timestamp)}
                          </span>
                        </div>

                        <div className="flex items-center gap-1.5 text-xs sm:text-sm font-bold text-slate-900 flex-wrap">
                          <span>{item.originName}</span>
                          <ArrowRight className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                          <span>{item.destinationName}</span>
                        </div>

                        <p className="nr-tabular text-xs text-slate-600 mt-1">
                          {item.routeSummary}
                          {item.durationText ? ` · ${item.durationText}` : ''}
                          {item.distanceText ? ` (${item.distanceText})` : ''}
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() => onDeleteHistoryItem(item.id)}
                        aria-label="Delete history entry"
                        className="p-1.5 text-slate-400 hover:text-red-600 rounded shrink-0 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100">
                      <button
                        type="button"
                        onClick={() => onRepeatHistoryTrip(item)}
                        className="nr-btn inline-flex items-center gap-1.5 text-xs font-bold px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Repeat Journey</span>
                      </button>

                      {item.transitLines && item.transitLines.length > 0 && (
                        <span className="text-[11px] text-slate-500 font-medium truncate">
                          Lines: {item.transitLines.join(' → ')}
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="p-4 rounded-xl bg-slate-50 border border-dashed border-slate-200 text-center text-xs text-slate-500">
              {travelHistory.length > 0
                ? 'No journeys match your search query.'
                : 'Your completed and planned Bengaluru routes will appear here automatically so you can repeat them in one click.'}
            </div>
          )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
