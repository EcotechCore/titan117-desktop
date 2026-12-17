---
name: monthly-pnl-review
description: Review a month's profit and loss against earlier months: margins, trends and what changed, in one sheet and a few plain lines.
example: Review November's P&L against the last six months. The exports are in "Finance/P&L".
---

# Monthly P&L review

## Gather

The P&L for the month and the earlier months the user chose, from the same accounting program if possible. Map each line to one of these groups (use the company's own groups if memory has them):

- Revenue
- Cost of sales (materials, goods, direct labour, subcontractors)
- Operating costs (staff, rent, software, marketing, travel, professional fees, other)
- Depreciation
- Financial costs and income (interest, exchange differences)
- Taxes on profit (as the export shows them; never calculated by you)

## Calculate (sheet formulas)

| Measure | Formula |
|---|---|
| Gross profit | revenue − cost of sales |
| Gross margin | gross profit ÷ revenue |
| Operating result | gross profit − operating costs − depreciation |
| Operating margin | operating result ÷ revenue |
| Change on last month | this month − last month, and as % |
| Change on the same month last year | if the export has it |
| Rolling average | the last three months, to smooth one-off months |

## Read the trends

- Which lines grew faster than revenue, and which slower.
- One-off items (a large invoice, a yearly bill paid at once): name them and show the result without them.
- Months that don't compare well (a holiday month, a month with a price change): say so.

## The result

One sheet (lines by month, the measures, a small chart of revenue and margins), and in the chat: this month's result, the margin trend in one line, the two lines that moved most, and anything that looks wrong in the export.
