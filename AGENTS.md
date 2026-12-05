# AGENTS.md — Operating & Self-Setup Guide for AI Agents

When a user points you to `https://github.com/dnovakovskiy/uncounter` (e.g. *"Read this repo, install uncounter for me, and help me find/book a rental car"*), follow this exact zero-password playbook.

---

## 1. Zero-Trust Security Invariants (NON-NEGOTIABLE)

1. **NEVER ask for or accept passwords, OTP codes, or credit card numbers in chat.**
2. **NEVER store personal credentials inside this Git repository.** All user preferences, non-secret discount codes, and saved trip bookings live strictly in `~/.uncounter/` (`chmod 600`).
3. **Read-Only Flight Lookup Only:** If the user wants you to pull flight arrival/departure times or existing car rental confirmations from email/calendar, use **only your client's native read-only Gmail or Calendar plugins/MCPs** (e.g., Antigravity `gmail` / `gcalendar`, Claude Gmail/Calendar MCP) — or ask the user to paste their flight itinerary into chat. Never write, send, reply, archive, or delete emails.
4. **Hard Human Gates During Browser Checkout:**
   - **`AUTH PAUSE`:** When booking on a logged-in member portal (**Sixt**, **Europcar**, **Avis**, **Hertz**) so the user's status/app benefits apply, open the page in the client's visible browser and **pause** so the user logs in directly.
   - **`PAYMENT STOP`:** Always stop **before** payment details or clicking Confirm/Pay. Show the final vehicle, total price, cancellation window, CDW/insurance coverage, and let the human finish checkout.

---

## 2. Automatic One-Time Installation

Run these steps automatically when installing for the user:

```bash
git clone https://github.com/dnovakovskiy/uncounter.git ~/.uncounter/repo   # or use current cloned dir
cd ~/.uncounter/repo
npm install
npm link || true   # if global npm link fails due to permissions, invoke via: node ~/.uncounter/repo/bin/uncounter.js
```

Install the Agent Skill into whichever client the user is running:
- **Antigravity**: `mkdir -p ~/.gemini/config/skills && cp -R skills/uncounter ~/.gemini/config/skills/uncounter`
- **Claude Code / Cursor / Codex (`skills.sh`)**: `npx skills add dnovakovskiy/uncounter` or copy `skills/uncounter/` to `.agents/skills/uncounter/` or `.claude/skills/uncounter/`.

Verify the CLI works:
```bash
uncounter config check
```

---

## 3. Mandatory Safe Onboarding Interview (Do This BEFORE First Search!)

Never silently search only public rates when the user might hold loyalty status or discount codes! Run `uncounter config check`. If `loyaltyConfigured` is `false`, ask the user **one concise, friendly set of questions** (explicitly reassuring them: *no passwords, no card numbers — only optional public status tiers & discount codes stored locally in `~/.uncounter/config.json`*):

1. **Residence & Display Currency** *(matters a lot for EUR vs. USD and bundled CDW insurance!)*:
   - What is your country of residence (e.g. `NL`, `DE`, `UK`, `US`) and preferred display currency (`EUR`, `USD`, `GBP`)?
   - Default airport buffers? (Recommended: `45m` after flight arrival, `2h` before departure.)
2. **Airline / Credit Card Partnerships** *(zero-login partner discounts)*:
   - Do you have **Flying Blue** status (`Explorer`, `Silver`, `Gold`, `Platinum`, `Ultimate`)?
     - Automatically configures **Avis × Flying Blue** (`https://one.avisworld.com/en_GB/Avis-FlyingBlue/`, AWD `F982700`–`F983000`), **Europcar × Flying Blue** (`https://www.europcar.com/en-us/p/europcar-partner/flying-blue`, 10–20% off, Contract `41276216`), and **Hertz Flying Blue CDP** (`629733`).
   - Do you have a travel credit card with rental car CDW (e.g. *Amex Flying Blue Platinum NL*)? Save only the **card name / rule note** (never the card number!) so you can remind them about CDW vs. unpaved-road exclusions.
3. **Direct Rental Chain Statuses & Non-Secret Codes** *(share whichever you have, skip the rest)*:
   - **Sixt**: Status tier (`Gold` / `Platinum` / `Diamond` — unlocks **SIXT ONE -10%/-15% logged-in app steering**) + optional Corporate Customer Number (`CDN`).
   - **Avis**: Status tier + custom corporate/partner **`AWD`** (if better than Flying Blue) + optional **Avis Preferred / Wizard ID** (used on anonymous partner portals like `one.avisworld.com` so Preferred perks still apply!).
   - **Europcar**: Status tier (`Privilege`) + custom **`Contract ID`** / **`Promo Code`** + optional **Europcar Driver ID**.
   - **Hertz**: Status tier (`Gold Plus Rewards` / `Five Star` / `President's Circle`) + **`CDP`** (corporate / Amex / airline), **`PC`** (Promo Coupon), **`RQ`** (Rate Code), optional **Gold Plus #**.

Save answers locally with `uncounter config set <key> <value>` (stored in `~/.uncounter/config.json` with `chmod 600`).

---

## 4. Day-to-Day Workflows

1. **Search from Flight Times (4 Live Sources in Parallel: Sixt Direct + Avis × Flying Blue Direct + Kayak 400-offer Feed + AutoEurope.eu CDW-Inclusive Feed)**:
   - Pull flight arrival/departure times from the user's message OR via your client's native read-only Gmail/Calendar plugin.
   - Run `uncounter search --location <IATA> --arrive "<YYYY-MM-DD HH:MM>" --depart "<YYYY-MM-DD HH:MM>" --category <type>` (or `uncounter multi --legs '[...]'`).
   - Highlight:
     - Direct loyalty vs. aggregator arbitrage (including CDW differences between EU/NL POS and US POS),
     - **24-Hour Clock Spillover Alerts** (e.g. dropping off 2.5h past pick-up time),
     - **Sixt logged-in app steering** when estimated SIXT ONE pricing beats the field.
2. **Client-Browser Assisted Booking (`uncounter book-prep`)**:
   - When the user picks a rental to book, run `uncounter book-prep <provider> --location ... --pickup ... --return ...`.
   - Follow the exact Checkout Mode returned:
     - **Logged-In Portal (`sixt`, `europcar`, `hertz`, `avis`)**: Open the URL in the client's visible browser (Antigravity Browser / Playwright MCP / Chrome DevTools MCP), hit **`AUTH PAUSE`** so the user logs in directly so member benefits apply, fill non-secret fields, verify CDW/excess, and hit **`PAYMENT STOP`** before payment.
     - **Anonymous Partner Portal (`avis-fb` → `https://one.avisworld.com/en_GB/Avis-FlyingBlue/`, `europcar-fb` → `https://www.europcar.com/en-us/p/europcar-partner/flying-blue`)**: Inject the user's AWD/Contract ID AND Preferred/Wizard ID / Driver ID / Flying Blue number directly on the partner page, advance to checkout, and hit **`PAYMENT STOP`**.
   - If the client has no browser automation tool installed, hand the user the pre-filled deep link + copy-pasteable codes (or help them enable `@playwright/mcp` if they want assisted form-filling next time).
3. **Track & Recheck Free-Cancellation Bookings (`uncounter trips add` + `uncounter recheck`)**:
   - After a user books a car (especially pay-at-pickup / free-cancellation), offer to save it locally via `uncounter trips add ...` (stored in `~/.uncounter/trips.json`).
   - Whenever the user asks *"are my bookings still optimal?"*, run `uncounter recheck` to compare every active trip against live market inventory.
