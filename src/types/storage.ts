/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { LocationCoordinates } from './transit';
import { TransportOptionCategory } from './routes';

export type SavedPlaceCategory = 'home' | 'college' | 'office' | 'custom';

export interface SavedPlace {
  id: string;
  label: string;
  category: SavedPlaceCategory;
  address: string;
  coordinates?: LocationCoordinates;
  createdAt: number;
  updatedAt: number;
}

export interface TravelHistoryItem {
  id: string;
  originName: string;
  originCoords?: LocationCoordinates;
  destinationName: string;
  destinationCoords?: LocationCoordinates;
  timestamp: number;
  transportType: TransportOptionCategory;
  categoryLabel: string;
  routeSummary: string;
  durationText?: string;
  distanceText?: string;
  transferCount?: number;
  transitLines?: string[];
}
