<div align="center">
  <img src="assets/hero.jpg" alt="uncounter — From multi-monitor rental booking chaos to loading your suitcase into a tropical Mustang convertible" width="100%" />

  <h3>
    Four loyalty portals. Four broken date-pickers. Thirty-eight Chrome tabs. Three expired sessions.<br />
    <em>Why does renting a vacation car still feel like filing taxes in 2004?</em>
  </h3>
  <p>
    You have Avis Preferred, a Flying Blue AWD code buried in Notes, Sixt Platinum that only applies inside the mobile app, an Europcar partner link you forgot existed, a Hertz CDP you're 60% sure still works, and an aggregator quietly beating all of them by €250 anyway. <strong><code>uncounter</code></strong> is a zero-password CLI &amp; AI Agent Skill that checks them all in ~7 seconds — with flight buffer math, 24-hour clock traps, CDW awareness, and safe browser checkout handoff already solved.
  </p>
</div>

---

## How It Works (in 10 Seconds)

![How uncounter works — Zero-login context, 4 parallel live feeds, arbitrage engine, and human-gated browser checkout](assets/how_it_works.svg)

1. **Knows your non-secret loyalty setup (once):** Your AI agent interviews you once — **zero passwords, zero card numbers** — saving only your country of residence/currency (`NL` / `EUR`), Flying Blue tier, Sixt/Avis/Europcar/Hertz status codes, and CDW card note locally in `~/.uncounter/config.json`.
2. **Reads your flights safely:** Paste your flights in chat, or let your AI assistant pull arrival/departure times via your own native read-only Gmail/Calendar plugin.
3. **Queries 4 live sources in parallel (~7s):** Hits **Sixt Direct gRPC API**, **Avis × Flying Blue Direct**, **AutoEurope.eu** (with CDW & Zero-Excess Refund pricing), and **Kayak's full 400-offer feed** at the same time.
4. **Catches the traps humans miss:** Flags 24-hour clock spillovers, finds *Toyota Hilux* / *Nissan Frontier* pickup trucks hidden at rank #207 under "Premium SUV", compares EU CDW-bundled vs. US point-of-sale rates, and steers you to your logged-in Sixt app whenever **SIXT ONE (-10%/-15%)** beats the field.
5. **Hands off safe checkout + tracks price drops:** Guides your agent's browser through checkout with hard **`AUTH PAUSE`** and **`PAYMENT STOP`** gates — then monitors your free-cancellation bookings in one command (`uncounter recheck`).

---

## Why This Exists (The 5 Rental-Website Absurdities `uncounter` Fixes)

| The Pain | What Usually Happens | What `uncounter` Does |
| :--- | :--- | :--- |
| **Loyalty vs. Aggregator Roulette** | Sometimes your Flying Blue portal beats Kayak by €58; on the very next island, Kayak/Expedia crushes your "Platinum VIP rate" by €290. | Queries **Sixt Direct**, **Avis × Flying Blue Direct**, **AutoEurope.eu**, and **Kayak (400 offers)** in parallel so the real winner is obvious in one table. |
| **The 24-Hour Clock Trap** | Land at `16:40` (pick-up `17:30`), fly home at `21:40` (drop-off `20:00`). Those **+2h 30m** quietly trigger extra-hour fees or a whole extra billed day. | Calculates clean 30-min flight-buffered slots and flashes a **24-Hour Clock Spillover Alert** whenever a small timing shift saves a full day. |
| **Broken Categories** | You filter for a pickup truck, get 0 results, and give up — while a *Toyota Hilux* sits at rank #207 mislabeled as "Premium SUV". | **Model-aware filtering** matches actual vehicle models (*Hilux*, *Frontier*, *Navara*, *Colorado*, *Montana*, *Wingle*) across all 400 offers. |
| **Logged-In App Discounts & Partner Links** | Sixt Platinum (`SIXT ONE -10%/-15%`) only shows inside the logged-in app; Avis & Europcar Flying Blue portals live on obscure URLs. | Fetches exact live Sixt base rates unauthenticated and flags estimated **SIXT ONE** app prices; automatically wires **Avis × Flying Blue** (`F982700`–`F983000`), **Europcar × Flying Blue** (`41276216`), and **Hertz CDP** (`629733`). |
| **CDW & Country-of-Residence Arbitrage** | Checking from US vs. EU sites changes currency and whether Collision Damage Waiver is bundled or stripped out. | Respects your `residenceCountry` (`COR=NL` → native `EUR`), pulls **AutoEurope.eu** CDW + Zero-Excess Refund rates, and reminds you of your credit card CDW exclusions (like unpaved roads!). |

---

## Example Output (Real 4-Source Comparison)

```bash
$ uncounter search --location BON --arrive "2027-01-06 16:40" --depart "2027-01-15 21:40" --after-arrival 50m --before-departure 1h40m --category pickup
```

> **Pick-up:** `2027-01-06 17:30` (BON) · **Drop-off:** `2027-01-15 20:00` (BON) · **10 billed days**
> **24-Hour Clock Spillover Alert:** Drop-off (`20:00`) is **+2h 30m** past pick-up (`17:30`), triggering extra-hour charges or day #10 (9d + 2h 30m). Matching return ≤ `17:30` saves ~1 rental day.

| # | Vehicle (or similar) | Rental Agency & Loyalty | Via | /Day | Total | Policies & CDW |
|---:|---|---|---|---:|---:|---|
| 1 | **Nissan Navara** | ★ **Avis** (Flying Blue Platinum · AWD:F983000) | AutoEurope.eu | €81 | **€808** | Manual · Unlimited km · Free cancel (48h) · CDW incl. (Zero-Excess: €884) |
| 2 | **Nissan Navara** | ★ **Avis** (Flying Blue Platinum · AWD:F983000) | KAYAK | €83 | **€830** | Manual · Unlimited km · Free cancel |
| 3 | **Nissan Navara** | ★ **Avis Direct** (Flying Blue Platinum · AWD:F983000) | Avis × Flying Blue Direct | €86 | **€857** | Manual · Unlimited miles · Pay on collection |
| 4 | **Nissan Frontier** | ★ **Avis** (Flying Blue Platinum · AWD:F983000) | AutoEurope.eu | €89 | **€892** | Automatic · Unlimited km · CDW incl. (Zero-Excess: €968) |
| 5 | **Nissan Frontier** | ★ **Avis Direct** (Flying Blue Platinum · AWD:F983000) | Avis × Flying Blue Direct | €95 | **€945** | Automatic · Unlimited miles · Pay on collection |
| 6 | **Chevrolet Montana** | ★ **Hertz** (Gold Plus Rewards · CDP:629733) | AutoEurope.eu | €112 | **€1123** | Automatic · Unlimited km · CDW incl. (Zero-Excess: €1199) |

---

## How to Install & Start (One Prompt, No Coding Required)

You don't need to edit config files or dig through code yourself. Your AI assistant ([`AGENTS.md`](AGENTS.md)) sets everything up for you.

### Option 1: Copy-Paste This to Your AI Agent (Antigravity, Claude Code, Cursor, Codex)
```text
Read https://github.com/dnovakovskiy/uncounter (start with AGENTS.md), install the uncounter skill and CLI for me, ask me for my non-secret loyalty tiers and discount codes (no passwords!), and help me find a rental car for my next trip.
```

### Option 2: Install as a Standard Agent Skill (`skills.sh`)
```bash
npx skills add dnovakovskiy/uncounter
```

### Option 3: Standalone CLI (Terminal)
```bash
git clone https://github.com/dnovakovskiy/uncounter.git
cd uncounter
npm install
npm link

# Configure non-secret preferences & loyalty tiers (stored in ~/.uncounter/config.json, chmod 600)
uncounter config set defaults.currency EUR
uncounter config set defaults.residenceCountry NL
uncounter config set loyalty.flyingBlue.tier platinum    # explorer | silver | gold | platinum | ultimate
uncounter config set loyalty.sixt.statusTier Platinum    # enables SIXT ONE app-discount steer

# Search a multi-island / multi-leg trip
uncounter multi --legs '[
  {"location":"SXM","arrive":"2027-01-01 14:25","depart":"2027-01-06 13:05","category":"any"},
  {"location":"BON","arrive":"2027-01-06 16:40","depart":"2027-01-15 21:40","category":"pickup"}
]'

# Save a confirmed booking and re-audit it anytime for price drops
uncounter trips add --location BON --pickup "2027-01-06 17:30" --return "2027-01-15 20:00" \
  --category pickup --transmission automatic --booked-agency Avis \
  --booked-vehicle "Nissan Frontier" --booked-total 644 --booked-currency EUR
uncounter recheck
```

### Things You Can Just Say to Your Agent Afterward
* *"I land in Bonaire on Jan 6 at 16:40 and fly out Jan 15 at 21:40. Give me buffers and find me an automatic pickup truck with CDW."*
* *"Check my KLM & Winair flights in Gmail (read-only) and find cars for both islands."*
* *"Book option #2 on Avis × Flying Blue — apply my AWD and Preferred ID, and stop before payment."*
* *"Recheck all my upcoming car bookings — did anything drop in price?"*

---

## Privacy, Zero Passwords & Safe Client-Browser Checkout

`uncounter` is built on strict zero-trust rules:
* **Zero passwords, zero OTPs, zero card numbers:** Your personal config (`~/.uncounter/config.json`) and active bookings (`~/.uncounter/trips.json`) stay strictly local (`chmod 600`), never committed to Git.
* **No custom email scrapers:** Flight lookup uses only your AI client's own native read-only Gmail/Calendar plugins (or flight details you paste in chat).
* **Two Safe Browser Checkout Modes (`uncounter book-prep <provider>`):** When your client has browser automation (Antigravity built-in browser, Microsoft's `@playwright/mcp`, or Chrome DevTools MCP):
  * **Logged-In Member Portals (`sixt`, `europcar`, `hertz`, `avis`):** Opens the portal and pauses at **`AUTH PAUSE`** so *you* sign in directly in the visible window (so status rates & upgrades actually apply).
  * **Anonymous Partner Portals (`avis-fb`, `europcar-fb`):** Applies your `AWD`/`Contract ID` **plus** `Avis Preferred / Wizard ID` / `Europcar Driver ID` / `Flying Blue #` directly on the partner page without requiring a login.
  * **Mandatory `PAYMENT STOP`:** Always halts before payment details or clicking Confirm — summarizes the final vehicle, total, cancellation terms, and CDW coverage, and lets *you* finish checkout.
  * **No browser tool installed?** Hands you a clean 1-click deep link + copy-pasteable codes.

---

## Architecture

```mermaid
flowchart TB
    subgraph Entry["1. Entry Surfaces"]
        User(["Natural Language Prompt / CLI"])
        Skill["skills/uncounter/SKILL.md + AGENTS.md<br/>(Antigravity · Claude Code · Cursor · Codex)"]
        CLI["bin/uncounter.js<br/>(Deterministic Node CLI)"]
    end

    subgraph Context["2. Zero-Password Local Vault & Flight Math"]
        Vault["~/.uncounter/config.json & trips.json (0600)<br/>src/config.js · src/trips.js"]
        Parser["src/trip-parser.js<br/>Flight Buffer Math & 24-Hour Spillover Detector"]
    end

    subgraph Feeds["3. 4 Parallel Live Feeds (src/index.js)"]
        Sixt["src/providers/sixt.js<br/>Sixt Direct gRPC API + SIXT ONE Steer"]
        AvisFB["src/providers/avis-flyingblue.js<br/>Avis × Flying Blue Direct (AWD + COR)"]
        AE["src/providers/autoeurope.js<br/>AutoEurope.eu (CDW + Zero-Excess)"]
        Kayak["src/providers/kayak.js<br/>Kayak Full-Feed (pageSize: 400)"]
    end

    subgraph Out["4. Ranking, Recheck & Safe Checkout"]
        Filter["src/filter.js & src/formatter.js<br/>Model-Aware Matcher · Loyalty Badges · Markdown/JSON"]
        Checkout["src/checkout.js (uncounter book-prep)<br/>AUTH PAUSE · Partner Code Handoff · PAYMENT STOP"]
    end

    User --> Skill & CLI
    Skill --> CLI
    CLI --> Vault & Parser
    Vault --> Feeds & Filter & Checkout
    Parser --> Feeds
    Feeds --> Sixt & AvisFB & AE & Kayak
    Sixt & AvisFB & AE & Kayak --> Filter
    Filter --> Checkout
```

---

## What Else Is Inside

* **[`AGENTS.md`](AGENTS.md)** — Step-by-step zero-password installation, safe onboarding interview, and browser checkout protocol for AI agents.
* **[`skills/uncounter/SKILL.md`](skills/uncounter/SKILL.md)** & **[`loyalty-and-checkout.md`](skills/uncounter/references/loyalty-and-checkout.md)** — Standard Agent Skill package (compatible with `npx skills add`).
* **[`ROADMAP.md`](ROADMAP.md)** — What is live today and where `uncounter` is heading next (including v2.0 evolution into a universal loyalty-aware booking skill for hotels like IHG, Radisson, Accor, Marriott, and Hilton).
* **[`CHANGELOG.md`](CHANGELOG.md)** — Version history and release notes.

---

## Part of the `"Un-"` Series
* **[`unpacer`](https://github.com/dnovakovskiy/unpacer):** Your personal AI pacer, race strategist, and workout programmer on your Garmin watch.
* **[`undeck5`](https://github.com/dnovakovskiy/undeck5):** Drum machine for those who can't beatmatch by ear.
* **[`undiary`](https://github.com/dnovakovskiy/undiary):** Personal context from years of your own chats and voice notes.
* **[`uncounter`](https://github.com/dnovakovskiy/uncounter):** Car rental agent for people who hate rental counters.
