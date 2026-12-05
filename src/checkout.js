import {
  resolveAvisAwd,
  resolveEuropcarContractId,
  resolveFlyingBlueTier,
  resolveHertzCdp
} from './config.js';
import { buildDirectLinks } from './providers/direct-links.js';

/**
 * Build a zero-password Human-in-the-Loop Checkout Playbook for client browser automation
 * (Antigravity built-in browser, Playwright MCP, Chrome DevTools MCP) or 1-click manual booking.
 */
export function buildCheckoutPlaybook(providerId, trip, config) {
  const target = String(providerId || '').toLowerCase();
  const links = buildDirectLinks(trip, config);
  const link = links.find(l => l.id === target || l.provider.toLowerCase().includes(target)) || links[0];

  const fbTier = resolveFlyingBlueTier(config);
  const avisAwd = resolveAvisAwd(config);
  const europcarContract = resolveEuropcarContractId(config);
  const hertzCdp = resolveHertzCdp(config);
  const driver = config.driver || {};

  const isAnonymousPartner = target === 'avis-fb' || target === 'europcar-fb';
  const requiresLoginForBenefits = target === 'sixt' || target === 'europcar' || target === 'hertz' || target === 'avis';

  const codesToApply = [];
  if (target === 'avis' || target === 'avis-fb') {
    if (avisAwd) codesToApply.push({ field: 'AWD / Discount Code', value: avisAwd });
    if (config.loyalty?.avis?.wizardNumber) codesToApply.push({ field: 'Avis Preferred / Wizard ID', value: config.loyalty.avis.wizardNumber });
    if (config.loyalty?.avis?.couponCode) codesToApply.push({ field: 'Coupon Code', value: config.loyalty.avis.couponCode });
    if (fbTier) codesToApply.push({ field: 'Flying Blue Tier', value: fbTier.label });
    if (config.loyalty?.flyingBlue?.memberNumber) codesToApply.push({ field: 'Flying Blue Number', value: config.loyalty.flyingBlue.memberNumber });
  } else if (target === 'europcar' || target === 'europcar-fb') {
    if (europcarContract) codesToApply.push({ field: 'Europcar Contract ID', value: europcarContract });
    if (fbTier) codesToApply.push({ field: 'Flying Blue Membership Level', value: fbTier.label });
    if (config.loyalty?.europcar?.driverId) codesToApply.push({ field: 'Europcar Driver ID', value: config.loyalty.europcar.driverId });
    if (config.loyalty?.europcar?.promoCode) codesToApply.push({ field: 'Promo Code', value: config.loyalty.europcar.promoCode });
    if (config.loyalty?.flyingBlue?.memberNumber) codesToApply.push({ field: 'Flying Blue Number (for miles)', value: config.loyalty.flyingBlue.memberNumber });
  } else if (target === 'hertz') {
    if (hertzCdp) codesToApply.push({ field: 'Hertz CDP', value: hertzCdp });
    if (config.loyalty?.hertz?.pc) codesToApply.push({ field: 'Promotional Coupon (PC)', value: config.loyalty.hertz.pc });
    if (config.loyalty?.hertz?.rq) codesToApply.push({ field: 'Rate Code (RQ)', value: config.loyalty.hertz.rq });
    if (config.loyalty?.hertz?.memberNumber) codesToApply.push({ field: 'Gold Plus Rewards #', value: config.loyalty.hertz.memberNumber });
  } else if (target === 'sixt') {
    if (config.loyalty?.sixt?.statusTier) codesToApply.push({ field: 'Sixt Status Tier (requires login / Sixt app for SIXT ONE discount)', value: config.loyalty.sixt.statusTier });
    if (config.loyalty?.sixt?.corporateCustomerNumber) codesToApply.push({ field: 'Sixt Corporate Number (CDN)', value: config.loyalty.sixt.corporateCustomerNumber });
  }

  const steps = [
    `1. Open ${link.url} in the client's visible browser (Antigravity Browser / Playwright MCP / Chrome DevTools MCP).`,
    requiresLoginForBenefits
      ? `2. AUTH PAUSE (Required for member rates/benefits): If not signed in on ${link.provider}, pause and ask the user to log in directly in the browser window (NEVER ask for passwords in chat). Resume only after the user confirms they are logged in.`
      : `2. ANONYMOUS PARTNER / BROKER FLOW: No account login required. Apply the non-secret loyalty/discount codes below directly on the page so tier discounts, miles, and skip-the-counter benefits still apply.`,
    `3. Verify exact rental window: Pick-up ${trip.pickup.human} (${trip.location.code}) -> Return ${trip.dropoff.human} (${trip.returnLocation.code}), Residence Country: ${config.defaults?.residenceCountry || 'NL'}, Currency: ${trip.currency}.`,
    codesToApply.length > 0
      ? `4. Apply loyalty & discount fields: ${codesToApply.map(c => `${c.field} = ${c.value}`).join(' | ')}.`
      : `4. No custom discount codes configured for ${link.provider} — verify standard / member rate.`,
    driver.insuranceCard
      ? `5. Insurance / CDW Check: User holds "${driver.insuranceCard}". Decline unnecessary counter CDW upsells unless unpaved/off-road coverage is needed or local law requires it.`
      : `5. Insurance / CDW Check: Inspect whether CDW / Theft Protection is included and show the excess/deductible clearly to the user.`,
    `6. Fill non-secret driver fields (name, flight number if known) and advance to the final review/payment screen.`,
    `7. HARD PAYMENT STOP: Stop BEFORE entering payment card details or clicking Confirm/Pay. Present the final vehicle, total price, cancellation terms, CDW status, and let the user complete payment themselves.`
  ];

  return {
    provider: link.provider,
    providerId: link.id,
    checkoutMode: isAnonymousPartner ? 'anonymous-partner-portal' : (requiresLoginForBenefits ? 'logged-in-member-portal' : 'broker-checkout'),
    bookingUrl: link.url,
    trip: {
      location: trip.location.code,
      returnLocation: trip.returnLocation.code,
      pickup: trip.pickup.human,
      dropoff: trip.dropoff.human,
      rentalDays: trip.rentalDays,
      spilloverMinutes: trip.spilloverMinutes || 0,
      currency: trip.currency,
      residenceCountry: config.defaults?.residenceCountry || 'NL'
    },
    codesToApply,
    driverNonSecret: {
      firstName: driver.firstName || null,
      lastName: driver.lastName || null,
      insuranceCard: driver.insuranceCard || null
    },
    steps
  };
}
