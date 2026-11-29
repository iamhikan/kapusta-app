# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Two people of one family in Novi Sad, Serbia. Aleksey runs the books (family budget, his PR company, taxes) and checks
the month several times a day. Angelina sees the family branch and her beauty salon; she opens the app to answer
"can we still spend on X this month?" and "where did the money go?". Both open it from the Telegram bot «Капуста» on
an iPhone, often on the move, one hand, light or dark theme.

## Product Purpose

A Telegram Mini App over the family ledger (beancount, `fin` on a home Mac). The chat records money by voice, text,
SMS and receipts; the app shows the whole picture the chat cannot: budget health of the month, every operation,
spending by category over any period, trends. Success: in under ten seconds a person knows whether the month is on
track, what is over, and why.

## Positioning

The numbers are the same numbers the bot says in chat (`fin budget`, `fin spent`), computed by the same code, from a
ledger reconciled with the bank. It is a family tool, not a generic budgeting app: it knows the family's wallets
(«Нал Алексея», «Нал дома»), their limits, receipts with item prices, and the rules of their budget («норма»,
«резерв», regular payments 🔁, mandatory payments 📌).

## Operating Context

- Opened from the bot's menu button or from «Открыть в Капусте» under a bot answer (deep link to a screen and period).
- Telegram theme colours (`themeParams`), Telegram BackButton, haptics, CloudStorage; iOS first, Android, Desktop.
- When the Mac sleeps the app shows the last snapshot of «Здоровье» with «данные на …».
- Reads only, except one write: changing the category of an operation or of a receipt item.

## Capabilities and Constraints

- Three tabs: Здоровье (month health, limits, balances), Операции (all operations by day, search, filters, card),
  Категории (period chips, breakdown, months, days heatmap). v2 screens live inside them: Бюджет, Остатки, Покупки,
  По дням.
- Server decides what each viewer sees; Angelina never sees Aleksey's PR, taxes, invoices, or secret-gift details.
- Static ES modules without a build step, own SVG charts, published on GitHub Pages; API on the Mac via Funnel.
- Tests: `node --test` (fake DOM). Numbers on the page must equal the chat's numbers.
- Russian UI. Terms that must stay: «норма», «лимит», «резерв», «перелив», «сверх нормы», «выигрыш/потеря на обмене».

## Brand Commitments

Name «Капуста». Colours come from the Telegram theme (`themeParams`), light and dark are mandatory. Since
28.11.2026 the owner allows a full redesign: the old «Родной» look (decision 1, 11.11.2026) is evidence, not a
binding style; root functionality stays. Since 29.11.2026 the colours are binding again: the owner kept the v2 layout
(tag `ui-v2-p54a`) but restored the «Родной» palette of p50a — green/yellow/orange/red bars, red «сверх», blue
(link-colour) charts and heatmap, accent-filled segments, green «✓ хватает». Do not change the palette to win a critique.

## Evidence on Hand

Real ledger data on the stand (`scratchpad/stand`, copy of ledger and data). Spec — `~/Finance/docs/miniapp-spec.md`;
decisions — `~/Finance/docs/decisions.md`; reviews — `~/Finance/docs/ui-review-2026-11-26.md`,
`.impeccable/critique/`.

## Product Principles

1. Conclusion first: every screen says in words what the numbers mean before showing the numbers.
2. One meaning per sign: a colour, a «+», a hatch means the same thing on every screen.
3. The chat and the app agree: same number, same word.
4. Calm by default: alarm only where action is possible.
5. Help is where the question is: a term is explained next to the term.

## Accessibility & Inclusion

WCAG 2.2 AA: text contrast 4.5:1 on Telegram theme colours (`js/theme.js` corrects), 200 % text without clipping,
320 px width, VoiceOver headings per day, touch targets 44 px (heatmap cells 31 px by design), reduced motion.
