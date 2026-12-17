---
name: efactura-reconcile
description: Read e-Factura XML invoices downloaded from SPV and reconcile them with the bank export and the company's own sales and purchase lists.
example: Reconciliază facturile e-Factura din noiembrie cu extrasul de cont. XML-urile sunt în "Contabilitate/2026-11/SPV".
---

# e-Factura reconciliation

## Read each invoice

e-Factura files are UBL XML. Take these facts and nothing else:

| Fact | Where in the XML | If you can't read it |
|---|---|---|
| Number | `cbc:ID` (the invoice's own) | "unclear" |
| Issue date | `cbc:IssueDate` | "unclear" |
| Due date | `cbc:DueDate` or the payment terms | leave empty |
| Type | `cbc:InvoiceTypeCode` (an invoice or a credit note) | "other" |
| Supplier | name and tax ID in `cac:AccountingSupplierParty` | "unclear" |
| Customer | name and tax ID in `cac:AccountingCustomerParty` | "unclear" |
| Direction | sale if the supplier is this company, purchase if the customer is | ask |
| Total | `cac:LegalMonetaryTotal/cbc:PayableAmount` with `cbc:DocumentCurrencyCode` | "unclear"; never estimate |
| VAT | `cac:TaxTotal/cbc:TaxAmount`, as written | leave empty |
| File | the file's name | always |

A PDF without its XML is read with the document tools, and marked "PDF only". A signature file next to the XML is not an invoice; skip it.

## Match

1. **e-Factura to bank:** the same amount (to the ban), the other party fits (name or tax ID in the bank's description), dates within a reasonable window after the due date. One payment for several invoices, or several payments for one, are fine: show which.
2. **e-Factura to the company's lists:** the same number, party and total.
3. **Credit notes** reduce the invoice they refer to; never count them as a new sale or cost.

## List, most money first

- **In the company's lists but not in SPV:** an invoice issued or received that has no e-Factura file in the folder.
- **In SPV but not in the company's lists:** an e-Factura the company didn't record.
- **Bank payments with no e-Factura.**
- **e-Factura with no payment** (not yet paid, paid in cash or from another account).
- **Differences:** same invoice, different amount or date.

Whether a missing e-Factura is a problem, and what to do about it, is a question for the expert contabil, not your answer.

## The result

One spreadsheet (every invoice, its match, the lists above, totals by sales and purchases), and three lines in the chat: matched, missing, differences.
