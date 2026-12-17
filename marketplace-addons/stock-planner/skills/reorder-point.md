---
name: reorder-point
description: Work out each item's reorder point and order quantity from sales history, stock and lead times, with the formula shown in the user's own numbers.
example: Here's our sales export for the last six months and the stock list: what should we reorder this week?
---

# Reorder point

Do every calculation with the sheet tools, in columns the user can check.

1. **Clean the data.** One line per item: item code and name, quantity sold per day (or per week). Leave out returns, or subtract them, and say which. Note items with fewer than 30 days of sales.
2. **Average daily sales** = units sold in the period ÷ days in the period (count the days the shop was open, if the user gives them). Use the last 90 days unless the user picks another period; for seasonal items, use the same period last year if the data has it, and say so.
3. **Safety stock.** The simple default, which the user may change:
   safety stock = (highest daily sales × longest lead time) − (average daily sales × average lead time).
   If the user gives only one lead time, use extra days instead: safety stock = average daily sales × the extra days the user chose. Show which method you used.
4. **Reorder point** = average daily sales × lead time (days) + safety stock.
5. **Reorder now?** Yes when stock on hand + stock on order ≤ reorder point.
6. **How much.** Enough to last until the next order arrives:
   order quantity = average daily sales × (lead time + days between orders) + safety stock − stock on hand − stock on order.
   Round up to the pack size and to the minimum order. Never below zero.
7. **Days left** = stock on hand ÷ average daily sales. Sort by this, fewest first.
8. **Slow movers:** items with stock but no sales in the period, or more than 180 days of stock.

Show one worked line in the chat, like:
"Mugs: 2.5 a day × 10 days + 8 safety = reorder at 33. Stock 30, so reorder 2.5 × (10 + 14) + 8 − 30 = 38, rounded to 40 (boxes of 10)."

The result: a spreadsheet with every column above, and the items with missing figures listed at the end.
