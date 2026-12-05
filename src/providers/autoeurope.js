import { chromium } from 'playwright-core';
import { getStatusAgencyInfo } from '../config.js';

const FX_FROM_EUR = {
  EUR: 1.0,
  USD: 1.087,
  GBP: 0.84
};

function convertFromEur(amountEur, targetCurrency) {
  const cur = (targetCurrency || 'EUR').toUpperCase();
  if (cur === 'EUR') return Math.round(amountEur * 100) / 100;
  return Math.round(amountEur * (FX_FROM_EUR[cur] || 1.0) * 100) / 100;
}

function parseAutoEuropeCars(quote, trip, config) {
  const cars = Object.values(quote?.oCars || {});
  const days = Math.max(1, Number(quote?.totalDays || trip.rentalDays || 1));
  const targetCurrency = (trip.currency || 'EUR').toUpperCase();
  const sym = targetCurrency === 'EUR' ? '€' : targetCurrency === 'USD' ? '$' : `${targetCurrency} `;

  return cars.map((car) => {
    const rawRate = Number(car.inclusiveStartRate || car.rate || car.SORTPRICE || 0);
    if (!rawRate || Number.isNaN(rawRate)) return null;

    const totalPrice = convertFromEur(rawRate, targetCurrency);
    const dailyPrice = Math.round((totalPrice / days) * 100) / 100;
    const sipp = (car.aSIPPs?.[0] || '').toUpperCase();
    const filterClasses = String(car.filterClasses || '');
    const isAuto = filterClasses.includes(' TA ') || sipp[2] === 'A' || sipp[2] === 'B' || sipp[2] === 'D';
    const transmission = isAuto ? 'Automatic' : 'Manual';

    const supplierName = car.suppM || car.suppCode || 'Partner';
    const statusInfo = getStatusAgencyInfo(supplierName, config);

    const vehicle = car.name || 'Auto Europe Vehicle';
    const isTruckModel = /navara|frontier|hilux|tacoma|amarok|ranger|l200|d-max|colorado|montana|wingle|pickup/i.test(vehicle);
    const rawCat = car.catKey ? car.catKey.charAt(0) + car.catKey.slice(1).toLowerCase() : 'Standard';
    const category = isTruckModel ? `Pickup truck (${rawCat})` : rawCat;

    // Auto Europe bundles mandatory CDW/Liability + offers Refundable Excess (ZR/ZQ)
    const zxRate = Number(car.zxStartRate || car.oZXStartRates?.ZR?.RATE || 0);
    const zxNote = zxRate > rawRate
      ? `CDW incl. (Zero-Excess Refund: ${sym}${Math.round(convertFromEur(zxRate, targetCurrency))})`
      : 'CDW / Liability incl.';
    const cancelNote = car.isNonRefundable ? 'Non-refundable' : `Free cancel (48h) · ${zxNote}`;

    return {
      source: 'Auto Europe',
      agencyCode: supplierName.toLowerCase(),
      agencyName: statusInfo.isStatusAgency ? statusInfo.agencyName : supplierName,
      isStatusAgency: statusInfo.isStatusAgency,
      statusTier: statusInfo.tier,
      rateCode: statusInfo.rateCode,
      bookingProvider: 'AutoEurope.eu',
      vehicle,
      category,
      carType: isTruckModel ? 'pickupTruck' : rawCat.toLowerCase(),
      sipp,
      transmission,
      passengers: car.passengers || null,
      bags: (car.lgLuggage || 0) + (car.mdLuggage || 0) + (car.smLuggage || 0) || null,
      mileage: car.hasUnlimitedKm ? 'Unlimited km' : null,
      cancellation: cancelNote,
      dailyPrice,
      totalPrice,
      currency: targetCurrency,
      bookingUrl: 'https://www.autoeurope.eu/'
    };
  }).filter(Boolean);
}

/**
 * Search AutoEurope.eu headlessly and extract structured vehicle rates (including
 * CDW-bundled Inclusive and Zero-Excess Refundable rates) from `window.AEdata.booking.quote`.
 */
export async function searchAutoEurope(trip, config, options = {}) {
  const browser = await chromium.launch({
    channel: 'chrome',
    headless: options.headless !== false,
    args: ['--disable-blink-features=AutomationControlled']
  });

  const context = await browser.newContext({
    userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
    viewport: { width: 1440, height: 900 }
  });
  const page = await context.newPage();

  try {
    await page.goto('https://www.autoeurope.eu/', { waitUntil: 'domcontentloaded', timeout: 25000 });
    await page.waitForTimeout(1800);
    await page.locator('#adopt-accept-all-button').click({ timeout: 2500 }).catch(() => {});

    const pu = page.locator('div[name="pickup-loc"]').first();
    await pu.click({ force: true });
    await page.keyboard.type(trip.location.code, { delay: 70 });
    await page.waitForTimeout(1800);

    // Prefer exact IATA code match `(CODE)` in autocomplete menu
    const codeMatch = page.locator(`.ui-menu-item:has-text("(${trip.location.code})")`).first();
    if (await codeMatch.count() > 0) {
      await codeMatch.click({ force: true });
    } else {
      await page.locator('.ui-menu-item').first().click({ force: true });
    }
    await page.waitForTimeout(400);

    const [py, pm, pd] = trip.pickup.date.split('-').map(Number);
    const [dy, dm, dd] = trip.dropoff.date.split('-').map(Number);

    await page.evaluate(({ py, pm, pd, dy, dm, dd, pTime, dTime }) => {
      if (window.jQuery && window.jQuery('#pickup-date').datepicker) {
        window.jQuery('#pickup-date').datepicker('setDate', new Date(py, pm - 1, pd));
        window.jQuery('#dropoff-date').datepicker('setDate', new Date(dy, dm - 1, dd));
      }
      const set = (sel, v) => {
        const e = document.querySelector(sel);
        if (e) {
          e.value = v;
          e.dispatchEvent(new Event('change', { bubbles: true }));
        }
      };
      set('#pickup-time', pTime);
      set('#hidden-pickup-time', pTime);
      set('#dropoff-time', dTime);
      set('#hidden-dropoff-time', dTime);
    }, { py, pm, pd, dy, dm, dd, pTime: trip.pickup.time, dTime: trip.dropoff.time });

    await page.locator('button[name="btn-submit"]').click({ force: true });
    await page.waitForLoadState('domcontentloaded', { timeout: 25000 }).catch(() => {});

    // Wait up to 9s for AEdata.booking.quote.oCars to populate
    let quote = null;
    const start = Date.now();
    while (Date.now() - start < 9000) {
      quote = await page.evaluate(() => window.AEdata?.booking?.quote || null).catch(() => null);
      if (quote && quote.oCars && Object.keys(quote.oCars).length > 0) break;
      await page.waitForTimeout(500);
    }

    if (!quote || !quote.oCars || Object.keys(quote.oCars).length === 0) {
      return {
        provider: 'AutoEurope.eu',
        status: 'no_offers',
        message: `No AutoEurope.eu quotes returned for ${trip.location.code}.`,
        offers: []
      };
    }

    const offers = parseAutoEuropeCars(quote, trip, config);
    return {
      provider: 'AutoEurope.eu',
      status: 'ok',
      quoteId: quote.quoteID || null,
      message: `Returned ${offers.length} CDW-inclusive quotes from AutoEurope.eu (Quote #${quote.quoteID || 'N/A'}).`,
      offers
    };
  } catch (err) {
    return {
      provider: 'AutoEurope.eu',
      status: 'error',
      message: `AutoEurope.eu lookup failed: ${err.message}`,
      offers: []
    };
  } finally {
    await context.close().catch(() => {});
    await browser.close().catch(() => {});
  }
}
