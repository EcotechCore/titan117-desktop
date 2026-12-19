Ask: In the desktop app Titan Test Notes, which is open, put "March" in the Month field and "Rent is paid" in the Text field, then press Save.
Model: openrouter:anthropic/claude-sonnet-5.5

## Once, with AI
Status: done, 7 steps, $0.073, 15 s
Cards: none
The app saved: March|Rent is paid
Activity:
- task: Task started
- model: 15805 tokens in, 28 out · via the development key
- tool computer_apps: Listed 4 open apps
- model: 16020 tokens in (15801 reused at a lower price), 123 out · via the development key
- approval computer_plan: Not asked: Let Titan use your desktop for this? Steps: 1. Click the Month field in Titan Test Notes and type "March" 2. Click the Text field and type "Rent is p
- tool computer_plan: You are using TitanTestNotes, which has one window only: Titan waits until you haven’t used it for 3 seconds
- tool computer_plan: You left TitanTestNotes alone for 3 seconds, so Titan took it for this task
- tool computer_plan: Plan approved for 1 app
- model: 16974 tokens in (15681 reused at a lower price), 56 out · via the development key
- tool computer_controls: Read the controls of TitanTestNotes
- model: 17352 tokens in (16972 reused at a lower price), 209 out · via the development key
- tool computer_type: Put 5 characters in "Month" in TitanTestNotes
- tool computer_type: Put 12 characters in "Text" in TitanTestNotes
- refused computer_click: Refused computer_click: Control #5 wasn't used. Paused: the user took over the mouse or keyboard. Nothing was done.
- model: 17774 tokens in (17350 reused at a lower price), 41 out · via the development key
- tool computer_look: You used the mouse or keyboard in a window Titan was using, so it paused. It went on by itself after 3 seconds without them
- tool computer_look: Looked at the screen and its controls
- model: 18668 tokens in (16384 reused at a lower price), 143 out · via the development key
- tool computer_click: Clicked "Save" in TitanTestNotes
- tool computer_look: Looked at the screen and its controls
- model: 19736 tokens in (16384 reused at a lower price), 103 out · via the development key

## Learned
Line under the task: Learned. Next time this is free.
Learned task: "In the desktop app Titan Test Notes, which is open, put March in the M", draft, inputs [{"name":"value1","label":"Rent is paid","default":"Rent is paid"},{"name":"value2","label":"March","default":"March"}]
1. Fill the edit "Month" with "{{value2}}"
2. Fill the edit "Text" with "{{value1}}"
3. Click the button "Save"
4. Check: TitanTestNotes ends in the window “Titan Test Notes”

## Again, with no AI, on April
Status: done, model none, $0.000, 1 s
Cards: none
The app saved: April|Rent is paid
Line under the task: Free this time. $0.07 the first time.
After "Right": ready
Saving: {"recipeId":"2a378a00-94de-48ee-8b16-19113ef48daf","firstCostUsd":0.0734557,"firstMs":14715,"runs":1,"right":1,"sinceCostUsd":0,"savedUsd":0.0734557,"savedMs":13537}
The Learning screen's line: Saved $0.07 and 14 seconds this month