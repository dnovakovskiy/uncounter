# Changelog

All notable changes to `uncounter` are documented in this file.

## [1.0.0] — 2026-12-05 (Initial Public Release)

### Added
- **4 Parallel Live Car Rental Feeds** (`src/index.js`):
  - **Sixt Direct gRPC API** (`src/providers/sixt.js`) with native currency / Country of Residence (`COR`), Corporate Customer Number (`CDN`), and automatic **SIXT ONE (-10%/-15%) logged-in app steering**.
  - **Avis × Flying Blue Direct** (`src/providers/avis-flyingblue.js`) querying `one.avisworld.com/en_GB/Avis-FlyingBlue/` live with `Explorer` (`F982700`), `Silver` (`F982800`), `Gold` (`F982900`), and `Platinum/Ultimate` (`F983000`) AWDs + `COR` currency resolution.
  - **AutoEurope.eu Live Feed** (`src/providers/autoeurope.js`) extracting structured quotes with **CDW-inclusive** and **Zero-Excess Refund (`ZR`)** pricing.
  - **Kayak Full-Feed Interceptor** (`src/providers/kayak.js`) bypassing 15-car pagination (`pageSize: 400`) across Avis, Hertz, Europcar, Keddy, Sixt, Budget, Alamo, Dollar, and Thrifty.
- **Flight-to-Wheels Buffer Math & 24-Hour Clock Spillover Alerts** (`src/trip-parser.js`, `src/formatter.js`):
  - Converts flight arrival/departure times + custom buffers into valid 30-minute rental slots and flags 1–4h overages that trigger extra-hour charges or an extra billed day.
- **Model-Aware Category Matching** (`src/filter.js`):
  - Catches pickup trucks (*Toyota Hilux*, *Nissan Frontier*, *Nissan Navara*, *Chevy Colorado*, *Chevy Montana*, *Great Wall Wingle*) even when agencies misclassify them under "Premium SUV" or "Large".
- **Zero-Password Loyalty Configuration Across All 4 Chains** (`src/config.js`):
  - One `loyalty.flyingBlue.tier` setting automatically resolves Avis AWD, Europcar × Flying Blue (`41276216`, 10–20% off), and Hertz Flying Blue CDP (`629733`), with per-chain overrides for custom corporate AWDs, Avis Preferred/Wizard IDs, Europcar Contract/Driver IDs, Hertz CDP/PC/RQ, and Sixt CDN/tiers.
- **Two-Mode Safe Client-Browser Checkout Playbooks (`uncounter book-prep`)** (`src/checkout.js`):
  - Explicitly differentiates **Logged-In Member Portals** (`AUTH PAUSE` so human logs in directly) vs. **Anonymous Partner Portals** (`avis-fb`, `europcar-fb` injecting AWD/Contract + Preferred/Driver IDs), always halting at `PAYMENT STOP`.
- **Active Booking Tracker & Price-Drop Monitor (`uncounter trips` + `uncounter recheck`)** (`src/trips.js`).
- **One-Prompt Agent Self-Setup (`AGENTS.md` + `skills/uncounter/SKILL.md`)**:
  - Compatible with Antigravity, Claude Code, Cursor, Codex, and `npx skills add dnovakovskiy/uncounter`.
- **Unit Test Suite** (`test/car-rental.test.js`): 6 automated tests covering buffer math, 24h spillover, model-aware pickup detection, Flying Blue tier resolution, and checkout playbooks.

### Security
- Strictly zero-password, zero-OTP, zero-card-number design. Personal configs and saved trips stay strictly local in `~/.uncounter/` (`chmod 600`), never committed to Git. Flight lookup relies solely on the user's own read-only native Gmail/Calendar plugins or pasted itineraries.
