# Coding benchmark (hard-before), 2026-12-25

7 of the 30 tasks; each judged by its tests (hidden ones too) and git. Spent $0.42 of at most $1.

## deepseek/deepseek-v4.1-flash

**7 of 7 passed**, $0.18 ($0.03 of it in the coding engine), 7 min, 66 steps of the agent and 46 of the coding engine, 1499k tokens read.

| Task | Kind | Result | Agent steps | Engine steps | Tokens read | Cost | Time | Asked | Why |
| --- | --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| js-cart-total | bug | pass | 7 | 4 | 102k | $0.005 | 102s | 0 |  |
| hard-js-time-slots | bug | pass | 7 | 5 | 127k | $0.018 | 28s | 0 |  |
| hard-js-stock-events | feature | pass | 9 | 4 | 159k | $0.039 | 30s | 0 |  |
| hard-js-rename-price | refactor | pass | 13 | 9 | 338k | $0.040 | 65s | 1 |  |
| hard-js-loader-cache | bug | pass | 10 | 5 | 204k | $0.020 | 44s | 0 |  |
| hard-js-csv-import | multi-file | pass | 13 | 13 | 419k | $0.052 | 148s | 0 |  |
| hard-js-access | bug | pass | 7 | 6 | 150k | $0.006 | 26s | 0 |  |

## z-ai/glm-5.3-flash

**6 of 7 passed**, $0.12 ($0.04 of it in the coding engine), 10 min, 55 steps of the agent and 53 of the coding engine, 1332k tokens read.

| Task | Kind | Result | Agent steps | Engine steps | Tokens read | Cost | Time | Asked | Why |
| --- | --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| js-cart-total | bug | fail | 7 | 4 | 96k | $0.008 | 39s | 0 | the tests fail |
| hard-js-time-slots | bug | pass | 7 | 5 | 113k | $0.010 | 34s | 0 |  |
| hard-js-stock-events | feature | pass | 7 | 9 | 175k | $0.020 | 50s | 2 |  |
| hard-js-rename-price | refactor | pass | 12 | 5 | 208k | $0.024 | 45s | 0 |  |
| hard-js-loader-cache | bug | pass | 10 | 6 | 184k | $0.021 | 40s | 0 |  |
| hard-js-csv-import | multi-file | pass | 5 | 18 | 412k | $0.020 | 361s | 2 |  |
| hard-js-access | bug | pass | 7 | 6 | 143k | $0.020 | 41s | 0 |  |

## anthropic/claude-haiku-5.5

**7 of 7 passed**, $0.06 ($0.02 of it in the coding engine), 4 min, 28 steps of the agent and 35 of the coding engine, 897k tokens read.

| Task | Kind | Result | Agent steps | Engine steps | Tokens read | Cost | Time | Asked | Why |
| --- | --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| js-cart-total | bug | pass | 3 | 4 | 85k | $0.004 | 36s | 0 |  |
| hard-js-time-slots | bug | pass | 3 | 5 | 102k | $0.006 | 29s | 0 |  |
| hard-js-stock-events | feature | pass | 6 | 5 | 157k | $0.009 | 32s | 0 |  |
| hard-js-rename-price | refactor | pass | 4 | 5 | 129k | $0.008 | 34s | 0 |  |
| hard-js-loader-cache | bug | pass | 3 | 7 | 143k | $0.009 | 39s | 1 |  |
| hard-js-csv-import | multi-file | pass | 6 | 5 | 180k | $0.013 | 53s | 0 |  |
| hard-js-access | bug | pass | 3 | 4 | 100k | $0.007 | 24s | 0 |  |

## openai/gpt-6-luna

**7 of 7 passed**, $0.06 ($0.02 of it in the coding engine), 7 min, 30 steps of the agent and 69 of the coding engine, 807k tokens read.

| Task | Kind | Result | Agent steps | Engine steps | Tokens read | Cost | Time | Asked | Why |
| --- | --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| js-cart-total | bug | pass | 3 | 9 | 87k | $0.004 | 62s | 0 |  |
| hard-js-time-slots | bug | pass | 3 | 12 | 106k | $0.007 | 49s | 0 |  |
| hard-js-stock-events | feature | pass | 4 | 9 | 103k | $0.007 | 43s | 0 |  |
| hard-js-rename-price | refactor | pass | 7 | 10 | 153k | $0.012 | 57s | 0 |  |
| hard-js-loader-cache | bug | pass | 5 | 9 | 116k | $0.009 | 43s | 0 |  |
| hard-js-csv-import | multi-file | pass | 4 | 12 | 143k | $0.010 | 97s | 0 |  |
| hard-js-access | bug | pass | 4 | 8 | 98k | $0.008 | 47s | 0 |  |
