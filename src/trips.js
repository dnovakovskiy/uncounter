import fs from 'node:fs';
import path from 'node:path';
import { APP_DIR, ensureAppDirs } from './config.js';

export const TRIPS_PATH = path.join(APP_DIR, 'trips.json');

export function loadTrips() {
  ensureAppDirs();
  if (!fs.existsSync(TRIPS_PATH)) {
    return [];
  }
  try {
    const data = JSON.parse(fs.readFileSync(TRIPS_PATH, 'utf8'));
    return Array.isArray(data) ? data : [];
  } catch {
    return [];
  }
}

export function saveTrips(trips) {
  ensureAppDirs();
  fs.writeFileSync(TRIPS_PATH, JSON.stringify(trips, null, 2) + '\n', { encoding: 'utf8', mode: 0o600 });
}

export function addOrUpdateTrip(entry) {
  const trips = loadTrips();
  const id = entry.id || `${String(entry.location || 'TRIP').toUpperCase()}-${entry.pickup?.slice(0, 10) || Date.now()}`;
  const normalized = {
    id,
    label: entry.label || `${String(entry.location || '').toUpperCase()} (${entry.pickup} -> ${entry.return})`,
    location: String(entry.location || '').toUpperCase(),
    pickup: entry.pickup,
    return: entry.return,
    category: entry.category || 'any',
    transmission: entry.transmission || 'any',
    bookedAgency: entry.bookedAgency || '',
    bookedVehicle: entry.bookedVehicle || '',
    bookedTotal: Number(entry.bookedTotal || 0),
    bookedCurrency: (entry.bookedCurrency || 'EUR').toUpperCase(),
    refundable: entry.refundable !== false,
    notes: entry.notes || ''
  };
  const idx = trips.findIndex(t => t.id === id);
  if (idx >= 0) trips[idx] = normalized;
  else trips.push(normalized);
  saveTrips(trips);
  return normalized;
}

export function removeTrip(id) {
  const trips = loadTrips();
  const next = trips.filter(t => t.id !== id);
  saveTrips(next);
  return next.length !== trips.length;
}
