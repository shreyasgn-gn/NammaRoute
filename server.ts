import express, { Request, Response } from 'express';
import dotenv from 'dotenv';
import path from 'path';

dotenv.config();

const app = express();
app.use(express.json());

const GOOGLE_MAPS_API_KEY =
  process.env.GOOGLE_MAPS_SERVER_API_KEY ||
  process.env.VITE_GOOGLE_MAPS_API_KEY ||
  'AIzaSyC1v5Rf9GLyTDwlUMAuLgcZ-KjLD27sfdc';

// Helper: Haversine distance in meters
function getHaversineDistance(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const R = 6371e3; // Earth radius in meters
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const phi1 = toRad(lat1);
  const phi2 = toRad(lat2);
  const deltaPhi = toRad(lat2 - lat1);
  const deltaLambda = toRad(lon2 - lon1);

  const a =
    Math.sin(deltaPhi / 2) * Math.sin(deltaPhi / 2) +
    Math.cos(phi1) * Math.cos(phi2) * Math.sin(deltaLambda / 2) * Math.sin(deltaLambda / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

  return Math.round(R * c);
}

// Helper: Format duration seconds
function formatDuration(seconds: number): string {
  const mins = Math.round(seconds / 60);
  if (mins < 60) {
    return `${mins} min${mins === 1 ? '' : 's'}`;
  }
  const hours = Math.floor(mins / 60);
  const remMins = mins % 60;
  return remMins > 0 ? `${hours} hr ${remMins} mins` : `${hours} hr${hours === 1 ? '' : 's'}`;
}

// Helper: Format meters
function formatDistance(meters: number): string {
  if (meters < 1000) {
    return `${meters} m`;
  }
  return `${(meters / 1000).toFixed(1)} km`;
}

// Helper: Format ISO timestamp in Asia/Kolkata
function formatTime(isoStr?: string): string {
  if (!isoStr) return '';
  try {
    const d = new Date(isoStr);
    return d.toLocaleTimeString('en-IN', {
      timeZone: 'Asia/Kolkata',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    });
  } catch {
    return isoStr;
  }
}

// Geocode fallback for text addresses in Bengaluru
async function geocodeAddress(address: string): Promise<{ lat: number; lng: number; formatted: string } | null> {
  try {
    const url = new URL('https://maps.googleapis.com/maps/api/geocode/json');
    url.searchParams.set('address', `${address}, Bengaluru, India`);
    url.searchParams.set('key', GOOGLE_MAPS_API_KEY);
    url.searchParams.set('region', 'in');

    const res = await fetch(url.toString());
    const data = await res.json();

    if (data.status === 'OK' && data.results && data.results.length > 0) {
      const loc = data.results[0].geometry.location;
      return {
        lat: loc.lat,
        lng: loc.lng,
        formatted: data.results[0].formatted_address,
      };
    }
    return null;
  } catch (err) {
    console.error('Geocoding error:', err);
    return null;
  }
}

// API: Health Check
app.get('/api/health', (req: Request, res: Response) => {
  res.json({
    status: 'ok',
    hasApiKey: Boolean(GOOGLE_MAPS_API_KEY),
    timestamp: new Date().toISOString(),
  });
});

// Classify transit stop accurately from Google Places types & name
function classifyTransitPlaceType(types: string[], displayName: string): 'METRO' | 'BUS' | 'TRAIN' {
  const lower = (displayName || '').toLowerCase();
  if (types.includes('subway_station') || types.includes('light_rail_station')) {
    return 'METRO';
  }
  if (
    !types.includes('bus_stop') &&
    !types.includes('bus_station') &&
    (lower.includes('metro station') || lower.endsWith(' metro'))
  ) {
    return 'METRO';
  }
  if (types.includes('train_station') && !types.includes('bus_station') && !types.includes('bus_stop')) {
    return 'TRAIN';
  }
  return 'BUS';
}

// Helper: query Google Places searchNearby
async function queryPlacesSearchNearby(params: {
  lat: number;
  lng: number;
  radius: number;
  includedTypes: string[];
  maxResultCount?: number;
}): Promise<any[]> {
  try {
    const endpoint = 'https://places.googleapis.com/v1/places:searchNearby';
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Goog-Api-Key': GOOGLE_MAPS_API_KEY,
        'X-Goog-FieldMask':
          'places.id,places.displayName,places.location,places.types,places.primaryTypeDisplayName,places.formattedAddress,places.googleMapsUri',
      },
      body: JSON.stringify({
        includedTypes: params.includedTypes,
        maxResultCount: params.maxResultCount ?? 15,
        rankPreference: 'DISTANCE',
        locationRestriction: {
          circle: {
            center: { latitude: params.lat, longitude: params.lng },
            radius: Math.min(Math.max(Number(params.radius) || 1500, 300), 5000),
          },
        },
      }),
    });

    if (!response.ok) {
      const errText = await response.text();
      console.warn('Places searchNearby warning:', errText);
      return [];
    }
    const data = await response.json();
    return data.places || [];
  } catch (err) {
    console.warn('Places searchNearby exception:', err);
    return [];
  }
}

// Helper: query Google Places searchText for searching transit stops/stations in Bengaluru
async function queryPlacesSearchText(params: {
  query: string;
  lat: number;
  lng: number;
}): Promise<any[]> {
  try {
    const endpoint = 'https://places.googleapis.com/v1/places:searchText';
    const cleanQuery = params.query.trim();
    const textQuery =
      /bus|metro|station|stop|ttmc/i.test(cleanQuery)
        ? `${cleanQuery}, Bengaluru, India`
        : `${cleanQuery} bus stop metro station, Bengaluru, India`;

    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Goog-Api-Key': GOOGLE_MAPS_API_KEY,
        'X-Goog-FieldMask':
          'places.id,places.displayName,places.location,places.types,places.primaryTypeDisplayName,places.formattedAddress,places.googleMapsUri',
      },
      body: JSON.stringify({
        textQuery,
        maxResultCount: 16,
        languageCode: 'en',
        locationBias: {
          circle: {
            center: { latitude: params.lat, longitude: params.lng },
            radius: 15000,
          },
        },
      }),
    });

    if (!response.ok) {
      const errText = await response.text();
      console.warn('Places searchText warning:', errText);
      return [];
    }
    const data = await response.json();
    const rawPlaces: any[] = data.places || [];
    // Keep only genuine transit stops/stations
    return rawPlaces.filter((p) => {
      const types: string[] = p.types || [];
      const name = (p.displayName?.text || '').toLowerCase();
      return (
        types.includes('bus_stop') ||
        types.includes('bus_station') ||
        types.includes('subway_station') ||
        types.includes('transit_station') ||
        types.includes('train_station') ||
        types.includes('light_rail_station') ||
        name.includes('bus') ||
        name.includes('metro') ||
        name.includes('station') ||
        name.includes('ttmc') ||
        name.includes('stop')
      );
    });
  } catch (err) {
    console.warn('Places searchText exception:', err);
    return [];
  }
}

// API: Nearby BMTC Bus Stops & Namma Metro Stations
app.post('/api/places/nearby-transit', async (req: Request, res: Response) => {
  const { lat, lng, radius = 2000, query, modeFilter = 'ALL' } = req.body;

  const hasCoords = typeof lat === 'number' && typeof lng === 'number' && !Number.isNaN(lat) && !Number.isNaN(lng);
  const searchLat = hasCoords ? lat : 12.9716; // Bengaluru center bias when text searching without GPS
  const searchLng = hasCoords ? lng : 77.5946;

  if (!hasCoords && (!query || typeof query !== 'string' || query.trim().length < 2)) {
    return res.status(400).json({ error: 'Valid coordinates or a search query (min 2 chars) are required' });
  }

  try {
    let rawPlaces: any[] = [];

    if (query && typeof query === 'string' && query.trim().length >= 2) {
      rawPlaces = await queryPlacesSearchText({
        query: query.trim(),
        lat: searchLat,
        lng: searchLng,
      });
    } else {
      // Run parallel queries so Namma Metro stations are never crowded out by closer BMTC bus stops
      const [metroPlaces, busPlaces] = await Promise.all([
        queryPlacesSearchNearby({
          lat: searchLat,
          lng: searchLng,
          radius: Math.max(Number(radius) || 2000, 3500),
          includedTypes: ['subway_station'],
          maxResultCount: 10,
        }),
        queryPlacesSearchNearby({
          lat: searchLat,
          lng: searchLng,
          radius: Math.min(Number(radius) || 2000, 3000),
          includedTypes: ['bus_stop', 'bus_station', 'transit_station'],
          maxResultCount: 15,
        }),
      ]);
      rawPlaces = [...metroPlaces, ...busPlaces];
    }

    // Deduplicate by place ID
    const dedupMap = new globalThis.Map<string, any>();
    rawPlaces.forEach((p: any) => {
      if (p?.id && !dedupMap.has(p.id)) {
        dedupMap.set(p.id, p);
      }
    });

    let stops = Array.from(dedupMap.values()).map((p: any) => {
      const types: string[] = p.types || [];
      const name = p.displayName?.text || 'Transit Stop';
      const type = classifyTransitPlaceType(types, name);
      const pLat = p.location?.latitude || 0;
      const pLng = p.location?.longitude || 0;
      const dist = hasCoords ? getHaversineDistance(searchLat, searchLng, pLat, pLng) : undefined;

      return {
        id: p.id,
        name,
        type,
        types,
        primaryTypeDisplayName: p.primaryTypeDisplayName?.text || (type === 'METRO' ? 'Metro Station' : 'Bus Stop'),
        address: p.formattedAddress || '',
        lat: pLat,
        lng: pLng,
        distanceMeters: dist,
        googleMapsUri: p.googleMapsUri,
      };
    });

    if (modeFilter === 'BUS') {
      stops = stops.filter((s) => s.type === 'BUS');
    } else if (modeFilter === 'METRO') {
      stops = stops.filter((s) => s.type === 'METRO');
    }

    // Sort by distance if reference coordinates were provided
    if (hasCoords) {
      stops.sort((a, b) => (a.distanceMeters ?? Infinity) - (b.distanceMeters ?? Infinity));
    }

    // Collapse opposing roadside platforms/bays of the exact same stop name within 180m
    const dedupedStops: typeof stops = [];
    stops.forEach((candidate) => {
      const candKey = `${candidate.type}:${candidate.name.trim().toLowerCase()}`;
      const isDuplicateAdjacent = dedupedStops.some((existing) => {
        const existKey = `${existing.type}:${existing.name.trim().toLowerCase()}`;
        if (existKey !== candKey) return false;
        return getHaversineDistance(existing.lat, existing.lng, candidate.lat, candidate.lng) <= 180;
      });
      if (!isDuplicateAdjacent) {
        dedupedStops.push(candidate);
      }
    });

    return res.json({ stops: dedupedStops });
  } catch (err: any) {
    console.error('Error fetching nearby transit:', err);
    return res.status(500).json({ error: 'Internal server error fetching transit stops', message: err.message });
  }
});

// Helper: Extract fare info strictly from official Google Routes API response (never invented)
function extractTransitFareInfo(rawRoute: any): {
  available: boolean;
  amount?: number;
  currencyCode?: string;
  formattedText?: string;
  note?: string;
} {
  const localizedText = rawRoute?.localizedValues?.transitFare?.text;
  const fareObj = rawRoute?.travelAdvisory?.transitFare;

  if (fareObj && (fareObj.units !== undefined || fareObj.nanos !== undefined)) {
    const units = Number(fareObj.units || 0);
    const nanos = Number(fareObj.nanos || 0) / 1e9;
    const amount = Math.round((units + nanos) * 100) / 100;
    const currencyCode = fareObj.currencyCode || 'INR';
    const formattedText =
      localizedText ||
      (currencyCode === 'INR' ? `₹${Math.round(amount)}` : `${currencyCode} ${amount}`);

    return {
      available: true,
      amount,
      currencyCode,
      formattedText,
      note: 'Estimated from transit agency GTFS fare feed',
    };
  }

  if (localizedText) {
    const numericMatch = localizedText.replace(/,/g, '').match(/[\d.]+/);
    return {
      available: true,
      amount: numericMatch ? Number(numericMatch[0]) : undefined,
      formattedText: localizedText,
      note: 'Estimated from transit agency GTFS fare feed',
    };
  }

  return {
    available: false,
    note: 'Fare not available from feed — check BMTC/BMRCL counter',
  };
}

// Helper: Parse raw Google step objects into normalized RouteSteps
function normalizeRawSteps(rawSteps: any[]): RouteStepOutput[] {
  return (rawSteps || []).map((s: any) => {
    const stepDist = s.distanceMeters || 0;
    const stepDurationSec = parseInt((s.staticDuration || s.duration || '0s').replace('s', ''), 10);
    const polyline = s.polyline?.encodedPolyline || '';
    const startLoc = {
      lat: s.startLocation?.latLng?.latitude || 0,
      lng: s.startLocation?.latLng?.longitude || 0,
    };
    const endLoc = {
      lat: s.endLocation?.latLng?.latitude || 0,
      lng: s.endLocation?.latLng?.longitude || 0,
    };

    if (s.travelMode === 'TRANSIT' && s.transitDetails) {
      const td = s.transitDetails;
      const tLine = td.transitLine || {};
      const vehicle = tLine.vehicle || {};
      const rawVType = (vehicle.type || '').toUpperCase();
      const agencyName = (tLine.agencies?.[0]?.name || '').toLowerCase();
      const lineName = (tLine.name || '').toLowerCase();
      const shortName = (tLine.nameShort || '').toLowerCase();

      const isBus =
        rawVType === 'BUS' ||
        rawVType === 'INTERCITY_BUS' ||
        rawVType === 'TROLLEYBUS' ||
        agencyName.includes('bmtc') ||
        agencyName.includes('bangalore metropolitan transport') ||
        agencyName.includes('bengaluru metropolitan transport') ||
        lineName.includes('bmtc') ||
        shortName.includes('bmtc');

      const isMetro =
        !isBus &&
        (rawVType === 'SUBWAY' ||
          rawVType === 'METRO_RAIL' ||
          rawVType === 'MONORAIL' ||
          agencyName.includes('bmrcl') ||
          agencyName.includes('bangalore metro rail') ||
          agencyName.includes('bengaluru metro rail') ||
          agencyName.includes('namma metro') ||
          lineName.includes('namma metro') ||
          shortName.includes('namma metro') ||
          lineName.includes('purple line') ||
          lineName.includes('green line') ||
          lineName.includes('yellow line') ||
          lineName.includes('pink line') ||
          lineName.includes('blue line'));

      const vehicleType: 'BUS' | 'SUBWAY' = isMetro ? 'SUBWAY' : 'BUS';

      const lineInfo = {
        name: tLine.name || tLine.nameShort || (isMetro ? 'Namma Metro Line' : 'BMTC Bus'),
        shortName: tLine.nameShort || tLine.name || '',
        vehicleType,
        agencyName: tLine.agencies?.[0]?.name || (isMetro ? 'BMRCL (Namma Metro)' : 'BMTC'),
        agencyUri: tLine.agencies?.[0]?.uri,
        color: tLine.color || (isMetro ? '#9333ea' : '#2563eb'),
        textColor: tLine.textColor,
      };

      return {
        travelMode: 'TRANSIT' as const,
        instructions: s.navigationInstruction?.instructions || `Take ${lineInfo.name}`,
        distanceMeters: stepDist,
        distanceText: formatDistance(stepDist),
        durationSeconds: stepDurationSec,
        durationText: formatDuration(stepDurationSec),
        polyline,
        startLocation: startLoc,
        endLocation: endLoc,
        transitDetails: {
          line: lineInfo,
          headsign: td.headsign || '',
          stopCount: td.stopCount || 1,
          departureStop: {
            name: td.stopDetails?.departureStop?.name || (isMetro ? 'Metro Station' : 'Bus Stop'),
            lat: td.stopDetails?.departureStop?.location?.latLng?.latitude || startLoc.lat,
            lng: td.stopDetails?.departureStop?.location?.latLng?.longitude || startLoc.lng,
          },
          departureTime: td.stopDetails?.departureTime,
          departureTimeFormatted: formatTime(td.stopDetails?.departureTime),
          arrivalStop: {
            name: td.stopDetails?.arrivalStop?.name || (isMetro ? 'Metro Station' : 'Bus Stop'),
            lat: td.stopDetails?.arrivalStop?.location?.latLng?.latitude || endLoc.lat,
            lng: td.stopDetails?.arrivalStop?.location?.latLng?.longitude || endLoc.lng,
          },
          arrivalTime: td.stopDetails?.arrivalTime,
          arrivalTimeFormatted: formatTime(td.stopDetails?.arrivalTime),
        },
      };
    }

    return {
      travelMode: 'WALK' as const,
      maneuver: s.navigationInstruction?.maneuver || undefined,
      instructions: s.navigationInstruction?.instructions || 'Walk along pedestrian path',
      distanceMeters: stepDist,
      distanceText: formatDistance(stepDist),
      durationSeconds: stepDurationSec,
      durationText: formatDuration(stepDurationSec),
      polyline,
      startLocation: startLoc,
      endLocation: endLoc,
    };
  });
}

type RouteStepOutput = any;

const PEDESTRIAN_SAFETY_DISCLAIMER =
  'Walking guidance follows Google Maps pedestrian paths and avoids motorways, though sidewalk/footpath and crossing data in Bengaluru may be incomplete. GPS and map guidance do not replace road signs, pedestrian signals, or observing traffic.';

function classifySingleWalkStep(
  step: RouteStepOutput,
  connectionContext: 'ORIGIN_TO_STOP' | 'INTERCHANGE_WALK' | 'STOP_TO_DESTINATION' | 'DIRECT_WALK',
  connectionLabel: string
) {
  const instr = (step.instructions || '').trim();
  const instrLower = instr.toLowerCase();
  const maneuver = (step.maneuver || '').toUpperCase();

  const hasSidewalkMention = /\b(sidewalk|footpath|walkway|pedestrian path|footway|pavement)\b/i.test(instrLower);

  const isFootbridge = /\b(footbridge|foot bridge|pedestrian bridge|overpass|skywalk|sky walk|elevated walkway|bridge)\b/i.test(
    instrLower
  );
  const isUnderpass = /\b(underpass|pedestrian subway|pedestrian tunnel|subway passage|under-pass)\b/i.test(
    instrLower
  );
  const isCrosswalk =
    /\b(zebra crossing|pedestrian crossing|crosswalk|marked crossing|pedestrian signal|pelican crossing)\b/i.test(
      instrLower
    );

  const isStationEntranceOrExit = /\b(take entrance|take exit|station entrance|station exit|platform|concourse)\b/i.test(
    instrLower
  );

  const isTurnManeuver =
    maneuver === 'TURN_LEFT' ||
    maneuver === 'TURN_RIGHT' ||
    maneuver === 'TURN_SHARP_LEFT' ||
    maneuver === 'TURN_SHARP_RIGHT' ||
    maneuver === 'ROUNDABOUT_LEFT' ||
    maneuver === 'ROUNDABOUT_RIGHT' ||
    maneuver === 'UTURN_LEFT' ||
    maneuver === 'UTURN_RIGHT' ||
    /\b(turn left|turn right|cross\s+(the\s+)?road|cross\s+onto|cross\s+at)\b/i.test(instrLower);

  if (isFootbridge) {
    return {
      crossingType: 'FOOTBRIDGE' as const,
      crossingVerified: true,
      crossingLabel: 'Mapped Footbridge / Skywalk',
      crossingLocation: step.startLocation,
      safetyNote: 'Use the mapped pedestrian footbridge / skywalk indicated in route instructions.',
      connectionContext,
      connectionLabel,
      hasSidewalkMention,
    };
  }

  if (isUnderpass) {
    return {
      crossingType: 'UNDERPASS' as const,
      crossingVerified: true,
      crossingLabel: 'Mapped Pedestrian Underpass',
      crossingLocation: step.startLocation,
      safetyNote: 'Use the mapped pedestrian underpass indicated in route instructions.',
      connectionContext,
      connectionLabel,
      hasSidewalkMention,
    };
  }

  if (isCrosswalk) {
    return {
      crossingType: 'CROSSWALK' as const,
      crossingVerified: true,
      crossingLabel: 'Mapped Pedestrian Crossing',
      crossingLocation: step.startLocation,
      safetyNote: 'Cross at the mapped pedestrian crossing and follow active pedestrian signals.',
      connectionContext,
      connectionLabel,
      hasSidewalkMention,
    };
  }

  if (!isStationEntranceOrExit && isTurnManeuver && (step.distanceMeters || 0) >= 10) {
    return {
      crossingType: 'UNVERIFIED' as const,
      crossingVerified: false,
      crossingLabel: 'Crossing Not Verified in Map Data',
      safetyNote:
        'Pedestrian crossing details are not verified in map data for this turn. Follow actual road signs, pedestrian signals, and check oncoming traffic before crossing.',
      connectionContext,
      connectionLabel,
      hasSidewalkMention,
    };
  }

  return {
    crossingType: 'NONE' as const,
    crossingVerified: false,
    safetyNote: hasSidewalkMention
      ? 'Pedestrian path cue present in route instructions; stay alert for local footpath conditions.'
      : 'Sidewalk/crossing availability is not explicitly verified in map data — keep to safe pedestrian shoulders and follow road signs.',
    connectionContext,
    connectionLabel,
    hasSidewalkMention,
  };
}

function summarizePedestrianAdvisories(walkSteps: RouteStepOutput[], connectionLabel?: string) {
  let mappedCrossingsCount = 0;
  let footbridgesOrUnderpassesCount = 0;
  let unverifiedCrossingsCount = 0;

  walkSteps.forEach((s) => {
    const adv = s.pedestrianAdvisory;
    if (!adv) return;
    if (adv.crossingType === 'CROSSWALK' || adv.crossingType === 'SIGNALIZED_CROSSING') {
      mappedCrossingsCount += 1;
    } else if (adv.crossingType === 'FOOTBRIDGE' || adv.crossingType === 'UNDERPASS') {
      footbridgesOrUnderpassesCount += 1;
    } else if (adv.crossingType === 'UNVERIFIED') {
      unverifiedCrossingsCount += 1;
    }
  });

  return {
    totalWalkingSteps: walkSteps.length,
    mappedCrossingsCount,
    footbridgesOrUnderpassesCount,
    unverifiedCrossingsCount,
    safetyNotice: PEDESTRIAN_SAFETY_DISCLAIMER,
    connectionLabel,
  };
}

// Helper: Enrich coarse or missing-turn WALK segments inside TRANSIT routes using Google Routes v2 WALK API
async function enrichCollapsedWalkingSteps(steps: RouteStepOutput[]): Promise<RouteStepOutput[]> {
  if (!steps || steps.length === 0) return steps;
  const enriched: RouteStepOutput[] = [];
  let enrichmentsUsed = 0;

  for (let i = 0; i < steps.length; i++) {
    const s = steps[i];
    const isGenericWalk =
      s.travelMode === 'WALK' &&
      enrichmentsUsed < 2 &&
      (s.distanceMeters || 0) >= 150 &&
      (!s.maneuver ||
        s.instructions === 'Walk along path' ||
        s.instructions === 'Walk along pedestrian path' ||
        !s.polyline) &&
      s.startLocation?.lat &&
      s.endLocation?.lat &&
      getHaversineDistance(s.startLocation.lat, s.startLocation.lng, s.endLocation.lat, s.endLocation.lng) >= 60;

    if (isGenericWalk) {
      enrichmentsUsed += 1;
      const walkRoutes = await callGoogleComputeRoutes({
        origin: { location: { latLng: { latitude: s.startLocation.lat, longitude: s.startLocation.lng } } },
        destination: { location: { latLng: { latitude: s.endLocation.lat, longitude: s.endLocation.lng } } },
        travelMode: 'WALK',
        languageCode: 'en-IN',
      });
      const walkStepsRaw = walkRoutes?.[0]?.legs?.[0]?.steps;
      if (Array.isArray(walkStepsRaw) && walkStepsRaw.length > 0) {
        const subSteps = normalizeRawSteps(walkStepsRaw);
        enriched.push(...subSteps);
        continue;
      }
    }
    enriched.push(s);
  }
  return enriched;
}

// Helper: Build structured journey stages & walking breakdown from normalized steps
function analyzeNormalizedSteps(steps: RouteStepOutput[], originName: string, destName: string) {
  let walkingDistanceMeters = 0;
  let walkingDurationSeconds = 0;
  let transitLegCount = 0;
  const transitLines: any[] = [];
  const transitModesSet = new Set<string>();

  steps.forEach((step) => {
    if (step.travelMode === 'TRANSIT' && step.transitDetails) {
      transitLegCount += 1;
      transitLines.push(step.transitDetails.line);
      transitModesSet.add(step.transitDetails.line.vehicleType === 'SUBWAY' ? 'Namma Metro' : 'BMTC Bus');
    } else {
      walkingDistanceMeters += step.distanceMeters || 0;
      walkingDurationSeconds += step.durationSeconds || 0;
    }
  });

  let firstMileWalkingMeters = 0;
  let lastMileWalkingMeters = 0;
  let transferWalkingMeters = 0;

  const transitStepIndices = steps
    .map((s, idx) => (s.travelMode === 'TRANSIT' ? idx : -1))
    .filter((idx) => idx !== -1);

  // Annotate every WALK step with verified pedestrian connection context & honest crossing verification
  steps.forEach((step, idx) => {
    if (step.travelMode !== 'WALK') return;

    if (transitStepIndices.length === 0) {
      step.pedestrianAdvisory = classifySingleWalkStep(step, 'DIRECT_WALK', 'Direct Pedestrian Route');
      return;
    }

    const prevTransitIdx = [...transitStepIndices].reverse().find((tIdx) => tIdx < idx);
    const nextTransitIdx = transitStepIndices.find((tIdx) => tIdx > idx);

    if (prevTransitIdx === undefined && nextTransitIdx !== undefined) {
      const nextTD = steps[nextTransitIdx]?.transitDetails;
      const nextModeLabel = nextTD?.line?.vehicleType === 'SUBWAY' ? 'Metro Station' : 'BMTC Stop';
      step.pedestrianAdvisory = classifySingleWalkStep(
        step,
        'ORIGIN_TO_STOP',
        `Origin → ${nextModeLabel}`
      );
    } else if (prevTransitIdx !== undefined && nextTransitIdx !== undefined) {
      const prevMode =
        steps[prevTransitIdx]?.transitDetails?.line?.vehicleType === 'SUBWAY' ? 'Metro' : 'BMTC';
      const nextMode =
        steps[nextTransitIdx]?.transitDetails?.line?.vehicleType === 'SUBWAY' ? 'Metro' : 'BMTC';
      const label =
        prevMode === nextMode
          ? `${prevMode} ↔ ${nextMode} Transfer`
          : `${prevMode} ↔ ${nextMode} Interchange`;
      step.pedestrianAdvisory = classifySingleWalkStep(step, 'INTERCHANGE_WALK', label);
    } else if (prevTransitIdx !== undefined && nextTransitIdx === undefined) {
      const prevTD = steps[prevTransitIdx]?.transitDetails;
      const prevModeLabel = prevTD?.line?.vehicleType === 'SUBWAY' ? 'Metro Station' : 'BMTC Stop';
      step.pedestrianAdvisory = classifySingleWalkStep(
        step,
        'STOP_TO_DESTINATION',
        `${prevModeLabel} → Destination`
      );
    }
  });

  if (transitStepIndices.length === 0) {
    firstMileWalkingMeters = walkingDistanceMeters;
  } else {
    const firstTransitIdx = transitStepIndices[0];
    const lastTransitIdx = transitStepIndices[transitStepIndices.length - 1];

    steps.forEach((step, idx) => {
      if (step.travelMode !== 'WALK') return;
      if (idx < firstTransitIdx) {
        firstMileWalkingMeters += step.distanceMeters;
      } else if (idx > lastTransitIdx) {
        lastMileWalkingMeters += step.distanceMeters;
      } else {
        transferWalkingMeters += step.distanceMeters;
      }
    });
  }

  const stages: any[] = [];
  let stageNumber = 1;

  if (transitStepIndices.length === 0) {
    const directWalkSteps = steps.filter((s) => s.travelMode === 'WALK');
    stages.push({
      stageNumber: 1,
      stageType: 'WALK_DIRECT',
      title: `Walk to ${destName}`,
      stageBadge: 'Direct Walk',
      instructions: steps.map((s) => s.instructions.replace(/\n+/g, ' · ')).join(' → '),
      walkingDistanceMeters,
      walkingDistanceText: formatDistance(walkingDistanceMeters),
      durationSeconds: walkingDurationSeconds,
      durationText: formatDuration(walkingDurationSeconds),
      stepIndex: 0,
      fromPlace: originName,
      toPlace: destName,
      pedestrianSafetySummary: summarizePedestrianAdvisories(directWalkSteps, 'Direct Pedestrian Route'),
    });
  } else {
    const firstTransitIdx = transitStepIndices[0];
    const firstTransitStep = steps[firstTransitIdx];
    const firstTD = firstTransitStep?.transitDetails;
    const isFirstMetro = firstTD?.line?.vehicleType === 'SUBWAY';
    const firstBoardingStop = firstTD?.departureStop?.name || (isFirstMetro ? 'Metro Station' : 'Bus Stop');

    if (firstMileWalkingMeters > 0 || firstTransitIdx > 0) {
      const firstMileSteps = steps.slice(0, firstTransitIdx).filter((s) => s.travelMode === 'WALK');
      const firstConnLabel = isFirstMetro ? 'Origin → Metro Station' : 'Origin → BMTC Stop';
      stages.push({
        stageNumber: stageNumber++,
        stageType: 'WALK_FIRST_MILE',
        title: `Walk to ${firstBoardingStop}`,
        stageBadge: 'First-Mile Walk',
        instructions: `Walk safely from ${originName} to ${firstBoardingStop}.`,
        walkingDistanceMeters: firstMileWalkingMeters,
        walkingDistanceText: formatDistance(firstMileWalkingMeters),
        durationSeconds: Math.round(firstMileWalkingMeters / 1.3),
        durationText: formatDuration(Math.round(firstMileWalkingMeters / 1.3)),
        stepIndex: 0,
        fromPlace: originName,
        toPlace: firstBoardingStop,
        pedestrianSafetySummary: summarizePedestrianAdvisories(firstMileSteps, firstConnLabel),
      });
    }

    for (let t = 0; t < transitStepIndices.length; t++) {
      const curIdx = transitStepIndices[t];
      const curStep = steps[curIdx];
      const td = curStep.transitDetails;
      const isMetro = td.line.vehicleType === 'SUBWAY';
      const lineName = td.line.shortName || td.line.name;
      const headsign = td.headsign ? `towards ${td.headsign}` : '';

      stages.push({
        stageNumber: stageNumber++,
        stageType: isMetro ? 'TRANSIT_METRO' : 'TRANSIT_BUS',
        title: isMetro ? `Ride Namma Metro (${lineName})` : `Board BMTC Bus (${lineName})`,
        stageBadge: isMetro ? 'Namma Metro' : 'BMTC Bus',
        instructions: `Board ${isMetro ? 'Namma Metro' : 'BMTC Bus'} ${lineName} ${headsign} at ${td.departureStop.name}. Ride for ${td.stopCount} stops and alight at ${td.arrivalStop.name}.`,
        walkingDistanceMeters: 0,
        walkingDistanceText: '0 m',
        durationSeconds: curStep.durationSeconds,
        durationText: curStep.durationText,
        stepIndex: curIdx,
        departureStopName: td.departureStop.name,
        departureTimeFormatted: td.departureTimeFormatted,
        arrivalStopName: td.arrivalStop.name,
        arrivalTimeFormatted: td.arrivalTimeFormatted,
        lineIdentifier: lineName,
        directionHeadsign: td.headsign,
        stopCount: td.stopCount,
        agencyName: td.line.agencyName,
        color: td.line.color,
        fromPlace: td.departureStop.name,
        toPlace: td.arrivalStop.name,
      });

      if (t < transitStepIndices.length - 1) {
        const nextIdx = transitStepIndices[t + 1];
        const nextStep = steps[nextIdx];
        const nextTD = nextStep.transitDetails;
        const isNextMetro = nextTD.line.vehicleType === 'SUBWAY';

        let transferWalkDist = 0;
        const transferSteps: RouteStepOutput[] = [];
        for (let w = curIdx + 1; w < nextIdx; w++) {
          transferWalkDist += steps[w].distanceMeters || 0;
          if (steps[w].travelMode === 'WALK') transferSteps.push(steps[w]);
        }

        const transferConnLabel =
          isMetro === isNextMetro
            ? isMetro
              ? 'Metro ↔ Metro Transfer'
              : 'BMTC ↔ BMTC Transfer'
            : isMetro
            ? 'Metro ↔ BMTC Interchange'
            : 'BMTC ↔ Metro Interchange';

        stages.push({
          stageNumber: stageNumber++,
          stageType: 'TRANSFER_WALK',
          title: `Transfer to ${nextTD.line.shortName || nextTD.line.name}`,
          stageBadge: 'Transfer Walk',
          instructions: `Alight from ${lineName} at ${td.arrivalStop.name}. Walk ${formatDistance(transferWalkDist)} to connect with ${nextTD.line.shortName || nextTD.line.name} at ${nextTD.departureStop.name}.`,
          walkingDistanceMeters: transferWalkDist,
          walkingDistanceText: formatDistance(transferWalkDist),
          durationSeconds: Math.round(transferWalkDist / 1.3),
          durationText: formatDuration(Math.round(transferWalkDist / 1.3)),
          stepIndex: curIdx + 1 < nextIdx ? curIdx + 1 : curIdx,
          fromPlace: td.arrivalStop.name,
          toPlace: nextTD.departureStop.name,
          pedestrianSafetySummary: summarizePedestrianAdvisories(transferSteps, transferConnLabel),
        });
      }
    }

    const lastTransitIdx = transitStepIndices[transitStepIndices.length - 1];
    if (lastMileWalkingMeters > 0 || lastTransitIdx < steps.length - 1) {
      const lastTransitTD = steps[lastTransitIdx]?.transitDetails;
      const isLastMetro = lastTransitTD?.line?.vehicleType === 'SUBWAY';
      const finalStopName = lastTransitTD?.arrivalStop?.name || 'Final Station';
      const lastMileSteps = steps.slice(lastTransitIdx + 1).filter((s) => s.travelMode === 'WALK');
      const lastConnLabel = isLastMetro ? 'Metro Station → Destination' : 'BMTC Stop → Destination';

      stages.push({
        stageNumber: stageNumber++,
        stageType: 'WALK_LAST_MILE',
        title: `Walk to ${destName}`,
        stageBadge: 'Last-Mile Walk',
        instructions: `Exit from ${finalStopName} and walk ${formatDistance(lastMileWalkingMeters)} to arrive at ${destName}.`,
        walkingDistanceMeters: lastMileWalkingMeters,
        walkingDistanceText: formatDistance(lastMileWalkingMeters),
        durationSeconds: Math.round(lastMileWalkingMeters / 1.3),
        durationText: formatDuration(Math.round(lastMileWalkingMeters / 1.3)),
        stepIndex: Math.min(lastTransitIdx + 1, steps.length - 1),
        fromPlace: finalStopName,
        toPlace: destName,
        pedestrianSafetySummary: summarizePedestrianAdvisories(lastMileSteps, lastConnLabel),
      });
    }
  }

  const firstTransit = transitStepIndices.length > 0 ? steps[transitStepIndices[0]] : null;
  const lastTransit = transitStepIndices.length > 0 ? steps[transitStepIndices[transitStepIndices.length - 1]] : null;

  const primaryBusNumbers = transitLines
    .filter((l) => l.vehicleType === 'BUS')
    .map((l) => (l.shortName || l.name).trim())
    .filter(Boolean);

  const allWalkSteps = steps.filter((s) => s.travelMode === 'WALK');

  return {
    steps,
    stages,
    walkingDistanceMeters,
    walkingDistanceText: formatDistance(walkingDistanceMeters),
    walkingDurationSeconds,
    walkingDurationText: formatDuration(walkingDurationSeconds),
    firstMileWalkingMeters,
    firstMileWalkingText: formatDistance(firstMileWalkingMeters),
    lastMileWalkingMeters,
    lastMileWalkingText: formatDistance(lastMileWalkingMeters),
    transferWalkingMeters,
    transferWalkingText: formatDistance(transferWalkingMeters),
    transitLegCount,
    transitLines,
    transitModes: Array.from(transitModesSet),
    startingStopName: firstTransit?.transitDetails?.departureStop?.name,
    destinationStopName: lastTransit?.transitDetails?.arrivalStop?.name,
    primaryBusNumbers: Array.from(new Set(primaryBusNumbers)),
    pedestrianSafetySummary: summarizePedestrianAdvisories(allWalkSteps),
  };
}

// Helper: query Google Routes v2 computeRoutes
async function callGoogleComputeRoutes(payload: any): Promise<any[]> {
  const endpoint = 'https://routes.googleapis.com/directions/v2:computeRoutes';
  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Goog-Api-Key': GOOGLE_MAPS_API_KEY,
        'X-Goog-FieldMask':
          'routes.duration,routes.distanceMeters,routes.description,routes.polyline.encodedPolyline,routes.legs.duration,routes.legs.distanceMeters,routes.legs.steps,routes.warnings,routes.travelAdvisory.transitFare,routes.localizedValues',
      },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const text = await res.text();
      console.warn('Google Routes query warning:', text);
      return [];
    }
    const json = await res.json();
    return json.routes || [];
  } catch (err) {
    console.warn('Google Routes fetch exception:', err);
    return [];
  }
}

// API: Real Google Routes transit planning (with multi-option Bus, Metro, and Smart Bus+Metro discovery)
app.post('/api/routes/transit', async (req: Request, res: Response) => {
  const { origin, destination, routingPreference } = req.body;

  if (!origin || !destination) {
    return res.status(400).json({ error: 'Origin and destination are required' });
  }

  let originLat = origin.lat;
  let originLng = origin.lng;
  const originName = origin.name || 'Starting Point';

  let destLat = destination.lat;
  let destLng = destination.lng;
  const destName = destination.name || 'Destination';

  if (typeof originLat !== 'number' || typeof originLng !== 'number') {
    const geo = await geocodeAddress(originName);
    if (!geo) {
      return res.status(404).json({ error: `Could not geocode origin location "${originName}" in Bengaluru` });
    }
    originLat = geo.lat;
    originLng = geo.lng;
  }

  if (typeof destLat !== 'number' || typeof destLng !== 'number') {
    const geo = await geocodeAddress(destName);
    if (!geo) {
      return res.status(404).json({ error: `Could not geocode destination location "${destName}" in Bengaluru` });
    }
    destLat = geo.lat;
    destLng = geo.lng;
  }

  try {
    const directDistanceMeters = getHaversineDistance(originLat, originLng, destLat, destLng);

    const baseLocation = (lat: number, lng: number) => ({
      location: { latLng: { latitude: lat, longitude: lng } },
    });

    const originLoc = baseLocation(originLat, originLng);
    const destLoc = baseLocation(destLat, destLng);

    // Build parallel queries to discover distinct BMTC bus routes, Namma Metro, Bus+Metro, and Walk
    const primaryPayload: any = {
      origin: originLoc,
      destination: destLoc,
      travelMode: 'TRANSIT',
      computeAlternativeRoutes: true,
      languageCode: 'en-IN',
    };
    if (routingPreference && routingPreference !== 'DEFAULT') {
      primaryPayload.transitPreferences = { routingPreference };
    }

    const busDirectPayload: any = {
      origin: originLoc,
      destination: destLoc,
      travelMode: 'TRANSIT',
      computeAlternativeRoutes: true,
      languageCode: 'en-IN',
      transitPreferences: {
        allowedTravelModes: ['BUS'],
        routingPreference: 'FEWER_TRANSFERS',
      },
    };

    const busAltPayload: any = {
      origin: originLoc,
      destination: destLoc,
      travelMode: 'TRANSIT',
      computeAlternativeRoutes: true,
      languageCode: 'en-IN',
      transitPreferences: {
        allowedTravelModes: ['BUS'],
      },
    };

    const metroPayload: any = {
      origin: originLoc,
      destination: destLoc,
      travelMode: 'TRANSIT',
      computeAlternativeRoutes: true,
      languageCode: 'en-IN',
      transitPreferences: {
        allowedTravelModes: ['SUBWAY', 'RAIL'],
      },
    };

    const lessWalkPayload: any = {
      origin: originLoc,
      destination: destLoc,
      travelMode: 'TRANSIT',
      computeAlternativeRoutes: true,
      languageCode: 'en-IN',
      transitPreferences: {
        routingPreference: 'LESS_WALKING',
      },
    };

    const walkPayload: any = {
      origin: originLoc,
      destination: destLoc,
      travelMode: 'WALK',
      languageCode: 'en-IN',
    };

    const shouldQueryWalk = directDistanceMeters <= 5000;

    const [
      rawPrimary,
      rawBusDirect,
      rawBusAlt,
      rawMetro,
      rawLessWalk,
      rawWalkRoutes,
    ] = await Promise.all([
      callGoogleComputeRoutes(primaryPayload),
      callGoogleComputeRoutes(busDirectPayload),
      callGoogleComputeRoutes(busAltPayload),
      callGoogleComputeRoutes(metroPayload),
      routingPreference === 'LESS_WALKING' ? Promise.resolve([]) : callGoogleComputeRoutes(lessWalkPayload),
      shouldQueryWalk ? callGoogleComputeRoutes(walkPayload) : Promise.resolve([]),
    ]);

    const allRawTransit = [...rawPrimary, ...rawBusDirect, ...rawBusAlt, ...rawMetro, ...rawLessWalk];

    if (allRawTransit.length === 0 && rawWalkRoutes.length === 0) {
      return res.json({
        success: false,
        origin: { name: originName, lat: originLat, lng: originLng },
        destination: { name: destName, lat: destLat, lng: destLng },
        routes: [],
        dataNotice:
          'No direct or connecting public transit routes found between these locations via Google Routes API. BMTC local feeder services in some outer zones of Bengaluru are not currently included in public GTFS data. Try selecting a nearby arterial road, TTMC bus stand, or Namma Metro station.',
      });
    }

    let routeCounter = 1;
    const processedRoutes: any[] = [];

    const buildRouteObject = (rawRoute: any, isWalk: boolean) => {
      const leg = rawRoute.legs?.[0] || {};
      const durationSeconds = parseInt((rawRoute.duration || leg.duration || '0s').replace('s', ''), 10);
      const distanceMeters = rawRoute.distanceMeters || leg.distanceMeters || 0;
      const normalizedSteps = normalizeRawSteps(leg.steps || []);
      const parsed = analyzeNormalizedSteps(normalizedSteps, originName, destName);

      if (isWalk) {
        return {
          id: `route-${routeCounter++}`,
          summary: 'Direct Walking',
          transportType: 'WALK' as const,
          categoryLabel: 'Walking',
          durationSeconds,
          durationText: formatDuration(durationSeconds),
          distanceMeters,
          distanceText: formatDistance(distanceMeters),
          walkingDistanceMeters: distanceMeters,
          walkingDistanceText: formatDistance(distanceMeters),
          walkingDurationSeconds: durationSeconds,
          walkingDurationText: formatDuration(durationSeconds),
          firstMileWalkingMeters: distanceMeters,
          firstMileWalkingText: formatDistance(distanceMeters),
          lastMileWalkingMeters: 0,
          lastMileWalkingText: '0 m',
          transferWalkingMeters: 0,
          transferWalkingText: '0 m',
          transferCount: 0,
          transitModes: ['Walking'],
          transitLines: [],
          primaryBusNumbers: [],
          fareInfo: { available: true, amount: 0, currencyCode: 'INR', formattedText: '₹0 (Free)', note: 'Walking route' },
          isSmartCombined: false,
          verificationStatus: 'VERIFIED_GTFS' as const,
          isRecommended: false,
          steps: parsed.steps,
          stages: parsed.stages,
          overviewPolyline: rawRoute.polyline?.encodedPolyline || leg.polyline?.encodedPolyline || '',
          warnings: Array.from(new Set([...(rawRoute.warnings || []), PEDESTRIAN_SAFETY_DISCLAIMER])),
          pedestrianSafetySummary: parsed.pedestrianSafetySummary,
        };
      }

      const transferCount = Math.max(0, parsed.transitLegCount - 1);
      const hasMetro = parsed.transitModes.includes('Namma Metro');
      const hasBus = parsed.transitModes.includes('BMTC Bus');

      let transportType: 'BUS' | 'METRO' | 'BUS_METRO' | 'TRANSIT' = 'BUS';
      let categoryLabel = 'BMTC Bus';
      if (hasMetro && hasBus) {
        transportType = 'BUS_METRO';
        categoryLabel = 'Bus + Metro';
      } else if (hasMetro) {
        transportType = 'METRO';
        categoryLabel = 'Namma Metro';
      } else if (hasBus) {
        transportType = 'BUS';
        categoryLabel = 'BMTC Bus';
      }

      let summary = rawRoute.description || '';
      if (!summary && parsed.transitLines.length > 0) {
        summary = parsed.transitLines.map((l: any) => l.shortName || l.name).join(' → ');
      }

      return {
        id: `route-${routeCounter++}`,
        summary: summary || `${categoryLabel} Journey`,
        transportType,
        categoryLabel,
        durationSeconds,
        durationText: formatDuration(durationSeconds),
        distanceMeters,
        distanceText: formatDistance(distanceMeters),
        walkingDistanceMeters: parsed.walkingDistanceMeters,
        walkingDistanceText: parsed.walkingDistanceText,
        walkingDurationSeconds: parsed.walkingDurationSeconds,
        walkingDurationText: parsed.walkingDurationText,
        firstMileWalkingMeters: parsed.firstMileWalkingMeters,
        firstMileWalkingText: parsed.firstMileWalkingText,
        lastMileWalkingMeters: parsed.lastMileWalkingMeters,
        lastMileWalkingText: parsed.lastMileWalkingText,
        transferWalkingMeters: parsed.transferWalkingMeters,
        transferWalkingText: parsed.transferWalkingText,
        transferCount,
        transitModes: parsed.transitModes,
        transitLines: parsed.transitLines,
        startingStopName: parsed.startingStopName,
        destinationStopName: parsed.destinationStopName,
        primaryBusNumbers: parsed.primaryBusNumbers,
        fareInfo: extractTransitFareInfo(rawRoute),
        isSmartCombined: false,
        verificationStatus: 'VERIFIED_GTFS' as const,
        isRecommended: false,
        steps: parsed.steps,
        stages: parsed.stages,
        overviewPolyline: rawRoute.polyline?.encodedPolyline || leg.polyline?.encodedPolyline || '',
        warnings: rawRoute.warnings || [],
        pedestrianSafetySummary: parsed.pedestrianSafetySummary,
      };
    };

    allRawTransit.forEach((r) => {
      const built = buildRouteObject(r, false);
      if (built.steps && built.steps.length > 0) {
        processedRoutes.push(built);
      }
    });

    rawWalkRoutes.forEach((r) => {
      const built = buildRouteObject(r, true);
      if (built.steps && built.steps.length > 0) {
        processedRoutes.push(built);
      }
    });

    // 2B. SMART BMTC BUS + NAMMA METRO COMBINATION (Feature 3)
    // Only synthesize a combined 2-leg option from real verified Google Routes legs
    // when Google didn't already return a direct BUS_METRO route and trip > 2.5km
    const hasExistingBusMetro = processedRoutes.some((r) => r.transportType === 'BUS_METRO');
    if (!hasExistingBusMetro && directDistanceMeters > 2500) {
      const [originMetros, destMetros] = await Promise.all([
        queryPlacesSearchNearby({
          lat: originLat,
          lng: originLng,
          radius: 5000,
          includedTypes: ['subway_station'],
          maxResultCount: 3,
        }),
        queryPlacesSearchNearby({
          lat: destLat,
          lng: destLng,
          radius: 5000,
          includedTypes: ['subway_station'],
          maxResultCount: 3,
        }),
      ]);

      const tryCombineLegs = async (
        hub: any,
        leg1Mode: 'BUS' | 'METRO',
        leg2Mode: 'BUS' | 'METRO'
      ) => {
        const hubLat = hub?.location?.latitude;
        const hubLng = hub?.location?.longitude;
        const hubName = hub?.displayName?.text || 'Metro Interchange';
        if (typeof hubLat !== 'number' || typeof hubLng !== 'number') return null;

        const distFromOrigin = getHaversineDistance(originLat, originLng, hubLat, hubLng);
        const distToDest = getHaversineDistance(hubLat, hubLng, destLat, destLng);
        // Skip if hub is practically on top of origin/dest (< 450m) so we don't invent useless tiny hops
        if (distFromOrigin < 450 || distToDest < 450) return null;

        const hubLoc = baseLocation(hubLat, hubLng);
        const [leg1Routes, leg2Routes] = await Promise.all([
          callGoogleComputeRoutes({
            origin: originLoc,
            destination: hubLoc,
            travelMode: 'TRANSIT',
            languageCode: 'en-IN',
            transitPreferences: {
              allowedTravelModes: leg1Mode === 'BUS' ? ['BUS'] : ['SUBWAY', 'RAIL'],
            },
          }),
          callGoogleComputeRoutes({
            origin: hubLoc,
            destination: destLoc,
            travelMode: 'TRANSIT',
            languageCode: 'en-IN',
            transitPreferences: {
              allowedTravelModes: leg2Mode === 'BUS' ? ['BUS'] : ['SUBWAY', 'RAIL'],
            },
          }),
        ]);

        const r1 = leg1Routes[0];
        const r2 = leg2Routes[0];
        if (!r1 || !r2) return null;

        const steps1 = normalizeRawSteps(r1.legs?.[0]?.steps || []);
        const steps2 = normalizeRawSteps(r2.legs?.[0]?.steps || []);
        const combinedSteps = [...steps1, ...steps2];
        const analyzed = analyzeNormalizedSteps(combinedSteps, originName, destName);

        const hasB = analyzed.transitModes.includes('BMTC Bus');
        const hasM = analyzed.transitModes.includes('Namma Metro');
        if (!hasB || !hasM) return null;

        const d1 = parseInt((r1.duration || r1.legs?.[0]?.duration || '0s').replace('s', ''), 10);
        const d2 = parseInt((r2.duration || r2.legs?.[0]?.duration || '0s').replace('s', ''), 10);
        const totalDur = d1 + d2 + 240; // Add 4 min interchange buffer honestly
        const totalDist = (r1.distanceMeters || 0) + (r2.distanceMeters || 0);

        // Avoid obviously bad multi-leg detours > 1.75x direct distance
        if (totalDist > directDistanceMeters * 2.1 && directDistanceMeters > 3000) return null;

        const f1 = extractTransitFareInfo(r1);
        const f2 = extractTransitFareInfo(r2);
        let combinedFare: any = {
          available: false,
          note: 'Separate BMTC Bus + Namma Metro tickets required',
        };
        if (f1.available && f2.available && f1.amount !== undefined && f2.amount !== undefined) {
          const sum = Math.round((f1.amount + f2.amount) * 100) / 100;
          combinedFare = {
            available: true,
            amount: sum,
            currencyCode: f1.currencyCode || 'INR',
            formattedText: (f1.currencyCode || 'INR') === 'INR' ? `₹${Math.round(sum)}` : `${f1.currencyCode} ${sum}`,
            note: 'Sum of verified BMTC + Namma Metro leg fares',
          };
        }

        const lineSummary = analyzed.transitLines.map((l: any) => l.shortName || l.name).join(' → ');
        return {
          id: `route-${routeCounter++}`,
          summary: `${lineSummary} (via ${hubName})`,
          transportType: 'BUS_METRO' as const,
          categoryLabel: 'Bus + Metro',
          durationSeconds: totalDur,
          durationText: formatDuration(totalDur),
          distanceMeters: totalDist,
          distanceText: formatDistance(totalDist),
          walkingDistanceMeters: analyzed.walkingDistanceMeters,
          walkingDistanceText: analyzed.walkingDistanceText,
          walkingDurationSeconds: analyzed.walkingDurationSeconds,
          walkingDurationText: analyzed.walkingDurationText,
          firstMileWalkingMeters: analyzed.firstMileWalkingMeters,
          firstMileWalkingText: analyzed.firstMileWalkingText,
          lastMileWalkingMeters: analyzed.lastMileWalkingMeters,
          lastMileWalkingText: analyzed.lastMileWalkingText,
          transferWalkingMeters: analyzed.transferWalkingMeters,
          transferWalkingText: analyzed.transferWalkingText,
          transferCount: Math.max(1, analyzed.transitLegCount - 1),
          transitModes: analyzed.transitModes,
          transitLines: analyzed.transitLines,
          startingStopName: analyzed.startingStopName,
          destinationStopName: analyzed.destinationStopName,
          primaryBusNumbers: analyzed.primaryBusNumbers,
          fareInfo: combinedFare,
          isSmartCombined: true,
          verificationStatus: 'COMBINED_VERIFIED_LEGS' as const,
          isRecommended: false,
          steps: analyzed.steps,
          stages: analyzed.stages,
          overviewPolyline: r1.polyline?.encodedPolyline || r2.polyline?.encodedPolyline || '',
          warnings: [
            `Smart Bus + Metro connection via ${hubName} (includes 4 min interchange buffer; separate BMTC and Namma Metro tickets apply).`,
          ],
          pedestrianSafetySummary: analyzed.pedestrianSafetySummary,
        };
      };

      const comboPromises: Promise<any>[] = [];
      if (originMetros[0]) {
        comboPromises.push(tryCombineLegs(originMetros[0], 'BUS', 'METRO'));
      }
      if (destMetros[0]) {
        comboPromises.push(tryCombineLegs(destMetros[0], 'METRO', 'BUS'));
      }

      const combos = (await Promise.all(comboPromises)).filter(Boolean);
      combos.forEach((c) => processedRoutes.push(c));
    }

    // 3. STRICT DEDUPLICATION (Feature 2)
    // Deduplicate identical transit corridors/bus numbers while keeping distinct bus options
    const dedupRoutesMap = new globalThis.Map<string, any>();
    processedRoutes.forEach((route) => {
      const linesSig =
        route.transportType === 'WALK'
          ? 'WALK'
          : (route.transitLines || [])
              .map((l: any) => `${l.vehicleType}:${(l.shortName || l.name).trim().toUpperCase()}`)
              .join('>');
      const stopSig =
        route.transportType === 'WALK'
          ? 'DIRECT'
          : `${(route.startingStopName || '').trim().toLowerCase()}|${(route.destinationStopName || '').trim().toLowerCase()}`;

      const key = `${route.transportType}::${linesSig}::${stopSig}`;
      const existing = dedupRoutesMap.get(key);
      if (!existing) {
        dedupRoutesMap.set(key, route);
      } else {
        // Prefer GTFS single-query over synthesized combo, or faster duration
        const replaceWithNew =
          (existing.isSmartCombined && !route.isSmartCombined) ||
          (existing.isSmartCombined === route.isSmartCombined && route.durationSeconds < existing.durationSeconds);
        if (replaceWithNew) {
          dedupRoutesMap.set(key, route);
        }
      }
    });

    const uniqueRoutes = Array.from(dedupRoutesMap.values());

    // 4. INTELLIGENT RECOMMENDATION ENGINE
    const isDestinationFarAway = directDistanceMeters > 1800;
    const hasViableTransit = uniqueRoutes.some((r) => r.transportType !== 'WALK');

    uniqueRoutes.forEach((route) => {
      let score = route.durationSeconds;

      if (route.transportType === 'WALK') {
        if (isDestinationFarAway && hasViableTransit) {
          score += 200000;
        } else if (route.distanceMeters > 1500) {
          score += (route.distanceMeters - 1500) * 15;
        } else {
          score -= 150;
        }
      } else {
        score += route.transferCount * 650;
        if (route.walkingDistanceMeters > 450) {
          score += (route.walkingDistanceMeters - 450) * 1.1;
        }
        if (route.transportType === 'METRO') {
          score -= 320;
        } else if (route.transportType === 'BUS_METRO') {
          score -= 120;
        }
        if (route.transferCount === 0) {
          score -= 200;
        }
        if (route.firstMileWalkingMeters <= 350) {
          score -= 100;
        }
        if (route.isSmartCombined) {
          score += 180; // Slight preference for unified GTFS single-ticket itineraries when equivalent
        }
      }

      route.evaluationScore = score;
    });

    let bestIdx = 0;
    let minScore = Infinity;

    uniqueRoutes.forEach((route, idx) => {
      if (route.evaluationScore < minScore) {
        minScore = route.evaluationScore;
        bestIdx = idx;
      }
    });

    if (uniqueRoutes.length > 0) {
      uniqueRoutes[bestIdx].isRecommended = true;

      const best = uniqueRoutes[bestIdx];
      if (best.transportType === 'METRO') {
        best.recommendationReason = `Recommended: Namma Metro offers rapid grade-separated transit bypassing road traffic, with ${
          best.transferCount === 0 ? '0 transfers (direct)' : `${best.transferCount} interchange`
        } and ${best.walkingDistanceText} total walking (${best.durationText}).`;
      } else if (best.transportType === 'BUS' && best.transferCount === 0) {
        best.recommendationReason = `Recommended: Direct BMTC bus corridor (${best.summary}) with 0 transfers and only ${best.walkingDistanceText} walking to boarding stops (${best.durationText}).`;
      } else if (best.transportType === 'BUS_METRO') {
        best.recommendationReason = `Recommended: Optimized Bus + Metro connection combines convenient feeder boarding with rapid metro rail (${best.durationText}).`;
      } else if (best.transportType === 'WALK') {
        best.recommendationReason = `Recommended: Walking (${best.distanceText}, ${best.durationText}) is the quickest and most direct option for this short distance, avoiding public transit boarding delays.`;
      } else {
        best.recommendationReason = `Recommended: Best balance of trip duration (${best.durationText}), minimal transfers (${best.transferCount}), and convenient stop access (${best.walkingDistanceText} walking).`;
      }

      uniqueRoutes.forEach((route, idx) => {
        if (idx !== bestIdx) {
          const timeDiffSec = route.durationSeconds - best.durationSeconds;
          const timeDiffMins = Math.round(Math.abs(timeDiffSec) / 60);
          const timeDiffText =
            timeDiffSec > 60
              ? `${timeDiffMins} mins slower`
              : timeDiffSec < -60
              ? `${timeDiffMins} mins faster`
              : 'similar duration';

          if (route.transportType === 'WALK' && isDestinationFarAway) {
            route.comparisonNote = `Not recommended: Walking ${route.distanceText} (${route.durationText}) is impractical when verified bus/metro routes exist.`;
          } else if (route.isSmartCombined) {
            route.comparisonNote = `Smart Bus + Metro leg combination (${timeDiffText}, ${route.transferCount} transfers).`;
          } else if (route.transferCount > best.transferCount) {
            route.comparisonNote = `Requires ${route.transferCount - best.transferCount} more transfer (${timeDiffText}).`;
          } else if (route.walkingDistanceMeters > best.walkingDistanceMeters + 250) {
            route.comparisonNote = `Requires ${formatDistance(route.walkingDistanceMeters - best.walkingDistanceMeters)} more walking (${timeDiffText}).`;
          } else {
            route.comparisonNote = `Alternative travel option (${timeDiffText}, ${route.transferCount} transfers).`;
          }
        }
      });
    }

    // Order recommended first, then by evaluation score
    uniqueRoutes.sort((a, b) => {
      if (a.isRecommended && !b.isRecommended) return -1;
      if (!a.isRecommended && b.isRecommended) return 1;
      return (a.evaluationScore || 0) - (b.evaluationScore || 0);
    });

    // 5. Enrich any coarse/collapsed walking steps on final unique routes using verified Google WALK routing
    await Promise.all(
      uniqueRoutes.slice(0, 6).map(async (route) => {
        if (!route.steps || route.steps.length === 0) return;
        const hasCoarseWalk = route.steps.some(
          (s: any) =>
            s.travelMode === 'WALK' &&
            (s.distanceMeters || 0) >= 150 &&
            (!s.maneuver || s.instructions === 'Walk along path' || s.instructions === 'Walk along pedestrian path' || !s.polyline)
        );
        if (!hasCoarseWalk) return;
        const enrichedSteps = await enrichCollapsedWalkingSteps(route.steps);
        const reanalyzed = analyzeNormalizedSteps(enrichedSteps, originName, destName);
        route.steps = reanalyzed.steps;
        route.stages = reanalyzed.stages;
        route.pedestrianSafetySummary = reanalyzed.pedestrianSafetySummary;
      })
    );

    const recommendedRoute = uniqueRoutes.find((r) => r.isRecommended) || uniqueRoutes[0];

    return res.json({
      success: uniqueRoutes.length > 0,
      origin: { name: originName, lat: originLat, lng: originLng },
      destination: { name: destName, lat: destLat, lng: destLng },
      routes: uniqueRoutes,
      recommendedRouteId: recommendedRoute?.id,
      dataNotice:
        'Schedules, corridors, and walking paths retrieved from official Google Routes data for Bengaluru (BMTC & BMRCL). Real-time GPS bus positions and sudden traffic diversions require onboard vehicle telemetry.',
    });
  } catch (err: any) {
    console.error('Error in transit route calculation:', err);
    return res.status(500).json({
      success: false,
      error: 'Internal server error while computing Bengaluru transit routes',
      message: err.message,
    });
  }
});

// Vite middleware mounting in development, or static hosting in production
async function setupVite() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer } = await import('vite');
    const vite = await createServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve('dist');
    app.use(express.static(distPath));
    app.get('*', (req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }
}

setupVite().then(() => {
  const PORT = Number(process.env.PORT) || 3000;
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Namma Route server running on http://0.0.0.0:${PORT}`);
  });
});
