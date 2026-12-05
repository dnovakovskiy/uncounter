#!/usr/bin/env node
import fs from 'node:fs';
import {
  CONFIG_PATH,
  loadConfig,
  setConfigValue,
  hasAnyLoyaltyConfigured
} from '../src/config.js';
import {
  runRentalSearch,
  recheckSavedTrips,
  buildTripSpec,
  buildCheckoutPlaybook
} from '../src/index.js';
import {
  TRIPS_PATH,
  loadTrips,
  addOrUpdateTrip,
  removeTrip
} from '../src/trips.js';

function parseArgs(argv) {
  const positional = [];
  const flags = {};
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg.startsWith('--')) {
      const eqIdx = arg.indexOf('=');
      if (eqIdx !== -1) {
        const k = arg.slice(2, eqIdx);
        flags[toCamel(k)] = arg.slice(eqIdx + 1);
      } else {
        const k = toCamel(arg.slice(2));
        const next = argv[i + 1];
        if (next !== undefined && !next.startsWith('--')) {
          flags[k] = next;
          i++;
        } else {
          flags[k] = true;
        }
      }
    } else if (arg === '-l' && argv[i + 1]) {
      flags.location = argv[++i];
    } else if (arg === '-c' && argv[i + 1]) {
      flags.category = argv[++i];
    } else if (arg === '-h') {
      flags.help = true;
    } else {
      positional.push(arg);
    }
  }
  return { positional, flags };
}

function toCamel(str) {
  return str.replace(/-([a-z])/g, (_, c) => c.toUpperCase());
}

function printHelp() {
  console.log(`
uncounter — Car rental agent for people who hate rental counters
(Sixt, Avis × Flying Blue, Europcar × Flying Blue, Hertz, AutoEurope.eu, Kayak, EconomyCarRentals)

USAGE:
  uncounter search [options]
  uncounter multi --legs '<json-array>'
  uncounter book-prep <avis-fb|avis|sixt|europcar-fb|europcar|hertz|autoeurope|kayak> [options]
  uncounter trips <list|add|remove> [options]
  uncounter recheck [--json]
  uncounter config <show|set|path|check> [key] [value]

SEARCH OPTIONS:
  --location, -l <CODE>          Airport or city (e.g. SXM, BON, AMS, MIA)
  --return-location <CODE>       One-way drop-off location (defaults to --location)
  --pickup "<YYYY-MM-DD HH:MM>"  Explicit pick-up date & time
  --return "<YYYY-MM-DD HH:MM>"  Explicit return date & time
  --arrive "<YYYY-MM-DD HH:MM>"  Flight arrival date & time (calculates pick-up using buffer)
  --depart "<YYYY-MM-DD HH:MM>"  Flight departure date & time (calculates return using buffer)
  --after-arrival <DURATION>     Buffer after landing (e.g. 45m, 1h, 90m; default: 45m)
  --before-departure <DURATION>  Buffer before takeoff (e.g. 2h, 120m, 90m; default: 120m)
  --category, -c <TYPE>          Vehicle type: pickup, suv, 4x4, convertible, van, economy, sedan, luxury, any
  --agency <NAME>                Filter to specific rental agency (e.g. avis, hertz, sixt, europcar)
  --sort <price|status>          Sort by lowest total price (default) or prioritize status agencies
  --limit <N>                    Max offers to display (default: 20)
  --currency <EUR|USD|GBP>       Display currency (default from config: EUR)
  --json                         Output raw JSON instead of Markdown

ZERO-LOGIN CONFIG EXAMPLES (no passwords ever stored):
  uncounter config set defaults.currency EUR
  uncounter config set defaults.residenceCountry NL
  uncounter config set loyalty.flyingBlue.tier platinum    # explorer | silver | gold | platinum | ultimate
  uncounter config set loyalty.avis.awd YOUR_AWD_CODE
  uncounter config set loyalty.avis.wizardNumber YOUR_PREFERRED_ID
  uncounter config set loyalty.europcar.contractId YOUR_CONTRACT_ID
  uncounter config set loyalty.hertz.cdp YOUR_CDP_CODE
  uncounter config set loyalty.sixt.statusTier Platinum
`.trim());
}

async function main() {
  const { positional, flags } = parseArgs(process.argv.slice(2));
  const cmd = positional[0] || (flags.location || flags.airport ? 'search' : 'help');

  if (cmd === 'help' || flags.help) {
    printHelp();
    return;
  }

  if (cmd === 'config') {
    const sub = positional[1] || 'show';
    if (sub === 'path') {
      console.log(CONFIG_PATH);
      return;
    }
    if (sub === 'check') {
      const cfg = loadConfig();
      console.log(JSON.stringify({
        configPath: CONFIG_PATH,
        loyaltyConfigured: hasAnyLoyaltyConfigured(cfg),
        currency: cfg.defaults.currency,
        residenceCountry: cfg.defaults.residenceCountry,
        flyingBlueTier: cfg.loyalty?.flyingBlue?.tier || null
      }, null, 2));
      return;
    }
    if (sub === 'set') {
      const key = positional[2];
      const val = positional[3] ?? '';
      if (!key) throw new Error('Usage: uncounter config set <dot.key> <value>');
      const updated = setConfigValue(key, val);
      console.log(`Updated ${key} in ${CONFIG_PATH}`);
      console.log(JSON.stringify(updated, null, 2));
      return;
    }
    const cfg = loadConfig();
    console.log(`Config file: ${CONFIG_PATH}\n`);
    console.log(JSON.stringify(cfg, null, 2));
    return;
  }

  if (cmd === 'book-prep') {
    const target = positional[1] || 'avis-fb';
    const cfg = loadConfig();
    const trip = buildTripSpec(flags, cfg.defaults);
    const playbook = buildCheckoutPlaybook(target, trip, cfg);
    if (flags.json) {
      console.log(JSON.stringify(playbook, null, 2));
    } else {
      console.log(`# Checkout Playbook: ${playbook.provider}\n`);
      console.log(`- **Checkout Mode**: \`${playbook.checkoutMode}\``);
      console.log(`- **Portal URL**: ${playbook.bookingUrl}`);
      console.log(`- **Window**: \`${playbook.trip.pickup}\` (${playbook.trip.location}) → \`${playbook.trip.dropoff}\` (${playbook.trip.returnLocation}) · ${playbook.trip.rentalDays} billed days · ${playbook.trip.residenceCountry} / ${playbook.trip.currency}`);
      if (playbook.codesToApply.length > 0) {
        console.log('\n## Loyalty Tiers & Non-Secret Codes to Apply');
        playbook.codesToApply.forEach(c => console.log(`- **${c.field}**: \`${c.value}\``));
      }
      console.log('\n## Safe Client-Browser Steps');
      playbook.steps.forEach(s => console.log(s));
    }
    return;
  }

  if (cmd === 'trips') {
    const sub = positional[1] || 'list';
    if (sub === 'list') {
      const trips = loadTrips();
      console.log(`Trips file: ${TRIPS_PATH}\n`);
      console.log(JSON.stringify(trips, null, 2));
      return;
    }
    if (sub === 'add') {
      if (!flags.location || !flags.pickup || !flags.return) {
        throw new Error('Usage: uncounter trips add --location BON --pickup "2027-01-06 17:30" --return "2027-01-15 20:00" --category pickup --transmission automatic --booked-agency Avis --booked-vehicle "Nissan Frontier" --booked-total 644 --booked-currency EUR');
      }
      const saved = addOrUpdateTrip({
        id: flags.id,
        label: flags.label,
        location: flags.location,
        pickup: flags.pickup,
        return: flags.return,
        category: flags.category || 'any',
        transmission: flags.transmission || 'any',
        bookedAgency: flags.bookedAgency || '',
        bookedVehicle: flags.bookedVehicle || '',
        bookedTotal: flags.bookedTotal || 0,
        bookedCurrency: flags.bookedCurrency || 'EUR',
        refundable: flags.refundable !== 'false',
        notes: flags.notes || ''
      });
      console.log(`Saved trip "${saved.id}" to ${TRIPS_PATH}`);
      console.log(JSON.stringify(saved, null, 2));
      return;
    }
    if (sub === 'remove') {
      const id = positional[2] || flags.id;
      if (!id) throw new Error('Usage: uncounter trips remove <id>');
      const ok = removeTrip(id);
      console.log(ok ? `Removed trip "${id}".` : `Trip "${id}" not found.`);
      return;
    }
    throw new Error(`Unknown trips subcommand "${sub}". Use: list, add, remove`);
  }

  if (cmd === 'recheck') {
    const reports = await recheckSavedTrips(flags);
    if (reports.length === 0) {
      console.log(`No saved bookings found in ${TRIPS_PATH}. Add one with "uncounter trips add ...".`);
      return;
    }
    if (flags.json) {
      console.log(JSON.stringify(reports, null, 2));
      return;
    }
    for (const r of reports) {
      console.log(`# Recheck: ${r.saved.label}`);
      console.log(`- **Booked**: ${r.saved.bookedAgency} — ${r.saved.bookedVehicle} · **${r.saved.bookedTotal} ${r.saved.bookedCurrency}** (${r.saved.refundable ? 'Free cancel' : 'Prepaid'})`);
      if (r.bestMarket) {
        console.log(`- **Best Live Match**: ${r.bestMarket.agencyName} (${r.bestMarket.bookingProvider}) — ${r.bestMarket.vehicle} (${r.bestMarket.transmission}) · **${r.bestMarket.totalPrice} ${r.bestMarket.currency}**`);
      }
      console.log(`- **Verdict**: **${r.verdict}**\n`);
      console.log(r.searchResult.markdown);
      console.log('\n---\n');
    }
    return;
  }

  if (cmd === 'multi') {
    let legs = [];
    if (flags.file) {
      legs = JSON.parse(fs.readFileSync(flags.file, 'utf8'));
    } else if (flags.legs) {
      legs = JSON.parse(flags.legs);
    } else {
      throw new Error('Provide --legs \'<json-array>\' or --file <path.json>');
    }
    const results = [];
    for (const leg of legs) {
      const res = await runRentalSearch({ ...flags, ...leg });
      results.push(res);
    }
    if (flags.json) {
      console.log(JSON.stringify(results, null, 2));
    } else {
      console.log(results.map(r => r.markdown).join('\n---\n\n'));
    }
    return;
  }

  if (cmd === 'search') {
    const res = await runRentalSearch(flags);
    if (flags.json) {
      console.log(JSON.stringify(res, null, 2));
    } else {
      console.log(res.markdown);
    }
    return;
  }

  throw new Error(`Unknown command "${cmd}". Run "uncounter --help" for usage.`);
}

main().catch((err) => {
  console.error(`Error: ${err.message}`);
  process.exit(1);
});
