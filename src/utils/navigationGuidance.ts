/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { PedestrianCrossingType, RouteStep } from '../types/routes';
import { calculateDistanceMeters } from './geo';
import { getVerifiedStepMode } from './transitStages';

export type ManeuverType =
  | 'turn_left'
  | 'turn_right'
  | 'slight_left'
  | 'slight_right'
  | 'u_turn'
  | 'straight'
  | 'cross_road'
  | 'footbridge'
  | 'underpass'
  | 'board_bus'
  | 'board_metro'
  | 'alight_bus'
  | 'alight_metro'
  | 'transfer_walk'
  | 'walk'
  | 'arrive';

export interface ManeuverDetails {
  type: ManeuverType;
  actionTitle: string;
  subTitle: string;
  voiceText: string;
  distanceToTurnMeters: number;
  distanceToTurnText: string;
  crossingType?: PedestrianCrossingType;
  crossingVerified?: boolean;
  crossingLabel?: string;
  safetyNote?: string;
  connectionLabel?: string;
}

export function formatDistance(meters: number): string {
  if (meters < 1000) {
    return `${Math.round(meters)} m`;
  }
  return `${(meters / 1000).toFixed(1)} km`;
}

export function formatDuration(seconds: number): string {
  if (seconds < 60) {
    return '< 1 min';
  }
  const mins = Math.round(seconds / 60);
  if (mins < 60) {
    return `${mins} min`;
  }
  const hours = Math.floor(mins / 60);
  const remMins = mins % 60;
  return remMins > 0 ? `${hours} hr ${remMins} min` : `${hours} hr`;
}

function cleanInstructionText(raw?: string): string {
  if (!raw) return 'Follow the pedestrian path';
  return raw.replace(/\s*\n+\s*/g, '. ').trim();
}

/**
 * Analyzes step instructions, Google maneuver enum, and pedestrian advisory
 * to return clear walking/transit guidance, crossing cues, and voice text.
 */
export function parseStepManeuver(
  step: RouteStep,
  stepIndex: number,
  totalSteps: number,
  userCoords?: { lat: number; lng: number } | null,
  nextStep?: RouteStep | null
): ManeuverDetails {
  const isLast = stepIndex >= totalSteps - 1;
  const isTransit = step.travelMode === 'TRANSIT';
  const td = step.transitDetails;
  const verifiedMode = getVerifiedStepMode(step);
  const isMetro = isTransit && verifiedMode === 'METRO';

  // Distance to the end of this maneuver/step
  let distToTurn = step.distanceMeters || 0;
  if (userCoords && step.endLocation) {
    const liveDist = calculateDistanceMeters(userCoords, step.endLocation);
    if (liveDist >= 0 && liveDist <= Math.max(distToTurn * 2, 5000)) {
      distToTurn = liveDist;
    }
  }

  const distText = formatDistance(distToTurn);
  const cleanInstr = cleanInstructionText(step.instructions);
  const rawText = cleanInstr.toLowerCase();
  const rawManeuver = (step.maneuver || '').toUpperCase();
  const adv = step.pedestrianAdvisory;

  if (isLast && !isTransit && distToTurn < 40) {
    return {
      type: 'arrive',
      actionTitle: 'Arriving at destination',
      subTitle: cleanInstr,
      voiceText: `You are arriving at your destination in ${distText}.`,
      distanceToTurnMeters: distToTurn,
      distanceToTurnText: distText,
      crossingType: adv?.crossingType,
      crossingVerified: adv?.crossingVerified,
      crossingLabel: adv?.crossingLabel,
      safetyNote: adv?.safetyNote,
      connectionLabel: adv?.connectionLabel,
    };
  }

  if (isTransit) {
    if (isMetro) {
      const line = td?.line.shortName || td?.line.name || '';
      return {
        type: 'board_metro',
        actionTitle: `Board Namma Metro ${line}`.trim(),
        subTitle: td?.headsign ? `Towards ${td.headsign} (${td.stopCount} stops)` : cleanInstr,
        voiceText: `Board Namma Metro ${line} at ${td?.departureStop?.name || 'the station'}${
          td?.headsign ? ` towards ${td.headsign}` : ''
        }.`,
        distanceToTurnMeters: distToTurn,
        distanceToTurnText: distText,
      };
    }
    const line = td?.line.shortName || td?.line.name || '';
    return {
      type: 'board_bus',
      actionTitle: `Board BMTC Bus ${line}`.trim(),
      subTitle: td?.headsign ? `Towards ${td.headsign} (${td.stopCount} stops)` : cleanInstr,
      voiceText: `Board BMTC Bus ${line} at ${td?.departureStop?.name || 'the bus stop'}${
        td?.headsign ? ` towards ${td.headsign}` : ''
      }.`,
      distanceToTurnMeters: distToTurn,
      distanceToTurnText: distText,
    };
  }

  // Next transit stop/station cue if this walking leg leads directly into transit
  const nextStopCue =
    nextStep?.travelMode === 'TRANSIT' && nextStep.transitDetails?.departureStop?.name
      ? `Continue walking towards ${nextStep.transitDetails.departureStop.name}.`
      : '';

  // Crossing verification safety suffix for voice alerts
  const crossingSafetyVoice =
    adv?.crossingType === 'FOOTBRIDGE'
      ? 'Use the mapped pedestrian footbridge.'
      : adv?.crossingType === 'UNDERPASS'
      ? 'Use the mapped pedestrian underpass.'
      : adv?.crossingType === 'CROSSWALK' || adv?.crossingType === 'SIGNALIZED_CROSSING'
      ? 'Use the pedestrian crossing and follow active pedestrian signals.'
      : adv?.crossingType === 'UNVERIFIED'
      ? 'Pedestrian crossing is not verified in map data; follow actual road signs and pedestrian signals before crossing.'
      : '';

  const buildWalkResult = (type: ManeuverType, actionTitle: string): ManeuverDetails => {
    const subTitle = nextStopCue ? `${cleanInstr} · ${nextStopCue}` : cleanInstr;
    const voiceParts = [`${actionTitle}.`, cleanInstr !== actionTitle ? `${cleanInstr}.` : ''];
    if (crossingSafetyVoice) voiceParts.push(crossingSafetyVoice);
    if (nextStopCue) voiceParts.push(nextStopCue);

    return {
      type,
      actionTitle,
      subTitle,
      voiceText: voiceParts.filter(Boolean).join(' '),
      distanceToTurnMeters: distToTurn,
      distanceToTurnText: distText,
      crossingType: adv?.crossingType,
      crossingVerified: adv?.crossingVerified,
      crossingLabel: adv?.crossingLabel,
      safetyNote: adv?.safetyNote,
      connectionLabel: adv?.connectionLabel,
    };
  };

  // Explicit mapped pedestrian crossing structures take priority for action badge clarity
  if (adv?.crossingType === 'FOOTBRIDGE') {
    return buildWalkResult('footbridge', `Use the footbridge (${distText})`);
  }
  if (adv?.crossingType === 'UNDERPASS') {
    return buildWalkResult('underpass', `Use the underpass (${distText})`);
  }
  if (adv?.crossingType === 'CROSSWALK' || adv?.crossingType === 'SIGNALIZED_CROSSING') {
    return buildWalkResult('cross_road', `Use pedestrian crossing (${distText})`);
  }

  // Exact Google Routes API v2 NavigationInstruction maneuver enum checks first
  if (rawManeuver === 'UTURN_LEFT' || rawManeuver === 'UTURN_RIGHT' || rawText.includes('u-turn') || rawText.includes('uturn')) {
    return buildWalkResult('u_turn', `Make a U-turn (${distText})`);
  }
  if (rawManeuver === 'TURN_SLIGHT_LEFT' || rawManeuver === 'FORK_LEFT' || rawText.includes('slight left')) {
    return buildWalkResult('slight_left', `Keep slight left (${distText})`);
  }
  if (rawManeuver === 'TURN_SLIGHT_RIGHT' || rawManeuver === 'FORK_RIGHT' || rawText.includes('slight right')) {
    return buildWalkResult('slight_right', `Keep slight right (${distText})`);
  }
  if (
    rawManeuver === 'TURN_LEFT' ||
    rawManeuver === 'TURN_SHARP_LEFT' ||
    rawManeuver === 'ROUNDABOUT_LEFT' ||
    rawText.includes('turn left')
  ) {
    return buildWalkResult('turn_left', `Turn left (${distText})`);
  }
  if (
    rawManeuver === 'TURN_RIGHT' ||
    rawManeuver === 'TURN_SHARP_RIGHT' ||
    rawManeuver === 'ROUNDABOUT_RIGHT' ||
    rawText.includes('turn right')
  ) {
    return buildWalkResult('turn_right', `Turn right (${distText})`);
  }
  if (
    rawManeuver === 'STRAIGHT' ||
    rawManeuver === 'DEPART' ||
    rawManeuver === 'NAME_CHANGE' ||
    rawText.includes('continue') ||
    rawText.includes('straight') ||
    rawText.includes('head')
  ) {
    return buildWalkResult('straight', `Walk straight (${distText})`);
  }

  if (nextStopCue) {
    return buildWalkResult('walk', `Walk ${distText} towards transit stop`);
  }

  return buildWalkResult('walk', `Walk straight (${distText})`);
}

/**
 * Calculates remaining route statistics strictly based on returned route geometry
 */
export function calculateRemainingRouteStats(
  steps: RouteStep[],
  currentStepIndex: number,
  userCoords?: { lat: number; lng: number } | null
) {
  if (!steps || steps.length === 0 || currentStepIndex >= steps.length) {
    return {
      remainingMeters: 0,
      remainingDistanceText: '0 m',
      remainingSeconds: 0,
      remainingDurationText: '0 min',
      etaFormatted: '--:--',
      distanceToTurnMeters: 0,
      distanceToTurnText: '0 m',
    };
  }

  const currentStep = steps[currentStepIndex];

  // Calculate real distance to next turn/step boundary
  let distToNextTurn = currentStep.distanceMeters || 0;
  if (userCoords && currentStep.endLocation) {
    const liveDist = calculateDistanceMeters(userCoords, currentStep.endLocation);
    if (liveDist >= 0 && liveDist <= Math.max(distToNextTurn * 2, 5000)) {
      distToNextTurn = liveDist;
    }
  }

  // Sum remaining steps
  let remainingMeters = distToNextTurn;
  let remainingSeconds = currentStep.durationSeconds || 0;

  for (let i = currentStepIndex + 1; i < steps.length; i++) {
    remainingMeters += steps[i].distanceMeters || 0;
    remainingSeconds += steps[i].durationSeconds || 0;
  }

  const etaDate = new Date(Date.now() + remainingSeconds * 1000);
  const etaFormatted = etaDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

  return {
    remainingMeters,
    remainingDistanceText: formatDistance(remainingMeters),
    remainingSeconds,
    remainingDurationText: formatDuration(remainingSeconds),
    etaFormatted,
    distanceToTurnMeters: distToNextTurn,
    distanceToTurnText: formatDistance(distToNextTurn),
  };
}
