export function formatCurrency(amount, currency = 'EUR') {
  if (amount === undefined || amount === null || Number.isNaN(Number(amount))) return 'N/A';
  const sym = currency === 'EUR' ? '€' : currency === 'USD' ? '$' : currency === 'GBP' ? '£' : `${currency} `;
  return `${sym}${Math.round(Number(amount))}`;
}

function formatAgencyBadge(offer) {
  if (!offer.isStatusAgency) return offer.agencyName;
  const details = [offer.statusTier, offer.rateCode].filter(Boolean).join(' · ');
  return details
    ? `★ **${offer.agencyName}** (${details})`
    : `★ **${offer.agencyName}**`;
}

export function formatSearchReport(result) {
  const { trip, ranked, directLinks, providerDiagnostics, loyaltyConfigured } = result;
  const lines = [];

  lines.push(`# Car Rental Search: ${trip.location.name} (${trip.location.code})`);
  lines.push('');
  lines.push(`- **Pick-up**: \`${trip.pickup.human}\` (${trip.location.code})`);
  lines.push(`- **Drop-off**: \`${trip.dropoff.human}\` (${trip.returnLocation.code})`);
  lines.push(`- **Duration**: ${trip.rentalDays} billed day${trip.rentalDays === 1 ? '' : 's'} | **Target Category**: ${ranked.categoryLabel} | **Currency**: ${trip.currency}`);

  if (trip.spilloverMinutes > 0 && trip.spilloverMinutes <= 240 && trip.full24hDays >= 1) {
    const h = Math.floor(trip.spilloverMinutes / 60);
    const m = trip.spilloverMinutes % 60;
    const hm = `${h > 0 ? `${h}h` : ''}${m > 0 ? ` ${m}m` : ''}`.trim();
    lines.push(`- **24-Hour Clock Spillover Alert**: Drop-off (\`${trip.dropoff.time}\`) is **+${hm}** past pick-up (\`${trip.pickup.time}\`), triggering extra-hour charges or day #${trip.rentalDays} (${trip.full24hDays}d + ${hm}). Matching return ≤ \`${trip.pickup.time}\` saves ~1 rental day.`);
  }

  if (trip.flightNotes) {
    const parts = [];
    if (trip.flightNotes.arrivalFlightTime) {
      parts.push(`Arrival \`${trip.flightNotes.arrivalFlightTime}\` + ${trip.flightNotes.afterArrivalMinutes}m buffer → Pick-up \`${trip.pickup.time}\``);
    }
    if (trip.flightNotes.departureFlightTime) {
      parts.push(`Departure \`${trip.flightNotes.departureFlightTime}\` - ${trip.flightNotes.beforeDepartureMinutes}m buffer → Return \`${trip.dropoff.time}\``);
    }
    if (parts.length > 0) {
      lines.push(`- **Flight Buffer Math**: ${parts.join(' | ')}`);
    }
  }

  if (loyaltyConfigured === false) {
    lines.push(`- **Tip (Public Rates Only)**: No loyalty tiers or discount codes are saved in \`~/.uncounter/config.json\` yet. Set your Flying Blue tier, Avis AWD, Hertz CDP, Europcar Contract ID, or Sixt tier via \`uncounter config set\` to unlock member/partner comparisons.`);
  }
  lines.push('');

  if (ranked.exactMatches.length > 0) {
    lines.push(`## Matching Options (${ranked.exactMatches.length} of ${ranked.exactCount} ${ranked.categoryLabel} offers)`);
    lines.push('');
    lines.push('| # | Vehicle (or similar) | Category | Rental Agency & Loyalty | Via | /Day | Total | Policies & CDW | Link |');
    lines.push('|---:|---|---|---|---|---:|---:|---|---|');

    ranked.exactMatches.forEach((o, idx) => {
      const statusBadge = formatAgencyBadge(o);
      const dayStr = formatCurrency(o.dailyPrice, o.currency);
      const totalStr = `**${formatCurrency(o.totalPrice, o.currency)}**`;
      const policies = [o.transmission, o.mileage, o.cancellation].filter(Boolean).join(' · ');
      const link = `[Book](${o.bookingUrl})`;
      lines.push(`| ${idx + 1} | **${o.vehicle}** | ${o.category} | ${statusBadge} | ${o.bookingProvider} | ${dayStr} | ${totalStr} | ${policies} | ${link} |`);
    });
    lines.push('');
  } else {
    lines.push(`## No Exact "${ranked.categoryLabel}" Matches Found in Instant Feed`);
    lines.push('');
  }

  if (ranked.alternatives && ranked.alternatives.length > 0) {
    lines.push(`## Close Rugged Alternatives (SUV / 4x4)`);
    lines.push('');
    lines.push('| # | Vehicle (or similar) | Category | Rental Agency & Loyalty | Via | /Day | Total | Link |');
    lines.push('|---:|---|---|---|---|---:|---:|---|');
    ranked.alternatives.forEach((o, idx) => {
      const statusBadge = formatAgencyBadge(o);
      const dayStr = formatCurrency(o.dailyPrice, o.currency);
      const totalStr = `**${formatCurrency(o.totalPrice, o.currency)}**`;
      lines.push(`| ${idx + 1} | **${o.vehicle}** | ${o.category} | ${statusBadge} | ${o.bookingProvider} | ${dayStr} | ${totalStr} | [Book](${o.bookingUrl}) |`);
    });
    lines.push('');
  }

  lines.push(`## Direct Loyalty Portals & Client-Browser Checkout Handoff`);
  lines.push('');
  lines.push('| Provider | Status / Rate Code | Checkout Mode | Link | Client-Browser Playbook |');
  lines.push('|---|---|---|---|---|');
  for (const dl of directLinks) {
    const badge = dl.isStatus ? `★ **${dl.provider}** (${dl.statusTier})` : dl.provider;
    lines.push(`| ${badge} | ${dl.rateCode} | ${dl.checkoutMode} | [Open](${dl.url}) | \`${dl.cliCmd}\` |`);
  }
  lines.push('');

  if (providerDiagnostics?.length) {
    lines.push(`### Provider Notes`);
    for (const d of providerDiagnostics) {
      lines.push(`- **${d.provider}**: ${d.message}`);
    }
    lines.push('');
  }

  return lines.join('\n');
}
