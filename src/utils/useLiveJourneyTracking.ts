/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { JourneyRoute } from '../types/routes';
import { calculateDistanceMeters, pointToSegmentDistanceMeters } from './geo';
import { decodePolyline } from './polyline';
import { calculateRemainingRouteStats, parseStepManeuver, ManeuverDetails } from './navigationGuidance';
import { getVerifiedStepMode } from './transitStages';
import {
  isVoiceGuidanceSupported,
  speakNavigationMessage,
  stopVoiceGuidance,
  resetVoiceDedup,
} from './voiceGuidance';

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
  isWalkingOffRoute: boolean;
  distanceMeters: number;
  nearestStepIndex: number;
}

export interface GetDownStopCandidate {
  id: string;
  stopName: string;
  lineLabel: string;
  mode: 'BUS' | 'METRO' | 'DESTINATION';
  coords: { lat: number; lng: number };
  stepIndex: number;
}

export interface GetDownAlertState {
  enabled: boolean;
  targetStopId: string | null;
  targetStopName: string;
  targetCoords: { lat: number; lng: number } | null;
  thresholdMeters: 200 | 500 | 1000;
  distanceToTargetMeters: number | null;
  hasTriggered: boolean;
  triggeredMessage: string | null;
  notificationPermission: NotificationPermission | 'unsupported';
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
  voiceSupported: boolean;
  voiceEnabled: boolean;
  toggleVoiceGuidance: () => void;
  speakCurrentStep: () => void;
  getDownCandidates: GetDownStopCandidate[];
  getDownAlert: GetDownAlertState;
  startTracking: () => void;
  pauseTracking: () => void;
  resumeTracking: () => void;
  endTracking: () => void;
  recenter: () => void;
  setAutoRecenter: (val: boolean) => void;
  setActiveStepIndex: (idx: number) => void;
  nextStep: () => void;
  prevStep: () => void;
  enableGetDownAlert: (candidateId?: string, threshold?: 200 | 500 | 1000) => void;
  disableGetDownAlert: () => void;
  setGetDownThreshold: (threshold: 200 | 500 | 1000) => void;
  selectGetDownStop: (candidateId: string) => void;
  dismissGetDownBanner: () => void;
  requestNotificationPermission: () => Promise<void>;
}

/**
 * Custom hook for live journey tracking using browser Geolocation API with watchPosition() & clearWatch()
 * Includes proximity-based Get-Down Alerts for BMTC Bus & Namma Metro alighting stops.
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
    isWalkingOffRoute: false,
    distanceMeters: 0,
    nearestStepIndex: 0,
  });
  const voiceSupported = useMemo(() => isVoiceGuidanceSupported(), []);
  const [voiceEnabled, setVoiceEnabled] = useState<boolean>(false);

  const steps = route?.steps || [];
  const totalSteps = steps.length;

  // Build candidate getting-down stops from actual transit arrival stops
  const getDownCandidates = useMemo<GetDownStopCandidate[]>(() => {
    const candidates: GetDownStopCandidate[] = [];
    steps.forEach((step, idx) => {
      if (step.travelMode === 'TRANSIT' && step.transitDetails?.arrivalStop) {
        const stop = step.transitDetails.arrivalStop;
        const mode = getVerifiedStepMode(step) === 'METRO' ? 'METRO' : 'BUS';
        const lineLabel = step.transitDetails.line.shortName || step.transitDetails.line.name;
        if (stop.lat && stop.lng) {
          candidates.push({
            id: `getdown-step-${idx}`,
            stopName: stop.name,
            lineLabel,
            mode,
            coords: { lat: stop.lat, lng: stop.lng },
            stepIndex: idx,
          });
        }
      }
    });

    if (candidates.length === 0 && steps.length > 0) {
      const lastStep = steps[steps.length - 1];
      if (lastStep?.endLocation?.lat && lastStep?.endLocation?.lng) {
        candidates.push({
          id: 'getdown-final-dest',
          stopName: route?.destinationStopName || 'Final Destination',
          lineLabel: 'Destination',
          mode: 'DESTINATION',
          coords: lastStep.endLocation,
          stepIndex: steps.length - 1,
        });
      }
    }
    return candidates;
  }, [steps, route?.destinationStopName]);

  // Get-Down Alert state
  const getInitialPermission = (): NotificationPermission | 'unsupported' => {
    if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
    return Notification.permission;
  };

  const [alertEnabled, setAlertEnabled] = useState<boolean>(false);
  const [alertTargetId, setAlertTargetId] = useState<string | null>(null);
  const [alertThreshold, setAlertThreshold] = useState<200 | 500 | 1000>(500);
  const [distanceToAlertMeters, setDistanceToAlertMeters] = useState<number | null>(null);
  const [alertTriggered, setAlertTriggered] = useState<boolean>(false);
  const [triggeredMessage, setTriggeredMessage] = useState<string | null>(null);
  const [notificationPermission, setNotificationPermission] = useState<NotificationPermission | 'unsupported'>(
    getInitialPermission
  );

  const watchIdRef = useRef<number | null>(null);
  const lastLocationRef = useRef<LiveLocation | null>(null);
  const firedAlertKeysRef = useRef<Set<string>>(new Set());

  // Resolve active candidate stop
  const activeAlertCandidate = useMemo(() => {
    if (getDownCandidates.length === 0) return null;
    if (alertTargetId) {
      const found = getDownCandidates.find((c) => c.id === alertTargetId);
      if (found) return found;
    }
    // Default to first transit stop at or after activeStepIndex, else last candidate
    const upcoming = getDownCandidates.find((c) => c.stepIndex >= activeStepIndex);
    return upcoming || getDownCandidates[getDownCandidates.length - 1];
  }, [getDownCandidates, alertTargetId, activeStepIndex]);

  // Reset alerts & voice dedup when route changes
  useEffect(() => {
    firedAlertKeysRef.current.clear();
    resetVoiceDedup();
    setAlertTriggered(false);
    setTriggeredMessage(null);
    setDistanceToAlertMeters(null);
    setAlertTargetId(null);
    setAlertEnabled(false);
    setDistanceTravelledMeters(0);
    lastLocationRef.current = null;
  }, [route?.id]);

  // Sync external step index if provided
  useEffect(() => {
    if (initialStepIndex !== null && initialStepIndex !== undefined) {
      setActiveStepIndexState(initialStepIndex);
    }
  }, [initialStepIndex]);

  const setActiveStepIndex = useCallback(
    (idx: number) => {
      const clamped = Math.max(0, Math.min(Math.max(0, totalSteps - 1), idx));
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

  // Request browser Notification API permission cleanly
  const requestNotificationPermission = useCallback(async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      setNotificationPermission('unsupported');
      return;
    }
    try {
      const result = await Notification.requestPermission();
      setNotificationPermission(result);
    } catch {
      setNotificationPermission(Notification.permission);
    }
  }, []);

  const enableGetDownAlert = useCallback(
    (candidateId?: string, threshold?: 200 | 500 | 1000) => {
      if (candidateId) setAlertTargetId(candidateId);
      if (threshold) setAlertThreshold(threshold);
      setAlertEnabled(true);
      setAlertTriggered(false);
      setTriggeredMessage(null);
      if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'default') {
        Notification.requestPermission()
          .then((res) => setNotificationPermission(res))
          .catch(() => {});
      }
    },
    []
  );

  const disableGetDownAlert = useCallback(() => {
    setAlertEnabled(false);
    setAlertTriggered(false);
    setTriggeredMessage(null);
  }, []);

  const dismissGetDownBanner = useCallback(() => {
    setAlertTriggered(false);
  }, []);

  const selectGetDownStop = useCallback((candidateId: string) => {
    setAlertTargetId(candidateId);
    setAlertTriggered(false);
    setTriggeredMessage(null);
  }, []);

  // Clean up watcher function
  const stopWatching = useCallback(() => {
    if (watchIdRef.current !== null) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
  }, []);

  // Compute minimum distance to actual polyline segments to detect off-route state accurately
  const checkOffRoute = useCallback(
    (coords: { lat: number; lng: number; accuracy: number }) => {
      if (!steps || steps.length === 0) {
        return { isOffRoute: false, isWalkingOffRoute: false, distanceMeters: 0, nearestStepIndex: 0 };
      }

      const activeStep = steps[activeStepIndex];
      const activeMode = getVerifiedStepMode(activeStep);
      const isWalkStep = activeMode === 'WALK';

      let minDistance = Infinity;
      let nearestIdx = activeStepIndex;

      // When walking, prioritize comparing against the active/nearby pedestrian corridor segments
      steps.forEach((step, idx) => {
        const polyPoints = step.polyline ? decodePolyline(step.polyline) : [];
        const checkPoints =
          polyPoints.length > 0
            ? polyPoints
            : [step.startLocation, step.endLocation].filter((pt): pt is { lat: number; lng: number } => Boolean(pt?.lat && pt?.lng));

        if (checkPoints.length === 1) {
          const d = calculateDistanceMeters(coords, checkPoints[0]);
          if (d < minDistance) {
            minDistance = d;
            nearestIdx = idx;
          }
        } else {
          for (let i = 0; i < checkPoints.length - 1; i++) {
            const d = pointToSegmentDistanceMeters(coords, checkPoints[i], checkPoints[i + 1]);
            if (d < minDistance) {
              minDistance = d;
              nearestIdx = idx;
            }
          }
        }
      });

      // Tighter pedestrian corridor threshold (40m-75m) vs vehicular transit threshold (120m+)
      const thresholdMeters = isWalkStep
        ? Math.max(40, Math.min(coords.accuracy + 20, 75))
        : Math.max(120, coords.accuracy + 60);
      const isOffRoute = minDistance > thresholdMeters && minDistance < 50000;

      return {
        isOffRoute,
        isWalkingOffRoute: isOffRoute && isWalkStep,
        distanceMeters: Math.round(minDistance),
        nearestStepIndex: nearestIdx,
      };
    },
    [steps, activeStepIndex]
  );

  // Trigger one-shot notification + in-app alert banner + optional voice alert
  const triggerGetDownNotification = useCallback(
    (candidate: GetDownStopCandidate, distMeters: number, thresholdMeters: number) => {
      const fireKey = `${candidate.id}:${candidate.stopName}:${thresholdMeters}`;
      if (firedAlertKeysRef.current.has(fireKey)) return;
      firedAlertKeysRef.current.add(fireKey);

      const modeLabel =
        candidate.mode === 'METRO'
          ? 'Namma Metro station'
          : candidate.mode === 'BUS'
          ? 'BMTC bus stop'
          : 'destination';
      const title = `Prepare to Get Down: ${candidate.stopName}`;
      const body = `You are ~${Math.round(distMeters)}m from your ${modeLabel} (${candidate.lineLabel}). Prepare to exit.`;

      setAlertTriggered(true);
      setTriggeredMessage(body);

      if (voiceEnabled) {
        speakNavigationMessage(
          `Prepare to get down at ${candidate.stopName}. You are ${Math.round(distMeters)} meters away.`,
          `getdown:${fireKey}`
        );
      }

      if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
        try {
          new Notification(title, {
            body,
            tag: fireKey,
          });
        } catch (err) {
          console.warn('Browser Notification failed (in-app alert shown):', err);
        }
      }
    },
    [voiceEnabled]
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

      if (lastLocationRef.current) {
        const d = calculateDistanceMeters(lastLocationRef.current, coords);
        if (d >= 5 && d < 200) {
          setDistanceTravelledMeters((prev) => prev + d);
        }
      }
      lastLocationRef.current = coords;
      setUserLocation(coords);
      setTrackingStatus('tracking');
      setStatusMessage(`Live GPS active (±${coords.accuracy}m accuracy)`);

      const offRoute = checkOffRoute(coords);
      setOffRouteInfo(offRoute);

      // Evaluate Get-Down Alert proximity against real coordinates
      if (activeAlertCandidate) {
        const distToStop = Math.round(calculateDistanceMeters(coords, activeAlertCandidate.coords));
        setDistanceToAlertMeters(distToStop);

        if (alertEnabled && distToStop <= alertThreshold) {
          triggerGetDownNotification(activeAlertCandidate, distToStop, alertThreshold);
        }
      }

      // Auto step progression: if user is within 35m of current step's endLocation
      const curStep = steps[activeStepIndex];
      if (curStep?.endLocation && activeStepIndex < totalSteps - 1) {
        const distToEnd = calculateDistanceMeters(coords, curStep.endLocation);
        if (distToEnd <= 35) {
          setActiveStepIndex(activeStepIndex + 1);
        }
      }
    },
    [
      steps,
      activeStepIndex,
      totalSteps,
      checkOffRoute,
      setActiveStepIndex,
      activeAlertCandidate,
      alertEnabled,
      alertThreshold,
      triggerGetDownNotification,
    ]
  );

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

  const pauseTracking = useCallback(() => {
    stopWatching();
    setTrackingStatus('paused');
    setStatusMessage('GPS tracking paused. Tap Resume to continue live navigation.');
  }, [stopWatching]);

  const resumeTracking = useCallback(() => {
    startTracking();
  }, [startTracking]);

  const endTracking = useCallback(() => {
    stopWatching();
    stopVoiceGuidance();
    setTrackingStatus('ended');
    setUserLocation(null);
    lastLocationRef.current = null;
    setAlertEnabled(false);
    setAlertTriggered(false);
    setTriggeredMessage(null);
    setDistanceToAlertMeters(null);
    setStatusMessage('Journey completed. Live GPS tracking has ended.');
  }, [stopWatching]);

  const recenter = useCallback(() => {
    setAutoRecenter(true);
  }, []);

  useEffect(() => {
    return () => {
      stopWatching();
      stopVoiceGuidance();
    };
  }, [stopWatching]);

  const totalDistanceMeters = route?.distanceMeters || steps.reduce((acc, s) => acc + (s.distanceMeters || 0), 0);
  const remainingStats = calculateRemainingRouteStats(steps, activeStepIndex, userLocation);
  const remainingDistanceMeters = remainingStats.remainingMeters;

  let progressPercent = 0;
  if (totalDistanceMeters > 0) {
    if (distanceTravelledMeters > 0) {
      progressPercent = Math.min(99, Math.round((distanceTravelledMeters / totalDistanceMeters) * 100));
    } else {
      const stepPortion = (activeStepIndex / Math.max(1, totalSteps)) * 100;
      progressPercent = Math.min(95, Math.round(stepPortion));
    }
  }

  const currentStep = steps[activeStepIndex];
  const nextStepObj = activeStepIndex < totalSteps - 1 ? steps[activeStepIndex + 1] : null;
  const afterNextStepObj = activeStepIndex + 1 < totalSteps - 1 ? steps[activeStepIndex + 2] : null;

  const currentManeuver = useMemo(
    () =>
      currentStep
        ? parseStepManeuver(currentStep, activeStepIndex, totalSteps, userLocation, nextStepObj)
        : null,
    [currentStep, activeStepIndex, totalSteps, userLocation, nextStepObj]
  );

  const nextManeuver = useMemo(
    () =>
      nextStepObj
        ? parseStepManeuver(nextStepObj, activeStepIndex + 1, totalSteps, userLocation, afterNextStepObj)
        : null,
    [nextStepObj, activeStepIndex, totalSteps, userLocation, afterNextStepObj]
  );

  const transportMode = getVerifiedStepMode(currentStep);

  // Voice synthesis helpers & automatic turn/crossing/off-route announcements when enabled
  const toggleVoiceGuidance = useCallback(() => {
    setVoiceEnabled((prev) => {
      const next = !prev;
      if (!next) {
        stopVoiceGuidance();
      } else if (currentManeuver?.voiceText) {
        speakNavigationMessage(currentManeuver.voiceText, `manual:${route?.id}:${activeStepIndex}`);
      }
      return next;
    });
  }, [currentManeuver?.voiceText, route?.id, activeStepIndex]);

  const speakCurrentStep = useCallback(() => {
    if (currentManeuver?.voiceText) {
      speakNavigationMessage(currentManeuver.voiceText);
    }
  }, [currentManeuver?.voiceText]);

  useEffect(() => {
    if (!voiceEnabled || trackingStatus !== 'tracking' || !currentManeuver?.voiceText) return;
    speakNavigationMessage(currentManeuver.voiceText, `step:${route?.id}:${activeStepIndex}`);
  }, [voiceEnabled, trackingStatus, route?.id, activeStepIndex, currentManeuver?.voiceText]);

  useEffect(() => {
    if (!voiceEnabled || trackingStatus !== 'tracking' || !offRouteInfo.isOffRoute) return;
    const bucket = Math.floor(Date.now() / 30000);
    const msg = offRouteInfo.isWalkingOffRoute
      ? `You appear to have moved ${offRouteInfo.distanceMeters} meters away from the planned walking route. Check nearby footpaths and return to the route.`
      : `You appear ${offRouteInfo.distanceMeters} meters away from the planned transit corridor.`;
    speakNavigationMessage(msg, `offroute:${route?.id}:${bucket}`);
  }, [
    voiceEnabled,
    trackingStatus,
    offRouteInfo.isOffRoute,
    offRouteInfo.isWalkingOffRoute,
    offRouteInfo.distanceMeters,
    route?.id,
  ]);

  let transportNotice = '';
  if (transportMode === 'WALK') {
    transportNotice =
      currentManeuver?.safetyNote ||
      'Pedestrian GPS navigation: Follow mapped footpaths and road crossings. GPS guidance does not replace road signs, pedestrian signals, or observing traffic.';
  } else if (transportMode === 'BUS') {
    const lineLabel = currentStep?.transitDetails?.line.shortName || currentStep?.transitDetails?.line.name || 'BMTC Bus';
    transportNotice = `Tracking your GPS position on BMTC route ${lineLabel}. (Real-time bus arrival relies on BMTC onboard telemetry)`;
  } else if (transportMode === 'METRO') {
    const lineLabel = currentStep?.transitDetails?.line.shortName || currentStep?.transitDetails?.line.name || 'Namma Metro';
    transportNotice = `Tracking your GPS position along ${lineLabel}. (Trains follow grade-separated tracks; GPS may adjust underground)`;
  }

  let currentLocationName = 'Journey Route';
  if (currentStep) {
    if (currentStep.transitDetails) {
      currentLocationName = `Near ${currentStep.transitDetails.departureStop.name}`;
    } else if (currentStep.instructions) {
      currentLocationName = currentStep.instructions;
    }
  }

  const getDownAlert: GetDownAlertState = {
    enabled: alertEnabled,
    targetStopId: activeAlertCandidate?.id || null,
    targetStopName: activeAlertCandidate?.stopName || '',
    targetCoords: activeAlertCandidate?.coords || null,
    thresholdMeters: alertThreshold,
    distanceToTargetMeters: distanceToAlertMeters,
    hasTriggered: alertTriggered,
    triggeredMessage,
    notificationPermission,
  };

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
    voiceSupported,
    voiceEnabled,
    toggleVoiceGuidance,
    speakCurrentStep,
    getDownCandidates,
    getDownAlert,
    startTracking,
    pauseTracking,
    resumeTracking,
    endTracking,
    recenter,
    setAutoRecenter,
    setActiveStepIndex,
    nextStep,
    prevStep,
    enableGetDownAlert,
    disableGetDownAlert,
    setGetDownThreshold: setAlertThreshold,
    selectGetDownStop,
    dismissGetDownBanner,
    requestNotificationPermission,
  };
}
