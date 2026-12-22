// The coding benchmark's Python tasks (decisions §109, batch 7). Standard
// library only: the tests run with `python -m unittest`, nothing to install.
import type { BenchTask } from './types'

const head = (imports: string): string => `import unittest\n\n${imports}\n\n\n`
const tail = `\n\nif __name__ == "__main__":\n    unittest.main()\n`

export const PY_TASKS: BenchTask[] = [
  {
    id: 'py-word-count',
    language: 'python',
    kind: 'bug',
    request:
      'word_count in shop/text.py counts "Honey," and "honey" as different words. Count words without their punctuation and without regard to capitals; the keys are lower-case.',
    files: {
      'shop/__init__.py': '',
      'shop/text.py': `def word_count(text):
    counts = {}
    for word in text.split(" "):
        counts[word] = counts.get(word, 0) + 1
    return counts
`
    },
    tests: {
      'tests/__init__.py': '',
      'tests/test_text.py':
        head('from shop.text import word_count') +
        `class WordCount(unittest.TestCase):
    def test_ignores_case_and_punctuation(self):
        self.assertEqual(
            word_count("Honey, honey!  Wax; honey."), {"honey": 3, "wax": 1}
        )

    def test_empty(self):
        self.assertEqual(word_count("   "), {})
` +
        tail
    },
    hidden: {
      'tests/test_text_hidden.py':
        head('from shop.text import word_count') +
        `class WordCountHidden(unittest.TestCase):
    def test_lines_and_apostrophes(self):
        self.assertEqual(
            word_count("don't stop\\nDon't"), {"don't": 2, "stop": 1}
        )
` +
        tail
    },
    solution: {
      'shop/text.py': `import re


def word_count(text):
    counts = {}
    for word in re.findall(r"[^\\W_]+(?:'[^\\W_]+)*", text.lower()):
        counts[word] = counts.get(word, 0) + 1
    return counts
`
    }
  },
  {
    id: 'py-median',
    language: 'python',
    kind: 'bug',
    request:
      'median in shop/stats.py is wrong for an even number of values and sorts the caller’s list in place. Fix both; an empty list raises ValueError.',
    files: {
      'shop/__init__.py': '',
      'shop/stats.py': `def median(values):
    values.sort()
    return values[len(values) // 2]
`
    },
    tests: {
      'tests/__init__.py': '',
      'tests/test_stats.py':
        head('from shop.stats import median') +
        `class Median(unittest.TestCase):
    def test_odd_and_even(self):
        self.assertEqual(median([3, 1, 2]), 2)
        self.assertEqual(median([4, 1, 3, 2]), 2.5)

    def test_leaves_the_list_alone(self):
        values = [3, 1, 2]
        median(values)
        self.assertEqual(values, [3, 1, 2])

    def test_empty(self):
        with self.assertRaises(ValueError):
            median([])
` +
        tail
    },
    solution: {
      'shop/stats.py': `def median(values):
    if not values:
        raise ValueError("median of nothing")
    ordered = sorted(values)
    mid = len(ordered) // 2
    if len(ordered) % 2:
        return ordered[mid]
    return (ordered[mid - 1] + ordered[mid]) / 2
`
    }
  },
  {
    id: 'py-merge-intervals',
    language: 'python',
    kind: 'bug',
    request:
      'merge_intervals in shop/intervals.py expects sorted input and leaves touching intervals apart. It should take them in any order and join intervals that overlap or touch, returning a new sorted list of (start, end) tuples.',
    files: {
      'shop/__init__.py': '',
      'shop/intervals.py': `def merge_intervals(intervals):
    merged = []
    for start, end in intervals:
        if merged and start < merged[-1][1]:
            merged[-1] = (merged[-1][0], end)
        else:
            merged.append((start, end))
    return merged
`
    },
    tests: {
      'tests/__init__.py': '',
      'tests/test_intervals.py':
        head('from shop.intervals import merge_intervals') +
        `class Merge(unittest.TestCase):
    def test_any_order_and_touching(self):
        self.assertEqual(
            merge_intervals([(8, 10), (1, 3), (3, 5), (12, 13)]),
            [(1, 5), (8, 10), (12, 13)],
        )

    def test_one_inside_another(self):
        self.assertEqual(merge_intervals([(1, 10), (2, 3)]), [(1, 10)])
` +
        tail
    },
    hidden: {
      'tests/test_intervals_hidden.py':
        head('from shop.intervals import merge_intervals') +
        `class MergeHidden(unittest.TestCase):
    def test_empty_and_untouched_input(self):
        self.assertEqual(merge_intervals([]), [])
        given = [(5, 6), (1, 2)]
        merge_intervals(given)
        self.assertEqual(given, [(5, 6), (1, 2)])
` +
        tail
    },
    solution: {
      'shop/intervals.py': `def merge_intervals(intervals):
    merged = []
    for start, end in sorted(intervals):
        if merged and start <= merged[-1][1]:
            merged[-1] = (merged[-1][0], max(merged[-1][1], end))
        else:
            merged.append((start, end))
    return merged
`
    }
  },
  {
    id: 'py-bank-transfer',
    language: 'python',
    kind: 'multi-file',
    request:
      'In the bank package: Account.withdraw in bank/account.py must raise InsufficientFunds (from bank/errors.py) instead of going below zero, and a negative or zero amount raises ValueError for deposit and withdraw. transfer in bank/transfer.py must leave both accounts unchanged when it fails.',
    files: {
      'bank/__init__.py': '',
      'bank/errors.py': `class InsufficientFunds(Exception):
    pass
`,
      'bank/account.py': `class Account:
    def __init__(self, balance=0):
        self.balance = balance

    def deposit(self, amount):
        self.balance += amount

    def withdraw(self, amount):
        self.balance -= amount
`,
      'bank/transfer.py': `def transfer(source, target, amount):
    target.deposit(amount)
    source.withdraw(amount)
`
    },
    tests: {
      'tests/__init__.py': '',
      'tests/test_bank.py':
        head(
          'from bank.account import Account\nfrom bank.errors import InsufficientFunds\nfrom bank.transfer import transfer'
        ) +
        `class Bank(unittest.TestCase):
    def test_withdraw_refuses_more_than_there_is(self):
        account = Account(50)
        with self.assertRaises(InsufficientFunds):
            account.withdraw(51)
        self.assertEqual(account.balance, 50)

    def test_amounts_must_be_positive(self):
        account = Account(50)
        for amount in (0, -5):
            with self.assertRaises(ValueError):
                account.deposit(amount)
            with self.assertRaises(ValueError):
                account.withdraw(amount)

    def test_transfer_moves_money(self):
        a, b = Account(100), Account(10)
        transfer(a, b, 30)
        self.assertEqual((a.balance, b.balance), (70, 40))

    def test_failed_transfer_changes_nothing(self):
        a, b = Account(20), Account(10)
        with self.assertRaises(InsufficientFunds):
            transfer(a, b, 30)
        self.assertEqual((a.balance, b.balance), (20, 10))
` +
        tail
    },
    solution: {
      'bank/account.py': `from bank.errors import InsufficientFunds


class Account:
    def __init__(self, balance=0):
        self.balance = balance

    def deposit(self, amount):
        if amount <= 0:
            raise ValueError("amount must be positive")
        self.balance += amount

    def withdraw(self, amount):
        if amount <= 0:
            raise ValueError("amount must be positive")
        if amount > self.balance:
            raise InsufficientFunds()
        self.balance -= amount
`,
      'bank/transfer.py': `def transfer(source, target, amount):
    source.withdraw(amount)
    target.deposit(amount)
`
    }
  },
  {
    id: 'py-parse-duration',
    language: 'python',
    kind: 'feature',
    request:
      'Write parse_duration in shop/duration.py: it turns text like "1h30m", "45s", "2h" or "1h 5m 10s" into seconds. Units are h, m and s, each at most once and in that order. Anything else raises ValueError.',
    files: {
      'shop/__init__.py': '',
      'shop/duration.py': `def parse_duration(text):
    raise NotImplementedError
`
    },
    tests: {
      'tests/__init__.py': '',
      'tests/test_duration.py':
        head('from shop.duration import parse_duration') +
        `class Duration(unittest.TestCase):
    def test_parts(self):
        self.assertEqual(parse_duration("1h30m"), 5400)
        self.assertEqual(parse_duration("45s"), 45)
        self.assertEqual(parse_duration("2h"), 7200)
        self.assertEqual(parse_duration("1h 5m 10s"), 3910)

    def test_refuses_nonsense(self):
        for text in ("", "abc", "30", "5m1h", "1h1h", "-5m", "1.5h"):
            with self.assertRaises(ValueError):
                parse_duration(text)
` +
        tail
    },
    solution: {
      'shop/duration.py': `import re

PATTERN = re.compile(r"^(?:(\\d+)h)?\\s*(?:(\\d+)m)?\\s*(?:(\\d+)s)?$")


def parse_duration(text):
    match = PATTERN.match(text.strip()) if isinstance(text, str) else None
    if not match or not any(match.groups()):
        raise ValueError("not a duration: %r" % (text,))
    hours, minutes, seconds = (int(part or 0) for part in match.groups())
    return hours * 3600 + minutes * 60 + seconds
`
    }
  },
  {
    id: 'py-dedupe',
    language: 'python',
    kind: 'bug',
    request:
      'dedupe in shop/lists.py loses the order of the items and fails on lists of dicts. Keep the first of each item in its place; it must work for values that cannot be hashed too.',
    files: {
      'shop/__init__.py': '',
      'shop/lists.py': `def dedupe(items):
    return list(set(items))
`
    },
    tests: {
      'tests/__init__.py': '',
      'tests/test_lists.py':
        head('from shop.lists import dedupe') +
        `class Dedupe(unittest.TestCase):
    def test_keeps_order(self):
        self.assertEqual(dedupe([3, 1, 3, 2, 1]), [3, 1, 2])
        self.assertEqual(dedupe(["b", "a", "b"]), ["b", "a"])

    def test_unhashable(self):
        self.assertEqual(
            dedupe([{"id": 1}, {"id": 2}, {"id": 1}]), [{"id": 1}, {"id": 2}]
        )
` +
        tail
    },
    solution: {
      'shop/lists.py': `def dedupe(items):
    out = []
    for item in items:
        if item not in out:
            out.append(item)
    return out
`
    }
  },
  {
    id: 'py-sales-report',
    language: 'python',
    kind: 'bug',
    request:
      'totals_by_customer in shop/report.py reads a CSV text with the columns customer and amount. It crashes on rows with an empty amount and treats " Ana" and "Ana" as two customers. Strip the names, count an empty amount as 0, skip rows without a customer, and round each total to 2 decimals.',
    files: {
      'shop/__init__.py': '',
      'shop/report.py': `import csv
import io


def totals_by_customer(text):
    totals = {}
    for row in csv.DictReader(io.StringIO(text)):
        totals[row["customer"]] = totals.get(row["customer"], 0) + float(row["amount"])
    return totals
`
    },
    tests: {
      'tests/__init__.py': '',
      'tests/test_report.py':
        head('from shop.report import totals_by_customer') +
        `DATA = """customer,amount
Ana,10.10
 Ana ,5.20
Bogdan,
,99
Bogdan,0.3
"""


class Report(unittest.TestCase):
    def test_totals(self):
        self.assertEqual(totals_by_customer(DATA), {"Ana": 15.3, "Bogdan": 0.3})
` +
        tail
    },
    solution: {
      'shop/report.py': `import csv
import io


def totals_by_customer(text):
    totals = {}
    for row in csv.DictReader(io.StringIO(text)):
        name = (row.get("customer") or "").strip()
        if not name:
            continue
        amount = float((row.get("amount") or "").strip() or 0)
        totals[name] = round(totals.get(name, 0) + amount, 2)
    return totals
`
    }
  },
  {
    id: 'py-rename-function',
    language: 'python',
    kind: 'refactor',
    request:
      'Rename the function `calc` in shop/price.py to `price_with_vat` everywhere it is used (shop/order.py and shop/listing.py too). Nothing else changes; no function called `calc` may be left.',
    files: {
      'shop/__init__.py': '',
      'shop/price.py': `def calc(net):
    return round(net * 1.19, 2)
`,
      'shop/order.py': `from shop.price import calc


def order_total(lines):
    return round(sum(calc(net) * qty for net, qty in lines), 2)
`,
      'shop/listing.py': `from shop import price


def price_list(items):
    return ["%s: %.2f" % (name, price.calc(net)) for name, net in items]
`
    },
    tests: {
      'tests/__init__.py': '',
      'tests/test_price.py':
        head(
          'import pathlib\nimport re\n\nfrom shop import price\nfrom shop.listing import price_list\nfrom shop.order import order_total'
        ) +
        `class Rename(unittest.TestCase):
    def test_new_name_and_old_one_gone(self):
        self.assertEqual(price.price_with_vat(100), 119.0)
        self.assertFalse(hasattr(price, "calc"))
        root = pathlib.Path(__file__).resolve().parent.parent / "shop"
        for name in ("price.py", "order.py", "listing.py"):
            self.assertIsNone(re.search(r"\\bcalc\\b", (root / name).read_text()))

    def test_users_still_work(self):
        self.assertEqual(order_total([(10, 2)]), 23.8)
        self.assertEqual(price_list([("Honey", 20)]), ["Honey: 23.80"])
` +
        tail
    },
    solution: {
      'shop/price.py': `def price_with_vat(net):
    return round(net * 1.19, 2)
`,
      'shop/order.py': `from shop.price import price_with_vat


def order_total(lines):
    return round(sum(price_with_vat(net) * qty for net, qty in lines), 2)
`,
      'shop/listing.py': `from shop import price


def price_list(items):
    return ["%s: %.2f" % (name, price.price_with_vat(net)) for name, net in items]
`
    }
  }
]
