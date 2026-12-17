---
name: break-even
description: Find the sales volume or price where income covers costs, with the margin of safety and low, expected and high scenarios.
example: How many coffees a day do we need to sell to cover the new café's costs?
---

# Break-even

## Inputs (each with its source and "data" or "assumption")

- Price per unit (or average sale)
- Variable cost per unit
- Fixed costs per period (and which period: month or year)
- Expected units per period (for the margin of safety)
- One-off start-up costs, if the question is about a new venture, and the period to pay them back

## Model (sheet formulas)

| Measure | Formula |
|---|---|
| Contribution per unit | price − variable cost per unit |
| Break-even units | fixed costs ÷ contribution per unit |
| Break-even sales | break-even units × price |
| Break-even price at a given volume | fixed costs ÷ units + variable cost per unit |
| Margin of safety | (expected units − break-even units) ÷ expected units |
| Payback of start-up costs | start-up costs ÷ (contribution per unit × expected units − fixed costs), in periods |

## Scenarios

Low, expected and high: price, variable cost and fixed costs each move as the user sets (or by ranges the user agrees to). Show break-even units for each, and per day or per week if that's easier to picture.

## Checks

- If contribution per unit is zero or negative, there is no break-even: say so plainly.
- Payback only makes sense when expected profit per period is above zero; otherwise say it never pays back on these inputs.
- Round units up: you can't sell part of a coffee.

## The result

The sheet, and in the chat: the break-even in units and money, per day or week, the margin of safety, and the input that moves it most.
