# Roadmap — `uncounter`

`uncounter` started by solving one specific, maddening frequent-traveler problem: comparing 4 incompatible car rental portals, loyalty tiers, corporate/partner rate codes, and aggregators around real flight schedules without losing 2 hours of a Sunday.

Here is what is live today and where `uncounter` is evolving next.

---

## Live Today (v1.0)

- **4 Parallel Live Car Rental Feeds**:
  - **Sixt Direct gRPC API** (native currency / Country of Residence + Corporate `CDN` + **SIXT ONE -10%/-15% logged-in app steer**)
  - **Avis × Flying Blue Direct** (`one.avisworld.com/en_GB/Avis-FlyingBlue/` with `Explorer`/`Silver`/`Gold`/`Platinum` AWDs & `COR` currency)
  - **AutoEurope.eu** (European broker feed with **CDW-inclusive + Zero-Excess Refund** pricing)
  - **Kayak Full-Feed** (`pageSize: 400`, bypassing 15-car pagination across Avis, Hertz, Europcar, Keddy, Sixt, Budget, Alamo, Dollar, Thrifty)
- **Zero-Password Core & Safe 1-Time Onboarding (`AGENTS.md`)**:
  - Collects only non-secret loyalty tiers, partner URLs, and discount codes (`AWD`, `Wizard/Preferred ID`, `CDP/PC/RQ`, `Contract ID`, `Driver ID`, `CDN`, credit card CDW rule note) into local `~/.uncounter/config.json` (`chmod 600`).
- **Flight-to-Wheels Math & 24-Hour Clock Spillover Alerts**:
  - Reads flight times from chat or the client's native read-only Gmail/Calendar plugins; rounds to clean 30-minute rental slots and flags 1–4h clock spillovers.
- **Two-Mode Safe Client-Browser Checkout (`uncounter book-prep`)**:
  - Logged-in member portals (**Sixt**, **Europcar**, **Hertz**, **Avis**) with mandatory **`AUTH PAUSE`**, plus anonymous partner portals (`avis-fb`, `europcar-fb`) applying AWD/Contract + Preferred/Driver IDs — always halting at **`PAYMENT STOP`**.
- **Active Booking Monitor (`uncounter trips` + `uncounter recheck`)**:
  - Tracks confirmed bookings locally (`~/.uncounter/trips.json`) and audits them against live market prices in one command.

---

## Next Up (v1.x — Deeper Car Rental Coverage)

- **Direct Live Rate Parsers for Europcar & Hertz**:
  - Extend live headless quote extraction beyond deep-link/browser checkout to pull real-time discounted quotes directly from **Europcar** (`Contract ID` / Flying Blue -10% to -20%) and **Hertz** (`CDP` / `PC` / `RQ`).
- **Airport Counter Opening Hours & After-Hours Guard**:
  - Automatically fetch branch opening hours (e.g., closing at `18:00` vs. `22:00`) and warn when flight arrival/departure + buffer falls outside desk hours or triggers after-hours fees.
- **Scheduled Price-Drop Watchdog**:
  - Turnkey recurring `uncounter recheck` automation (via cron, Antigravity `/schedule`, or the Antigravity Python SDK) that alerts only when a free-cancellation booking drops meaningfully below the booked price.
- **Local Specialty Fleets**:
  - Optional regional plugins for island/niche operators (e.g., all-inclusive dive-truck specialists, electric-only fleets, zero-deposit local agencies).

---

## Bigger Horizon (v2.0 — Universal Loyalty-Aware Booking Skill)

Car rentals are only the first vertical where frequent travelers drown in **overlapping loyalty programs, corporate/partner codes, member-only app rates, and aggregator arbitrage**. The exact same zero-password architecture generalizes cleanly into a **universal travel booking skill**:

- **Hotels with Multi-Chain Loyalty & Rate-Code Arbitrage**:
  - Compare direct member/status portals and special rate codes across chains like **IHG One Rewards**, **Radisson Rewards**, **Accor ALL**, **Marriott Bonvoy**, **Hilton Honors**, and **Hyatt** against aggregators (**Booking.com**, **Expedia**, **Agoda**) and credit-card portals (**Amex Fine Hotels + Resorts**).
  - Factor in status perks (free breakfast, late checkout, room upgrade odds, point rebates) alongside raw cash rate, plus `uncounter recheck` monitoring for free-cancellation hotel reservations.
- **Unified Trip-Level Orchestration**:
  - One itinerary from your calendar/flights → coordinated search, comparison, safe `AUTH PAUSE` / `PAYMENT STOP` checkout, and continuous pre-trip price rechecking across **cars, hotels, airport lounges/transfers, and parking**.
