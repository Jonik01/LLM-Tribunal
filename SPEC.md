# Tribunal design

**Status: approved by the owner on 2026-12-29, with the daily trial limit adjustable.** Section 8 lists the choices that are the owner's to make, and which are still open. The rest was proposed by agents and approved with the plan, unless it is marked as fixed by the assignment.

## 1. Purpose and scope

The assignment's own words are in `docs/assignment.md`. The purpose, reader, definition of done and exclusions are in `FRAMING.md`. In short: seven agents hold a trial on one fixed question, and the reader gets both sides at full strength and three separate rulings to weigh.

What would make this a failure even if it ran perfectly:

- the reader leaves with "the AI said he was justified";
- one side loses because it was given the weaker model;
- a trial looks finished when a statement is missing or was made up to fill a gap.

## 2. Approaches considered

| Approach | Gains | Costs |
| --- | --- | --- |
| **A. One TypeScript app on Vercel, no database (recommended)** | Fewest parts. Separate from the owner's other project. The free plan allows 100 deployments a day and 360 GB-hours of memory a month, by our estimate thousands of one-minute trials | One request may run for at most 300 seconds. Going over an allowance can mean waiting up to 30 days. Outside the lecturer's suggested stack. A visitor keeps a trial only by downloading it. No reliable limit per visitor |
| B. One TypeScript app on Netlify, using Netlify's built-in storage, called Blobs | Part of the lecturer's stack. Background work may run for 15 minutes. One account | The free plan gives 300 credits a month and a release to the live site costs 15. When the credits run out, all sites on the account pause until the next cycle. The owner's other project also uses Netlify, so if both share an account, heavy use of either could take both offline. Netlify reruns failed background work by itself, so the app must make sure a rerun does not start a second paid trial. Test copies of the site share storage with the live one unless we separate them |
| C. Netlify plus Supabase | The lecturer's full stack. A real database for history and per-visitor limits | The free plan allows 2 active projects, and the owner's other project already uses one. A free Supabase project is paused after a week without use, so the site could be broken when it is graded. More to build and secure, for features the assignment does not ask for |
| D. Python service on Render | No such time limit | The free service sleeps after 15 minutes without visitors and takes about a minute to wake. Outside the lecturer's stack |

The worst thing that can happen to A is a trial that runs out of time. We can measure that in turn 3 and work around it by splitting the trial into several requests. The worst thing that can happen to B is the site going offline during grading because of a different project, which we could not fix quickly. On Netlify a trial would also need background work and storage, because an ordinary function stops after 60 seconds.

What we give up by leaving the suggested stack is help from classmates and the lecturer with the same tools. The lecturer says equivalent tools are allowed.

This section first recommended Vercel, then Netlify when the lecturer's tools became known, and Vercel again when the owner pointed out that another project already draws on Netlify's free plan. All of this happened on 2026-12-29.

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

1. The visitor presses start. Before the trial starts, the app asks OpenRouter how many free calls are left today and whether all the chosen models can still be called by this account at a price of zero. If the answer rules out a full trial, it does not start and the page says why, so no calls are wasted. No text from the visitor ever reaches a model, so the site cannot be used as a free chatbot or be talked into something else.
2. The four advocates are called at the same time, in separate requests.
3. Each statement is checked (section 7). A statement that fails gets one more attempt, with the list of what was wrong. A second failure ends the trial as incomplete. A trial makes at most 10 calls: 7, plus up to 3 retries with at most one per seat. Once a seat has failed for good, calls under way may finish, but no new one starts, so that no free calls are wasted. A call that fails because the day's calls are used up is not retried.
4. Only when all four pass are the three judges called, at the same time and in separate requests. All see the arguments in the pack's order, without the names of the models that wrote them.
5. Rulings are checked in the same way, and shown together once all three are in, so the first to arrive does not color how the others are read.
6. The two files are offered for download.

The whole trial has a deadline of 280 seconds, to stay inside the 300-second limit. A retry starts only if at least as much time is left as the first attempt took. If a model is busy, the retry first waits as long as OpenRouter asks, up to 60 seconds. The first two real trials took 177 and 252 seconds, so with the model used there a slow retry does not fit. This has to be solved before the website is built. If a trial cannot fit, we first try faster models, then one request per seat, with the server signing each statement so that a visitor cannot alter it on the way to the judges. An incomplete trial says which seat failed and why, and still produces both files. The protocol is marked INCOMPLETE at the top, and the budget shows what was used.

If the visitor closes the page, no further calls are started. Nothing is stored on the server.

## 4. What goes in and what comes out

### Case files

The charge sheet, the seven profiles, the two required output formats (advocate and judge) and the evidence rules, including the note on what is not allowed as evidence, are copied word for word from the asset pack (version 1.0) into `case/`, one file each. The evidence rules file starts with the pack's paragraph "What counts as evidence". There is one exception. The pack numbers its lists in a single run through the whole document, so the agreed facts are 11 to 18 and the open questions 19 to 24. We relabel them F1 to F8 and Q1 to Q6, in the same order, so statements can cite them. The other lists keep the pack's numbers. `scripts/extract_case.py` makes the copy and compares every line with the Word file. A list of file fingerprints is stored beside them, and a check fails if any case file changes.

### A conflict inside the pack

Grey Worm's profile says that he arrested Jon after the killing, while the evidence rules exclude anything that happened afterwards. The profile stays as written. The instructions to every agent say that a profile's background describes the speaker and is not evidence.

### What each agent is given

| Agent | Instructions | Material |
| --- | --- | --- |
| Advocate | Evidence rules, own profile, advocate format | Charge sheet |
| Judge | Evidence rules, own profile, judge format | Charge sheet and four arguments |

The code that prepares a judge's material accepts only the charge sheet and four arguments. It has no input through which another ruling could arrive. A second check looks at every request just before it is sent. It takes out everything the seat may see and the fixed wording of our prompts, and stops the trial if anything is missing or left over.

### What every agent is told, besides the case

The wording is ours, in `src/tribunal/prompts.ts`. It is the same for all four advocates, and the same for all three judges except for the one sentence about the limit in each profile. No seat is told what to conclude. The first real trial showed that these rules have to be said plainly:

- Advocates state every admission listed under "Must admit" in their profile.
- Judges deal with each of the five questions in their profile, with more than two reasons if needed.
- A fact is cited only for what it says. What comes from the series is listed as a scene. A claim about what someone would do is a guess, and a guess must support the point it stands under.
- Nothing that happens after the killing is cited, not even as a sign of motive.
- Whoever proposes or rejects an alternative to killing asks the four questions of the evidence rules about it.

### What each agent returns

Agents are asked in plain text to answer in JSON, a structured format. Our own checks validate the answer, and the app turns it into readable text. JSON inside a code block or with text around it is accepted, also when that text has braces of its own. There must be exactly one JSON object, and it must be complete. An answer that was cut off at the length limit has failed, even if it can be read. An answer with a part we did not ask for fails, because dropping that part would change what the agent said. We do not rely on OpenRouter to enforce the structure, because only three of the six candidate models state that they support that.

- **Advocate:** position; three points; strongest point against, with the answer; doubt; closing.
- **Judge:** verdict; main principle; two or more reasons; strongest objection, with the answer; doubt that would flip the verdict.

Every point and reason also lists the agreed facts it rests on, any scenes cited from the series, and any guesses it contains. Each guess carries its own list of the facts behind it, because the pack says to list them. An advocate's point needs at least one agreed fact. A judge's reason needs an agreed fact or a scene. Guesses and scenes are shown with a visible label.

Each judge's profile sets a limit of its own, and the instructions repeat it: Judge A says where the case goes beyond the books, Judge B states likelihoods in words, and Judge C does not use "banality of evil" as a slogan.

### The two files

- **`protocol.md`**: case, date, model used in each seat, the charge sheet, the four arguments in full and the three rulings in full, given equal weight, with no summary after them.
- **`budget.csv`**: we read "a budget of the tokens and cost of the run" as what the trial used, set against its limits. One row per model call, including failed attempts and retries, with seat, model, attempt, result, input tokens, output tokens, reasoning tokens, cost in US dollars and seconds. The last rows give the total tokens, the total cost, the seconds of the whole trial, the calls this trial used out of its 10, and the free calls left today. Token counts and costs are the ones OpenRouter reports with [each response](https://openrouter.ai/docs/cookbook/administration/usage-accounting.md). The seconds of the calls are not added up, because calls run at the same time. The reported cost must be 0, and a trial ends if it is not. A count or cost that was not reported is written as `unknown`, never as zero, and then its total is `unknown` too.

A trial with stand-in models says in both files that its text does not come from real models and is not evidence. It is written to `runs/stand-in/`, which is not kept in the repository.

The same trial can be run from the command line, which writes both files into `runs/`. Recorded trials kept there are the evidence for the definition of done.

## 5. Models and limits

### No money

The owner decided on 2026-12-29 that the project uses free plans and free models only. The OpenRouter account has no credit and no payment card, and a check rejects any model whose name does not end in `:free`.

### Step 1: one model in every seat

The first real trial uses `nvidia/nemotron-3.5-super-vl:free`. The planned first candidate, `z-ai/glm-5.3:free`, was too busy to answer in the test. Of the three models that answered, this one leaves room for two rounds and a retry, and it followed the rules better than the fastest one. The choice rested on one answer from each model. That trial, on 2026-12-29, was complete: seven calls, 177 seconds, cost 0. A first reading by an AI agent found clear problems in what the agents wrote, listed in `runs/real/2026-12-29T20-23-46-117Z/reading.md`. A second trial with new prompts was also complete, in 252 seconds. Its reading, in `runs/real/2026-12-29T20-32-46-385Z/reading.md`, finds some problems gone, some left and some new. 

**Proposed for the website: `particle-ai/particle-1:free` with reasoning switched off (effort `none`).** It answered in 19 seconds, made every admission its profile requires, and cited nothing after the killing. The two trials with `nemotron-3.5-super-vl` took up to 252 seconds, which leaves no room for a retry. The evidence is thin: one answer with this setting and one with more reasoning, both as an advocate. It has never been a judge and has never been used in a whole trial. It needs one complete trial, read by hand, before the website relies on it. In turn 3 the six candidates below and two more spares were called once each, and seven of these eight once more with the final prompts.

### Step 2: several models

| Seats | Candidate |
| --- | --- |
| Jon Snow and Daenerys | `z-ai/glm-5.3:free` |
| Tyrion and Grey Worm | `prime-intellect/intellect-4:free` |
| Judge A | `google/gemma-4-26b-a4b-it:free` |
| Judge B | `particle-ai/particle-1:free` |
| Judge C | `recursive/flint-v1.1:free` |
| Spare | `nvidia/nemotron-3-ultra-550b-a55b:free` |

The last one is only a spare because it was hardly up on 2026-12-29. Two more spares were added for that reason: `google/gemma-4-31b-it:free` and `nvidia/nemotron-3.5-super-vl:free`. All eight were offered at a price of zero that day. On 2026-12-29, `particle-1` and the two NVIDIA models answered on both tries with acceptable statements. `flint-v1.1` was tried once and took more than 140 seconds. The providers of the other four refused both tries as too busy. So only three models from two makers can be used at the moment, and the line-up stays open. Free models can be withdrawn at any time. A replacement is made in the repository, never silently during a trial.

**Each side gets the same pair of models**, so neither wins by having the stronger writer. Each judge gets a model from a different maker. The price is that when two judges disagree, the reader cannot tell whether the philosophy or the model caused it. The step 1 trial, where all judges share a model, is kept for comparison, and the site says this plainly.

### The daily allowance

An account that never bought credit gets 50 free-model calls a day and 20 a minute. Extra accounts or keys do not add any. A call that a provider refuses at once seems not to count, but one that we stop for taking too long seems to. A clean trial uses 7 calls. OpenRouter reports how many are left, so no database is needed. That number can lag by some minutes, so it may be too high right after a trial.

To start with, there is one rule: anyone can start a trial while at least 10 free calls are left that day, which is the most one trial can use. That gives 5 or 6 trials a day. Below that, the page says when the count resets and offers the recorded trials.

The 10 is a starting value, not a fixed rule. It is one setting in the code, and we revisit it after turns 3 and 5 against what real trials use. Two things stay fixed: nothing costs money, and OpenRouter's own limit of 50 calls a day is outside our control.

An earlier version kept some calls back for the lecturer behind a passcode. We dropped it on 2026-12-29 because few visitors are expected, and it would have added a password, a setting and tests to protect against traffic we do not expect. It can be added later. The risk we accept is that on a busy day the lecturer may find only recorded trials.

Two trials started in the same moment may both see the same number. If the calls run out midway, the trial is shown as incomplete.

Our own testing uses the same 50 calls. Real trials in turns 3 and 5 are therefore spread over several days, and we do no testing while the site is being graded.

Every call also has a maximum answer length, so that one long answer cannot use up the trial's time. It starts at 10,000 tokens, because a model's reasoning counts too, and some of these models reason as much as they are allowed unless told otherwise. We ask for little reasoning where a model offers that choice. Turn 3 settles both.

### Alternatives considered

- **Buying 10 credits** raises the limit to 1,000 calls a day. Ruled out because it costs money.
- **Google AI Studio** has a separate free allowance, but it is not a router and would need a second integration. Kept in reserve.
- **Groq's** free limit of 8,000 tokens a minute on its larger models looks too small for a judge's material.
- **Mistral's** free plan includes no API use.
- **Vercel AI Gateway** gives free credit each month but can require a payment method first.

### What leaves our site

Some free providers log prompts or use them for training. We send only the case material and the agents' own statements, never anything from a visitor. OpenRouter may need its setting that allows training by free models switched on to reach some of them.

Keys live in the hosting settings and never in the repository or the browser. The live site's key is set only for the live site, not for test copies of it.

### Not confirmed

The candidate test of 2026-12-29 showed that asking for the count uses no call, and that no privacy setting blocks a candidate. Which failed calls count is concluded from the total, not reported by OpenRouter. Its documentation says that the count runs per UTC day.

Sources, read on 2026-12-29: OpenRouter [limits](https://openrouter.ai/docs/limits.md), [pricing](https://openrouter.ai/pricing), [questions and answers](https://openrouter.ai/docs/faq), [free models](https://openrouter.ai/collections/free-models) and [provider logging](https://openrouter.ai/docs/guides/privacy/provider-logging.md); [Groq limits](https://console.groq.com/docs/rate-limits); [Mistral plans](https://docs.mistral.ai/deployment/ai-studio/tier); [Vercel AI Gateway questions](https://vercel.com/docs/ai-gateway/faq).

## 6. The website

One page, top to bottom:

1. The question, the charge sheet, and a start button with the expected time and the number of trials left today.
2. Seven seats that show waiting, speaking, done or failed.
3. The arguments in two columns, defense beside prosecution.
4. The three rulings side by side, equal in size and color, always in the order A, B, C. No tally, no majority, no summary.
5. The budget as a table, with the calls used and the calls left today, and the two downloads.

A recorded trial is always available, marked as recorded with its date, for visitors who do not want to wait. The visual style is not decided. Mockups come before that part is built.

## 7. Checks

Each check has a test that feeds it a deliberately broken case and confirms that it fails.

| Check | The failure it catches | When it runs |
| --- | --- | --- |
| Same start | Advocates given different charge sheets, or another advocate's text | Tests, and every trial |
| Judges kept apart | A judge's material containing another ruling. The check allows only the text a judge may see. Tests also plant a unique marker in each ruling and search every request for it | Tests, and every trial |
| Complete statement | A missing part, a number of points other than three, fewer than two reasons, a closing over 120 words, an advocate's position longer than one sentence | Every trial |
| Verdict wording | Anything except the two allowed verdicts | Every trial |
| Facts exist | A point without an agreed fact, or citing one that does not exist, such as F9. A guess with no supporting facts listed | Every trial |
| Full panel | A trial with six statements presented as finished | Tests, and every trial |
| No combined verdict | A tally, majority or overall answer in the protocol or on the page | Tests |
| Budget adds up | A missing retry, a total that differs from its rows, an unknown cost shown as zero, a wrong time | Tests, and every trial |
| One press, one trial | A double click, a refresh or a dropped connection starting a second trial | Tests |
| No paid model | A model without `:free` in its name, or a reported cost above zero | Tests, and every trial |
| Allowance kept | A trial starting with fewer free calls left than the setting in section 5 requires (10 to start with), or making more than its maximum of 10 calls | Tests, and every trial |
| Case unchanged | An edit to the charge sheet, a profile, an output format or the evidence rules | Tests |
| No secrets | An OpenRouter key or a `.env` file committed to the repository | Tests, on every push |

Tests use a stand-in for the models, so they are free and give the same result each time. GitHub runs them on every push, and a change goes into `main` only when they pass and the owner approves the merge. GitHub enforces the checks since 2026-12-29: `main` changes only through a pull request on which they pass, and it cannot be deleted or force-pushed. The owner's approval is still a matter of discipline, because GitHub does not require a review.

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

### Choices

`PLAN.md` holds the approved build plan.

| Question | Proposal | Needed before | Answer |
| --- | --- | --- | --- |
| Which approach from section 2? | A: one app on Vercel, no database | Turn 2 | Approved by the owner on 2026-12-29 |
| When does the repository become public? | Once this design is approved | Turn 2 | Approved on 2026-12-29. The repository has been public since that day |
| May the project cost money? | No | Turn 2 | Decided by the owner on 2026-12-29: no |
| Which line-up in step 2? | The free line-up in section 5, adjusted after testing. If the busy models stay busy: the three that answer, with the same pair on each side | Turn 5 | Open |
| Which model does the website use until turn 5? | `particle-ai/particle-1:free` without reasoning, after one complete trial with it | Turn 4 | Open |

### Problems left for later

| Problem seen in turn 3 | What we could do | When |
| --- | --- | --- |
| Judges copy the advocates' sentences as their own | Tell judges to use their own words, and check a ruling for long runs of words that also stand in an argument | Before the trial in turn 4 |
| A judge's doubt would not flip its verdict | Ask for the doubt as "if this were so, my verdict would be the other one, because". Only a person can check that it makes sense | Before the trial in turn 4 |
| Facts cited for what they do not say | Show each cited fact in full next to the claim on the page, so that the reader can compare them | Turn 4 |
| A trial can come close to its 280 seconds | Use less reasoning, as proposed in section 5. If that is not enough, one request for each seat, as in section 3 | Turn 4 |
| The count of free calls lags by some minutes | Say on the page that the number of trials left is approximate. A trial that runs out of calls is already shown as incomplete | Turn 4 |
| Four of the candidates were too busy on both tries | Try them on other days, or use fewer models. The assignment asks for several, not for five | Turn 5 |

### Build order

Each turn ends with working checks, updated documents and an entry in section 9.

1. **Framing and design.** These documents, approved.
2. **The trial without real models.** Case files, the trial, all checks and both files, run from the command line with the stand-in. Costs nothing.
3. **First real trial, one model.** Try and time the six candidates, record a trial, read the protocol by hand and fix prompts, spread over several days. Revisit the daily trial limit. Needs an OpenRouter account without credit, and a key. The agents' cloud environment cannot reach openrouter.ai, and the owner declined to open it on 2026-12-29, so real trials run on the owner's computer or on the hosted site. Before them, the owner checks on OpenRouter that the models are still offered for free.
4. **The website, online.** Mockups first. Needs a Vercel account.
5. **Several models.** Record a trial with five different free models and compare it with the one from turn 3. Revisit the daily trial limit again.
6. **Ready to submit.** Go through the definition of done line by line, make sure the repository is public, and submit.

## 9. Turn history

### Turn 1: framing and design (2026-12-29)
- **Specified:** agree on the problem, the design and the build plan before any code is written.
- **Built:** `FRAMING.md`, this design, `PLAN.md`, `CLAUDE.md` and a copy of the assignment in `docs/assignment.md`. No application code.
- **Verified:** the documents were reviewed and compared with the case pack, and the owner approved the plan. There is no code, so no automated checks were run. The free models have not been tried or timed.
- **Learned and changed:**
  - A review found gaps in the first design, including limits that did not cap spending and timing that nobody had tested. A later comparison with the case pack found four more. All were fixed in the documents.
  - Hosting went from Vercel to Netlify when the lecturer's suggested tools became known, and back to Vercel because the owner's other project already draws on Netlify's free plan.
  - Paid models were planned first. The owner then ruled out spending money, so models, limits and checks were reworked around free models and OpenRouter's 50 free calls a day.
  - A passcode and calls kept back for the lecturer were added, then dropped because few visitors are expected.
  - The daily trial limit was first written as a fixed rule. The owner approved the plan on the condition that it can change if the build allows for it.

### Turn 2: the trial without real models (2026-12-29)
- **Specified:** one command that runs a whole trial with a stand-in for the models, applies every check in section 7 that does not need the website, and writes both files. The task plan, `docs/plans/turn-2.md`, was committed before any code.
- **Built:** the trial, its prompts and checks, `protocol.md` and `budget.csv`, the stand-in, the command `npm run trial`, the case files in `case/`, and a GitHub workflow that runs the type check and the tests on every push.
- **Verified:**
  - All 169 tests passed, on the owner's computer and on GitHub.
  - Every check was switched off in turn, 20 switches in all, and tests failed each time. With the checks on, one judge's prompt was made to leak another judge's verdict, and the trial stopped before sending it.
  - The case files match the case pack word for word. The comparison caught a removed word and two swapped facts that were put in on purpose.
  - A stand-in trial on the real case was run and both files were read. A second review read the code.
  - Not checked: how real models behave (speed, quality, the answer format), which is turn 3, and "One press, one trial", which is turn 4.
- **Learned and changed:**
  - One commit was pushed with a failing test, because a filter on the output hid the failure. GitHub's check failed too, and the next commit fixed it.
  - The check on what each seat may see first missed two arguments swapped under each other's names.
  - The second review found that the budget check read a blank amount as zero.
  - The first comparison of the case files raised a false alarm over a title that appears twice in the pack.
  - One test was wrong while the code was right: it counted an earlier judge as an advocate.
  - `main` is not protected yet, so GitHub does not stop a merge when the checks fail.

### Turn 3: the first real trial, one model (2026-12-29)

**Waiting for the owner's approval.**

- **Specified:** a short test of free models, then a recorded trial with one model in all seven seats, timed, at a cost of zero. The task plan, `docs/plans/turn-3.md`, was committed before any code.
- **Built:** a client for OpenRouter, the option `--real`, a command that tries the candidate models, stopping a trial from outside, waiting before a retry, the seconds of each call in the budget file, and five new rules in the prompts.
- **Verified:**
  - All 284 tests passed. 23 checks and rules were switched off in turn, and tests failed each time.
  - Eight free models were called once and seven of them again. Three answered both times.
  - Two real trials were run with `nvidia/nemotron-3.5-super-vl:free`. Both were complete: seven calls, no retry, cost 0. They took 177 and 252 seconds.
  - An AI agent read both protocols by hand and listed the problems next to them.
  - Not checked: the owner has not confirmed the readings, and two scenes are open questions for the owner. The model proposed for the website has not been used in a trial. "One press, one trial" is for turn 4.
- **Learned and changed:**
  - The automatic checks passed every statement in both trials, and the readings still found many problems. The checks see the form and not the sense.
  - The first trial had missing admissions, a cited event after the killing, and judges who skipped their own questions. After new prompt rules these were mostly gone in the second trial. New problems appeared, such as a judge whose doubt points the wrong way. One trial against one does not show what caused either.
  - The planned first model, `z-ai/glm-5.3:free`, was too busy to answer, so another was used.
  - Reasoning takes most of the time. With little or none, the three models that answered took 5 to 19 seconds.
  - A review found two faults in the client before the first real call: part of the key could have shown in an error text, and a used-up day could have been taken for a busy moment.
  - The count of free calls lags by some minutes. The first note about it had to be corrected.
  - The first reading was wrong in one point about the word "unarmed" and was corrected.
