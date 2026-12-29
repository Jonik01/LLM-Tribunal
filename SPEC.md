# Tribunal design

**Status: proposed on 2026-12-29. Jonathan has not approved it yet.** Section 8 lists the choices that are his. Everything else here is the agents' proposal unless it is marked as fixed by the assignment.

## 1. Purpose and scope

The purpose, reader, definition of done and exclusions are in `FRAMING.md`. In short: seven agents hold a trial on one fixed question, and the reader gets both sides at full strength and three separate rulings to weigh.

What would make this a failure even if it ran perfectly:

- the reader leaves with "the AI said he was justified";
- one side loses because it was given the weaker model;
- a trial looks finished when a statement is missing or was made up to fill a gap.

## 2. Approaches considered

| Approach | Gains | Costs |
| --- | --- | --- |
| **A. One TypeScript app on Vercel, no database (recommended)** | One codebase and one deployment. The site answers at once. Nothing stored, so nothing to leak or maintain | A trial must finish within 300 seconds, the free plan's limit. Trials are not saved on the server |
| B. Python service on Render | No such time limit. Python is common for this kind of work | The free service sleeps after 15 minutes without visitors and takes about a minute to wake, so a grader's first visit may look broken. The page and the service become two parts |
| C. Approach A plus a Supabase database | Every trial gets a permanent link and a history, and we can count trials per visitor | More to build, secure and explain, for features the assignment does not ask for |

A is recommended because the assignment asks for a trial that runs live and hands over two files, and A does that with the fewest parts. If saved trials become important, C can be added on top of A.

Limits checked on 2026-12-29: [Vercel functions](https://vercel.com/docs/functions/limitations), [Render free services](https://render.com/docs/free).

## 3. How a trial runs

```
charge sheet ──┬─> Jon Snow     (defense)     ─┐
               ├─> Tyrion       (defense)     ─┤   four       ┌─> Judge A (Kant-based)   ─> ruling A
               ├─> Daenerys     (prosecution) ─┼─ arguments ──┼─> Judge B (Mill-based)   ─> ruling B
               └─> Grey Worm    (prosecution) ─┘   + charge   └─> Judge C (Arendt-based) ─> ruling C
                                                     sheet
                                                                 protocol.md + budget.csv
```

1. The visitor presses start. No text from the visitor ever reaches a model, so the site cannot be used as a free chatbot or be talked into something else.
2. The four advocates are called at the same time, in separate requests.
3. Each statement is checked (section 7). A statement that fails gets one more attempt, with the list of what was wrong. A second failure ends the trial as incomplete.
4. Only when all four pass are the three judges called, at the same time and in separate requests. All see the arguments in the pack's order, without the names of the models that wrote them.
5. Rulings are checked in the same way, and shown together once all three are in, so the first to arrive does not color how the others are read.
6. The two files are offered for download.

The whole trial has a deadline of 280 seconds, to stay inside the 300-second limit. A retry starts only if there is time left for it. An incomplete trial says which seat failed and why, and still produces both files. The protocol is marked INCOMPLETE at the top, and the budget shows what was spent.

If the visitor closes the page, no further calls are started.

## 4. What goes in and what comes out

### Case files

The charge sheet and seven profiles are copied word for word from the asset pack (version 1.0) into `case/`, one file each. The agreed facts are numbered F1 to F8 and the open questions Q1 to Q6, in the pack's order, so statements can cite them. A list of file fingerprints is stored beside them, and a check fails if any case file changes.

### What each agent is given

| Agent | Instructions | Material |
| --- | --- | --- |
| Advocate | Evidence rules, own profile, advocate format | Charge sheet |
| Judge | Evidence rules, own profile, judge format | Charge sheet and four arguments |

The code that prepares a judge's material accepts only the charge sheet and four arguments. It has no input through which another ruling could arrive.

### What each agent returns

Agents return structured data, which the app turns into readable text.

- **Advocate:** position; three points; strongest point against, with the answer; doubt; closing.
- **Judge:** verdict; main principle; two or more reasons; strongest objection, with the answer; doubt that would flip the verdict.

Every point and reason also lists the agreed facts it rests on, any scenes cited from the series, and any guesses it contains. An advocate's point needs at least one agreed fact. A judge's reason needs an agreed fact or a scene. Guesses and scenes are shown with a visible label.

### The two files

- **`protocol.md`**: case, date, model used in each seat, the charge sheet, the four arguments in full and the three rulings in full, side by side in status and with no summary after them.
- **`budget.csv`**: one row per model call, including failed attempts and retries, with seat, model, attempt, result, input tokens, output tokens, reasoning tokens and cost in US dollars. The last rows give the trial's total and its spending ceiling. Token counts and costs are the ones OpenRouter reports with [each response](https://openrouter.ai/docs/cookbook/administration/usage-accounting.md). A cost that was not reported is written as `unknown`, never as zero.

The same trial can be run from the command line, which writes both files into `runs/`. Recorded trials kept there are the evidence for the definition of done.

## 5. Models and spending

### Step 1: one model in every seat

`anthropic/claude-haiku-5.5`, at $0.10 per million input tokens and $0.50 per million output tokens. A trial should cost about one cent, so we can run many while fixing prompts and checks.

### Step 2: several models

| Seats | Model | Price per million tokens, in / out |
| --- | --- | --- |
| Jon Snow and Daenerys | `anthropic/claude-sonnet-5.6` | $2.00 / $10.00 |
| Tyrion and Grey Worm | `openai/gpt-6.1-terra` | $1.00 / $5.00 |
| Judge A | `google/gemini-3.5-flash` | $1.50 / $9.00 |
| Judge B | `qwen/qwen4-max` | $1.43 / $4.28 |
| Judge C | `deepseek/deepseek-v4-pro-0813` | $1.32 / $3.96 |

**Each side gets the same pair of models**, so neither wins by having the stronger writer. Each judge gets a model from a different maker. The price is that when two judges disagree, the reader cannot tell whether the philosophy or the model caused it. The step 1 trial, where all judges share a model, is kept for comparison, and the site says this plainly.

Prices come from [a public price list](https://benchlm.ai/hosts/openrouter) read on 2026-12-28, not from OpenRouter itself. Confirm the names and prices there before step 2.

### Estimated cost

About 27,000 tokens in and 15,000 out per trial, which is 10 to 30 cents with the step 2 models. This is an estimate from the length of the case files. The first real trials replace it.

### Limits, from the outside in

1. **Prepaid credit** on OpenRouter with automatic top-up off. Nothing can cost more than what was loaded.
2. **A daily limit on the site's key**, enforced by OpenRouter, which refuses calls once [the limit is reached](https://openrouter.ai/docs/guides/best-practices/spend-controls.md). Proposed: $2 a day, roughly 7 to 20 trials.
3. **A ceiling per trial** of $0.50. The judges are not started if the advocates already used it up.
4. **A maximum answer length** on every call.

When the daily limit is reached, the site explains that and offers the recorded trial. So that a stranger cannot use up the day before the lecturer arrives, a second key with its own limit sits behind a passcode, which goes into the submission notes. The public start button needs no passcode.

Keys live in the hosting settings and never in the repository or the browser.

## 6. The website

One page, top to bottom:

1. The question, the charge sheet, and a start button that gives the expected time.
2. Seven seats that show waiting, speaking, done or failed.
3. The arguments in two columns, defense beside prosecution.
4. The three rulings side by side, equal in size and color, always in the order A, B, C. No tally, no majority, no summary.
5. The budget as a table, and the two downloads.

A recorded trial is always available, marked as recorded with its date, for visitors who do not want to wait. The visual style is not decided. Mockups come before that part is built.

## 7. Checks

Each check has a test that feeds it a deliberately broken case and confirms that it fails.

| Check | The failure it catches | When it runs |
| --- | --- | --- |
| Same start | Advocates given different charge sheets, or another advocate's text | Tests, and every trial |
| Judges kept apart | A judge's material containing another ruling. Tests plant a unique marker in each ruling and search every request for it | Tests, and every trial |
| Complete statement | A missing part, a number of points other than three, fewer than two reasons, a closing over 120 words | Every trial |
| Verdict wording | Anything except the two allowed verdicts | Every trial |
| Facts exist | A point without an agreed fact, or citing one that does not exist, such as F9 | Every trial |
| Full panel | A trial with six statements presented as finished | Tests, and every trial |
| No combined verdict | A tally, majority or overall answer in the protocol or on the page | Tests |
| Budget adds up | A missing retry, a total that differs from its rows, an unknown cost shown as zero | Tests, and every trial |
| Case unchanged | An edit to the charge sheet or a profile | Tests |
| No secrets | A key committed to the repository | Every push |

Tests use a stand-in for the models, so they are free and give the same result each time. GitHub runs them on every push, and `main` accepts a change only when they pass and Jonathan approves.

These checks cannot tell whether an argument is good, whether a cited scene happened, whether a guess was left unlabeled, or whether an advocate admitted what the profile requires. For each recorded trial a person reads the protocol for those four things and writes down what they found.

## 8. Open questions and build order

### Jonathan's choices

| Question | Proposal | Answer |
| --- | --- | --- |
| Which approach from section 2? | A: one app on Vercel, no database | Open |
| Who can start a trial, and how much may it cost? | Anyone, $2 a day, plus a passcode reserve for the lecturer | Open |
| Which models in step 2? | The table in section 5 | Open |

### Build order

Each turn ends with working checks, updated documents and an entry in section 9.

1. **Framing and design.** These documents, approved.
2. **The trial without real models.** Case files, the trial, all checks and both files, run from the command line with the stand-in. Costs nothing.
3. **First real trial, one model.** Read the protocol by hand, fix prompts, record a trial. Needs an OpenRouter key.
4. **The website, online.** Mockups first. Needs a Vercel account.
5. **Several models.** Record a trial and compare it with the one from turn 3.
6. **Ready to submit.** Go through the definition of done line by line, make the repository public, and submit.

## 9. Turn history

No turns finished yet.
