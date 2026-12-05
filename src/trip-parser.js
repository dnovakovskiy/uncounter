const KNOWN_LOCATIONS = {
  SXM: { code: 'SXM', name: 'Sint Maarten (Princess Juliana Intl)', sixtQuery: 'SXM', kayakQuery: 'SXM' },
  'SINT MAARTEN': { code: 'SXM', name: 'Sint Maarten (Princess Juliana Intl)', sixtQuery: 'SXM', kayakQuery: 'SXM' },
  'ST MAARTEN': { code: 'SXM', name: 'Sint Maarten (Princess Juliana Intl)', sixtQuery: 'SXM', kayakQuery: 'SXM' },
  BON: { code: 'BON', name: 'Bonaire (Flamingo Intl Airport)', sixtQuery: 'Bonaire Flamingo', kayakQuery: 'BON' },
  BONAIRE: { code: 'BON', name: 'Bonaire (Flamingo Intl Airport)', sixtQuery: 'Bonaire Flamingo', kayakQuery: 'BON' },
  CUR: { code: 'CUR', name: 'Curacao (Hato Intl Airport)', sixtQuery: 'CUR', kayakQuery: 'CUR' },
  AUA: { code: 'AUA', name: 'Aruba (Queen Beatrix Intl)', sixtQuery: 'AUA', kayakQuery: 'AUA' },
  AMS: { code: 'AMS', name: 'Amsterdam Schiphol Airport', sixtQuery: 'AMS', kayakQuery: 'AMS' },
  MIA: { code: 'MIA', name: 'Miami Intl Airport', sixtQuery: 'MIA', kayakQuery: 'MIA' }
};

/**
 * Parse a duration string like "45m", "1.5h", "2h", "90" into minutes.
 */
export function parseBufferMinutes(val, fallbackMinutes = 60) {
  if (val === undefined || val === null || val === '') return fallbackMinutes;
  if (typeof val === 'number') return val;
  const s = String(val).trim().toLowerCase();
  const hmMatch = s.match(/^(\d+)\s*h\s*(\d+)\s*m?$/);
  if (hmMatch) return Number(hmMatch[1]) * 60 + Number(hmMatch[2]);
  const hMatch = s.match(/^(\d+(?:\.\d+)?)\s*h(?:ours?|rs?)?$/);
  if (hMatch) return Math.round(Number(hMatch[1]) * 60);
  const mMatch = s.match(/^(\d+)\s*(?:m(?:in(?:utes?|s)?)?)?$/);
  if (mMatch) return Number(mMatch[1]);
  return fallbackMinutes;
}

/**
 * Parse a flexible date/time string like:
 * - "2027-01-10 14:10"
 * - "2027-01-10T14:10"
 * - "2027-01-10" (defaults to defaultTime "15:00")
 */
export function parseLocalDateTime(input, defaultTime = '12:00') {
  if (!input) throw new Error('Missing date/time input');
  const trimmed = String(input).trim();
  const m = trimmed.match(/^(\d{4}-\d{2}-\d{2})(?:[T\s]+(\d{1,2}):(\d{2})(?::\d{2})?)?$/);
  if (!m) {
    throw new Error(`Invalid date/time format "${input}". Expected "YYYY-MM-DD HH:MM" or "YYYY-MM-DD".`);
  }
  const datePart = m[1];
  const [defH, defM] = defaultTime.split(':').map(Number);
  const hour = m[2] !== undefined ? Number(m[2]) : defH;
  const minute = m[3] !== undefined ? Number(m[3]) : defM;
  const [year, month, day] = datePart.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day, hour, minute, 0));
}

/**
 * Round a UTC Date (representing local airport wall-clock time) to 30-minute rental slots.
 * direction: 'ceil' (for pickup after arrival) | 'floor' (for return before departure) | 'nearest'
 */
export function roundToRentalSlot(dt, direction = 'nearest') {
  const ms = dt.getTime();
  const slotMs = 30 * 60 * 1000;
  let roundedMs;
  if (direction === 'ceil') {
    roundedMs = Math.ceil(ms / slotMs) * slotMs;
  } else if (direction === 'floor') {
    roundedMs = Math.floor(ms / slotMs) * slotMs;
  } else {
    roundedMs = Math.round(ms / slotMs) * slotMs;
  }
  return new Date(roundedMs);
}

export function formatIsoLocal(dt) {
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const d = String(dt.getUTCDate()).padStart(2, '0');
  const hh = String(dt.getUTCHours()).padStart(2, '0');
  const mm = String(dt.getUTCMinutes()).padStart(2, '0');
  return {
    date: `${y}-${m}-${d}`,
    time: `${hh}:${mm}`,
    hour: dt.getUTCHours(),
    minute: dt.getUTCMinutes(),
    isoSeconds: `${y}-${m}-${d}T${hh}:${mm}:00`,
    human: `${y}-${m}-${d} ${hh}:${mm}`
  };
}

export function normalizeLocation(rawLocation) {
  const upper = String(rawLocation || '').trim().toUpperCase();
  if (!upper) throw new Error('Location is required (e.g. SXM, BON, Sint Maarten, Bonaire).');
  if (KNOWN_LOCATIONS[upper]) return KNOWN_LOCATIONS[upper];
  return {
    code: upper.length === 3 ? upper : upper.slice(0, 3),
    name: String(rawLocation).trim(),
    sixtQuery: String(rawLocation).trim(),
    kayakQuery: upper
  };
}

/**
 * Build a normalized trip query from either explicit pickup/return times
 * or flight arrival/departure times + buffer minutes.
 */
export function buildTripSpec(options, configDefaults = {}) {
  const loc = normalizeLocation(options.location || options.airport);
  const returnLoc = options.returnLocation ? normalizeLocation(options.returnLocation) : loc;

  const afterArrivalMin = parseBufferMinutes(
    options.afterArrival ?? options.bufferAfter,
    configDefaults.afterArrivalMinutes ?? 45
  );
  const beforeDepartureMin = parseBufferMinutes(
    options.beforeDeparture ?? options.bufferBefore,
    configDefaults.beforeDepartureMinutes ?? 120
  );

  let pickupUtc;
  let returnUtc;
  let flightNotes = null;

  if (options.arrive) {
    const arriveDt = parseLocalDateTime(options.arrive, '14:00');
    const rawPickup = new Date(arriveDt.getTime() + afterArrivalMin * 60 * 1000);
    pickupUtc = roundToRentalSlot(rawPickup, 'ceil');
  } else if (options.pickup) {
    pickupUtc = roundToRentalSlot(parseLocalDateTime(options.pickup, '15:00'), 'nearest');
  } else {
    throw new Error('Provide either --pickup "YYYY-MM-DD HH:MM" or --arrive "YYYY-MM-DD HH:MM".');
  }

  if (options.depart) {
    const departDt = parseLocalDateTime(options.depart, '16:00');
    const rawReturn = new Date(departDt.getTime() - beforeDepartureMin * 60 * 1000);
    returnUtc = roundToRentalSlot(rawReturn, 'floor');
  } else if (options.return || options.dropoff) {
    returnUtc = roundToRentalSlot(parseLocalDateTime(options.return || options.dropoff, '14:00'), 'nearest');
  } else {
    throw new Error('Provide either --return "YYYY-MM-DD HH:MM" or --depart "YYYY-MM-DD HH:MM".');
  }

  if (returnUtc <= pickupUtc) {
    throw new Error(`Return time (${formatIsoLocal(returnUtc).human}) must be after pickup time (${formatIsoLocal(pickupUtc).human}).`);
  }

  if (options.arrive || options.depart) {
    flightNotes = {
      arrivalFlightTime: options.arrive || null,
      afterArrivalMinutes: options.arrive ? afterArrivalMin : null,
      departureFlightTime: options.depart || null,
      beforeDepartureMinutes: options.depart ? beforeDepartureMin : null,
      flightNumberIn: options.flightIn || null,
      flightNumberOut: options.flightOut || null
    };
  }

  const pickup = formatIsoLocal(pickupUtc);
  const dropoff = formatIsoLocal(returnUtc);
  const totalMinutes = Math.round((returnUtc.getTime() - pickupUtc.getTime()) / (60 * 1000));
  const full24hDays = Math.floor(totalMinutes / (24 * 60));
  const spilloverMinutes = totalMinutes - full24hDays * 24 * 60;
  const rentalDays = Math.max(1, Math.ceil(totalMinutes / (24 * 60)));

  return {
    location: loc,
    returnLocation: returnLoc,
    pickup,
    dropoff,
    rentalDays,
    full24hDays,
    spilloverMinutes,
    category: (options.category || options.type || 'any').toLowerCase(),
    currency: (options.currency || configDefaults.currency || 'USD').toUpperCase(),
    driverAge: Number(options.driverAge || configDefaults.driverAge || 35),
    flightNotes
  };
}
