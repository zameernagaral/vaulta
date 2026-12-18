# Vaulta · Brushed Gold

**Approved direction A** pairs obsidian #0B0E14 with champagne #E8C574 and warm ivory #FAF8F2.
A thin line of light catches the top edge of each metal card. Amounts stay still as the phone moves.
Direction B, Mint Press, paired matte graphite #101615 with mint #8DE1BB and pale sage #F3F8F4. Keep it out of the shipped theme.

## Reading the ledger

Use Android’s system sans (Roboto) for names and instructions, system monospace for amounts, dates and counts.
Use tabular-nums (`fontVariant: ['tabular-nums']`) for every KPI, streak and counter. Align money to the trailing edge.
Format INR with Indian grouping, retain paise when present and keep the sign beside ₹. Use “Transfer” with a direction arrow.

| Role | Size / line height at default scale (sp) | Weight |
| --- | --- | --- |
| Wallet net, entry amount | 32 / 40 mono | 700 |
| Screen title | 24 / 32 sans | 700 |
| KPI, section title | 20 / 28 mono or sans | 600 |
| Row, input, action | 16 / 24 sans or mono | 400 or 600 |
| Date, hint, chart label | 14 / 20 mono or sans | 400 |
| Tab label | 12 / 16 sans | 600 |

Keep system scaling enabled without a cap. Let lines and containers grow. At 200% stack KPIs and move amounts below names.
For very long amounts wrap at grouping separators, preserving one spoken value. Never ellipsize money or shrink labels to fit.

## Materials and contrast

| Token | Dark default | Light | Use |
| --- | --- | --- | --- |
| Canvas | #0B0E14 | #FAF8F2 | Page and system bars |
| Metal | #171C25 | #FFFFFF | Wallet, feed, tabs |
| Raised | #232A35 | #EEECE5 | Sheet, selected row, keypad |
| Ink | #F7F8FA | #181B21 | Names, values, headings |
| Secondary | #BBC3CF | #505865 | Hints, inactive labels, streak |
| Edge | #8491A2 | #68707B | Control outlines and chart marks only |
| Champagne | #E8C574 | #765510 | Selected tab, focus, primary action |
| Amber | #FFC56A | #844800 | ≥80% budget, “Near limit” |
| Coral | #FF958C | #AB302A | ≥100% budget, “Limit reached”, errors |

Use foreground tokens on any of the three opaque surfaces. Use the Canvas color for text and icons on Champagne fills.
Maintain ≥4.5:1 for text and ≥3:1 for essential UI against adjacent colors. Separate chart segments with canvas gutters.
Champagne is the sole accent, ≤5% of each viewport. Use a small gold check on a neutral Save button.
Reserve warning colors for status with text and an icon. Distinguish categories by glyph, label and hatch. No colored glow.

Use an 8dp rhythm with 16dp gutters, 8dp row gaps, 16dp padding and 24dp between sections.
Round controls by 8dp, cards by 16dp and sheet tops by 24dp. Raise surfaces by tone and a 1px inner glint. Omit drop shadows.
Give the seven wallets distinct grain directions and engraved icons. Keep the balance on opaque metal.
Limit gyroscope tilt to ±4° on the card frame, with a reflection confined to its rim. Stop offscreen and rest flat without sensors.

## One Android shell

Wrap Expo Router Native Stack and Bottom Tabs in ScreenShell. Auth and biometric lock hide the ledger and tab bar.
Use SafeAreaView once per exposed edge. Match StatusBar icons to the canvas. Pad landscape cutouts on both sides.
Reserve a 64dp minimum metal bar above the bottom inset. Give equal widths to these icon and visible label pairs, in order.

| Tab | Icon | First view |
| --- | --- | --- |
| Records (start) | Receipt | Month, Expense / Income / Total, Safe today, date groups |
| Analysis | Donut | Expense Overview, view picker, Top 3 Spending Leaks |
| Budgets | Gauge | Spent vs limit, category bars, Bills and Goals |
| Accounts | Wallet | Net, expense and income, layered cards |
| Categories | Tags | Expense / Income switch, editable rows |

Use 24dp icons and a short gold underline for selection. Announce selected state. Preserve tab scroll, filters and month.
If labels overflow, expand bar height and allow horizontal scrolling with full intrinsic label widths. Reveal the active tab on focus.
Every hit area is ≥48×48dp, including arrows, chips and dismiss controls. Keep hit areas separate.
Use a 56dp minimum stack header with leading title and trailing Settings. Records adds Search and a streak below the title.
Child screens show Back and title. Android Back closes keyboard, then sheet, then child. Return focus to the opener.
Float a 56dp “+” labeled “Add transaction” 16dp above the bar and 16dp from the trailing edge on Records and Accounts.
Reserve 88dp of list clearance above the bar on those tabs. Use memoized FlatList rows with swipe and visible action menu.

## Quick entry · the coin landing

Open /quick-add from + or a record’s Edit action. Reuse the sheet frame for account, category and limit edits.
Start at 72% of usable height. Drag the handle to full height or tap Expand. Provide Close and confirm discard for dirty drafts.
Trap focus inside. Use KeyboardAvoidingView, a scrolling body and sticky Save above the keyboard or bottom inset, counted once.
Show Expense / Income / Transfer, amount, smart input, last account and six frequent categories. Transfer uses From and To.
Offer a haptic keypad in place of the keyboard. Preview “180 snacks upi lite” as ₹180 · Snacks & Tea · UPI Lite before Save.

1. On Save, block repeat taps. Wait for local acceptance. On error retain the draft and focus its inline error.
2. Center an 80dp minted coin and the saved amount in the sheet. Flip the coin as it falls 104dp over 360ms on the UI thread.
3. At contact spring in the check, expand a fading ring and fire Android confirmation feedback. Hold for 520ms from contact.
4. Crossing 100% replaces that impact with two pulses 90ms apart. Never replay on cloud sync or rerender.

Target 60fps and a practiced log under 4s. Reduced motion uses a static check and flat cards. Respect disabled haptics.
Announce “Saved” or “Saved offline” immediately. Keep pending rows labeled until sync. Uncached months show Retry.
Use CONTENT.md for empty prompts. Keep the next action visible and distinguish filtered results from a new ledger.
