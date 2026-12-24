# OnePlan

Agent-led sales and operations planning (S&OP). Every forecast change is explained, planners can challenge it, and the tool remembers what they know.

**Try it:** https://iamhemanth01.github.io/oneplan/

## The steps
1. **Overnight check:** finds the forecasts that changed and need a person.
2. **Review changes:** shows why each one changed. Planners approve, correct a fact, or use their own number with a reason.
3. **Supply and budget:** checks whether the plan can be made and what it does to the budget.
4. **S&OP summary:** one page for the meeting, written from the decisions.
5. **Next Monday:** compares the forecast with sales, and keeps what planners taught it.

Four agents and an orchestrator prepare the work: Change Analyst, Forecast Explainer, Override Challenger, Alignment Sentinel and S&OP Orchestrator. A person makes every decision.

## Good to know
- This is a prototype. The company, people, sales and costs are illustrative.
- It runs in the browser, with no server. A small regression model learns the effect of heat, promotions, prices and store numbers, and its drivers add up exactly to each change.
- The agents follow built-in rules. An optional Anthropic API key, kept in the browser tab only, helps them understand more ways of saying things.
- Roles, sending and uploading show how the product would work. They are not connected to other systems.

## Run it
Open `index.html`. Tests need Node: `for f in check*.js; do node $f; done`
