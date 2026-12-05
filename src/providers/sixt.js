import crypto from 'node:crypto';
import { getStatusAgencyInfo } from '../config.js';

const SIXT_GRPC_BASE = 'https://grpc-prod.orange.sixt.com';

async function suggestSixtBranch(query, userProfileId = '') {
  const sessionId = crypto.randomUUID();
  const res = await fetch(`${SIXT_GRPC_BASE}/com.sixt.service.rent_booking.api.SearchService/SuggestLocations`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      query,
      auto_complete_session_id: sessionId,
      vehicle_type: '1',
      user_profile_id: userProfileId || '',
      location_purpose: 1
    })
  });
  if (!res.ok) {
    throw new Error(`Sixt SuggestLocations HTTP ${res.status}`);
  }
  const data = await res.json();
  const suggestions = data.suggestions || [];
  // Prefer an airport branch that is an actual Sixt branch
  const branchSug = suggestions.find(s => s.location?.is_sixt_branch && String(s.location?.location_id || '').startsWith('BRANCH:'))
    || suggestions[0];
  if (!branchSug?.location) {
    return null;
  }
  return {
    sessionId,
    location: branchSug.location
  };
}

async function selectSixtLocation(sessionId, locationId, userProfileId = '') {
  const res = await fetch(`${SIXT_GRPC_BASE}/com.sixt.service.rent_booking.api.SearchService/SelectLocation`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      user_profile_id: userProfileId || '',
      location_purpose: 1,
      vehicle_type: 1,
      auto_complete_session_id: sessionId,
      location_id: locationId
    })
  });
  if (!res.ok) {
    throw new Error(`Sixt SelectLocation HTTP ${res.status}`);
  }
  return res.json();
}

/**
 * Search Sixt directly via Sixt's gRPC-Web JSON API.
 */
export async function searchSixtDirect(trip, config) {
  const sixtCfg = config.loyalty?.sixt || {};
  const userProfileId = sixtCfg.userProfileId || '';
  const corporateCustomerNumber = sixtCfg.corporateCustomerNumber || '';

  const pickupQuery = trip.location.sixtQuery || trip.location.code;
  const sug = await suggestSixtBranch(pickupQuery, userProfileId);

  if (!sug || !sug.location.is_sixt_branch || !String(sug.location.location_id || '').startsWith('BRANCH:')) {
    return {
      provider: 'Sixt Direct',
      status: 'no_branch',
      message: `Sixt does not operate a direct rental branch at ${trip.location.name} (${trip.location.code}).`,
      offers: []
    };
  }

  // Guard againstBON -> Bonn Germany mismatch
  if (trip.location.code === 'BON' && sug.location.branch?.country_code === 'DE') {
    return {
      provider: 'Sixt Direct',
      status: 'no_branch',
      message: `Sixt does not operate a branch on Bonaire (BON).`,
      offers: []
    };
  }

  const pickupSel = await selectSixtLocation(sug.sessionId, sug.location.location_id, userProfileId);
  let returnSelectionId = pickupSel.location_selection_id;

  if (trip.returnLocation.code !== trip.location.code) {
    const retSug = await suggestSixtBranch(trip.returnLocation.sixtQuery || trip.returnLocation.code, userProfileId);
    if (retSug?.location?.location_id) {
      const retSel = await selectSixtLocation(retSug.sessionId, retSug.location.location_id, userProfileId);
      returnSelectionId = retSel.location_selection_id;
    }
  }

  const tripSpec = {
    pickup_location_selection_id: pickupSel.location_selection_id,
    return_location_selection_id: returnSelectionId,
    pickup_datetime: { value: trip.pickup.isoSeconds },
    return_datetime: { value: trip.dropoff.isoSeconds },
    vehicle_type: 1,
    driver_age: trip.driverAge || 35,
    point_of_sale: config.defaults?.pointOfSale || config.defaults?.residenceCountry || 'NL',
    residence_country_code: config.defaults?.residenceCountry || 'NL'
  };
  if (userProfileId) tripSpec.user_profile_id = userProfileId;
  if (corporateCustomerNumber) tripSpec.corporate_customer_number = corporateCustomerNumber;

  const offerRes = await fetch(`${SIXT_GRPC_BASE}/com.sixt.service.rent_booking.BookingService/GetOfferRecommendationsV2`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      offer_matrix_id: crypto.randomUUID(),
      trip_spec: tripSpec,
      currency: trip.currency || 'EUR'
    })
  });

  const data = await offerRes.json();
  if (!offerRes.ok || !Array.isArray(data.offers)) {
    return {
      provider: 'Sixt Direct',
      status: 'no_offers',
      branchTitle: sug.location.title,
      message: data.details?.[0]?.message || data.message || `No Sixt vehicles available for ${trip.pickup.human} -> ${trip.dropoff.human}`,
      offers: []
    };
  }

  const statusInfo = getStatusAgencyInfo('sixt', config);
  const sixtTier = String(statusInfo.tier || '').toLowerCase();
  const sixtOneDiscountPct = sixtTier.includes('diamond') ? 0.15
    : (sixtTier.includes('platinum') || sixtTier.includes('gold')) ? 0.10
    : 0;
  const offers = data.offers.map(o => {
    const info = o.car_info || {};
    const plan = o.mileage_plans?.[0];
    const totalVal = plan?.total_amount?.gross?.value ?? plan?.total_amount?.display_amount?.value ?? 0;
    const currency = plan?.total_amount?.gross?.currency_code || data.currency || trip.currency || 'EUR';
    const days = Math.max(1, Number(o.calculated_rental_days || trip.rentalDays || 1));
    const dailyVal = Math.round((totalVal / days) * 100) / 100;
    const acriss = o.offer_acriss_code || String(info.acriss_codes || '').replace(/[\[\]]/g, '');
    const trans = String(info.transmission_type || '').includes('AUTOMATIC') ? 'Automatic' : 'Manual';
    const curSym = currency === 'EUR' ? '€' : currency === 'USD' ? '$' : `${currency} `;
    const estMemberTotal = sixtOneDiscountPct > 0 ? Math.round(totalVal * (1 - sixtOneDiscountPct)) : null;
    const appSteerNote = estMemberTotal
      ? `Check logged-in Sixt app (~${curSym}${estMemberTotal} est. w/ ${statusInfo.tier} -${Math.round(sixtOneDiscountPct * 100)}% SIXT ONE)`
      : 'Flex / Prepaid options on Sixt';

    return {
      source: 'Sixt Direct API',
      agencyCode: 'sixt',
      agencyName: 'Sixt',
      isStatusAgency: true,
      statusTier: statusInfo.tier,
      rateCode: statusInfo.rateCode,
      rateCodeApplied: corporateCustomerNumber ? `CDN:${corporateCustomerNumber}` : ( data.is_real_corporate_customer ? 'Corporate Rate' : 'Sixt Direct' ),
      bookingProvider: 'Sixt.com (Direct)',
      vehicle: info.title || 'Sixt Vehicle',
      category: info.group_type || info.body_style || 'Car',
      carType: (info.group_type || info.body_style || '').toLowerCase(),
      subline: info.subline || '',
      acrissCode: acriss,
      transmission: trans,
      passengers: info.passengers_count || null,
      bags: info.bags_count || null,
      mileage: o.mileage_included_formatted || 'Unlimited',
      cancellation: appSteerNote,
      dailyPrice: dailyVal,
      totalPrice: Number(totalVal.toFixed(2)),
      currency,
      branchName: sug.location.title,
      bookingUrl: `https://www.sixt.com/`
    };
  });

  return {
    provider: 'Sixt Direct',
    status: 'ok',
    branchTitle: sug.location.title,
    offers
  };
}
