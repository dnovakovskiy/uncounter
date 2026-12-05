import { loadConfig, hasAnyLoyaltyConfigured } from './config.js';
import { buildTripSpec } from './trip-parser.js';
import { filterAndRankOffers } from './filter.js';
import { searchSixtDirect } from './providers/sixt.js';
import { searchAvisFlyingBlueDirect } from './providers/avis-flyingblue.js';
import { searchKayakCars } from './providers/kayak.js';
import { searchAutoEurope } from './providers/autoeurope.js';
import { buildDirectLinks } from './providers/direct-links.js';
import { buildCheckoutPlaybook } from './checkout.js';
import { formatSearchReport } from './formatter.js';
import { loadTrips } from './trips.js';

export async function runRentalSearch(options = {}) {
  const config = loadConfig();
  const trip = buildTripSpec(options, config.defaults);
  const headless = options.headless !== false;

  const [sixtRes, avisFbRes, kayakRes, aeRes] = await Promise.all([
    searchSixtDirect(trip, config).catch(err => ({
      provider: 'Sixt Direct',
      status: 'error',
      message: err.message,
      offers: []
    })),
    searchAvisFlyingBlueDirect(trip, config, { headless }).catch(err => ({
      provider: 'Avis Flying Blue Direct',
      status: 'error',
      message: err.message,
      offers: []
    })),
    searchKayakCars(trip, config, { headless }).catch(err => ({
      provider: 'Kayak Aggregator',
      status: 'error',
      message: err.message,
      offers: []
    })),
    searchAutoEurope(trip, config, { headless }).catch(err => ({
      provider: 'AutoEurope.eu',
      status: 'error',
      message: err.message,
      offers: []
    }))
  ]);

  const allOffers = [
    ...(sixtRes.offers || []),
    ...(avisFbRes.offers || []),
    ...(kayakRes.offers || []),
    ...(aeRes.offers || [])
  ];

  const ranked = filterAndRankOffers(allOffers, {
    category: trip.category,
    agency: options.agency,
    maxPrice: options.maxPrice,
    sort: options.sort || 'price',
    limit: options.limit || 20
  });

  const directLinks = buildDirectLinks(trip, config);
  const providerDiagnostics = [];

  if (sixtRes.status === 'ok') {
    providerDiagnostics.push({
      provider: 'Sixt Direct API',
      message: `Returned ${sixtRes.offers.length} direct offers at ${sixtRes.branchTitle}.`
    });
  } else if (sixtRes.message) {
    providerDiagnostics.push({
      provider: 'Sixt Direct API',
      message: sixtRes.message
    });
  }

  if (avisFbRes.status === 'ok' || avisFbRes.message) {
    providerDiagnostics.push({
      provider: 'Avis × Flying Blue Direct',
      message: avisFbRes.message
    });
  }

  if (kayakRes.status === 'ok') {
    providerDiagnostics.push({
      provider: 'Kayak Multi-Agency Feed',
      message: `Scanned ${kayakRes.offers.length} vehicle groups (out of ${kayakRes.totalFoundOnKayak} total offers across Avis, Hertz, Europcar/Keddy, Sixt, Budget, Alamo, Dollar, Thrifty).`
    });
  } else if (kayakRes.message) {
    providerDiagnostics.push({
      provider: 'Kayak Multi-Agency Feed',
      message: kayakRes.message
    });
  }

  if (aeRes.status === 'ok' || aeRes.message) {
    providerDiagnostics.push({
      provider: 'AutoEurope.eu',
      message: aeRes.message
    });
  }

  const result = {
    trip,
    loyaltyConfigured: hasAnyLoyaltyConfigured(config),
    totalScanned: allOffers.length,
    ranked,
    directLinks,
    providerDiagnostics
  };

  return {
    ...result,
    markdown: formatSearchReport(result)
  };
}

export async function recheckSavedTrips(options = {}) {
  const trips = loadTrips();
  const reports = [];
  for (const saved of trips) {
    const res = await runRentalSearch({
      location: saved.location,
      pickup: saved.pickup,
      return: saved.return,
      category: saved.category || 'any',
      currency: saved.bookedCurrency || options.currency || 'EUR',
      sort: options.sort || 'price',
      limit: options.limit || 10
    });

    const matches = (res.ranked.exactMatches || []).filter(o => {
      if (!saved.transmission || saved.transmission === 'any') return true;
      return String(o.transmission || '').toLowerCase() === String(saved.transmission).toLowerCase();
    });

    const bestMarket = matches[0] || null;
    const delta = bestMarket && saved.bookedTotal > 0
      ? Math.round((bestMarket.totalPrice - saved.bookedTotal) * 100) / 100
      : null;

    reports.push({
      saved,
      bestMarket,
      delta,
      verdict: delta === null
        ? 'No comparable live offers found'
        : delta < -15
          ? `CHEAPER OPTION FOUND (${delta} ${saved.bookedCurrency} vs booked)`
          : `STILL OPTIMAL (market is ${delta >= 0 ? '+' : ''}${delta} ${saved.bookedCurrency} vs booked)`,
      searchResult: res
    });
  }
  return reports;
}

export {
  loadConfig,
  buildTripSpec,
  filterAndRankOffers,
  buildDirectLinks,
  buildCheckoutPlaybook,
  formatSearchReport
};
