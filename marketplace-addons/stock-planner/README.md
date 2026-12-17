# Stock planner

An agent for [Titan117](https://titan117.com): it tells a shop when to reorder and how much, from its own sales and stock figures, with the formula shown.

- **Reads:** your sales history and stock levels (sheets or CSV), suppliers' lead times and minimum orders, your shop system if connected (read only).
- **Gives:** a reorder list with the reorder point and quantity per item (reorder point = average daily sales × lead time + safety stock, in your numbers), the items that will run out first, slow movers, a draft order list per supplier.
- **Never without your yes:** it never places an order, contacts a supplier, changes stock or prices in your shop system, or renames or deletes your files.
- **Comes with:** Reorder point.

Install it from the Marketplace in the Titan117 app. Before anything is added you see what it may do, its licence and our checks. Every action still goes through your approvals.

MIT licence. Written and checked by the Titan117 team.
