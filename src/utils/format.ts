/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * Formats a distance in meters into human-readable string (e.g. "450 m" or "3.2 km").
 */
export function formatDistance(meters: number): string {
  if (meters == null || isNaN(meters) || meters < 0) return '0 m';
  if (meters < 1000) {
    return `${Math.round(meters)} m`;
  }
  return `${(meters / 1000).toFixed(1)} km`;
}

/**
 * Formats a duration in seconds into human-readable string (e.g. "12 mins" or "1 hr 15 mins").
 */
export function formatDuration(seconds: number): string {
  if (seconds == null || isNaN(seconds) || seconds <= 0) return '0 mins';
  const mins = Math.round(seconds / 60);
  if (mins < 60) {
    return `${mins} min${mins === 1 ? '' : 's'}`;
  }
  const hours = Math.floor(mins / 60);
  const remainingMins = mins % 60;
  if (remainingMins === 0) {
    return `${hours} hr${hours === 1 ? '' : 's'}`;
  }
  return `${hours} hr${hours === 1 ? '' : 's'} ${remainingMins} min${remainingMins === 1 ? '' : 's'}`;
}
