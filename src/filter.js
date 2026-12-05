const CATEGORY_RULES = {
  pickup: {
    label: 'Pickup Truck',
    carTypes: ['pickuptruck', 'specialpickuptruck', 'truck', 'pickup'],
    acrissRegex: /^.[PQZ]..$/i,
    modelRegex: /\b(pickup|truck|navara|frontier|hilux|tacoma|tundra|colorado|montana|ranger|amarok|d-max|dmax|wingle|gladiator|f-150|f150|ram\s*1500|l200|triton|saveiro|strada|oroch|maverick|ridgeline|titan)\b/i
  },
  suv: {
    label: 'SUV / 4x4',
    carTypes: ['suv', 'compactsuv', 'standardsuv', 'fullsizesuv', 'premiumsuv', 'luxurysuv', 'openairallterrain', 'specialsuv'],
    acrissRegex: /^.[FGJ]..$/i,
    modelRegex: /\b(suv|4x4|jeep|wrangler|jimny|terios|vitara|venue|kicks|rogue|rav4|cr-v|crv|escape|explorer|tahoe|suburban|santa\s*fe|tucson|sportage|sorento|q3|q5|x3|x5|defender|bronco|emkoo|gs8|duster|prado|fortuner|4runner)\b/i
  },
  '4x4': {
    label: '4x4 / Off-Road / Pickup',
    carTypes: ['pickuptruck', 'specialpickuptruck', 'openairallterrain', 'suv', 'compactsuv', 'standardsuv', 'fullsizesuv', 'premiumsuv'],
    acrissRegex: /^.[FGJPQZ]..$/i,
    modelRegex: /\b(4x4|awd|4wd|jeep|wrangler|jimny|terios|vitara|pickup|truck|navara|frontier|hilux|tacoma|colorado|montana|ranger|amarok|d-max|wingle|defender|bronco|land\s*cruiser|prado|fortuner)\b/i
  },
  van: {
    label: 'Van / Minivan',
    carTypes: ['van', 'passengervan', 'minivan', 'cargovan'],
    acrissRegex: /^.[MV]..$/i,
    modelRegex: /\b(van|minivan|h-1|h1|staria|carnival|odyssey|sienna|pacifica|voyager|vito|v-class|transporter|caravelle|multivan|traveller|proace)\b/i
  },
  convertible: {
    label: 'Convertible / Open-Air',
    carTypes: ['convertible', 'openairallterrain'],
    acrissRegex: /^.[TE]..$/i,
    modelRegex: /\b(convertible|cabrio|cabriolet|mustang|wrangler|mini\s*cooper\s*conv|z4|boxster|mx-5|miata)\b/i
  },
  economy: {
    label: 'Economy / Mini / Compact',
    carTypes: ['mini', 'economy', 'compact'],
    acrissRegex: /^[MECD].../i,
    modelRegex: /\b(mini|economy|compact|i10|picanto|spark|yaris|polo|rio|aveo|mirage|march|micra|aygo|up!|panda|500|clio|fiesta|corsa)\b/i
  },
  sedan: {
    label: 'Sedan / Standard / Full-size',
    carTypes: ['intermediate', 'standard', 'fullsize', 'sedan'],
    acrissRegex: /^[ISFR].../i,
    modelRegex: /\b(sedan|elantra|corolla|civic|jetta|virtus|accord|camry|altima|malibu|sonata|optima|k5|mazda3|octavia|passat)\b/i
  },
  luxury: {
    label: 'Luxury / Premium',
    carTypes: ['luxury', 'premium', 'premiumsuv', 'luxurysuv'],
    acrissRegex: /^[PLUW].../i,
    modelRegex: /\b(luxury|premium|audi|bmw|mercedes|lexus|porsche|range\s*rover|cadillac|volvo)\b/i
  }
};

export function normalizeCategoryInput(raw) {
  const s = String(raw || 'any').trim().toLowerCase();
  if (!s || s === 'all' || s === 'any') return 'any';
  if (s.includes('pickup') || s.includes('truck')) return 'pickup';
  if (s.includes('4x4') || s.includes('jeep') || s.includes('offroad') || s.includes('off-road')) return '4x4';
  if (s.includes('suv')) return 'suv';
  if (s.includes('van') || s.includes('minivan')) return 'van';
  if (s.includes('conv') || s.includes('cabrio') || s.includes('open')) return 'convertible';
  if (s.includes('econ') || s.includes('small') || s.includes('mini') || s.includes('cheap')) return 'economy';
  if (s.includes('sedan') || s.includes('mid') || s.includes('standard')) return 'sedan';
  if (s.includes('lux') || s.includes('prem')) return 'luxury';
  return s;
}

export function matchesCategory(offer, categoryInput) {
  const cat = normalizeCategoryInput(categoryInput);
  if (cat === 'any') return true;

  const rule = CATEGORY_RULES[cat];
  const carTypeNorm = String(offer.carType || offer.category || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const textBlob = `${offer.vehicle || ''} ${offer.category || ''} ${offer.carType || ''} ${offer.subline || ''}`;
  const acriss = String(offer.acrissCode || '').replace(/[^A-Z]/gi, '');

  if (rule) {
    if (rule.carTypes.includes(carTypeNorm)) return true;
    if (acriss && rule.acrissRegex && rule.acrissRegex.test(acriss)) return true;
    if (rule.modelRegex && rule.modelRegex.test(textBlob)) return true;
    return false;
  }

  // Fallback substring match for custom keyword (e.g., "wrangler", "hilux", "jimny")
  return textBlob.toLowerCase().includes(cat);
}

/**
 * Filter and sort normalized offers.
 * If a specific category like "pickup" has very few exact matches, we can optionally include
 * close rugged alternatives (like 4x4/SUVs) marked with `isAlternativeCategory: true`.
 */
export function filterAndRankOffers(offers, options = {}) {
  const category = normalizeCategoryInput(options.category || 'any');
  const includeAlternatives = options.includeAlternatives !== false;
  const maxResults = Number(options.limit || 25);

  const exactMatches = [];
  const closeAlternatives = [];

  for (const offer of offers) {
    if (options.agency) {
      const agFilter = options.agency.toLowerCase();
      if (!String(offer.agencyName || offer.agencyCode || '').toLowerCase().includes(agFilter)) {
        continue;
      }
    }
    if (options.maxPrice && offer.totalPrice > Number(options.maxPrice)) {
      continue;
    }

    if (matchesCategory(offer, category)) {
      exactMatches.push({ ...offer, isExactCategoryMatch: true });
    } else if (
      includeAlternatives &&
      category === 'pickup' &&
      (matchesCategory(offer, '4x4') || matchesCategory(offer, 'suv'))
    ) {
      closeAlternatives.push({
        ...offer,
        isExactCategoryMatch: false,
        note: offer.note ? `${offer.note} | Rugged SUV/4x4 alternative` : 'Rugged SUV/4x4 alternative'
      });
    }
  }

  const sortFn = (a, b) => {
    if (options.sort === 'status') {
      if (a.isStatusAgency !== b.isStatusAgency) return a.isStatusAgency ? -1 : 1;
    }
    return (a.totalPrice || Infinity) - (b.totalPrice || Infinity);
  };

  exactMatches.sort(sortFn);
  closeAlternatives.sort(sortFn);

  return {
    category,
    categoryLabel: CATEGORY_RULES[category]?.label || (category === 'any' ? 'All Vehicles' : category),
    exactCount: exactMatches.length,
    exactMatches: exactMatches.slice(0, maxResults),
    alternatives: exactMatches.length < 5 ? closeAlternatives.slice(0, Math.max(0, 8 - exactMatches.length)) : []
  };
}
