---
name: receipt-sorting
description: Read receipts and invoices (PDF, photos, scans) and pull out the facts a ledger needs, without guessing.
example: Read the receipts in my "Receipts/November" folder and list them in a table.
---

# Receipt sorting

For each document, take these facts and nothing else:

| Fact | Where to find it | If you can't read it |
|---|---|---|
| Date | The issue date (not the due date) | "unclear" |
| Other party | The seller's name as printed | "unclear" |
| Total | The amount paid, with its currency | "unclear"; never estimate |
| VAT | The VAT amount and rate, if shown | leave empty |
| Document number | Invoice or receipt number | leave empty |
| Kind | receipt, invoice, credit note, refund, statement | "other" |
| File | The file's name | always |

Checks:
- **Credit notes and refunds** are money back: mark them so, never as a cost.
- **Duplicates:** the same party, total and date twice (a photo and a PDF of one receipt) is one document; list both files on one line.
- **Several pages** of one invoice are one document.
- **Foreign currency:** keep the currency as printed.
- **Handwriting or a blurry photo:** say which fact you couldn't read and ask for a better copy rather than guessing.
- **Private details** (card numbers, ID numbers, home addresses of people) are not copied. The last four digits of a card at most.

The result is a table, one line per document, sorted by date, with a count of documents and of lines with something unclear.
