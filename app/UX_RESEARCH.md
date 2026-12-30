# UX research — תקציב משפחתי

Method: Yuval Avidani (benchmark → heuristics → first-time critique → mockups → ship).  
Audience: Israeli Haredi couple on an iPhone, Hebrew RTL first; Russian secondary. Offline-first, no jargon.

## 1. Benchmark

| App | What feels premium / clear | Take for us |
|-----|----------------------------|-------------|
| **YNAB** | Home is a command center: status, left-to-assign, top priorities, one FAB. Short labels. Alerts sit above numbers. | One home question (“how much is left?”), one primary action, alert strip before detail. |
| **Monarch** | Calm dashboard, soft cards, customizable widgets, clear “left to budget” hero. Progress bars for income/expense/goals. | Soft elevated cards, generous whitespace, hero remaining amount. |
| **Copilot Money** | Strong visual hierarchy, round category marks, “To Review” next step, polished empty/dark states. | Next-step cue, round member avatars, intentional empty states. |
| **RiseUp (IL)** | Hebrew-first clarity, plain language, actionable alerts, family-oriented trust. | Plain Hebrew (not Mesila jargon), couple-facing copy, skippable guidance. |

Shared premium signals: calm color (not neon purple), large money figures, short copy, 44px+ taps, consistent icon language, subtle motion, empty states that teach the next tap.

## 2. Heuristics (NN/g · Apple HIG · WCAG 2.2 AA)

| Check | Current gap | Target |
|-------|-------------|--------|
| Visibility of system status | Sync line is easy to miss; no “are we OK?” | Status pill on home (תקין / זהירות / חריגה). |
| Match real world | “יתרה חודשית משוקללת” is Mesila jargon | Short title + tooltip/help. |
| User control | Delete has confirm but no undo | Undo toast after delete. |
| Consistency | Tools grid is text-only; FAB is raw “+” | Inline SVG icon set everywhere. |
| Error prevention | Different-household join can surprise | Explicit warning before join. |
| Recognition | 13 More tools look like a form menu | Icons + one-line plain Hebrew. |
| Flexibility | No dark mode / large text | `prefers-color-scheme`, theme toggle, rem scale. |
| Aesthetic | Home dumps six Mesila rows + walls of muted text | Hero + collapsed Mesila + recent. |
| Help | Onboarding absent | Short skippable wizard with progress. |
| Touch (HIG) | Some controls &lt; 44px (lang 40px) | Min 44×44. |
| Contrast (WCAG AA) | Soft ink on cream is mostly OK; gold on cream needs check | Verify 4.5:1 body, 3:1 large. |
| Focus | Buttons lack visible focus ring | `:focus-visible` ring. |
| Labels | Many selects use sr-only (good); amount needs bigger keypad feel | Large amount field, `inputmode="decimal"`. |

## 3. First-time critique (screen → problem → fix)

| Screen | Problem | Fix |
|--------|---------|-----|
| **Home** | First viewport is brand + tagline + dense Mesila; “how much left / are we OK / what next?” takes &gt;3s | Hero remaining + status pill + primary CTA; Mesila collapsed; members on home. |
| **Home Mesila** | Six KV rows + long note before recent activity | `<details>` summary “תמונת מסילה” with `?` tooltips. |
| **Home recent** | Empty state is text only | Illustration + single CTA to add. |
| **History** | Looks like a filter form; actions compete with amounts | Cleaner cards, swipe-friendly actions, undo. |
| **Add entry** | Amount field is small; validation only via toast | Large amount, inline error, smart defaults kept. |
| **Reports** | Chart-first with little narrative | Keep charts; clearer empty; member filter visible when shared. |
| **More** | 13 text cards, jargon titles | Icons, shorter subtitles, group (כסף / בית / מערכת). |
| **Shared account** | Invite flow buried; members not on home | Avatars on home; invite as obvious step; QR still available. |
| **Join (other household)** | No warning that local budget merges into that household | Warning callout on the join form. |
| **Nav** | Labels OK; icons OK; FAB overlaps mental model of “next action” | Keep FAB; also surface “הוספה” on home. |
| **Onboarding** | None | 4-step skippable wizard with progress. |
| **PWA** | Basic icons; no splash / maskable | Maskable icons, splash colors, apple meta. |
| **Dark / large text** | Unsupported | Theme + rem typography. |
| **Russian** | Layout LTR OK; some Hebrew-length assumptions | Same hierarchy; verify 390px wrap. |

## 4. Home mockups

### Direction A — Calm Ledger (chosen)

Soft parchment + teal/gold. Status pill, large **נותר החודש**, member avatars, one gold primary action, Mesila collapsed. Matches Haredi calm + brand; answers in 3 seconds.

Artifacts: `mockup-home-a-calm.png`

### Direction B — Command Center

YNAB denser: alert strip, progress bar, action cards, six Mesila tiles. Powerful but busier; risks “dashboard fatigue” for a couple opening the app mid-week.

Artifacts: `mockup-home-b-command.png`

**Pick: A.** Implement A’s hierarchy on the real home screen while keeping Mesila numbers available under a short expandable section.

## 5. Implementation notes (this pass)

- Do not change Mesila math, sync protocol, ciphertext rules, or backup validation.
- Add warning copy for different-household join; fix `SHARED_ACCOUNT.md` (revoke/rejoin paragraph incorrectly said any other household auto-joins).
- Document before/after screenshots under `/opt/cursor/artifacts/`.
- Shipped: Calm Ledger home (status pill, נותר החודש, members, one CTA), collapsed Mesila + `?` tip, SVG tools/FAB, onboarding wizard, dark + large text, undo toast, join-other warn, maskable icon + splash, SW v12.

## 6. Quick start: choices instead of a blank form

David’s constraint is energy, not knowledge: “I often give up, I don’t have the energy to enter all the details now.” A first session that asks for exact salary, rent, and every bill fails before the budget exists. The redesign asks for recognition, then lets the household correct one small thing later.

**Cognitive load.** Working memory is small. Six short screens beat one ledger form. Each screen has one question, chips of at least 44px, and “later”. No step requires typing. Food is not asked: it is estimated from household size, because people can recognize a family size more easily than a monthly grocery total.

**Recognition over recall (NN/g).** Nielsen Norman Group’s recognition-over-recall heuristic says interfaces should show options rather than force people to remember amounts. Salary bands (up to 4,000, 4–7, 7–10, 10–14, 14+), housing bands, and preset bills do that. An exact amount stays available and optional.

**Defaults.** The expense step starts with typical items already on, each showing a planning amount. One tap accepts the set. Defaults are marked as estimates, with the basis stored in `setup-constants.js`, and every amount stays editable.

**Progressive disclosure.** The full category list, dates, notes, and classification stay behind the daily add sheet. Home shows a progress ring (“budget accuracy”) and at most one question card per day, such as the electricity range. Yearly costs (Pesach, Sukkot, bein hazmanim, holiday clothes, simchas) are a checklist, one tap each. Fixed bills are confirmed for the month in one tap instead of being typed again. Bank CSV import is optional, local, and categorized by merchant words.

**How other apps onboard.** YNAB asks for accounts and income before the budget feels real, which is accurate but heavy for a tired first evening. RiseUp connects to the bank and categorizes after the fact, which removes typing but needs an account link. Monarch starts from linked accounts and a calm dashboard. This app cannot depend on a bank link, so it borrows RiseUp’s “recognize the merchant / the usual bill” idea and YNAB’s “give every shekel a job”, while keeping the first minute to taps. Monarch’s calm home stays: the estimate is visible, and the correction is one card, not a setup project.

**Shared household.** The quick start now writes planned amounts, marked as estimates, plus recurring templates. It does not invent transactions. The daily question updates the matching plan, and setup answers sync with the household. Existing entries and confirmed plans stay in place.

## 8. After the first minute

The next screens stay tap-first. Home shows what is safe to spend today from the plan, unpaid fixed bills, and days left. A monthly couple meeting walks through balance, yearly fund, debts, next month, and one conclusion. Yearly costs appear as the next three dates, with whether the yearly fund covers them. Debts can be named by type chips. Classification and payment method stay optional. Wishes wait a week. Documents, food per person, and an example split are available without a long form. Dollar display stays under advanced settings. Mesila lines are paraphrased, not copied.

## 7. Before / after artifacts

| Screen | Before | After |
|--------|--------|-------|
| Home he 390 | `ux-before-home-he-390.png` | `ux-after-home-he-390.png` |
| Home ru 390 | `ux-before-home-ru-390.png` | `ux-after-home-ru-390.png` |
| Add he 390 | `ux-before-add-he-390.png` | `ux-after-add-he-390.png` |
| History he 390 | `ux-before-history-he-390.png` | `ux-after-history-he-390.png` |
| Shared | `ux-before-shared-ru-390.png` | `ux-after-shared-invite-he-390.png`, `ux-after-join-warn-he-390.png` |
| Mockups | — | `mockup-home-a-calm.jpg` (chosen), `mockup-home-b-command.jpg` |
