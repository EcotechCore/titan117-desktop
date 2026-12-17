---
name: pricing-model
description: Build a small pricing and unit-economics model: cost per unit, margin, contribution, and how volume and profit move with price, in low, expected and high scenarios.
example: What happens to our profit if we raise the price of the basic package from 49 to 59 a month?
---

# Pricing model

## Inputs (each with its source and "data" or "assumption")

- Price per unit (today, and the ones to test)
- Variable cost per unit (materials, payment fees, delivery, hours × rate)
- Fixed costs per period (rent, salaries, software)
- Units sold per period today
- How volume may change with price: the user's estimate, or past data if they have it (an earlier price change). Never a figure from memory.
- Taxes only as the user's figures show them (state whether prices are with or without VAT)

## Model (sheet formulas, from the inputs only)

| Measure | Formula |
|---|---|
| Contribution per unit | price − variable cost per unit |
| Contribution margin | contribution per unit ÷ price |
| Total contribution | contribution per unit × units |
| Profit | total contribution − fixed costs |
| Volume needed to keep today's profit at a new price | (today's profit + fixed costs) ÷ new contribution per unit |

## Scenarios

For each price tested, three columns: low, expected, high, where only the volume change (and any cost the user is unsure of) moves. Show profit for each.

## Checks

- Variable costs are per unit, fixed costs per period: don't mix them.
- If contribution per unit is zero or negative, say so first: no volume saves it.
- Show the volume a price change needs in plain words: "at 59, you can lose up to N customers a month and still earn what you earn today".

## The result

The sheet (inputs, model, scenarios), and in the chat: the best and worst case for each price, the break-even volume change, and what the owner should check before deciding (for example, asking a few customers).
