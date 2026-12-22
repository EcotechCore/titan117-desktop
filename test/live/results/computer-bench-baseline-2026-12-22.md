# Computer use on a real desktop: baseline

2026-12-22, 3 runs a task, the test app not in front, $2.65 spent. Times are the middle value of the runs, in seconds unless marked.

## anthropic/claude-sonnet-5.5

| Task | Right | Whole task | To first action | Model requests | In model requests | Everything else | Answer starts after | Tokens in (reused) | Tokens out | Cost | Actions (fewest) | Refused | Pauses |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| read | 3/3 | 5.6 | - | 4 | 4.2 | 1.1 | 0.8 | 72725 (92%) | 177 | $0.022 | 0 (0) | 0 | 0 |
| fill | 3/3 | 10.2 | 5.8 | 5 | 6.2 | 3.9 | 0.8 | 97870 (85%) | 534 | $0.048 | 3 (3) | 0 | 0 |
| form | 3/3 | 23.7 | 5.7 | 11 | 15.9 | 7.8 | 0.9 | 256815 (71%) | 875 | $0.189 | 6 (4) | 0 | 0 |
| dialog | 3/3 | 15.5 | 7.0 | 9 | 9.1 | 6.5 | 0.8 | 187718 (80%) | 590 | $0.112 | 4 (4) | 0 | 0 |
| list | 3/3 | 49.4 | 8.0 | 17 | 39.2 | 12.9 | 0.9 | 416859 (68%) | 2651 | $0.350 | 8 (2) | 0 | 0 |

Each action’s six clocks, in milliseconds (the timing log):

| Clock | Timed | Middle | Longest |
|---|---:|---:|---:|
| Picture age | 109 | 604 | 14352 |
| Sending | 162 | 480 | 1296 |
| First word | 162 | 1337 | 5201 |
| Running | 162 | 482 | 3388 |
| App | 3 | 678 | 976 |
| Next picture | 3 | 1273 | 1574 |

What each run did:

- read 1: right, done, 5.6 s, 4 requests (1.0, 1.2, 0.8, 1.5 s); computer_apps → computer_plan → computer_look
- read 2: right, done, 8.0 s, 4 requests (0.9, 1.2, 0.9, 1.1 s); computer_apps → computer_plan → computer_plan → computer_plan → computer_look
- read 3: right, done, 4.8 s, 4 requests (1.0, 1.1, 1.2, 0.8 s); computer_apps → computer_plan → computer_look
- fill 1: right, done, 11.5 s, 7 requests (1.0, 1.4, 0.9, 1.4, 1.0, 0.7, 1.7 s); computer_apps → computer_plan → computer_controls → computer_type → computer_type → computer_click → computer_look
- fill 2: right, done, 10.2 s, 5 requests (0.8, 1.3, 0.9, 1.7, 1.5 s); computer_apps → computer_plan → computer_controls → computer_type → computer_type → computer_click → computer_look
- fill 3: right, done, 10.1 s, 5 requests (0.8, 1.3, 1.0, 1.7, 1.5 s); computer_apps → computer_plan → computer_controls → computer_type → computer_type → computer_click → computer_look
- form 1: right, done, 23.7 s, 11 requests (0.9, 1.8, 1.2, 1.3, 0.8, 2.2, 1.0, 1.8, 1.5, 1.5, 2.0 s); computer_apps → computer_plan → computer_controls → computer_type → computer_click → computer_look → computer_type → computer_look → computer_click → computer_look → computer_click → computer_look → computer_click → computer_look
- form 2: right, done, 41.9 s, 13 requests (0.8, 1.3, 1.1, 1.3, 2.8, 2.8, 2.4, 3.1, 2.7, 3.6, 3.5, 2.0, 2.1 s); computer_apps → computer_plan → computer_controls → computer_type → computer_click → computer_look → computer_screenshot → computer_find → computer_click → computer_look → computer_click → computer_find → computer_screenshot → computer_focus → computer_look → computer_key → computer_look → computer_click → computer_click → computer_look
- form 3: right, done, 16.6 s, 7 requests (0.8, 1.2, 0.8, 1.5, 2.5, 1.3, 1.7 s); computer_apps → computer_plan → computer_controls → computer_type → computer_click → computer_look → computer_focus → computer_key → computer_look → computer_click → computer_click → computer_look
- dialog 1: right, done, 16.2 s, 9 requests (0.7, 1.4, 1.0, 1.1, 1.2, 0.8, 1.3, 0.9, 1.5 s); computer_apps → computer_plan → computer_controls → computer_click → computer_controls → computer_type → computer_type → computer_look → computer_click → computer_screenshot
- dialog 2: right, done, 15.2 s, 9 requests (0.7, 1.3, 1.0, 0.8, 0.8, 1.3, 0.9, 0.8, 1.1 s); computer_apps → computer_plan → computer_controls → computer_click → computer_controls → computer_type → computer_type → computer_click → computer_look
- dialog 3: right, done, 15.5 s, 9 requests (0.8, 1.3, 1.0, 0.8, 1.0, 1.2, 0.8, 0.8, 1.2 s); computer_apps → computer_plan → computer_controls → computer_click → computer_controls → computer_type → computer_type → computer_click → computer_look
- list 1: right, done, 105.4 s, 33 requests (0.8, 1.2, 0.8, 2.1, 2.1, 0.9, 2.1, 1.9, 2.2, 2.7, 2.2, 2.8, 1.9, 3.0, 2.3, 2.2, 2.9, 1.8, 2.9, 3.7, 3.7, 3.9, 2.7, 4.5, 3.3, 4.6, 2.5, 4.3, 2.7, 3.3, 5.6, 2.4, 2.2 s); computer_apps → computer_plan → computer_look → refused find → computer_scroll → computer_look → computer_scroll → computer_look → computer_click → computer_look → computer_click → computer_screenshot → computer_look → computer_inspect → computer_click → computer_inspect → computer_screenshot → computer_click → computer_screenshot → computer_find → computer_wait → computer_inspect → computer_click → computer_inspect → computer_look → computer_click → computer_screenshot → computer_click → computer_look → computer_click → computer_look → computer_click → computer_inspect → computer_screenshot → computer_click → computer_screenshot → computer_look → computer_click → computer_inspect → computer_screenshot → computer_click → computer_inspect → computer_screenshot → computer_controls → computer_click → computer_screenshot → computer_click → computer_screenshot
- list 2: right, done, 47.7 s, 14 requests (0.7, 1.2, 1.0, 2.1, 1.8, 2.4, 3.3, 3.9, 1.9, 5.5, 3.6, 3.5, 1.8, 2.0 s); computer_apps → computer_plan → computer_look → computer_scroll → computer_look → computer_scroll → computer_look → computer_click → computer_inspect → computer_look → computer_click → computer_look → computer_click → computer_inspect → computer_find → computer_click → computer_controls → computer_click → computer_look → computer_click → computer_look
- list 3: right, done, 49.4 s, 17 requests (0.7, 1.4, 1.1, 2.9, 1.0, 3.9, 1.0, 1.6, 1.0, 3.1, 5.5, 2.5, 3.6, 2.3, 2.0, 1.9, 3.9 s); computer_apps → computer_plan → computer_look → computer_scroll → computer_look → computer_scroll → computer_screenshot → computer_scroll → computer_look → computer_screenshot → computer_click → computer_key → computer_screenshot → computer_key → computer_screenshot → computer_click → computer_screenshot → computer_look → computer_click → computer_look
