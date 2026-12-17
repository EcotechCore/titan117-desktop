---
name: quiet-customer-signals
description: Find the customers who have gone quiet, are buying less, or are coming up for renewal, with the facts behind each.
example: Which of our customers haven't ordered in a while, and whose contracts end in the next two months?
---

# Quiet customer signals

**Agree what "quiet" means** for this business first. If memory or the user doesn't say, work it out from the data: each customer's usual gap between orders (the middle value of their gaps). A customer is quiet when the time since their last order is more than twice their usual gap. Customers with fewer than three orders get "too few orders to say".

**Signals**, each from the data only:

| Signal | The fact behind it |
|---|---|
| Gone quiet | Last order date, usual gap, days since |
| Buying less | Orders or spend in the last 3 months against the 3 before, as a percentage |
| Renewal coming | Contract or subscription end date within the period the user names (default: 60 days) |
| Unanswered | Their last mail to the company has no reply |
| Unhappy | A complaint in their recent mail (quote one short line) |

Calculate with the sheet tools, never in your head.

**The list**, one line per customer: name, signals, the facts, last contact, value over the last 12 months, and a suggested next step (check in, answer their mail first, user to call). Most value first.

Separate:
- customers who said they're leaving, or complained recently: for the user,
- customers who asked not to be contacted: never on the list to contact.

The result is the list and three lines in the chat: how many quiet, how many renewals, the biggest by value.
