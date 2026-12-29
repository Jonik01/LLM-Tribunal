# Tribunal design

**Status: proposed on 2026-12-29. Jonathan has not approved it yet.** Section 8 lists the choices that are his. Everything else here is the agents' proposal unless it is marked as fixed by the assignment.

## 1. Purpose and scope

The assignment's own words are in `docs/assignment.md`. The purpose, reader, definition of done and exclusions are in `FRAMING.md`. In short: seven agents hold a trial on one fixed question, and the reader gets both sides at full strength and three separate rulings to weigh.

What would make this a failure even if it ran perfectly:

- the reader leaves with "the AI said he was justified";
- one side loses because it was given the weaker model;
- a trial looks finished when a statement is missing or was made up to fill a gap.

## 2. Approaches considered

| Approach | Gains | Costs |
| --- | --- | --- |
| **A. One TypeScript app on Vercel, no database (recommended)** | Fewest parts. Separate from Jonathan's other project. The free plan allows 100 deployments a day and 360 GB-hours of memory a month, by our estimate thousands of one-minute trials | One request may run for at most 300 seconds. Going over an allowance can mean waiting up to 30 days. Outside the lecturer's suggested stack. A visitor keeps a trial only by downloading it. No reliable limit per visitor |
| B. One TypeScript app on Netlify, using Netlify's built-in storage, called Blobs | Part of the lecturer's stack. Background work may run for 15 minutes. One account | The free plan gives 300 credits a month and a release to the live site costs 15. When the credits run out, all sites on the account pause until the next cycle. Jonathan's other project also uses Netlify, so if both share an account, heavy use of either could take both offline. Netlify reruns failed background work by itself, so the app must make sure a rerun does not start a second paid trial. Test copies of the site share storage with the live one unless we separate them |
| C. Netlify plus Supabase | The lecturer's full stack. A real database for history and per-visitor limits | The free plan allows 2 active projects, and Jonathan's other project already uses one. A free Supabase project is paused after a week without use, so the site could be broken when it is graded. More to build and secure, for features the assignment does not ask for |
| D. Python service on Render | No such time limit | The free service sleeps after 15 minutes without visitors and takes about a minute to wake. Outside the lecturer's stack |

The worst thing that can happen to A is a trial that runs out of time. We can measure that in turn 3 and work around it by splitting the trial into several requests. The worst thing that can happen to B is the site going offline during grading because of a different project, which we could not fix quickly. On Netlify a trial would also need background work and storage, because an ordinary function stops after 60 seconds.

What we give up by leaving the suggested stack is help from classmates and the lecturer with the same tools. The lecturer says equivalent tools are allowed.

This section first recommended Vercel, then Netlify when the lecturer's tools became known, and Vercel again when Jonathan pointed out that the other project already draws on Netlify's free plan. All of this happened on 2026-12-29.

Checked on 2026-12-29: Netlify [functions](https://docs.netlify.com/build/functions/api/), [function limits](https://docs.netlify.com/build/functions/configuration/), [background functions](https://docs.netlify.com/build/functions/background-functions/), [credits](https://docs.netlify.com/manage/accounts-and-billing/billing/billing-for-credit-based-plans/how-credits-work/) and [Blobs](https://docs.netlify.com/build/data-and-storage/netlify-blobs/); [Supabase pricing](https://supabase.com/pricing); [Vercel functions](https://vercel.com/docs/functions/limitations) and [free plan](https://vercel.com/docs/plans/hobby); [Render free services](https://render.com/docs/free).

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

The whole trial has a deadline of 280 seconds, to stay inside the 300-second limit. A retry starts only if there is time left for it. From published speeds we expect about a minute per trial, but nobody has timed it, so turn 3 times every candidate model before the website is built. If a trial cannot fit, we first try faster models, then one request per seat, with the server signing each statement so that a visitor cannot alter it on the way to the judges. An incomplete trial says which seat failed and why, and still produces both files. The protocol is marked INCOMPLETE at the top, and the budget shows what was spent.

If the visitor closes the page, no further calls are started. Nothing is stored on the server.

## 4. What goes in and what comes out

### Case files

The charge sheet, the seven profiles, the two required output formats (advocate and judge) and the evidence rules, including the note on what is not allowed as evidence, are copied word for word from the asset pack (version 1.0) into `case/`, one file each. There is one exception. The pack numbers its lists in a single run through the whole document, so the agreed facts are 11 to 18 and the open questions 19 to 24. We relabel them F1 to F8 and Q1 to Q6, in the same order, so statements can cite them. A list of file fingerprints is stored beside them, and a check fails if any case file changes.

### A conflict inside the pack

Grey Worm's profile says that he arrested Jon after the killing, while the evidence rules exclude anything that happened afterwards. The profile stays as written. The instructions to every agent say that a profile's background describes the speaker and is not evidence.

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

Every point and reason also lists the agreed facts it rests on, any scenes cited from the series, and any guesses it contains. Each guess carries its own list of the facts behind it, because the pack says to list them. An advocate's point needs at least one agreed fact. A judge's reason needs an agreed fact or a scene. Guesses and scenes are shown with a visible label.

Each judge's profile sets a limit of its own, and the instructions repeat it: Judge A says where the case goes beyond the books, Judge B states likelihoods in words, and Judge C does not use "banality of evil" as a slogan.

### The two files

- **`protocol.md`**: case, date, model used in each seat, the charge sheet, the four arguments in full and the three rulings in full, given equal weight, with no summary after them.
- **`budget.csv`**: we read "a budget of the tokens and cost of the run" as what the trial spent, set against its limit. One row per model call, including failed attempts and retries, with seat, model, attempt, result, input tokens, output tokens, reasoning tokens and cost in US dollars. The last rows give the trial's total and its spending ceiling. Token counts and costs are the ones OpenRouter reports with [each response](https://openrouter.ai/docs/cookbook/administration/usage-accounting.md). A cost that was not reported is written as `unknown`, never as zero.

The same trial can be run from the command line, which writes both files into `runs/`. Recorded trials kept there are the evidence for the definition of done.

## 5. Models and spending

### Step 1: one model in every seat

`anthropic/claude-haiku-5.5`, at $0.10 per million input tokens and $0.50 per million output tokens. A trial should cost about one cent, so we can run many while fixing prompts and checks.

### Step 2: several models

Two candidate line-ups, with prices in dollars per million tokens, in / out:

| Seats | Low-cost | Stronger |
| --- | --- | --- |
| Jon Snow and Daenerys | `anthropic/claude-haiku-5.5` 0.10 / 0.50 | `anthropic/claude-sonnet-5.6` 2.00 / 10.00 |
| Tyrion and Grey Worm | `openai/gpt-6-luna` 0.10 / 0.50 | `openai/gpt-6.1-terra` 1.00 / 5.00 |
| Judge A | `google/gemini-3.1-flash-lite` 0.25 / 1.50 | `google/gemini-3.5-flash` 1.50 / 9.00 |
| Judge B | `qwen/qwen3.7-plus` 0.32 / 1.28 | `qwen/qwen4-max` 1.43 / 4.28 |
| Judge C | `deepseek/deepseek-v4-flash-0731` 0.06 / 0.18 | `deepseek/deepseek-v4-pro-0813` 1.32 / 3.96 |
| **Estimated cost of a trial** | **2 to 3 cents** | **14 to 24 cents** |

Turn 5 runs both and Jonathan chooses after reading the protocols. Until then the low-cost line-up is the working assumption.

**Each side gets the same pair of models**, so neither wins by having the stronger writer. Each judge gets a model from a different maker. The price is that when two judges disagree, the reader cannot tell whether the philosophy or the model caused it. The step 1 trial, where all judges share a model, is kept for comparison, and the site says this plainly.

The cost estimates assume about 27,000 tokens in and 15,000 to 30,000 out, judged from the length of the case files. The first real trials replace them. Prices come from [a public price list](https://benchlm.ai/hosts/openrouter) read on 2026-12-28, not from OpenRouter itself. Confirm names and prices there before the first real trial in turn 3.

### Limits, from the outside in

1. **Prepaid credit** on OpenRouter with automatic top-up off. Nothing can cost more than what was loaded. Proposed: $10.
2. **A daily limit on the site's key**, enforced by OpenRouter, which refuses calls once [the limit is reached](https://openrouter.ai/docs/guides/best-practices/spend-controls.md). Proposed: $0.50 a day, about 15 to 30 low-cost trials but only 2 or 3 stronger ones. Even if strangers use all of it every day, $10 lasts 20 days.
3. **A ceiling per trial** of $0.50. Before each call the app adds the most that call could cost to what is already spent, and does not start it if the sum is over the ceiling.
4. **A maximum answer length** on every call, 4,000 tokens to start with. With it, the worst case for the stronger line-up is about 46 cents, with every call retried.

When the daily limit is reached, the site explains that and offers the recorded trial. So that a stranger cannot use up the day before the lecturer arrives, a second key with its own $0.50 daily limit sits behind a passcode, which goes into the submission notes. The public start button needs no passcode. Both keys draw on the same prepaid credit, so Jonathan has to check the balance during the grading period.

Keys live in the hosting settings and never in the repository or the browser. The live site's keys are set only for the live site, not for test copies of it.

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
| Complete statement | A missing part, a number of points other than three, fewer than two reasons, a closing over 120 words, an advocate's position longer than one sentence | Every trial |
| Verdict wording | Anything except the two allowed verdicts | Every trial |
| Facts exist | A point without an agreed fact, or citing one that does not exist, such as F9. A guess with no supporting facts listed | Every trial |
| Full panel | A trial with six statements presented as finished | Tests, and every trial |
| No combined verdict | A tally, majority or overall answer in the protocol or on the page | Tests |
| Budget adds up | A missing retry, a total that differs from its rows, an unknown cost shown as zero | Tests, and every trial |
| One trial, one bill | A double click, a refresh or a dropped connection starting a second paid trial | Tests |
| Case unchanged | An edit to the charge sheet, a profile, an output format or the evidence rules | Tests |
| No secrets | A key committed to the repository | Every push |

Tests use a stand-in for the models, so they are free and give the same result each time. GitHub runs them on every push, and a change goes into `main` only when they pass and Jonathan merges it. While the repository is private this may rest on our discipline, because GitHub's free plan limits branch protection to public repositories (from memory, to be confirmed). Making the repository public early would let GitHub enforce it.

These checks cannot judge what a statement means. For each recorded trial a person reads the protocol for these nine things and writes down what they found:

- whether each argument is good;
- whether each cited scene happened;
- whether a guess was left unlabeled;
- whether each advocate admitted what the profile requires;
- whether an advocate broke the "Must not" list in its profile;
- whether anyone relied on events after the killing;
- whether each judge kept to the limit in its profile;
- whether each judge dealt with the five questions its profile says it must ask;
- whether suggested alternatives to the killing were tested as the evidence rules ask: could it work, was there time, who controlled Drogon and the armies, and what would failure cost?

## 8. Open questions and build order

### Jonathan's choices

`PLAN.md` holds the build plan that is waiting for Jonathan's approval.

| Question | Proposal | Needed before | Answer |
| --- | --- | --- | --- |
| Which approach from section 2? | A: one app on Vercel, no database | Turn 2 | Open |
| When does the repository become public? | Once this design is approved | Turn 2 | Open |
| How much credit, and what daily limit? | $10 loaded, $0.50 a day, plus the passcode reserve | Turn 3 | Open |
| Which line-up in step 2? | Low-cost, unless the protocols show it is too weak | Turn 5 | Open |

### Build order

Each turn ends with working checks, updated documents and an entry in section 9.

1. **Framing and design.** These documents, approved.
2. **The trial without real models.** Case files, the trial, all checks and both files, run from the command line with the stand-in. Costs nothing.
3. **First real trial, one model.** Read the protocol by hand, fix prompts, time the candidate models, record a trial. Needs an OpenRouter key. The agents' cloud environment cannot reach openrouter.ai, and Jonathan declined to open it on 2026-12-29, so real trials run on Jonathan's computer or on the hosted site, and Jonathan checks model names and prices on OpenRouter.
4. **The website, online.** Mockups first. Needs a Vercel account.
5. **Several models.** Record a trial with each line-up and compare them with the one from turn 3.
6. **Ready to submit.** Go through the definition of done line by line, make sure the repository is public, and submit.

## 9. Turn history

No turns finished yet.
