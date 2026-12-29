# Turn 3: the first real trial, one model. Implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: use superpowers:executing-plans to work through this plan task by task, inline, test first. Steps use checkbox (`- [ ]`) syntax.

**Goal:** a recorded trial with one free model in all seven seats, timed, at a cost of exactly zero.

**Architecture:** one new class behind the `ModelClient` interface from turn 2 talks to OpenRouter. The trial does not know which client it has. A separate small command tries each candidate model once.

**Tech stack:** as in turn 2. No new packages: Node has `fetch`, and can read `.env` itself.

**Spec:** `PLAN.md` turn 3; `SPEC.md` sections 3, 5 and 7.

**This plan has two halves.** Tasks 1 to 7 are built and tested against a fake server on this computer, without one real call. Then the work stops for a review. Tasks 8 to 10 use real calls.

## What the decisions rest on

OpenRouter's documentation, read on 2026-12-29.

| What it says | What we do |
| --- | --- |
| Errors before the model starts have an HTTP error status. Errors during generation come inside a 200 response, at the top level or on the choice, next to partial text. [Errors](https://openrouter.ai/docs/api_reference/errors-and-debugging.md) | Look in all three places. Never use the partial text |
| 400, 401, 402, 403 and 404 mean that the request, the key, the credit, a limit or the model is wrong. 408, 502 and 503 are passing faults. (same page) | The first group is never retried. The second may be |
| A 429 may give a time to wait, in `Retry-After` or `X-RateLimit-Reset`. A used-up daily limit gives the reset time. (same page) | Wait that long before the retry. If it is more than 60 seconds, do not retry. If no time is given, wait 10 seconds |
| `GET /api/v1/key` returns `free_model_daily_requests` with `used`, `limit` and `remaining`, per UTC day. [Limits](https://openrouter.ai/docs/api_reference/limits.md) | `remaining` is the number of calls left. If it is missing, no trial starts |
| `GET /api/v1/models/user` lists the models that the account's privacy settings allow. [Reference](https://openrouter.ai/docs/api/api-reference/models/list-models-filtered-by-user-provider-preferences-privacy-settings-and-guardrails.md) | Use it, and not the public list, to see whether a model can be called. A model whose listed price is not zero counts as not offered |
| Reasoning counts against `max_tokens`. If it uses all of it, the answer is empty and `finish_reason` is `length`. [Reasoning](https://openrouter.ai/docs/guides/best-practices/reasoning-tokens.md) | An answer that stops for `length` has failed, even if it can be read |
| Effort levels take a share of `max_tokens`: `low` about 20%, `max` about 95%. (same page) `z-ai/glm-5.3:free` and `prime-intellect/intellect-4:free` cannot switch reasoning off, and use `max` unless told otherwise. [Model list](https://openrouter.ai/api/v1/models) | Ask for `low` where the model offers it. Leave the setting out where it does not |
| Every response reports token counts. The cost is marked optional. [Response](https://openrouter.ai/docs/api_reference/overview.md) | Pass on what is there. Leave the rest blank |
| Listing a paid model as a fallback can cost money. [Free models](https://openrouter.ai/docs/guides/routing/model-variants/free.md) | Never send a fallback list, a plugin or a tool |
| Structured output is offered by `glm-5.3`, `intellect-4` and `particle-1` only. (model list) | Keep asking for JSON in plain text, as `SPEC.md` says |

## Other decisions, and why

| Decision | Why |
| --- | --- |
| Text with braces before the JSON: read every complete `{...}` in the answer, skip those that are not JSON, and accept only if exactly one is left | `I will use {three} points` should not fail an answer. Two JSON objects, or one that never closes, still fail. Nothing is added to or taken from the object |
| An error can carry token counts and cost | A cut-off answer used tokens, and the budget must show them |
| A signal from outside stops a trial | Turn 4 needs it when a visitor closes the page |
| The stand-in stays the default. A real trial needs `--real` and `--model` | Nobody should use up free calls by accident |
| Real trials go to `runs/real/` | Git ignores only `runs/stand-in/`, so real ones can be committed |
| The key lives in a private field, and every error text is searched for it before anyone sees it | The key must not reach a log, a file or a screen |
| Tests cannot reach the internet: `fetch` is blocked for any address except this computer | A mistake in a test must not use up free calls |

## Candidates

The six in `SPEC.md` section 5, and two more spares, because `nvidia/nemotron-3-ultra-550b-a55b:free` was up for only 2% of the day on 2026-12-29:

- `google/gemma-4-31b-it:free`: up for 99.9% of the day. Same maker as Judge A's model, so it cannot stand in for every seat.
- `nvidia/nemotron-3.5-super-vl:free`: up for 99.0% of the day. Its maker has no seat yet.

## Calls

50 free calls a day, and our own limit for this turn:

| What | Calls at most |
| --- | --- |
| Candidate test | 8 |
| A second look at up to 3 models with other settings | 3 |
| One more call to each of the 4 models that were busy (added on 2026-12-29, see below) | 4 |
| Real trials with one model, 3 at most | 30 |
| **Whole turn** | **41, and at most 30 in one day** |

The four extra calls do not raise the limit for the turn. Two trials used 14 calls instead of 30, and the third will not be run. With 8 calls for the first test, that makes 22 so far and at most 29 after the second look.

## Settings to decide from the results

- **Answer length.** Starts at 10,000 tokens, up from the placeholder of 4,000, because reasoning counts too. Lowered or raised after the candidate test.
- **Reasoning effort.** Starts at `low`. Raised only if the arguments are poor and time allows it.
- **Time.** A trial has two rounds, so one call should take no more than 140 seconds, half of the 280. The candidate test stops a call at that point.

## Questions the first real calls must answer

1. Does a failed call count toward the 50? The candidate test asks for the calls left after every call.
2. Does asking for the count use a call? It is asked twice in a row before the first call. If the number changes, the test stops asking in between.
3. Does the account's privacy setting block a candidate? The public list is compared with the account's own list. This uses no model call.

### What the candidate test showed, 2026-12-29

Results: `runs/model-tests/2026-12-29T20-16-16-694Z.md`. Eight calls were made. Three models answered, four were refused at once by their providers with a 429, and one was stopped at 140 seconds.

1. **Do failed calls count?** It depends on how they fail. The count was 50 before the test and settled at 46. Four calls had reached a model: the three that were answered and the one that we stopped at 140 seconds. So a call that we stop most likely counts, and a call that a provider refuses at once most likely does not. OpenRouter does not say which calls it counted, so this is a conclusion and not a fact.
2. **Does asking for the count use a call?** No. It was asked twice before the first call and stayed the same.
3. **Does a privacy setting block a candidate?** No. All eight were on the account's own list, so all eight were called.

**New: the count lags.** It still said 50 after the first answer and 49 after the third. It said 47 at 20:21:30 UTC and 46 at 20:21:53. A trial that starts right after another one can therefore see too many calls left. The same goes for the last rows of a budget file.

### The choice for the first real trial

`nvidia/nemotron-3.5-super-vl:free` in all seven seats, with at most 10,000 tokens for an answer and no effort setting, because this model has none.

- The planned first candidate, `z-ai/glm-5.3:free`, was refused by its provider as too busy.
- Of the three that answered, this one took 47 seconds. That leaves room for two rounds and a retry inside 280 seconds. `particle-1` argued better but took 87 seconds, which leaves almost none.
- It followed the rules better than the faster `nemotron-3-ultra`, which stated guesses as facts and cited a fact that did not support its point.

**This rests on one answer from each model.** That answer was an advocate's. How this model behaves as a judge has not been tested.

### What the first real trial showed, 2026-12-29

Files: `runs/real/2026-12-29T20-23-46-117Z/`. The trial was complete at the first try: seven calls, no retry, cost 0. It took 177 of the 280 seconds, measured from outside. The time of each round is not known, because the trial does not record it.

- **Answer length:** the longest answer took 6,873 tokens, and 33,004 in all, of which 28,067 were reasoning. The limit of 10,000 was enough.
- **Time:** both rounds fitted. A retry of a slow judge might not have.
- **The daily limit on trials:** one trial used 7 calls, as planned. One trial is too little to change the limit, so it stays at 10 calls left.
- **Quality:** all statements passed the automatic checks, and the first reading still found many problems: missing admissions, guesses stated as facts, a fact cited for something it does not say, and judges who skip most of their own questions. They are listed in `reading.md`, next to the protocol.

### Changes before the second trial

Five rules were added to the prompts, one commit each. They answer problems in the first reading: missing admissions, judges who skip their own questions, facts and guesses used wrongly, an event after the killing, and alternatives that nobody tested. The rule about events after the killing was already there, but as the second half of a sentence about profiles, so it was easy to miss. It now has a line of its own.

The second trial uses the same model and limits, so that only the prompts differ. Even so, one trial against one proves nothing: the same prompts can give different answers each time.

### What the second real trial showed, 2026-12-29

Files: `runs/real/2026-12-29T20-32-46-385Z/`. Complete at the first try: seven calls, no retry, cost 0. Same model and limits, new prompts.

| Seat | Seconds | Output tokens |
| --- | --- | --- |
| Jon Snow | 73.8 | 5,859 |
| Tyrion Lannister | 77.4 | 6,923 |
| Daenerys Targaryen | 88.1 | 7,180 |
| Grey Worm | 108.3 | 5,965 |
| Judge A | 23.7 | 1,922 |
| Judge B | 39.9 | 2,841 |
| Judge C | 142.7 | 9,754 |

- **Time is now the main risk.** The whole trial took 251.7 of the 280 seconds, against 177 for the first. Seconds for each seat vary widely, mostly with how long the model reasons. A retry of the slowest judge would not have fitted.
- **Length:** the longest answer came within 246 tokens of the limit of 10,000. A little more and it would have failed.
- **Quality:** the first reading finds that the missing admissions and the event after the killing are gone. Copied phrases, facts cited for what they do not say, and untested alternatives remain. New problems include a judge whose doubt points the wrong way, and one that leaves out the limit in its profile. One trial against one does not show that the prompts caused any of this.
- **A third trial was not run.** The plan allowed one only if the second had been incomplete.
- **The daily limit on trials** stays at 10 calls left. Both trials used 7.

**Suggested next, for the owner to decide:** keep these two trials as the record for one model, and do not choose this model for the website yet. Its reasoning takes most of the time and tokens. The model list says that reasoning can be switched off for this model, and that `particle-1` offers several levels. Both could be tried within the three calls that the plan keeps for a second look at candidates.

### The second look: what is tried, and why

One call for each, with the present prompts, in one run. A call that is refused or fails is not repeated.

| Model | Setting | Why |
| --- | --- | --- |
| `nvidia/nemotron-3.5-super-vl:free` | reasoning switched off | Its reasoning took most of the time in both trials. The model list says that reasoning is optional for it. It lists no effort levels and no support for a reasoning budget, so off is the only documented choice |
| `nvidia/nemotron-3-ultra-550b-a55b:free` | effort `medium`, as before | It answered in 7 seconds, and the new rules are about exactly what it did wrong |
| `particle-ai/particle-1:free` | effort `none` | The lowest level it lists. It was tried with `low` before, and was good but slow |
| `z-ai/glm-5.3:free`, `prime-intellect/intellect-4:free` | effort `low`, as before | Refused as too busy the first time |
| `google/gemma-4-26b-a4b-it:free`, `google/gemma-4-31b-it:free` | not set, as before | Refused as too busy the first time |

The last four were added because turn 5 needs five different models, and only two makers' models have answered so far.

### What the second look showed, 2026-12-29

Results: `runs/model-tests/2026-12-29T20-40-43-349Z.md`. Seven calls were made. Three models answered, and all three statements passed the automatic checks. The other four were refused at once, as before.

| Model | Setting | Seconds | Before |
| --- | --- | --- | --- |
| `nemotron-3.5-super-vl` | reasoning switched off | 9.2 | 47.2 in the first test, 73.8 for the same seat in the second trial |
| `nemotron-3-ultra` | effort `medium` | 4.7 | 6.8 |
| `particle-1` | effort `none` | 19.0 | 86.6 with `low` |

A strict reading of the three, all for the seat of Jon Snow, by an AI agent and not confirmed by the owner:

- **`particle-1` without reasoning: the best of the three.** It makes all five admissions, cites nothing after the killing, and speaks as Jon in its answer and closing. It still states a guess as a fact: "any attempt to arrest or publicly oppose her would have failed and cost more lives". So does "warning her would have given her time to use Drogon".
- **`nemotron-3-ultra`: better than its first answer, with a clear breach.** It now makes all five admissions and no longer cites F8 for Jon's motives. But it cites "his resignation to exile afterward", which happens after the killing, although the prompt forbids that in a line of its own. It writes "If I walked away, the killing continued" as a fact, says that Jon had "a stronger hereditary claim", which F7 does not say, and gives F6 as the source for "unarmed".
- **`nemotron-3.5-super-vl` without reasoning: fast, but it follows the rules less well.** It leaves out that Tyrion's words influenced Jon, and that the killing may have caused turmoil. With reasoning, in the second trial, it made both admissions. It states "Letting her live was not a real alternative" as a fact.

**For time:** at 19 seconds a call, two rounds and a retry fit easily. A judge reads more than twice as much, so this has to be measured in a trial.

**For turn 5:** three models from two makers can be used now. Four were refused on both tries, about 25 minutes apart on one evening, which says nothing about other days. `flint-v1.1` was too slow and cannot switch its reasoning off.

**What this does not show:** each result is one answer. None of these settings has been tried on a judge or in a whole trial.

**A side effect:** the settings are kept in one table in the code, so a new trial with `nemotron-3.5-super-vl` would now run without reasoning. The two recorded trials ran with it.

## Review focus

1. **The key in an error text.** Hidden, also when the server repeats it. (Task 4)
2. **A 200 response that holds an error next to half an answer.** A failed call, never a statement. (Task 4)
3. **The daily limit reached in the middle.** No retry, no waiting until midnight. (Tasks 2 and 4)
4. **A server that answers with a web page or half a JSON text.** A failed call with a readable reason. (Task 4)
5. **A cost above zero.** Ends the trial or the candidate test at once. (Tasks 2 and 6)

---

### Task 1: Braces before the JSON
**Changes:** `readJson` in `src/tribunal/statements.ts`.
- [x] Tests: `I will use {three} points: {"a":1}` is read; braces inside a text value are left alone; two JSON objects fail; an object that never closes fails, even if a smaller one inside it is complete. Fail, implement, pass, commit.

### Task 2: What a failed call can say
**Changes:** `ModelCallError(message, { canRetry?, waitMs?, tokens?, cost? })` in `src/models/client.ts`; `src/tribunal/trial.ts`.
- [x] Tests: the trial waits `waitMs` before the retry; it does not retry if waiting would leave too little time; tokens and cost of a failed call are in the record; a failed call with a cost above 0 ends the trial. Fail, implement, pass, commit.

### Task 3: Stopping a trial from outside
**Changes:** `TrialOptions.signal?: AbortSignal`.
- [x] Tests: stopped midway, the trial is incomplete, says that it was stopped and starts no more calls; stopped before the start, it makes none. Fail, implement, pass, commit.

### Task 4: The OpenRouter client
**Produces:** `src/models/free-models.ts` with `candidates: { model: string; effort?: 'low' | 'medium' }[]`; `src/models/openrouter.ts` with `class OpenRouter implements ModelClient { constructor(key: string, options?: { baseUrl?: string }); publiclyListed(models: string[], signal: AbortSignal): Promise<string[]> }`; `tests/fixtures/fake-server.ts`; `tests/no-network.ts`, loaded before every test.
- [x] Sending: the address, the key in the header, model, both messages, `max_tokens`, effort only where the table has one, no fallback list. A name without `:free` is refused and nothing is sent.
- [x] Reading: text, token counts and cost as reported; each left out when missing.
- [x] Errors, one test each: 400, 401, 402, 403, 404 are not retried; 408, 502, 503 are; 429 with a short wait, a long wait and no wait; an error at the top of a 200 and on its choice; empty answer; `length`; `content_filter`; no choices; a web page; no connection; an abort.
- [x] Key: not in any error text, not in `String(client)`, `JSON.stringify(client)` or `util.inspect(client)`.
- [x] `freeCallsLeft`: reads `remaining`, resets at the next midnight UTC, fails if the field is missing or not a whole number. `offered`: from the account's list, only at a price of zero, fails if the list is missing. Fail, implement, pass, commit.

### Task 5: Real or stand-in on the command line
**Changes:** `src/cli.ts`: `--real --model <name>`. The key comes from `OPENROUTER_API_KEY`, or from `.env` when the command starts.
- [x] Tests: the stand-in is the default; `--real` without a model or without a key does not start; a real trial against the fake server writes to `runs/real/` and is not labeled as a test run. Fail, implement, pass, commit.

### Task 6: The candidate test
**Produces:** `npm run try-models -- --real`; `src/try-models.ts` with `tryModels(options): Promise<string>`, which gives the text of the results file. Without `--real` it only says what it would do.

One call per model, one after another, with Jon Snow's prompt and the real case. Results go to `runs/model-tests/<time>.md`: time, valid JSON or not, accepted or not, tokens, cost, the exact error, calls left, and each full answer.
- [x] Tests against the fake server: one call per model and never more than 8; does not start with too few calls left; a failing model does not stop the others; a cost above 0 does; a model that is not offered is listed and not called; the file is written even if a later step fails. Fail, implement, pass, commit.

### Task 7: Documents
- [x] Show that the new checks can fail, as in turn 2. Update `SPEC.md`, `CLAUDE.md`, `README.md` and this plan. Push. **Stop and report.**

### Task 8: The candidate test, for real (8 calls)
- [x] After the review: run it, commit the results file, answer the three questions above.
- [x] Choose the model and settings.
- [x] Take a second look at three models with other settings, and call the four busy ones once more.

### Task 9: The first real trial (up to 30 calls)
- [x] Commit first. Run a trial, commit both files whatever the outcome.
- [x] Fix prompts in separate commits, and run again. At most 3 trials in all; two have been run.
- [x] Revisit the daily trial limit against what the trials used.

### Task 10: Reading the protocol by hand
- [x] An AI agent makes a first reading of each trial, for the same things as below.
- [ ] A person reads the recorded protocol for the nine things in `SPEC.md` section 7, and also for: evidence from the novels, interviews or later events; a judge who claims to be Kant, Mill or Arendt or to know their verdict; a side that is clearly weaker because of our prompts. The findings are written next to the protocol.

---

## Results: can each check fail?

Run on 2026-12-29, as in turn 2: each check was switched off alone, all tests were run, and the check was restored. All 17 were caught.

The block that keeps tests away from the internet has a test, but was not switched off, because that would have sent a real request.

| Switched off | Tests that failed | One of them |
| --- | --- | --- |
| Client refuses a model that is not free | 1 | nothing at all for a model that is not free |
| Answer cut off by length has failed | 1 | an answer that is cut off by the length limit may be tried again, and keeps its counts |
| Error at the top of a 200 response | 1 | an error at the top of a 200 response |
| Error on the choice of a 200 response | 1 | an error on the choice of a 200 response, next to half an answer |
| Key hidden in error texts | 4 | never shows the key, even when the server repeats it |
| Used-up day is not retried | 1 | 429 because the day is used up is not tried again |
| Calls left must be a whole number | 5 | {} is not taken for a number |
| Only models at a price of zero are offered | 2 | a model with a price above zero does not count |
| Offered comes from the account's own list | 2 | come from the account's own list |
| Trial can be stopped from outside | 2 | midway: it is incomplete, says so, and starts no more calls |
| Cost of a failed call ends the trial | 1 | a cost above zero ends the trial, without a retry |
| Retry waits as long as asked | 2 | the retry waits that long |
| Exactly one JSON object | 1 | fails on two objects |
| JSON that never closes has failed | 1 | fails on an object that never closes, with a complete one inside |
| A real trial only with --real | 4 | writes both files of a complete trial |
| Candidate test stops at a cost | 1 | a cost above zero stops everything |
| Candidate test makes at most 8 calls | 1 | refuses more than eight models, and a model that is not free |

After the first real trial, for the new prompt rules and the seconds. Every new test was also seen to fail before its change was made.

| Switched off | Tests that failed | One of them |
| --- | --- | --- |
| Rule on admissions | 48 | has one row per call, retries included, then the totals |
| Rule on the five questions | 31 | has one row per call, retries included, then the totals |
| Rule on events after the killing, for judges only | 31 | has one row per call, retries included, then the totals |
| Rule on alternatives, for advocates only | 48 | has one row per call, retries included, then the totals |
| Seconds of a call | 2 | the seconds of each call and of the whole trial are recorded |
| Seconds of the trial compared | 1 | a changed time is caught, for a call and for the trial |

## Decisions made while building, and what failed

- **A review found that part of the key could leak.** Error texts were shortened to 300 characters before the key was hidden in them, so a cut through the key left its first part visible. The key is now hidden first.
- **The same review found that a used-up day could be taken for a busy moment.** Waiting times were read only from the response's headers. An error may repeat them in its own body, at `metadata.headers`. OpenRouter's documentation does not describe that, so it is not confirmed, but both places are now read and the longer wait counts.
- **`src/environment.ts` was added.** It lets Node read `.env`, and only when `--real` is given. A stand-in trial never opens that file.
- **`src/time.ts` was added.** The trial and the candidate test share its time limits.
- **An answer that contains the key is thrown away.** No prompt contains the key, so this should never happen.
- **Tasks 2 and 3 share one commit,** because both change the same few lines of the trial.
- **Two tests of the client failed at first.** An empty object from the server was reported as unreadable, instead of naming what was missing. It was refused either way.
- **The command's options changed in a way that broke all its older tests until it was rewritten.** That was expected: the tests were changed first.
