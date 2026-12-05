import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parseBufferMinutes,
  buildTripSpec
} from '../src/trip-parser.js';
import {
  matchesCategory,
  filterAndRankOffers
} from '../src/filter.js';
import {
  resolveAvisAwd,
  resolveEuropcarContractId,
  resolveFlyingBlueTier,
  resolveHertzCdp
} from '../src/config.js';
import { buildCheckoutPlaybook } from '../src/checkout.js';

test('parseBufferMinutes parses minutes and hours accurately', () => {
  assert.equal(parseBufferMinutes('45m'), 45);
  assert.equal(parseBufferMinutes('2h'), 120);
  assert.equal(parseBufferMinutes('1.5h'), 90);
  assert.equal(parseBufferMinutes('1h30m'), 90);
});

test('buildTripSpec computes pickup, return, and 24-hour spillover accurately', () => {
  const trip = buildTripSpec({
    location: 'BON',
    arrive: '2027-01-06 16:40',
    depart: '2027-01-15 21:40',
    afterArrival: '50m',
    beforeDeparture: '1h40m',
    category: 'pickup'
  });

  assert.equal(trip.location.code, 'BON');
  assert.equal(trip.pickup.human, '2027-01-06 17:30');
  assert.equal(trip.dropoff.human, '2027-01-15 20:00');
  assert.equal(trip.full24hDays, 9);
  assert.equal(trip.spilloverMinutes, 150);
  assert.equal(trip.rentalDays, 10);
});

test('matchesCategory detects pickup trucks by carType and model name (including Toyota Hilux & Montana)', () => {
  assert.equal(matchesCategory({ vehicle: 'Nissan Frontier', carType: 'pickupTruck' }, 'pickup'), true);
  assert.equal(matchesCategory({ vehicle: 'Toyota Hilux', category: 'Premium SUV', carType: 'premiumSuv' }, 'pickup'), true);
  assert.equal(matchesCategory({ vehicle: 'Chevrolet Montana', category: 'Compact', carType: 'compact' }, 'pickup'), true);
  assert.equal(matchesCategory({ vehicle: 'Hyundai i10', carType: 'mini' }, 'pickup'), false);
});

test('filterAndRankOffers ranks by price and provides SUV alternatives when pickup matches are scarce', () => {
  const sampleOffers = [
    { vehicle: 'Toyota Hilux', category: 'Premium SUV', carType: 'premiumSuv', totalPrice: 888, isStatusAgency: true, agencyName: 'Hertz' },
    { vehicle: 'Nissan Kicks', category: 'Compact SUV', carType: 'compactSuv', totalPrice: 432, isStatusAgency: true, agencyName: 'Avis' },
    { vehicle: 'Hyundai i10', category: 'Mini', carType: 'mini', totalPrice: 236, isStatusAgency: false, agencyName: 'Budget' }
  ];

  const ranked = filterAndRankOffers(sampleOffers, { category: 'pickup' });
  assert.equal(ranked.exactMatches.length, 1);
  assert.equal(ranked.exactMatches[0].vehicle, 'Toyota Hilux');
  assert.equal(ranked.alternatives.length, 1);
  assert.equal(ranked.alternatives[0].vehicle, 'Nissan Kicks');
});

test('Flying Blue tier maps across Avis AWD, Europcar Contract ID, and Hertz CDP with custom overrides', () => {
  const platCfg = { loyalty: { flyingBlue: { tier: 'platinum' }, avis: { awd: '' }, europcar: { contractId: '' }, hertz: { cdp: '' } } };
  assert.equal(resolveFlyingBlueTier(platCfg).avisAwd, 'F983000');
  assert.equal(resolveAvisAwd(platCfg), 'F983000');
  assert.equal(resolveEuropcarContractId(platCfg), '41276216');
  assert.equal(resolveHertzCdp(platCfg), '629733');

  const customCfg = { loyalty: { flyingBlue: { tier: 'gold' }, avis: { awd: 'D123456' }, europcar: { contractId: '99999999' }, hertz: { cdp: '633306' } } };
  assert.equal(resolveAvisAwd(customCfg), 'D123456');
  assert.equal(resolveEuropcarContractId(customCfg), '99999999');
  assert.equal(resolveHertzCdp(customCfg), '633306');
});

test('buildCheckoutPlaybook differentiates anonymous partner portals vs logged-in member portals', () => {
  const cfg = {
    defaults: { currency: 'EUR', residenceCountry: 'NL' },
    driver: { insuranceCard: 'Amex Flying Blue Platinum (NL)' },
    loyalty: {
      flyingBlue: { tier: 'platinum', memberNumber: '1234567890' },
      avis: { wizardNumber: 'WIZ999', partnerUrl: 'https://one.avisworld.com/en_GB/Avis-FlyingBlue/' },
      sixt: { statusTier: 'Platinum' },
      europcar: { driverId: 'DRV999', partnerUrl: 'https://www.europcar.com/en-us/p/europcar-partner/flying-blue' },
      hertz: { cdp: '629733' }
    }
  };
  const trip = buildTripSpec({ location: 'SXM', pickup: '2027-01-01 16:00', return: '2027-01-06 12:00', currency: 'EUR' }, cfg.defaults);

  const avisFb = buildCheckoutPlaybook('avis-fb', trip, cfg);
  assert.equal(avisFb.checkoutMode, 'anonymous-partner-portal');
  assert.ok(avisFb.codesToApply.some(c => c.value === 'F983000'));
  assert.ok(avisFb.codesToApply.some(c => c.value === 'WIZ999'));
  assert.ok(avisFb.steps.some(s => s.includes('PAYMENT STOP')));

  const sixt = buildCheckoutPlaybook('sixt', trip, cfg);
  assert.equal(sixt.checkoutMode, 'logged-in-member-portal');
  assert.ok(sixt.steps.some(s => s.includes('AUTH PAUSE')));
  assert.ok(sixt.steps.some(s => s.includes('PAYMENT STOP')));
});
