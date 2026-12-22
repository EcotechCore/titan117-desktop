# Computer use on a real desktop: stage1

2026-12-22, 3 runs a task, the test app not in front, $1.34 spent. Times are the middle value of the runs, in seconds unless marked.

## anthropic/claude-sonnet-5.5

| Task | Right | Whole task | To first action | Model requests | In model requests | Everything else | Answer starts after | Tokens in (reused) | Tokens out | Cost | Actions (fewest) | Refused | Pauses |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| read | 3/3 | 3.3 | - | 2 | 2.7 | 0.7 | 1.1 | 37728 (88%) | 122 | $0.015 | 0 (0) | 0 | 0 |
| fill | 3/3 | 10.5 | 4.3 | 4 | 6.2 | 4.2 | 0.8 | 84920 (79%) | 451 | $0.053 | 3 (3) | 0 | 0 |
| form | 3/3 | 38.4 | 5.1 | 13 | 26.5 | 11.9 | 0.9 | 330469 (66%) | 1538 | $0.272 | 9 (4) | 0 | 0 |
| dialog | 3/3 | 14.8 | 5.4 | 7 | 8.2 | 6.5 | 0.8 | 159688 (73%) | 496 | $0.116 | 4 (4) | 0 | 0 |

Each action’s six clocks, in milliseconds (the timing log):

| Clock | Timed | Middle | Longest |
|---|---:|---:|---:|
| Picture age | 85 | 450 | 7816 |
| Sending | 85 | 429 | 1086 |
| First word | 85 | 1162 | 2701 |
| Running | 85 | 842 | 5537 |
| App | 7 | 588 | 1418 |
| Next picture | 7 | 905 | 1852 |

What each run did:

- read 1: right, done, 4.4 s, 2 requests (1.6, 1.8 s); computer_apps → computer_plan → computer_look
- read 2: right, done, 2.9 s, 2 requests (1.3, 1.0 s); computer_apps → computer_plan → computer_look
- read 3: right, done, 3.3 s, 2 requests (1.3, 1.4 s); computer_apps → computer_plan → computer_look
- fill 1: right, done, 11.1 s, 5 requests (1.3, 1.6, 1.0, 1.2, 2.3 s); computer_apps → computer_plan → computer_look → computer_type → computer_type → computer_click → computer_look
- fill 2: right, done, 9.4 s, 4 requests (1.3, 1.8, 0.9, 1.3 s); computer_apps → computer_plan → computer_look → computer_type → computer_type → computer_click → computer_look
- fill 3: right, done, 10.5 s, 4 requests (1.3, 2.0, 1.5, 1.4 s); computer_apps → computer_plan → computer_look → computer_type → computer_type → computer_click → computer_look
- form 1: right, done, 38.4 s, 14 requests (1.5, 1.6, 0.9, 1.6, 1.4, 2.1, 1.7, 2.4, 1.8, 2.0, 2.3, 2.7, 1.5, 2.9 s); computer_apps → computer_plan → computer_look → computer_type → computer_type → computer_look → computer_click → computer_screenshot → computer_key → computer_screenshot → computer_click → computer_screenshot → computer_find → computer_click → computer_screenshot → computer_click → computer_screenshot → computer_find → computer_find → computer_click → computer_screenshot → computer_click → computer_screenshot
- form 2: right, done, 47.6 s, 13 requests (1.5, 2.0, 2.2, 3.0, 3.3, 2.2, 2.6, 1.8, 1.4, 2.0, 1.4, 1.5, 1.9 s); computer_apps → computer_plan → computer_look → computer_click → computer_type → computer_click → computer_look → computer_click → computer_screenshot → computer_click → computer_look → computer_key → computer_look → computer_click → computer_screenshot → computer_type → computer_screenshot → computer_key → computer_screenshot → computer_click → computer_screenshot → computer_find → computer_click → computer_screenshot → computer_click → computer_screenshot
- form 3: right, done, 26.7 s, 11 requests (1.5, 1.3, 1.4, 2.1, 1.3, 2.2, 0.9, 2.9, 1.3, 1.3, 1.8 s); computer_apps → computer_plan → computer_look → computer_click → computer_look → refused type → computer_type → computer_click → computer_screenshot → computer_focus → computer_key → computer_screenshot → computer_click → computer_screenshot → computer_click → computer_screenshot
- dialog 1: right, done, 16.6 s, 8 requests (1.3, 1.0, 1.0, 1.8, 1.1, 1.4, 1.0, 1.8 s); computer_apps → computer_plan → computer_look → computer_click → computer_look → computer_type → computer_type → computer_look → computer_click → computer_screenshot
- dialog 2: right, done, 12.2 s, 5 requests (1.1, 1.2, 0.9, 1.1, 1.4 s); computer_apps → computer_plan → computer_look → computer_click → computer_look → computer_type → computer_type → computer_click → computer_look
- dialog 3: right, done, 14.8 s, 7 requests (1.2, 1.2, 0.8, 1.5, 1.1, 1.0, 1.5 s); computer_apps → computer_plan → computer_look → computer_click → computer_look → computer_type → computer_type → computer_click → computer_look
