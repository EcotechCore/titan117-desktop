---
name: question-to-table
description: Turn a plain question about a spreadsheet into a table or chart, with the steps taken and the rows left out, so the answer can be checked.
example: In sales-2026.xlsx, which five products brought in the most money between September and November?
---

# Question to table

## 1. Pin the question

Write it as: **measure** (what to count or add) by **group** (per what) for **filter** (which rows), **sorted** how.
"Which five products brought in most money in the autumn" → sum of amount, by product, for dates 1 Sep–30 Nov, top 5 by sum.

If a part is missing (which dates? money with or without VAT?), ask.

## 2. Check the data

| Check | What to do |
|---|---|
| Header row | Find the real one; some files have titles above it |
| Types | Dates are dates, amounts are numbers (watch "1.234,56" against "1,234.56") |
| Blanks | Count them in the columns the question uses |
| Duplicates | Same row twice: count, and ask before dropping if unsure |
| Odd values | Negative quantities, dates in the future, totals rows inside the data |
| Units and currencies | One per total |

## 3. Calculate

With the sheet tools: filter, group, then the measure (sum, count, average, median). Prefer the median over the average when a few large values pull the average.

## 4. Show it

- **Table:** the groups, the measure, and the share of the total when it helps.
- **Chart**, only when it helps: bars to compare groups, a line for change over time, nothing in 3D, no pie with more than five slices. Label the axes with units.

## 5. Show how

Under the result:
- **Steps:** file, sheet, columns, filters, grouping, measure.
- **Left out:** how many rows and why (blank key, duplicate, outside the dates, broken value).
- **Rests on:** the number of rows used, and the date range.
- **Unsure:** anything you had to interpret.

The result is one artifact, and one or two lines in the chat with the answer.
