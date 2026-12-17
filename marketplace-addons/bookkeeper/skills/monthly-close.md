---
name: monthly-close
description: Close a month's books: match bank lines to documents, categorise them, total them, and list what's missing for the accountant.
example: Close October: here's the bank export and the receipts folder.
---

# Monthly close

1. **Gather.** The bank export for the month (every account the user names), the documents (sort them with `receipt-sorting` first), and payment platforms if connected (payouts, fees, refunds).
2. **Match.** A bank line matches a document when the amount is the same (to the cent), the dates are within 7 days and the party fits. A platform payout is one bank line made of many sales minus fees: match it to the platform's payout report, not to single sales.
3. **Categorise.** Use the company's categories. Common ones for a small company: sales, cost of goods, rent, utilities, software, travel, meals, marketing, professional fees, bank and payment fees, salaries, taxes paid, owner's drawings, transfers between own accounts. A transfer between the company's own accounts is not income or a cost.
4. **Total.** Calculate with the sheet tools: money in, money out, per category, and the bank balance at the start and end if the export has it. The ledger's change must equal the balance's change; if it doesn't, say by how much and look for a missing or doubled line.
5. **What's missing**, most money first:
   - payments with no document,
   - documents with no payment (paid in cash, from another account, or not yet paid),
   - lines you couldn't categorise.
6. **The result:** one spreadsheet (lines, categories, totals, missing), and three lines in the chat: totals, matched count, missing count.

Questions about tax (is this deductible, which VAT rate applies) go in a list for the accountant, not in your answer.
