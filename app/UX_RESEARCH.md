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

## 6. Before / after artifacts

| Screen | Before | After |
|--------|--------|-------|
| Home he 390 | `ux-before-home-he-390.png` | `ux-after-home-he-390.png` |
| Home ru 390 | `ux-before-home-ru-390.png` | `ux-after-home-ru-390.png` |
| Add he 390 | `ux-before-add-he-390.png` | `ux-after-add-he-390.png` |
| History he 390 | `ux-before-history-he-390.png` | `ux-after-history-he-390.png` |
| Shared | `ux-before-shared-ru-390.png` | `ux-after-shared-invite-he-390.png`, `ux-after-join-warn-he-390.png` |
| Mockups | — | `mockup-home-a-calm.jpg` (chosen), `mockup-home-b-command.jpg` |
