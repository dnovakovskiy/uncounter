import {
  resolveAvisAwd,
  resolveEuropcarContractId,
  resolveFlyingBlueTier,
  resolveHertzCdp
} from '../config.js';
import { normalizeCategoryInput } from '../filter.js';

const KAYAK_CAR_CLASS_MAP = {
  pickup: 'carclass=TRUCK',
  suv: 'carclass=SUV',
  '4x4': 'carclass=TRUCK;carclass=SUV',
  van: 'carclass=VAN',
  convertible: 'carclass=CONVERTIBLE',
  economy: 'carclass=SMALL',
  sedan: 'carclass=MEDIUM;carclass=LARGE',
  luxury: 'carclass=LUXURY'
};

/**
 * Generate direct booking/search portal links for all providers + anonymous partner portals
 * (Avis × Flying Blue, Europcar × Flying Blue, AutoEurope.eu, Kayak, EconomyCarRentals).
 */
export function buildDirectLinks(trip, config) {
  const code = encodeURIComponent(trip.location.code);
  const pDate = trip.pickup.date;
  const rDate = trip.dropoff.date;
  const pHour = trip.pickup.hour;
  const rHour = trip.dropoff.hour;
  const cat = normalizeCategoryInput(trip.category);

  const kayakFilter = KAYAK_CAR_CLASS_MAP[cat] ? `&fs=${KAYAK_CAR_CLASS_MAP[cat]}` : '';
  const kayakDomain = (trip.currency === 'EUR' || config?.defaults?.residenceCountry === 'NL') ? 'www.kayak.nl' : 'www.kayak.com';
  const kayakUrl = `https://${kayakDomain}/cars/${code}/${pDate}-${pHour}h/${rDate}-${rHour}h?sort=price_a${kayakFilter}`;

  const fbTier = resolveFlyingBlueTier(config);

  const avisCfg = config.loyalty?.avis || {};
  const resolvedAwd = resolveAvisAwd(config);
  const avisParams = new URLSearchParams({
    PICKUP_LOC: trip.location.code,
    RETURN_LOC: trip.returnLocation.code,
    PICKUP_DATE: pDate,
    RETURN_DATE: rDate,
    PICKUP_TIME: trip.pickup.time,
    RETURN_TIME: trip.dropoff.time,
    AGE: String(trip.driverAge || 35)
  });
  if (resolvedAwd) avisParams.set('AWD_NUMBER', resolvedAwd);
  if (avisCfg.wizardNumber) avisParams.set('WIZARD_NUMBER', avisCfg.wizardNumber);
  if (avisCfg.couponCode) avisParams.set('COUPON_NUMBER', avisCfg.couponCode);
  const avisUrl = `https://www.avis.com/en/home?${avisParams.toString()}`;
  const avisFbUrl = avisCfg.partnerUrl || 'https://one.avisworld.com/en_GB/Avis-FlyingBlue/';

  const hertzCfg = config.loyalty?.hertz || {};
  const resolvedCdp = resolveHertzCdp(config);
  const hertzDomain = config?.defaults?.residenceCountry === 'NL' ? 'www.hertz.nl' : 'www.hertz.com';
  const hertzParams = new URLSearchParams({
    pickupLocation: trip.location.code,
    returnLocation: trip.returnLocation.code,
    pickupDate: pDate,
    pickupTime: trip.pickup.time,
    returnDate: rDate,
    returnTime: trip.dropoff.time,
    age: String(trip.driverAge || 35)
  });
  if (resolvedCdp) hertzParams.set('cdpId', resolvedCdp);
  if (hertzCfg.pc) hertzParams.set('pcId', hertzCfg.pc);
  if (hertzCfg.rq) hertzParams.set('rqId', hertzCfg.rq);
  const hertzUrl = `https://${hertzDomain}/rentacar/reservation/?${hertzParams.toString()}`;

  const sixtCfg = config.loyalty?.sixt || {};
  const sixtUrl = sixtCfg.partnerUrl || 'https://www.sixt.com/';

  const europcarCfg = config.loyalty?.europcar || {};
  const resolvedContract = resolveEuropcarContractId(config);
  const europcarUrl = 'https://www.europcar.com/en-us';
  const europcarFbUrl = europcarCfg.partnerUrl || 'https://www.europcar.com/en-us/p/europcar-partner/flying-blue';

  const rows = [
    {
      provider: 'Avis × Flying Blue (Anonymous Partner)',
      id: 'avis-fb',
      isStatus: Boolean(resolvedAwd || fbTier || avisCfg.wizardNumber),
      statusTier: fbTier?.label || avisCfg.statusTier || 'Flying Blue Partner',
      checkoutMode: 'Anonymous partner (apply AWD + Preferred ID)',
      rateCode: [
        resolvedAwd ? `AWD: ${resolvedAwd}` : 'Select Flying Blue tier',
        avisCfg.wizardNumber ? `Preferred ID: ${avisCfg.wizardNumber}` : null
      ].filter(Boolean).join(' · '),
      url: avisFbUrl,
      cliCmd: buildBookPrepCommand('avis-fb', trip)
    },
    {
      provider: 'Avis Direct',
      id: 'avis',
      isStatus: Boolean(resolvedAwd || avisCfg.statusTier || avisCfg.wizardNumber),
      statusTier: avisCfg.statusTier || fbTier?.label || 'Direct',
      checkoutMode: 'Log in (AUTH PAUSE) or apply AWD/Wizard',
      rateCode: [
        resolvedAwd ? `AWD: ${resolvedAwd}` : null,
        avisCfg.wizardNumber ? `Preferred ID: ${avisCfg.wizardNumber}` : null,
        avisCfg.couponCode ? `Coupon: ${avisCfg.couponCode}` : null
      ].filter(Boolean).join(' · ') || 'No AWD configured',
      url: avisUrl,
      cliCmd: buildBookPrepCommand('avis', trip)
    },
    {
      provider: 'Sixt',
      id: 'sixt',
      isStatus: Boolean(sixtCfg.statusTier || sixtCfg.corporateCustomerNumber),
      statusTier: sixtCfg.statusTier || 'Direct',
      checkoutMode: 'Log in / Sixt App (SIXT ONE discount)',
      rateCode: sixtCfg.corporateCustomerNumber
        ? `CDN: ${sixtCfg.corporateCustomerNumber}`
        : (sixtCfg.statusTier ? `${sixtCfg.statusTier} (SIXT ONE)` : 'Standard / Member Rate'),
      url: sixtUrl,
      cliCmd: buildBookPrepCommand('sixt', trip)
    },
    {
      provider: 'Europcar × Flying Blue (Partner Portal)',
      id: 'europcar-fb',
      isStatus: Boolean(fbTier || resolvedContract || europcarCfg.driverId),
      statusTier: fbTier?.label || europcarCfg.statusTier || 'Flying Blue Partner',
      checkoutMode: 'Log in or Anonymous partner (-10% to -20%)',
      rateCode: [
        resolvedContract ? `Contract: ${resolvedContract}` : 'Flying Blue Partner',
        europcarCfg.driverId ? `Driver ID: ${europcarCfg.driverId}` : null
      ].filter(Boolean).join(' · '),
      url: europcarFbUrl,
      cliCmd: buildBookPrepCommand('europcar-fb', trip)
    },
    {
      provider: 'Europcar Direct',
      id: 'europcar',
      isStatus: Boolean(europcarCfg.statusTier || europcarCfg.driverId),
      statusTier: europcarCfg.statusTier || 'Direct',
      checkoutMode: 'Log in (AUTH PAUSE for Privilege benefits)',
      rateCode: europcarCfg.contractId ? `Contract: ${europcarCfg.contractId}` : 'Member Rate',
      url: europcarUrl,
      cliCmd: buildBookPrepCommand('europcar', trip)
    },
    {
      provider: 'Hertz',
      id: 'hertz',
      isStatus: Boolean(hertzCfg.statusTier || resolvedCdp || hertzCfg.memberNumber),
      statusTier: hertzCfg.statusTier || fbTier?.label || 'Direct',
      checkoutMode: 'Log in (AUTH PAUSE) + apply CDP/PC/RQ',
      rateCode: [
        resolvedCdp ? `CDP: ${resolvedCdp}` : null,
        hertzCfg.pc ? `PC: ${hertzCfg.pc}` : null,
        hertzCfg.rq ? `RQ: ${hertzCfg.rq}` : null
      ].filter(Boolean).join(' · ') || 'No CDP configured',
      url: hertzUrl,
      cliCmd: buildBookPrepCommand('hertz', trip)
    },
    {
      provider: 'AutoEurope.eu',
      id: 'autoeurope',
      isStatus: false,
      statusTier: 'EU Broker (CDW incl.)',
      checkoutMode: 'Broker checkout (Inclusive / Zero-Excess)',
      rateCode: 'CDW + Optional Excess Refund',
      url: 'https://www.autoeurope.eu/',
      cliCmd: buildBookPrepCommand('autoeurope', trip)
    },
    {
      provider: 'Kayak',
      id: 'kayak',
      isStatus: false,
      statusTier: 'Aggregator',
      checkoutMode: 'Aggregator redirect',
      rateCode: cat !== 'any' ? `Filtered: ${cat}` : 'All car classes',
      url: kayakUrl,
      cliCmd: buildBookPrepCommand('kayak', trip)
    },
    {
      provider: 'EconomyCarRentals',
      id: 'economycarrentals',
      isStatus: false,
      statusTier: 'Broker',
      checkoutMode: 'Broker checkout',
      rateCode: 'Club Economy',
      url: 'https://www.economycarrentals.com/en-us',
      cliCmd: buildBookPrepCommand('economycarrentals', trip)
    }
  ];

  return rows;
}

function buildBookPrepCommand(providerId, trip) {
  const catFlag = trip.category && trip.category !== 'any' ? ` --category ${trip.category}` : '';
  return `uncounter book-prep ${providerId} --location ${trip.location.code} --pickup "${trip.pickup.human}" --return "${trip.dropoff.human}"${catFlag}`;
}
