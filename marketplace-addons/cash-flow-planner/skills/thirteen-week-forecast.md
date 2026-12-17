---
name: thirteen-week-forecast
description: Build a 13-week cash forecast, week by week, with inputs apart from results and the tight weeks marked.
example: Make a 13-week cash forecast from today. Bank export and open invoices are in "Finance/December".
---

# Thirteen-week forecast

## The sheet

**Inputs** (one tab or block, every line with its source):

| Line | Amount | Currency | Expected date | Repeats | Source |
|---|---|---|---|---|---|

Sources are "invoice <number>", "bank pattern", "user said" or "bill <number>". Settings in the same block: start date, opening balance, minimum balance, usual client delay in days.

**Forecast** (calculated only from the inputs, with sheet formulas):

| Week (Monday date) | Opening balance | Money in | Money out | Net | Closing balance | Below minimum? |
|---|---|---|---|---|---|---|

Closing balance = opening balance + money in − money out. Next week's opening = this week's closing.

## Steps

1. **Opening balance:** from the export on the start date, or the user's figure.
2. **Money in:** open invoices at their due date plus the usual client delay; regular receipts found in the bank's past months (same party, similar amount, steady rhythm) only when the user confirms them.
3. **Money out:** bills at their due date; regular payments the user listed; regular payments found in the past months, again only when confirmed.
4. **Unsure lines** (a client who often pays late, a bill with no date) go in with a note, not left out silently.
5. **Mark** every week whose closing balance is under the minimum, and list the three biggest outgoing lines that week.
6. **What if:** for each tight week, up to three moves, each on its own copy of the forecast:
   - a named invoice collected earlier,
   - a named bill paid later (only if the user says the supplier may agree),
   - a cost delayed or dropped.
   Show the new lowest balance for each.

## The result

The sheet (inputs, forecast, what-ifs), and three lines in the chat: the lowest week and its balance, how many weeks fall under the minimum, the move that helps most.
