/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useEffect, useRef, useCallback } from 'react';
import { JourneyRoute, RouteStep } from '../types/routes';
import { calculateDistanceMeters, calculateBearing } from './geo';
import { decodePolyline } from './polyline';
import { calculateRemainingRouteStats, parseStepManeuver, ManeuverDetails } from './navigationGuidance';
import { getVerifiedStepMode } from './transitStages';

export interface LiveLocation {
  lat: number;
  lng: number;
  accuracy: number;
  heading: number | null;
  speed: number | null;
  timestamp: number;
}

export type TrackingStatus = 'idle' | 'tracking' | 'paused' | 'denied' | 'unavailable' | 'ended';

export interface OffRouteInfo {
  isOffRoute: boolean;
  distanceMeters: number;
  nearestStepIndex: number;
}

export interface LiveJourneyTrackingState {
  userLocation: LiveLocation | null;
  trackingStatus: TrackingStatus;
  statusMessage: string | null;
  autoRecenter: boolean;
  activeStepIndex: number;
  distanceTravelledMeters: number;
  totalDistanceMeters: number;
  remainingDistanceMeters: number;
  progressPercent: number;
  currentLocationName: string;
  offRouteInfo: OffRouteInfo;
  currentManeuver: ManeuverDetails | null;
  nextManeuver: ManeuverDetails | null;
  transportNotice: string;
  transportMode: 'WALK' | 'BUS' | 'METRO' | null;
  startTracking: () => void;
  pauseTracking: () => void;
  resumeTracking: () => void;
  endTracking: () => void;
  recenter: () => void;
  setAutoRecenter: (val: boolean) => void;
  setActiveStepIndex: (idx: number) => void;
  nextStep: () => void;
  prevStep: () => void;
}

/**
 * Custom hook for live journey tracking using browser Geolocation API with watchPosition() & clearWatch()
 */
export function useLiveJourneyTracking(
  route: JourneyRoute | null,
  initialStepIndex: number | null,
  onStepIndexChange?: (idx: number) => void
): LiveJourneyTrackingState {
  const [userLocation, setUserLocation] = useState<LiveLocation | null>(null);
  const [trackingStatus, setTrackingStatus] = useState<TrackingStatus>('idle');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [autoRecenter, setAutoRecenter] = useState<boolean>(true);
  const [activeStepIndex, setActiveStepIndexState] = useState<number>(initialStepIndex ?? 0);
  const [distanceTravelledMeters, setDistanceTravelledMeters] = useState<number>(0);
  const [offRouteInfo, setOffRouteInfo] = useState<OffRouteInfo>({
    isOffRoute: false,
    distanceMeters: 0,
    nearestStepIndex: 0,
  });

  const watchIdRef = useRef<number | null>(null);
  const lastLocationRef = useRef<LiveLocation | null>(null);
  const steps = route?.steps || [];
  const totalSteps = steps.length;

  // Sync external step index if provided
  useEffect(() => {
    if (initialStepIndex !== null && initialStepIndex !== undefined) {
      setActiveStepIndexState(initialStepIndex);
    }
  }, [initialStepIndex]);

  const setActiveStepIndex = useCallback(
    (idx: number) => {
      const clamped = Math.max(0, Math.min(totalSteps - 1, idx));
      setActiveStepIndexState(clamped);
      if (onStepIndexChange) {
        onStepIndexChange(clamped);
      }
    },
    [totalSteps, onStepIndexChange]
  );

  const nextStep = useCallback(() => {
    setActiveStepIndex(activeStepIndex + 1);
  }, [activeStepIndex, setActiveStepIndex]);

  const prevStep = useCallback(() => {
    setActiveStepIndex(activeStepIndex - 1);
  }, [activeStepIndex, setActiveStepIndex]);

  // Clean up watcher function
  const stopWatching = useCallback(() => {
    if (watchIdRef.current !== null) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
  }, []);

  // Compute minimum distance to route geometry to detect off-route state
  const checkOffRoute = useCallback(
    (coords: { lat: number; lng: number; accuracy: number }) => {
      if (!steps || steps.length === 0) {
        return { isOffRoute: false, distanceMeters: 0, nearestStepIndex: 0 };
      }

      let minDistance = Infinity;
      let nearestIdx = activeStepIndex;

      // Inspect decoded points of all steps
      steps.forEach((step, idx) => {
        const polyPoints = step.polyline ? decodePolyline(step.polyline) : [];
        const checkPoints =
          polyPoints.length > 0
            ? polyPoints
            : [step.startLocation, step.endLocation].filter(Boolean);

        checkPoints.forEach((pt) => {
          const d = calculateDistanceMeters(coords, pt);
          if (d < minDistance) {
            minDistance = d;
            nearestIdx = idx;
          }
        });
      });

      // Threshold: 120m or accuracy + 60m (prevent spurious alarms under high GPS jitter)
      const thresholdMeters = Math.max(120, coords.accuracy + 60);
      const isOffRoute = minDistance > thresholdMeters && minDistance < 50000;

      return {
        isOffRoute,
        distanceMeters: Math.round(minDistance),
        nearestStepIndex: nearestIdx,
      };
    },
    [steps, activeStepIndex]
  );

  // Position update callback
  const handlePositionSuccess = useCallback(
    (pos: GeolocationPosition) => {
      const coords: LiveLocation = {
        lat: pos.coords.latitude,
        lng: pos.coords.longitude,
        accuracy: Math.round(pos.coords.accuracy),
        heading: pos.coords.heading ?? null,
        speed: pos.coords.speed ?? null,
        timestamp: pos.timestamp,
      };

      // Calculate incremental distance travelled
      if (lastLocationRef.current) {
        const d = calculateDistanceMeters(lastLocationRef.current, coords);
        // Only accumulate reasonable movements (avoid GPS drift jitter when stationary)
        if (d >= 5 && d < 200) {
          setDistanceTravelledMeters((prev) => prev + d);
        }
      }
      lastLocationRef.current = coords;
      setUserLocation(coords);
      setTrackingStatus('tracking');
      setStatusMessage(`Live GPS active (±${coords.accuracy}m accuracy)`);

      // Evaluate off-route status
      const offRoute = checkOffRoute(coords);
      setOffRouteInfo(offRoute);

      // Auto step progression: if user is within 35m of current step's endLocation
      const curStep = steps[activeStepIndex];
      if (curStep?.endLocation && activeStepIndex < totalSteps - 1) {
        const distToEnd = calculateDistanceMeters(coords, curStep.endLocation);
        if (distToEnd <= 35) {
          // Progress to next step automatically
          setActiveStepIndex(activeStepIndex + 1);
        }
      }
    },
    [steps, activeStepIndex, totalSteps, checkOffRoute, setActiveStepIndex]
  );

  // Error callback
  const handlePositionError = useCallback((err: GeolocationPositionError) => {
    if (err.code === err.PERMISSION_DENIED) {
      setTrackingStatus('denied');
      setStatusMessage('Location permission denied in browser. Please enable location permissions to use Live GPS Tracking.');
    } else if (err.code === err.POSITION_UNAVAILABLE) {
      setTrackingStatus('unavailable');
      setStatusMessage('GPS position is currently unavailable. Please check device location settings.');
    } else {
      setTrackingStatus('unavailable');
      setStatusMessage('GPS signal timeout. Attempting to acquire satellite lock...');
    }
  }, []);

  // Start journey tracking
  const startTracking = useCallback(() => {
    if (!navigator.geolocation) {
      setTrackingStatus('unavailable');
      setStatusMessage('Geolocation is not supported by your browser.');
      return;
    }

    stopWatching();
    setAutoRecenter(true);
    setStatusMessage('Requesting GPS satellite connection...');

    const id = navigator.geolocation.watchPosition(
      handlePositionSuccess,
      handlePositionError,
      {
        enableHighAccuracy: true,
        timeout: 15000,
        maximumAge: 2000,
      }
    );
    watchIdRef.current = id;
    setTrackingStatus('tracking');
  }, [handlePositionSuccess, handlePositionError, stopWatching]);

  // Pause journey tracking
  const pauseTracking = useCallback(() => {
    stopWatching();
    setTrackingStatus('paused');
    setStatusMessage('GPS tracking paused. Tap Resume to continue live navigation.');
  }, [stopWatching]);

  // Resume journey tracking
  const resumeTracking = useCallback(() => {
    startTracking();
  }, [startTracking]);

  // End journey tracking
  const endTracking = useCallback(() => {
    stopWatching();
    setTrackingStatus('ended');
    setUserLocation(null);
    lastLocationRef.current = null;
    setStatusMessage('Journey completed. Live GPS tracking has ended.');
  }, [stopWatching]);

  // Recenter map
  const recenter = useCallback(() => {
    setAutoRecenter(true);
  }, []);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      stopWatching();
    };
  }, [stopWatching]);

  // Calculate current journey metrics strictly from real route geometry
  const totalDistanceMeters = route?.distanceMeters || steps.reduce((acc, s) => acc + (s.distanceMeters || 0), 0);
  const remainingStats = calculateRemainingRouteStats(steps, activeStepIndex, userLocation);
  const remainingDistanceMeters = remainingStats.remainingMeters;

  // Calculate realistic journey progress percentage
  let progressPercent = 0;
  if (totalDistanceMeters > 0) {
    if (distanceTravelledMeters > 0) {
      progressPercent = Math.min(99, Math.round((distanceTravelledMeters / totalDistanceMeters) * 100));
    } else {
      // Step-based proportion fallback
      const stepPortion = (activeStepIndex / Math.max(1, totalSteps)) * 100;
      progressPercent = Math.min(95, Math.round(stepPortion));
    }
  }

  // Current step details
  const currentStep = steps[activeStepIndex];
  const nextStepObj = activeStepIndex < totalSteps - 1 ? steps[activeStepIndex + 1] : null;

  const currentManeuver = currentStep
    ? parseStepManeuver(currentStep, activeStepIndex, totalSteps, userLocation)
    : null;

  const nextManeuver = nextStepObj
    ? parseStepManeuver(nextStepObj, activeStepIndex + 1, totalSteps, userLocation)
    : null;

  // Transport mode determination
  const transportMode = getVerifiedStepMode(currentStep);

  // Transport-specific tracking notice (Requirement 5)
  let transportNotice = '';
  if (transportMode === 'WALK') {
    transportNotice = 'Pedestrian GPS navigation: Follow sidewalk and crossing guidance.';
  } else if (transportMode === 'BUS') {
    const lineLabel = currentStep?.transitDetails?.line.shortName || currentStep?.transitDetails?.line.name || 'BMTC Bus';
    transportNotice = `Tracking your GPS position on BMTC route ${lineLabel}. (Real-time bus arrival relies on BMTC onboard telemetry)`;
  } else if (transportMode === 'METRO') {
    const lineLabel = currentStep?.transitDetails?.line.shortName || currentStep?.transitDetails?.line.name || 'Namma Metro';
    transportNotice = `Tracking your GPS position along ${lineLabel}. (Trains follow grade-separated tracks; GPS may adjust underground)`;
  }

  // Current location name description
  let currentLocationName = 'Journey Route';
  if (currentStep) {
    if (currentStep.transitDetails) {
      currentLocationName = `Near ${currentStep.transitDetails.departureStop.name}`;
    } else if (currentStep.instructions) {
      currentLocationName = currentStep.instructions;
    }
  }

  return {
    userLocation,
    trackingStatus,
    statusMessage,
    autoRecenter,
    activeStepIndex,
    distanceTravelledMeters,
    totalDistanceMeters,
    remainingDistanceMeters,
    progressPercent,
    currentLocationName,
    offRouteInfo,
    currentManeuver,
    nextManeuver,
    transportNotice,
    transportMode,
    startTracking,
    pauseTracking,
    resumeTracking,
    endTracking,
    recenter,
    setAutoRecenter,
    setActiveStepIndex,
    nextStep,
    prevStep,
  };
}
