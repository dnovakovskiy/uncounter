import { chromium } from 'playwright-core';
import { getStatusAgencyInfo } from '../config.js';
import { normalizeCategoryInput } from '../filter.js';

const KAYAK_CAR_CLASS_URL_FILTER = {
  pickup: 'carclass=TRUCK',
  suv: 'carclass=SUV',
  '4x4': 'carclass=TRUCK;carclass=SUV',
  van: 'carclass=VAN',
  convertible: 'carclass=CONVERTIBLE'
};

/**
 * Search Kayak Cars (which aggregates Avis, Hertz, Sixt, Europcar, Keddy, Budget, Alamo, Dollar, Thrifty, EconomyBookings, Expedia, etc.)
 * by intercepting `/i/api/search/v1/cars/poll` with `pageSize: 150`.
 */
export async function searchKayakCars(trip, config, options = {}) {
  const code = encodeURIComponent(trip.location.kayakQuery || trip.location.code);
  const pDate = trip.pickup.date;
  const rDate = trip.dropoff.date;
  const pHour = trip.pickup.hour;
  const rHour = trip.dropoff.hour;
  const kayakDomain = (trip.currency === 'EUR' || config?.defaults?.residenceCountry === 'NL') ? 'www.kayak.nl' : 'www.kayak.com';
  const searchUrl = `https://${kayakDomain}/cars/${code}/${pDate}-${pHour}h/${rDate}-${rHour}h?sort=price_a`;

  const browser = await chromium.launch({
    channel: 'chrome',
    headless: options.headless !== false
  });

  try {
    const context = await browser.newContext({
      userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
      viewport: { width: 1440, height: 900 }
    });
    const page = await context.newPage();

    await page.route('**/i/api/search/v1/cars/poll', async (route, req) => {
      try {
        const body = JSON.parse(req.postData() || '{}');
        if (body.resultsParameters) {
          body.resultsParameters.pageSize = 400;
        }
        await route.continue({ postData: JSON.stringify(body) });
      } catch {
        await route.continue();
      }
    });

    let bestPayload = null;
    page.on('response', async (res) => {
      if (res.url().includes('/i/api/search/v1/cars/poll')) {
        try {
          const data = await res.json();
          const count = data.combinedResults?.length || 0;
          const prevCount = bestPayload?.combinedResults?.length || 0;
          if (count > 0 && (count >= prevCount || data.status === 'complete')) {
            bestPayload = data;
          }
        } catch {}
      }
    });

    await page.goto(searchUrl, { waitUntil: 'domcontentloaded', timeout: 30000 });

    // Wait up to 8.5s or until poll status === 'complete' with results
    const start = Date.now();
    while (Date.now() - start < 8500) {
      if (bestPayload?.status === 'complete' && bestPayload?.combinedResults?.length > 0) {
        break;
      }
      await page.waitForTimeout(500);
    }

    if (!bestPayload || !Array.isArray(bestPayload.combinedResults)) {
      return {
        provider: 'Kayak Aggregator',
        status: 'no_results',
        searchUrl,
        offers: []
      };
    }

    const agencyMap = bestPayload.agencyMap || {};
    const providerMap = bestPayload.providerMap || {};
    const offers = [];

    for (const item of bestPayload.combinedResults) {
      if (!Array.isArray(item.providers) || item.providers.length === 0) continue;
      const p = item.providers[0];
      const vd = p.vehicleDetail || {};
      const agencyKey = String(item.agencyCode || p.agencyCode || '').toLowerCase();
      const agencyName = agencyMap[agencyKey]?.name || item.agencyCode || p.code || 'Agency';
      const statusInfo = getStatusAgencyInfo(agencyKey || agencyName, config);

      const bookingPath = p.bookingUrl?.url;
      const bookingUrl = bookingPath
        ? (bookingPath.startsWith('http') ? bookingPath : `https://www.kayak.com${bookingPath}`)
        : searchUrl;

      const providerName = providerMap[p.code]?.name
        || p.siteLink?.localizedText
        || String(p.code || '').replace(/^I/, '').replace(/CARAPI|WHISKY/g, '');

      offers.push({
        source: 'Kayak',
        agencyCode: agencyKey || agencyName.toLowerCase(),
        agencyName: statusInfo.isStatusAgency ? statusInfo.agencyName : agencyName,
        isStatusAgency: statusInfo.isStatusAgency,
        statusTier: statusInfo.tier,
        rateCode: statusInfo.rateCode,
        rateCodeApplied: statusInfo.rateCode ? `Eligible (${statusInfo.rateCode} on direct)` : 'Aggregator Rate',
        bookingProvider: providerName,
        vehicle: vd.brand || 'Similar Vehicle',
        category: vd.localizedCarClassName || item.carType || 'Car',
        carType: item.carType || vd.localizedCarClassName || '',
        subline: `${vd.localizedCarClassName || item.carType || ''} (${vd.sipCode || ''})`.trim(),
        acrissCode: vd.sipCode || '',
        transmission: vd.isAutomatic === false ? 'Manual' : 'Automatic',
        passengers: vd.adultCount || null,
        bags: vd.bagCount || null,
        mileage: p.mileagePolicy?.localizedTotalLimit || 'Unlimited',
        cancellation: p.cancellationPolicy?.shortDescription || (p.freeCancellationPolicy?.isFreeCancellationPossible ? 'Free cancellation' : 'See terms'),
        paymentType: p.paymentType === 'PAY_AT_PICKUP' ? 'Pay at pickup' : 'Prepaid / Online',
        dailyPrice: p.dayPrice?.price ?? Math.round((p.totalPrice?.price || 0) / Math.max(1, trip.rentalDays)),
        totalPrice: p.totalPrice?.price ?? p.price?.price ?? 0,
        currency: p.currencyCode || p.totalPrice?.currency || trip.currency || 'USD',
        bookingUrl
      });
    }

    return {
      provider: 'Kayak Aggregator',
      status: 'ok',
      totalFoundOnKayak: bestPayload.totalCount || offers.length,
      searchUrl,
      offers
    };
  } finally {
    await browser.close();
  }
}
