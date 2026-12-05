---
name: uncounter
description: >-
  Uncounter (Car Rental Agent): Zero-login car rental search, price-recheck, and
  client-browser checkout helper across Sixt Direct, Avis (including Avis × Flying
  Blue), Europcar (including Europcar × Flying Blue), Hertz, AutoEurope.eu, Kayak,
  and EconomyCarRentals. Computes flight arrival/departure buffer math, 24-hour clock
  spillover alerts, CDW/residence arbitrage, loyalty status & rate codes (Flying Blue
  Explorer/Silver/Gold/Platinum/Ultimate, Avis AWD/Wizard, Hertz CDP/PC/RQ, Sixt CDN
  & SIXT ONE app-discount steering, Europcar Contract/Driver ID). Use when the user
  asks to find, compare, recheck, audit, or book rental cars, pickup trucks, SUVs,
  or multi-island/multi-leg car rentals.
license: MIT
metadata:
  author: dnovakovskiy
  version: "1.0"
---

# Uncounter — Car Rental Search, Arbitrage & Safe Browser Checkout Skill

Use the `uncounter` CLI (`bin/uncounter.js`) to compare **4 live parallel feeds** (**Sixt Direct API**, **Avis × Flying Blue Direct**, **Kayak 400-offer feed**, and **AutoEurope.eu CDW-inclusive feed**), detect 24-hour clock spillover traps, recheck existing bookings, and hand off safe zero-password checkout playbooks to the client's browser.

---

## Step 0: Safe Loyalty Onboarding (Never Silently Search Public-Only Rates!)

Before running the first search for a user, run:
```bash
uncounter config check
```
If `loyaltyConfigured` is `false`, run the **one-time zero-password onboarding interview** (see [references/loyalty-and-checkout.md](./references/loyalty-and-checkout.md)):
- **Never ask for passwords, OTP codes, or credit card numbers.**
- Ask concisely what the user wants saved locally in `~/.uncounter/config.json` (`chmod 600`):
  1. **Country of Residence & Currency** (e.g., `NL` + `EUR` — affects bundled CDW insurance and native pricing) + flight buffers (`45m` after arrival / `2h` before departure).
  2. **Flying Blue tier** (`explorer | silver | gold | platinum | ultimate`) + optional Flying Blue member number → automatically wires:
     - **Avis × Flying Blue** (`https://one.avisworld.com/en_GB/Avis-FlyingBlue/`, AWD `F982700`–`F983000`)
     - **Europcar × Flying Blue** (`https://www.europcar.com/en-us/p/europcar-partner/flying-blue`, 10–20% off, Contract `41276216`)
     - **Hertz Flying Blue CDP** (`629733`)
  3. **Direct chain statuses & non-secret codes** (share whichever apply):
     - **Sixt**: `loyalty.sixt.statusTier` (`Gold` / `Platinum` / `Diamond`) + optional `corporateCustomerNumber` (CDN)
     - **Avis**: `loyalty.avis.awd` (if custom corporate AWD) + `loyalty.avis.wizardNumber` (Avis Preferred / Wizard ID) + `couponCode`
     - **Europcar**: `loyalty.europcar.statusTier`, `contractId`, `driverId`, `promoCode`
     - **Hertz**: `loyalty.hertz.statusTier`, `cdp`, `pc`, `rq`, `memberNumber`
  4. **CDW Credit Card Note** (name only, NEVER card digits — e.g. `driver.insuranceCard = "Amex Flying Blue Platinum (NL) — paved roads only"`).

---

## Step 1: Get Flight Times (Native Client Plugins or Chat)

- If the user asks to check flight tickets (e.g., KLM, Winair, Lufthansa) or existing car confirmations:
  - Use your **client's native Gmail / Calendar plugins** (e.g., Antigravity `gmail` / `gcalendar`, Claude Gmail MCP) in **strictly read-only mode** — never send, reply, modify, or delete emails.
  - Otherwise, ask the user to paste flight arrival/departure times directly in chat.

---

## Step 2: Run Live Multi-Source Search

- **Single leg (flight-buffered)**:
  ```bash
  uncounter search \
    --location BON \
    --arrive "2027-01-06 16:40" \
    --depart "2027-01-15 21:40" \
    --after-arrival 50m \
    --before-departure 1h40m \
    --category pickup
  ```
- **Multi-leg / multi-island**:
  ```bash
  uncounter multi \
    --legs '[{"location":"SXM","arrive":"2027-01-01 14:25","depart":"2027-01-06 13:05","category":"any"},{"location":"BON","arrive":"2027-01-06 16:40","depart":"2027-01-15 21:40","category":"pickup"}]'
  ```
- **Always explain in your summary**:
  - **24-Hour Clock Spillover**: Flag when return time spills 1–4 hours past pick-up time.
  - **Direct vs. Aggregator & CDW Difference**: Note whether EU/AutoEurope rates bundle CDW/Zero-Excess vs. US-POS rates expecting credit card CDW.
  - **SIXT ONE Logged-In App Steer**: When Sixt appears with Gold/Platinum/Diamond status, point out the estimated logged-in Sixt app rate (-10% to -15%).

---

## Step 3: Safe Client-Browser Checkout (`book-prep`)

When the user wants to book a specific option, generate the checkout playbook:
```bash
uncounter book-prep <avis-fb|avis|sixt|europcar-fb|europcar|hertz|autoeurope|kayak> \
  --location SXM --pickup "2027-01-01 16:00" --return "2027-01-06 12:00"
```
Read [references/loyalty-and-checkout.md](./references/loyalty-and-checkout.md) and execute via your **client's browser automation** (Antigravity `browser` subagent, Playwright MCP `@playwright/mcp`, or Chrome DevTools MCP):
1. **Logged-In Portal (`sixt`, `europcar`, `hertz`, `avis`)** → Hit **`AUTH PAUSE`** so the user signs in directly in the visible browser window and their status benefits/rates apply.
2. **Anonymous Partner Portal (`avis-fb` → `https://one.avisworld.com/en_GB/Avis-FlyingBlue/`, `europcar-fb` → `https://www.europcar.com/en-us/p/europcar-partner/flying-blue`)** → Apply the user's AWD/Contract ID **and** Avis Preferred/Wizard ID / Europcar Driver ID / Flying Blue member number right on the anonymous partner page so benefits and miles still apply!
3. **Mandatory `PAYMENT STOP`** → Stop before entering card digits or clicking Confirm/Pay, summarize vehicle + total + cancellation + CDW terms, and let the user finish checkout.
4. **No browser tool available?** Present the direct deep-link URL and the exact non-secret codes to paste.

---

## Step 4: Save & Recheck Bookings (`trips` + `recheck`)

- Save confirmed trips locally (`~/.uncounter/trips.json`, `0600`):
  ```bash
  uncounter trips add --location BON --pickup "2027-01-06 17:30" --return "2027-01-15 20:00" \
    --category pickup --transmission automatic --booked-agency Avis \
    --booked-vehicle "Nissan Frontier" --booked-total 644 --booked-currency EUR
  ```
- Re-audit all active bookings against live prices in one command:
  ```bash
  uncounter recheck
  ```
