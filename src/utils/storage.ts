/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { SavedPlace, SavedPlaceCategory, TravelHistoryItem } from '../types/storage';
import { JourneyRoute } from '../types/routes';
import { LocationCoordinates } from '../types/transit';

const SAVED_PLACES_KEY = 'namma_route_saved_places_v1';
const TRAVEL_HISTORY_KEY = 'namma_route_travel_history_v1';
const MAX_HISTORY_ITEMS = 40;

function readStorage<T>(key: string, fallback: T): T {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return fallback;
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return parsed as T;
  } catch {
    return fallback;
  }
}

function writeStorage<T>(key: string, value: T): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch (err) {
    console.warn('Unable to persist Namma Route data to localStorage:', err);
  }
}

function generateId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

// ==========================================
// SAVED PLACES CRUD
// ==========================================

export function getSavedPlaces(): SavedPlace[] {
  const list = readStorage<SavedPlace[]>(SAVED_PLACES_KEY, []);
  return Array.isArray(list) ? list : [];
}

export function saveNewPlace(input: {
  label: string;
  category: SavedPlaceCategory;
  address: string;
  coordinates?: LocationCoordinates;
}): SavedPlace[] {
  const existing = getSavedPlaces();
  const now = Date.now();
  const newItem: SavedPlace = {
    id: generateId('place'),
    label: input.label.trim() || 'Saved Place',
    category: input.category,
    address: input.address.trim(),
    coordinates: input.coordinates,
    createdAt: now,
    updatedAt: now,
  };
  const next = [newItem, ...existing];
  writeStorage(SAVED_PLACES_KEY, next);
  return next;
}

export function updateSavedPlace(
  id: string,
  updates: Partial<Pick<SavedPlace, 'label' | 'category' | 'address' | 'coordinates'>>
): SavedPlace[] {
  const existing = getSavedPlaces();
  const next = existing.map((item) =>
    item.id === id
      ? {
          ...item,
          ...updates,
          label: updates.label !== undefined ? updates.label.trim() || item.label : item.label,
          address: updates.address !== undefined ? updates.address.trim() : item.address,
          updatedAt: Date.now(),
        }
      : item
  );
  writeStorage(SAVED_PLACES_KEY, next);
  return next;
}

export function deleteSavedPlace(id: string): SavedPlace[] {
  const existing = getSavedPlaces();
  const next = existing.filter((item) => item.id !== id);
  writeStorage(SAVED_PLACES_KEY, next);
  return next;
}

// ==========================================
// TRAVEL HISTORY CRUD
// ==========================================

export function getTravelHistory(): TravelHistoryItem[] {
  const list = readStorage<TravelHistoryItem[]>(TRAVEL_HISTORY_KEY, []);
  return Array.isArray(list) ? list : [];
}

export function recordJourneyHistory(params: {
  originName: string;
  originCoords?: LocationCoordinates;
  destinationName: string;
  destinationCoords?: LocationCoordinates;
  route: JourneyRoute;
}): TravelHistoryItem[] {
  const existing = getTravelHistory();
  const cleanOrigin = params.originName.trim();
  const cleanDest = params.destinationName.trim();
  if (!cleanOrigin || !cleanDest) return existing;

  const lineNames = (params.route.transitLines || [])
    .map((l) => l.shortName || l.name)
    .filter(Boolean);

  // Deduplicate immediate back-to-back identical route logs within 3 minutes
  const recentDuplicateIdx = existing.findIndex(
    (item) =>
      item.originName.toLowerCase() === cleanOrigin.toLowerCase() &&
      item.destinationName.toLowerCase() === cleanDest.toLowerCase() &&
      item.routeSummary === params.route.summary &&
      Date.now() - item.timestamp < 3 * 60 * 1000
  );

  const entry: TravelHistoryItem = {
    id: generateId('trip'),
    originName: cleanOrigin,
    originCoords: params.originCoords,
    destinationName: cleanDest,
    destinationCoords: params.destinationCoords,
    timestamp: Date.now(),
    transportType: params.route.transportType,
    categoryLabel: params.route.categoryLabel,
    routeSummary: params.route.summary,
    durationText: params.route.durationText,
    distanceText: params.route.distanceText,
    transferCount: params.route.transferCount,
    transitLines: lineNames,
  };

  let filtered = existing;
  if (recentDuplicateIdx !== -1) {
    filtered = existing.filter((_, idx) => idx !== recentDuplicateIdx);
  }

  const next = [entry, ...filtered].slice(0, MAX_HISTORY_ITEMS);
  writeStorage(TRAVEL_HISTORY_KEY, next);
  return next;
}

export function deleteHistoryItem(id: string): TravelHistoryItem[] {
  const existing = getTravelHistory();
  const next = existing.filter((item) => item.id !== id);
  writeStorage(TRAVEL_HISTORY_KEY, next);
  return next;
}

export function clearAllTravelHistory(): TravelHistoryItem[] {
  writeStorage(TRAVEL_HISTORY_KEY, []);
  return [];
}
