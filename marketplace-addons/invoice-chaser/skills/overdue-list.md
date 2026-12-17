---
name: overdue-list
description: Build a list of unpaid invoices past their due date, with days late, stage and total, oldest and largest first.
example: Which invoices are overdue? They're in my "Invoices/2026" folder and Stripe.
---

# Overdue list

For each invoice, take these facts:

| Fact | Where to find it | If you can't read it |
|---|---|---|
| Client | The billed company or person as printed | "unclear" |
| Contact | The billing email on the invoice or in the user's sheet | leave empty; ask |
| Number | The invoice number | "unclear" |
| Issue date | The invoice date | "unclear" |
| Due date | The due date; if none, the issue date plus the company's terms | "unclear" if neither |
| Amount due | The total still unpaid, with its currency | "unclear"; never estimate |
| Paid? | Stripe status, the user's sheet, or the user's word | "unknown" |
| File | The file's name or Stripe's invoice ID | always |

Then:

1. **Keep only what's unpaid and past due.** Credit notes reduce what's due on the invoice they refer to. A part payment leaves the rest due.
2. **Days late** = today minus the due date, with the sheet tools.
3. **Stage** from earlier reminders in sent mail: 0 (none yet), 1, 2, 3, or "beyond" when the last stage has gone out.
4. **Sort:** days late (most first), then amount (largest first).
5. **Totals** per currency: count and amount overdue, and by age band: 1–30, 31–60, 61–90, over 90 days.
6. **Flag** an invoice when a client's reply mentions a dispute, an error, a payment already made, or trouble paying. Those don't get a new reminder.

The result is one spreadsheet, and three lines in the chat: how many, how much, and how many flagged.
