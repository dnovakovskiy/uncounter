# Loyalty Codes, Partner Portals & Client-Browser Checkout Reference

## 1. Zero-Password Loyalty Configuration Schema (`~/.uncounter/config.json`)

Every field below is **non-secret** (tiers, public partner portals, corporate discount codes, and loyalty IDs). Passwords, OTPs, and payment card numbers are **never** stored.

| Config Key | Example Value | How `uncounter` Uses It |
|---|---|---|
| `defaults.currency` | `EUR` | Native quote currency across Sixt, Avis × Flying Blue, Kayak, AutoEurope |
| `defaults.residenceCountry` | `NL` | Sets Country of Residence (`cor=NL`, `point_of_sale=NL`, `kayak.nl`) for accurate EUR rates & bundled CDW |
| `loyalty.flyingBlue.tier` | `platinum` | Auto-maps to official Avis AWD (`explorer`: `F982700`, `silver`: `F982800`, `gold`: `F982900`, `platinum`/`ultimate`: `F983000`), Europcar Flying Blue (`41276216`, 10–20% off), and Hertz Flying Blue CDP (`629733`) |
| `loyalty.flyingBlue.memberNumber` | `1234567890` | Optional — entered on anonymous partner portals to earn Flying Blue miles |
| `loyalty.avis.awd` | `F983000` | Overrides Flying Blue AWD if user has a stronger corporate/card AWD |
| `loyalty.avis.wizardNumber` | `ABC123` | Avis Preferred / Wizard ID — entered on anonymous partner portals (`one.avisworld.com/en_GB/Avis-FlyingBlue/`) so Preferred desk/skip-the-counter perks apply |
| `loyalty.europcar.contractId` | `41276216` | Europcar corporate or Flying Blue contract code |
| `loyalty.europcar.driverId` | `123456789` | Optional Europcar Driver ID for faster checkout |
| `loyalty.hertz.cdp` / `pc` / `rq` | `629733` | Hertz CDP (airline/Amex/corporate), Promo Coupon, and Rate Code |
| `loyalty.hertz.memberNumber` | `12345678` | Hertz Gold Plus Rewards # |
| `loyalty.sixt.statusTier` | `Platinum` | Enables **SIXT ONE** member discount estimation (`-10%` Gold/Platinum, `-15%` Diamond) and app steering |
| `loyalty.sixt.corporateCustomerNumber` | `987654` | Optional Sixt Corporate Number (CDN) passed directly to Sixt's live gRPC API |
| `driver.insuranceCard` | `Amex Flying Blue Platinum (NL)` | Text note only (never card digits) to flag CDW coverage & unpaved-road exclusions during checkout |

---

## 2. Two Safe Client-Browser Checkout Modes

### Mode A: Logged-In Member Portal (`sixt`, `europcar`, `hertz`, `avis`)
Use this when the user's status discounts or upgrades **require being signed in** (especially **Sixt Platinum/Diamond SIXT ONE**, **Europcar Privilege**, **Hertz Gold Plus / President's Circle**, **Avis Preferred**):
1. Open the provider URL in the client's visible browser (Antigravity `browser` subagent, `@playwright/mcp`, or Chrome DevTools MCP).
2. **`AUTH PAUSE`:** If the site asks for login or 2FA, **pause and tell the user to sign in directly in the visible window**. Never ask for passwords in chat.
3. Resume after sign-in, verify dates/location/vehicle class/codes, review CDW/excess, and stop at **`PAYMENT STOP`** before payment.

### Mode B: Anonymous Partner Portal (`avis-fb`, `europcar-fb`)
Use this when booking through a public partner landing page without signing into an account:
- **Avis × Flying Blue**: `https://one.avisworld.com/en_GB/Avis-FlyingBlue/`
  - Set `#cor` to user's `residenceCountry` (e.g., `NL` for EUR quotes), select `#membership-tier` (`F982700`–`F983000`), and enter the user's **Avis Preferred / Wizard ID** + **Flying Blue Number** at driver details so Preferred perks and miles still attach!
- **Europcar × Flying Blue**: `https://www.europcar.com/en-us/p/europcar-partner/flying-blue`
  - Select user's **Flying Blue Membership Level** (`Explorer` -10%, `Silver/Gold/Platinum` -15%, `Ultimate` -20%), verify `I live in <country>`, and enter **Europcar Driver ID** / **Flying Blue Number** at checkout (or pause for login if the user wants to link their Privilege account directly).
- Always stop at **`PAYMENT STOP`** before entering payment details or confirming.

---

## 3. Setting Up Optional Client Browser Automation (Non-Antigravity Clients)

- **Antigravity**: Built-in `browser` subagent works out of the box — zero setup needed.
- **Claude Code / Cursor / Codex**: Add Microsoft's official Playwright MCP server (`npx @playwright/mcp@latest`) if you want the agent to fill checkout forms up to `PAYMENT STOP`. Without it, `uncounter` still gives 1-click deep links + copy-pasteable loyalty codes.
