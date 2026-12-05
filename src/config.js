import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

const LEGACY_APP_DIR = path.join(os.homedir(), '.car-rental-agent');
export const APP_DIR = process.env.UNCOUNTER_HOME || process.env.CAR_RENTAL_AGENT_HOME || path.join(os.homedir(), '.uncounter');
export const CONFIG_PATH = path.join(APP_DIR, 'config.json');

/**
 * Official public Flying Blue partner mappings (no passwords required):
 * - Avis × Flying Blue: https://one.avisworld.com/en_GB/Avis-FlyingBlue/
 * - Europcar × Flying Blue: https://www.europcar.com/en-us/p/europcar-partner/flying-blue
 * - Hertz × Flying Blue: public Flying Blue CDP 629733
 */
export const FLYING_BLUE_TIERS = {
  explorer: {
    label: 'Flying Blue Explorer',
    avisAwd: 'F982700',
    europcarContract: '41276216',
    europcarDiscountPct: 10,
    hertzCdp: '629733'
  },
  silver: {
    label: 'Flying Blue Silver',
    avisAwd: 'F982800',
    europcarContract: '41276216',
    europcarDiscountPct: 15,
    hertzCdp: '629733'
  },
  gold: {
    label: 'Flying Blue Gold',
    avisAwd: 'F982900',
    europcarContract: '41276216',
    europcarDiscountPct: 15,
    hertzCdp: '629733'
  },
  platinum: {
    label: 'Flying Blue Platinum',
    avisAwd: 'F983000',
    europcarContract: '41276216',
    europcarDiscountPct: 15,
    hertzCdp: '629733'
  },
  ultimate: {
    label: 'Flying Blue Ultimate',
    avisAwd: 'F983000',
    europcarContract: '41276216',
    europcarDiscountPct: 20,
    hertzCdp: '629733'
  }
};

export function resolveFlyingBlueTier(cfg = loadConfig()) {
  const raw = String(cfg?.loyalty?.flyingBlue?.tier || '').trim().toLowerCase();
  return FLYING_BLUE_TIERS[raw] || null;
}

export function resolveAvisAwd(cfg = loadConfig()) {
  if (cfg?.loyalty?.avis?.awd) return cfg.loyalty.avis.awd;
  const fb = resolveFlyingBlueTier(cfg);
  return fb ? fb.avisAwd : '';
}

export function resolveEuropcarContractId(cfg = loadConfig()) {
  if (cfg?.loyalty?.europcar?.contractId) return cfg.loyalty.europcar.contractId;
  const fb = resolveFlyingBlueTier(cfg);
  return fb ? fb.europcarContract : '';
}

export function resolveHertzCdp(cfg = loadConfig()) {
  if (cfg?.loyalty?.hertz?.cdp) return cfg.loyalty.hertz.cdp;
  const fb = resolveFlyingBlueTier(cfg);
  return fb ? fb.hertzCdp : '';
}

export const DEFAULT_CONFIG = {
  defaults: {
    currency: 'EUR',
    driverAge: 35,
    residenceCountry: 'NL',
    pointOfSale: 'NL',
    afterArrivalMinutes: 45,
    beforeDepartureMinutes: 120,
    preferStatusAgencies: true
  },
  driver: {
    firstName: '',
    lastName: '',
    insuranceCard: '' // e.g. "Amex Flying Blue Platinum (NL)" (note only, NEVER card numbers!)
  },
  loyalty: {
    flyingBlue: {
      tier: '', // 'explorer' | 'silver' | 'gold' | 'platinum' | 'ultimate'
      memberNumber: '' // optional, for earning miles on anonymous partner portals
    },
    sixt: {
      enabled: true,
      statusTier: '', // e.g. 'Gold' | 'Platinum' | 'Diamond'
      corporateCustomerNumber: '',
      userProfileId: '',
      partnerUrl: ''
    },
    avis: {
      enabled: true,
      statusTier: '', // e.g. 'Preferred' | 'Preferred Plus' | 'President\'s Club'
      wizardNumber: '', // Avis Preferred / Wizard ID (non-secret, used on partner portals)
      awd: '', // Avis Worldwide Discount code
      couponCode: '',
      partnerUrl: 'https://one.avisworld.com/en_GB/Avis-FlyingBlue/'
    },
    hertz: {
      enabled: true,
      statusTier: '', // e.g. 'Gold Plus Rewards' | 'Five Star' | 'President\'s Circle'
      memberNumber: '',
      cdp: '', // Counter Discount Program code (corporate / Amex / Flying Blue)
      pc: '', // Promotional Coupon
      rq: '', // Rate Code
      partnerUrl: ''
    },
    europcar: {
      enabled: true,
      statusTier: '', // e.g. 'Privilege Club' | 'Privilege Executive' | 'Privilege Elite'
      driverId: '', // Europcar Driver ID (non-secret, speeds up checkout)
      contractId: '', // Corporate or partner Contract ID (Flying Blue default: 41276216)
      promoCode: '',
      partnerUrl: 'https://www.europcar.com/en-us/p/europcar-partner/flying-blue'
    }
  }
};

export function ensureAppDirs() {
  fs.mkdirSync(APP_DIR, { recursive: true, mode: 0o700 });
}

function deepMerge(target, source) {
  const out = { ...target };
  for (const [k, v] of Object.entries(source || {})) {
    if (v && typeof v === 'object' && !Array.isArray(v) && typeof out[k] === 'object' && out[k] !== null) {
      out[k] = deepMerge(out[k], v);
    } else {
      out[k] = v;
    }
  }
  return out;
}

export function loadConfig() {
  ensureAppDirs();
  if (!fs.existsSync(CONFIG_PATH)) {
    const legacyCfgPath = path.join(LEGACY_APP_DIR, 'config.json');
    if (fs.existsSync(legacyCfgPath)) {
      fs.copyFileSync(legacyCfgPath, CONFIG_PATH);
      fs.chmodSync(CONFIG_PATH, 0o600);
    } else {
      fs.writeFileSync(CONFIG_PATH, JSON.stringify(DEFAULT_CONFIG, null, 2) + '\n', { encoding: 'utf8', mode: 0o600 });
      return structuredClone(DEFAULT_CONFIG);
    }
  }
  try {
    const raw = JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8'));
    return deepMerge(DEFAULT_CONFIG, raw);
  } catch {
    return structuredClone(DEFAULT_CONFIG);
  }
}

export function saveConfig(cfg) {
  ensureAppDirs();
  fs.writeFileSync(CONFIG_PATH, JSON.stringify(cfg, null, 2) + '\n', { encoding: 'utf8', mode: 0o600 });
}

export function setConfigValue(dotKey, rawValue) {
  const cfg = loadConfig();
  const parts = dotKey.split('.');
  let cur = cfg;
  for (let i = 0; i < parts.length - 1; i++) {
    const p = parts[i];
    if (typeof cur[p] !== 'object' || cur[p] === null) {
      cur[p] = {};
    }
    cur = cur[p];
  }
  const last = parts[parts.length - 1];
  let parsed = rawValue;
  if (rawValue === 'true') parsed = true;
  else if (rawValue === 'false') parsed = false;
  else if (/^\d+$/.test(rawValue) && !/awd|cdp|wizard|Number|Id|Code|contract/i.test(last)) {
    parsed = Number(rawValue);
  }
  cur[last] = parsed;
  saveConfig(cfg);
  return cfg;
}

export function hasAnyLoyaltyConfigured(cfg = loadConfig()) {
  const l = cfg.loyalty || {};
  return Boolean(
    l.flyingBlue?.tier ||
    l.avis?.awd || l.avis?.wizardNumber || l.avis?.statusTier ||
    l.sixt?.statusTier || l.sixt?.corporateCustomerNumber ||
    l.europcar?.contractId || l.europcar?.driverId || l.europcar?.statusTier ||
    l.hertz?.cdp || l.hertz?.memberNumber || l.hertz?.statusTier
  );
}

export function getStatusAgencyInfo(agencyCode, cfg = loadConfig()) {
  const norm = String(agencyCode || '').toLowerCase();
  const fb = resolveFlyingBlueTier(cfg);

  if (norm.includes('sixt')) {
    const s = cfg.loyalty?.sixt || {};
    const isStatus = Boolean(s.statusTier || s.corporateCustomerNumber);
    return {
      isStatusAgency: isStatus,
      agencyName: 'Sixt',
      tier: s.statusTier || null,
      rateCode: s.corporateCustomerNumber ? `CDN:${s.corporateCustomerNumber}` : null
    };
  }
  if (norm.includes('avis')) {
    const a = cfg.loyalty?.avis || {};
    const resolvedAwd = resolveAvisAwd(cfg);
    const codes = [
      resolvedAwd ? `AWD:${resolvedAwd}` : null,
      a.wizardNumber ? `Pref:${a.wizardNumber}` : null
    ].filter(Boolean).join(' ');
    const isStatus = Boolean(a.statusTier || resolvedAwd || a.wizardNumber);
    return {
      isStatusAgency: isStatus,
      agencyName: 'Avis',
      tier: a.statusTier || fb?.label || null,
      rateCode: codes || null
    };
  }
  if (norm.includes('hertz')) {
    const h = cfg.loyalty?.hertz || {};
    const resolvedCdp = resolveHertzCdp(cfg);
    const codes = [
      resolvedCdp ? `CDP:${resolvedCdp}` : null,
      h.pc ? `PC:${h.pc}` : null,
      h.rq ? `RQ:${h.rq}` : null
    ].filter(Boolean).join(' ');
    const isStatus = Boolean(h.statusTier || resolvedCdp || h.memberNumber);
    return {
      isStatusAgency: isStatus,
      agencyName: 'Hertz',
      tier: h.statusTier || (fb ? fb.label : null),
      rateCode: codes || null
    };
  }
  if (norm.includes('europcar') || norm.includes('keddy')) {
    const e = cfg.loyalty?.europcar || {};
    const resolvedContract = resolveEuropcarContractId(cfg);
    const isStatus = Boolean(e.statusTier || resolvedContract || e.driverId || fb);
    return {
      isStatusAgency: isStatus,
      agencyName: norm.includes('keddy') ? 'Keddy (Europcar)' : 'Europcar',
      tier: e.statusTier || (fb ? fb.label : null),
      rateCode: resolvedContract ? `Contract:${resolvedContract}` : (fb ? `Flying Blue -${fb.europcarDiscountPct}%` : null)
    };
  }
  return {
    isStatusAgency: false,
    agencyName: agencyCode || 'Unknown',
    tier: null,
    rateCode: null
  };
}
