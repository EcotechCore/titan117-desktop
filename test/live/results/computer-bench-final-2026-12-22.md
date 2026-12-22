# Computer use on a real desktop: final

2026-12-22, 3 runs a task, the test app not in front, $0.72 spent. Times are the middle value of the runs, in seconds unless marked.

## anthropic/claude-sonnet-5.5

| Task | Right | Whole task | To first action | Model requests | In model requests | Everything else | Answer starts after | Tokens in (reused) | Tokens out | Cost | Actions (fewest) | Refused | Pauses |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| read | 3/3 | 2.8 | - | 2 | 2.3 | 0.3 | 0.9 | 38317 (88%) | 122 | $0.014 | 0 (0) | 0 | 0 |
| fill | 3/3 | 6.0 | 2.9 | 3 | 4.8 | 1.3 | 0.9 | 64048 (79%) | 427 | $0.038 | 3 (3) | 0 | 0 |
| form | 3/3 | 7.6 | 3.4 | 4 | 5.9 | 1.6 | 0.9 | 90304 (75%) | 445 | $0.060 | 3 (4) | 0 | 0 |
| dialog | 3/3 | 8.7 | 3.1 | 5 | 6.8 | 1.9 | 0.8 | 116304 (73%) | 439 | $0.081 | 4 (4) | 0 | 0 |
| list | 3/3 | 7.0 | 5.2 | 4 | 5.7 | 1.3 | 0.9 | 85624 (79%) | 323 | $0.049 | 1 (2) | 0 | 0 |

Each action’s six clocks, in milliseconds (the timing log):

| Clock | Timed | Middle | Longest |
|---|---:|---:|---:|
| Picture age | 40 | 122 | 322 |
| Sending | 40 | 540 | 938 |
| First word | 40 | 939 | 1360 |
| Running | 40 | 241 | 715 |
| App | 8 | 138 | 268 |
| Next picture | 8 | 323 | 530 |

What each run did:

- read 1: right, done, 2.8 s, 2 requests (1.2, 1.0 s); computer_apps → computer_plan → computer_look
- read 2: right, done, 2.8 s, 2 requests (1.5, 1.0 s); computer_apps → computer_plan → computer_look
- read 3: right, done, 2.2 s, 2 requests (1.1, 0.9 s); computer_apps → computer_plan → computer_look
- fill 1: right, done, 7.1 s, 4 requests (1.2, 1.4, 1.3, 1.8 s); computer_apps → computer_plan → computer_look → computer_type → computer_type → computer_look → computer_click → computer_look
- fill 2: right, done, 5.2 s, 3 requests (1.3, 1.3, 1.4 s); computer_apps → computer_plan → computer_look → computer_type → computer_type → computer_click → computer_look
- fill 3: right, done, 6.0 s, 3 requests (1.3, 1.7, 1.8 s); computer_apps → computer_plan → computer_look → computer_type → computer_type → computer_click → computer_look
- form 1: right, done, 7.8 s, 4 requests (1.2, 1.9, 1.4, 1.8 s); computer_apps → computer_plan → computer_look → computer_type → computer_select → computer_click → computer_look → computer_click → computer_look
- form 2: right, done, 7.6 s, 4 requests (1.4, 1.6, 1.4, 1.5 s); computer_apps → computer_plan → computer_look → computer_type → computer_select → computer_click → computer_look → computer_click → computer_look
- form 3: right, done, 7.3 s, 4 requests (1.2, 1.5, 1.4, 1.4 s); computer_apps → computer_plan → computer_look → computer_type → computer_select → computer_click → computer_look → computer_click → computer_look
- dialog 1: right, done, 7.0 s, 4 requests (1.3, 1.2, 1.5, 1.3 s); computer_apps → computer_plan → computer_look → computer_click → computer_look → computer_type → computer_type → computer_click → computer_look
- dialog 2: right, done, 9.1 s, 5 requests (1.5, 1.1, 1.8, 1.4, 1.3 s); computer_apps → computer_plan → computer_look → computer_click → computer_look → computer_type → computer_type → computer_look → computer_click → computer_look
- dialog 3: right, done, 8.7 s, 5 requests (1.3, 1.2, 1.8, 1.2, 1.3 s); computer_apps → computer_plan → computer_look → computer_click → computer_look → computer_type → computer_type → computer_look → computer_click → computer_look
- list 1: right, done, 7.0 s, 4 requests (1.2, 1.5, 1.3, 1.6 s); computer_apps → computer_plan → computer_look → computer_select → computer_look → computer_click → computer_look
- list 2: right, done, 7.0 s, 4 requests (1.1, 1.6, 1.1, 1.8 s); computer_apps → computer_plan → computer_look → computer_select → computer_look → computer_click → computer_look
- list 3: right, done, 7.3 s, 4 requests (1.6, 1.7, 1.5, 1.3 s); computer_apps → computer_plan → computer_look → computer_select → computer_look → computer_click → computer_look
