import { chromium } from 'playwright-core';

// Approximate fallback FX rates only used when native currency differs from requested display currency
const FX_TO_EUR = {
  EUR: 1.0,
  GBP: 1.19,
  USD: 0.92
};

const FX_FROM_EUR = {
  EUR: 1.0,
  USD: 1.087,
  GBP: 0.84
};

// Public Flying Blue tier -> Avis × Flying Blue AWD dropdown values on one.avisworld.com/en_GB/Avis-FlyingBlue/
export const FLYING_BLUE_AVIS_AWDS = {
  explorer: 'F982700',
  silver: 'F982800',
  gold: 'F982900',
  platinum: 'F983000',
  ultimate: 'F983000'
};

function convertCurrency(amount, fromCur, toCur) {
  if (fromCur === toCur) return amount;
  const inEur = amount * (FX_TO_EUR[fromCur] || 1.0);
  return Math.round(inEur * (FX_FROM_EUR[toCur] || 1.0) * 100) / 100;
}

function formatAvisDate(isoDate) {
  const [y, m, d] = isoDate.split('-');
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const mon = months[Number(m) - 1] || 'Jan';
  return {
    slash: `${d}/${m}/${y}`,
    display: `${d} ${mon} ${y.slice(2)}`
  };
}

function parseAvisCardText(rawText, trip, avisCfg, resolvedAwd) {
  const text = rawText.replace(/\s+/g, ' ').trim();

  // Extract price and currency symbol (supporting thousands commas like € 1,240.70)
  const priceMatch = text.match(/(€|£|\$)\s*([0-9][0-9,]*(?:\.[0-9]{1,2})?)/);
  if (!priceMatch) return null;

  const symbol = priceMatch[1];
  const nativeTotal = Number(priceMatch[2].replace(/,/g, ''));
  const nativeCurrency = symbol === '€' ? 'EUR' : symbol === '£' ? 'GBP' : 'USD';
  const targetCurrency = trip.currency || 'EUR';

  const displayTotal = convertCurrency(nativeTotal, nativeCurrency, targetCurrency);
  const days = Math.max(1, trip.rentalDays || trip.days || 1);
  const displayDaily = Math.round((displayTotal / days) * 100) / 100;

  // Extract category and model ("Terms <Category> For Example <Model> PRICE INCLUDES")
  const modelMatch = text.match(/Cancellation Terms\s+(.+?)\s+For Example\s+(.+?)\s+PRICE INCLUDES/i);
  const rawCategory = modelMatch ? modelMatch[1].trim() : 'Standard';
  const vehicle = modelMatch ? modelMatch[2].trim() : 'Avis Vehicle';

  const groupMatch = text.match(/Vehicle group\s+([A-Z0-9]+)/i);
  const vehicleGroup = groupMatch ? `Group ${groupMatch[1]}` : '';

  const transmission = /\bManual\b/i.test(text) ? 'Manual' : 'Automatic';
  const seatsMatch = text.match(/(\d+)\s+seats/i);
  const passengers = seatsMatch ? Number(seatsMatch[1]) : null;

  const isTruckModel = /navara|frontier|hilux|tacoma|amarok|ranger|l200|d-max|colorado|wingle|pickup/i.test(vehicle);
  const category = isTruckModel ? `Pickup Truck (${rawCategory} ${vehicleGroup})`.trim() : `${rawCategory} ${vehicleGroup}`.trim();

  const pref = avisCfg.wizardNumber ? ` Pref:${avisCfg.wizardNumber}` : '';
  const nativeNote = nativeCurrency !== targetCurrency ? ` · ${symbol}${nativeTotal.toFixed(2)} ${nativeCurrency}` : '';

  return {
    source: 'Avis Flying Blue Direct',
    agencyName: 'Avis Direct',
    isStatusAgency: true,
    statusTier: avisCfg.statusTier || 'Preferred / Flying Blue',
    rateCode: `AWD:${resolvedAwd}${pref}${nativeNote}`,
    vehicle,
    category,
    sipp: vehicleGroup,
    transmission,
    passengers,
    bags: null,
    dailyPrice: displayDaily,
    totalPrice: displayTotal,
    currency: targetCurrency,
    nativePrice: nativeTotal,
    nativeCurrency,
    mileage: /Unlimited Mileage/i.test(text) ? 'Unlimited miles' : null,
    cancellation: /Free cancellation/i.test(text) ? 'Free cancellation · Pay on collection' : null,
    bookingProvider: 'Avis × Flying Blue Direct',
    bookingUrl: avisCfg.partnerUrl || 'https://one.avisworld.com/en_GB/Avis-FlyingBlue/'
  };
}

/**
 * Live direct quote scraper for Avis × Flying Blue (`https://one.avisworld.com/en_GB/Avis-FlyingBlue/`)
 * using the configured Country of Residence (e.g. `NL` -> EUR quotes) and AWD / Flying Blue tier.
 */
export async function searchAvisFlyingBlueDirect(trip, config, options = {}) {
  const avisCfg = config?.loyalty?.avis || config?.providers?.avis || {};
  const fbTier = String(config?.loyalty?.flyingBlue?.tier || '').toLowerCase();
  const partnerUrl = avisCfg.partnerUrl || 'https://one.avisworld.com/en_GB/Avis-FlyingBlue/';
  const awd = avisCfg.awd || FLYING_BLUE_AVIS_AWDS[fbTier] || 'F983000';
  const wizardId = avisCfg.wizardNumber || '';
  const residenceCountry = (config?.defaults?.residenceCountry || 'NL').toUpperCase();

  const pickupDate = trip.pickup?.date || trip.pickupDate;
  const dropoffDate = trip.dropoff?.date || trip.dropoffDate;
  const pickupTime = trip.pickup?.time || trip.pickupTime;
  const dropoffTime = trip.dropoff?.time || trip.dropoffTime;
  const pickupCode = trip.location?.code || trip.pickupCode;
  const dropoffCode = trip.returnLocation?.code || trip.dropoffCode || pickupCode;
  const pickupLabel = trip.location?.name || trip.pickupLabel || pickupCode;

  const fromDate = formatAvisDate(pickupDate);
  const toDate = formatAvisDate(dropoffDate);
  const fromTime = pickupTime.replace(':', '');
  const toTime = dropoffTime.replace(':', '');

  const browser = await chromium.launch({
    channel: 'chrome',
    headless: options.headless !== false
  });

  const context = await browser.newContext({
    viewport: { width: 1366, height: 900 }
  });
  const page = await context.newPage();

  try {
    await page.goto(partnerUrl, { waitUntil: 'domcontentloaded', timeout: 25000 });

    await page.evaluate(({ pickupCode, dropoffCode, pickupLabel, fromDate, toDate, fromTime, toTime, pickupTime, dropoffTime, awd, wizardId, residenceCountry }) => {
      const setVal = (sel, val) => {
        const el = document.querySelector(sel);
        if (el) el.value = val;
      };
      setVal('#hire-search', pickupLabel || pickupCode);
      setVal('#hire-location', pickupCode);
      if (dropoffCode && dropoffCode !== pickupCode) {
        setVal('#return-search', dropoffCode);
        setVal('#return-location', dropoffCode);
      }
      setVal('input[name="locationBrand"]', 'Avis');
      setVal('input[name="dropLocationBrand"]', 'Avis');
      setVal('input[name="maxLocationRentalDays"]', '30');
      setVal('#date-from', fromDate.slash);
      setVal('#date-from-display', fromDate.display);
      setVal('#time-from', fromTime);
      setVal('#time-from-display', pickupTime);
      setVal('#date-to', toDate.slash);
      setVal('#date-to-display', toDate.display);
      setVal('#time-to', toTime);
      setVal('#time-to-display', dropoffTime);
      setVal('#cor', residenceCountry);
      setVal('input[name="hire-country"]', residenceCountry);
      setVal('#membership-tier', awd);
      const form = document.querySelector('form[action*="car-results"]') || document.querySelector('form');
      if (form) form.submit();
    }, {
      pickupCode,
      dropoffCode,
      pickupLabel,
      fromDate,
      toDate,
      fromTime,
      toTime,
      pickupTime,
      dropoffTime,
      awd,
      wizardId,
      residenceCountry
    });

    await page.waitForLoadState('domcontentloaded', { timeout: 25000 }).catch(() => {});
    await page.waitForSelector('.vehicle__inner', { timeout: 12000 }).catch(() => {});

    const rawCards = await page.evaluate(() => {
      return Array.from(document.querySelectorAll('.vehicle__inner')).map(el => el.innerText || '');
    });

    const offers = rawCards
      .map(card => parseAvisCardText(card, trip, avisCfg, awd))
      .filter(Boolean);

    return {
      provider: 'Avis Flying Blue Direct',
      status: offers.length > 0 ? 'ok' : 'no_offers',
      message: offers.length > 0
        ? `Returned ${offers.length} direct Avis × Flying Blue (AWD ${awd}, COR ${residenceCountry}) rates.`
        : `No direct Avis × Flying Blue rates returned for ${pickupCode} (COR ${residenceCountry}).`,
      offers
    };
  } catch (err) {
    return {
      provider: 'Avis Flying Blue Direct',
      status: 'error',
      message: `Avis Flying Blue direct lookup failed: ${err.message}`,
      offers: []
    };
  } finally {
    await context.close().catch(() => {});
    await browser.close().catch(() => {});
  }
}
