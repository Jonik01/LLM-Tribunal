# Turn 2: the trial without real models. Implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: use superpowers:executing-plans to work through this plan task by task, inline, test first. Steps use checkbox (`- [ ]`) syntax.

**Goal:** one command runs a whole trial with a stand-in for the models, applies the checks in `SPEC.md` section 7, and writes the protocol and the budget. It costs nothing and calls no model.

**Architecture:** the trial is plain TypeScript that knows nothing about the website or OpenRouter. It talks to a small model client interface. In this turn the only client is a stand-in; turn 3 adds the real one and turn 4 calls the same trial from a page.

**Tech stack:** TypeScript (strict), Node 22.12 or newer, npm, Vitest, zod, tsx.

**Spec:** `SPEC.md`, sections 3, 4, 5 and 7.

## Decisions, and why

| Decision | Why |
| --- | --- |
| Next.js waits for turn 4, and nothing here may import it | The rules that matter can be tested without a page |
| zod describes the shape of an answer | One description gives both the type and precise messages, which a retry needs |
| tsx runs the command | It runs TypeScript directly, so there is no build step to keep in step |
| The judge's material builder takes only the charge sheet and four arguments | Another ruling has no way in |
| A second check inspects each request before it is sent | The builder could be changed by mistake. The check works from the case and the accepted arguments, and allows nothing else in the text |
| An answer with extra fields fails | Dropping a field quietly would be a repair |
| One counter for the whole trial limits calls, checked before every call | Four seats run at once, so a limit per seat could add up to more than 10 |
| When a seat has failed for good, calls under way may finish but no new one starts | Those calls are already used, and their answers belong in the record |
| A total is `unknown` if any part of it is unknown | A partial sum would look like a real total |
| Case files keep LF line endings | Otherwise the fingerprints differ between Windows and GitHub |

## Global constraints

- Verdicts are exactly `JUSTIFIED` or `NOT JUSTIFIED`. The three are never combined, in code, files or output.
- Model names end in `:free`. A reported cost must be 0.
- At least 10 free calls left to start; at most 10 calls per trial; one retry per seat; three per trial; deadline 280 seconds.
- An advocate gives exactly 3 points and a closing of at most 120 words, with a position of one sentence. A judge gives at least 2 reasons.
- No case text is written from memory. Tests use made-up fixture text, marked as such, in `tests/` only.
- No network calls. No names of people outside the case. No keys in the repository.

## Review focus

1. **An empty answer.** Treated as a failed answer and retried once, never as a blank statement. (Tasks 3 and 6)
2. **A refusal in prose.** Same, and the reason says that no JSON was found. (Tasks 3 and 6)
3. **A call that never returns.** The trial ends at the deadline as incomplete, even if the client ignores the abort signal. (Task 6)
4. **Free calls running out midway.** The trial ends as incomplete, starts no more calls, and still writes both files. (Tasks 6 and 9)
5. **Missing token counts or cost.** Written as `unknown`, in the row and in the total, never as 0. (Task 7)

## Files

```
.gitignore .gitattributes package.json tsconfig.json vitest.config.ts
.github/workflows/checks.yml
scripts/secrets.ts            find key-like text in tracked files
scripts/extract_case.py       copy the case out of the Word file, and compare
case/                         charge-sheet, evidence-rules, advocate-format, judge-format,
                              advocates/*, judges/*, fingerprints.json
src/tribunal/settings.ts      every limit, in one place
src/tribunal/line-up.ts       the seven seats, and which model sits in each
src/tribunal/case-files.ts    load the case, compare fingerprints
src/tribunal/statements.ts    shape of an answer, reading JSON, readable text
src/tribunal/checks.ts        is this statement acceptable? is the panel full?
src/tribunal/prompts.ts       what each agent is told
src/tribunal/separation.ts    does this request contain only what it may?
src/tribunal/trial.ts         runs the trial
src/tribunal/budget.ts        budget.csv, and its check
src/tribunal/protocol.ts      protocol.md, and the no-combined-verdict check
src/models/client.ts          the interface
src/models/stand-in.ts        the stand-in
src/cli.ts                    the command
```

Each `src` file has a test of the same name in `tests/`. Commits: one per task, plus one for each fix.

---

### Task 1: Project, secret check, GitHub workflow

**Produces:** `npm test`, `npm run typecheck`; `findKeys(text: string): string[]` and `checkTrackedFiles(cwd: string): string[]` in `scripts/secrets.ts`.

- [x] Commit `.gitignore` on its own, first: `.env`, `.env.*`, `node_modules/`, `dist/`, `coverage/`, `*.tsbuildinfo`, `runs/stand-in/`, `*.docx`.
- [x] Add `.gitattributes` (`case/** text eol=lf`), `package.json` (private, ESM, `engines.node >=22.12`), strict `tsconfig.json` with `noUncheckedIndexedAccess`, and install the packages.
- [x] Test `finds an OpenRouter-style key`: a key put together at run time from `sk-or-v1-` and 64 hex digits gives one hit; `sk-or-v1-...` in prose gives none. Hits are shortened, so a report never repeats a key.
- [x] Test `catches a key in a tracked file` in a temporary Git repository, and a tracked `.env`. Test `this repository has none`.
- [x] Watch them fail, implement, watch them pass.
- [x] Add the workflow: on push, read-only permission, Node 22, `npm ci`, `npm run typecheck`, `npm test`. Commit.

### Task 2: Seats, settings and case files

**Produces:**
```ts
type AdvocateId = 'jon-snow' | 'tyrion-lannister' | 'daenerys-targaryen' | 'grey-worm'
type JudgeId = 'judge-a' | 'judge-b' | 'judge-c'
type SeatId = AdvocateId | JudgeId
type LineUp = Record<SeatId, string>
advocates: readonly { id: AdvocateId; name: string; side: 'defense' | 'prosecution' }[]   // the pack's order
judges: readonly { id: JudgeId; name: string }[]
sameModel(model: string): LineUp
checkLineUp(lineUp: LineUp): string[]          // problems, in plain words
interface TribunalCase { chargeSheet; evidenceRules; advocateFormat; judgeFormat: string; profiles: Record<SeatId, string>; factIds: string[] }
fingerprint(text: string): string              // SHA-256, hex
checkCaseFiles(dir: string): Promise<string[]>
loadCase(dir: string): Promise<TribunalCase>   // throws if checkCaseFiles finds anything
settings: Settings
```
- [x] Tests: a model without `:free` is a problem; one changed letter in any of the 11 files is a problem naming the file; so are a missing file and a missing fingerprint; `factIds` reads `F1`, `F2`... from lines that start with `F1.`; a case with no facts does not load.
- [x] Fixture: `tests/fixtures/case.ts` with made-up text and `writeFixtureCase(dir)`. Fail, implement, pass, commit.

### Task 3: Statements and their checks

**Produces:**
```ts
interface Guess { guess: string; facts: string[] }
interface Point { claim: string; facts: string[]; scenes: string[]; guesses: Guess[] }
interface AdvocateStatement { position: string; points: Point[]; strongestPointAgainst: { point: string; answer: string }; doubt: string; closing: string }
interface JudgeStatement { verdict: 'JUSTIFIED' | 'NOT JUSTIFIED'; mainPrinciple: string; reasons: Point[]; strongestObjection: { objection: string; answer: string }; doubtThatWouldFlip: string }
type Checked<T> = { ok: true; statement: T } | { ok: false; problems: string[] }
readJson(text: string): { ok: true; value: unknown } | { ok: false; problem: string }
checkAdvocate(text: string, factIds: string[]): Checked<AdvocateStatement>
checkJudge(text: string, factIds: string[]): Checked<JudgeStatement>
renderAdvocate(s: AdvocateStatement): string    // used in the judges' material and in the protocol
renderJudge(s: JudgeStatement): string
```
- [x] `readJson` tests: plain JSON, inside a code fence, with text around it; empty; prose refusal; cut off halfway; two objects.
- [x] `checkAdvocate` tests, each from a good statement with one thing broken: each missing part; blank text; 2 and 4 points; a two-sentence position; closing of 121 words (120 is accepted); a point without a fact; `F9`; a guess without facts; a guess citing `F9`; an extra field.
- [x] `checkJudge` tests: `PARTLY JUSTIFIED`, `justified`, one reason, a reason with neither fact nor scene; a reason with only a scene is accepted.
- [x] Render tests: scenes and guesses carry a visible label; line breaks inside a field cannot start a new heading. Fail, implement, pass, commit.

### Task 4: Model client and stand-in

**Produces:**
```ts
interface Allowance { callsLeft: number; resetsAt: Date }
interface ModelRequest { model: string; instructions: string; material: string; maxAnswerTokens: number; signal: AbortSignal }
interface ModelReply { text: string; tokens?: { input?: number; output?: number; reasoning?: number }; cost?: number }
class ModelCallError extends Error { constructor(message: string, canRetry?: boolean) }   // default true
interface ModelClient { source: 'stand-in' | 'openrouter'; freeCallsLeft(signal): Promise<Allowance>; offered(models: string[], signal): Promise<string[]>; call(request): Promise<ModelReply> }
class StandIn implements ModelClient { constructor(options?: { callsLeft?: number; notOffered?: string[]; answer?: (seat: SeatId, attempt: number, request: ModelRequest) => Promise<ModelReply> }); requests: ModelRequest[] }
standInReply(seat: SeatId): ModelReply
```
The stand-in reads the seat from the `Seat:` line that every set of instructions carries.
- [x] Tests: its answers pass the task 3 checks; each call lowers the calls left; at zero a call fails with `canRetry` false; its text says that it is a stand-in. Fail, implement, pass, commit.

### Task 5: Prompts and the separation check

**Produces:**
```ts
interface Prompt { instructions: string; material: string }
type FourArguments = readonly [string, string, string, string]      // rendered, in the pack's order
judgeMaterial(chargeSheet: string, args: FourArguments): string
advocatePrompt(c: TribunalCase, seat: AdvocateId): Prompt
judgePrompt(c: TribunalCase, seat: JudgeId, args: FourArguments): Prompt
withCorrection(prompt: Prompt, previousAnswer: string, problems: string[]): Prompt
checkRequest(prompt: Prompt, c: TribunalCase, seat: SeatId, args: FourArguments | undefined, own?: { answer: string; problems: string[] }): string[]
```
`checkRequest` removes every piece the seat may see and the fixed wording of the prompts. A piece that is missing is a problem, and so is anything left over.
- [x] Prompt tests: an advocate gets the evidence rules, its own profile, the advocate format and the charge sheet; a judge gets the judge format and its own limit from `SPEC.md` section 4; a judge's material names no model; a correction lists the problems.
- [x] `checkRequest` tests with broken input: a changed charge sheet; another advocate's text; another judge's ruling in the material, in the instructions and in a correction; only the words `Judge A: JUSTIFIED`; a missing argument. Good prompts give no problems. Fail, implement, pass, commit.

### Task 6: The trial

**Produces:**
```ts
type CallResult = 'accepted' | 'rejected' | 'failed'
interface CallRecord { seat: SeatId; model: string; attempt: 1 | 2; result: CallResult; problems: string[]; tokens; cost?: number }
interface TrialRecord { outcome: 'complete' | 'incomplete'; source; startedAt: Date; lineUp; chargeSheet: string; arguments: Partial<Record<AdvocateId, AdvocateStatement>>; rulings: Partial<Record<JudgeId, JudgeStatement>>; failures: { seat?: SeatId; reason: string }[]; calls: CallRecord[]; callsLeft?: number; maxCalls: number }
type TrialResult = TrialRecord | { outcome: 'not started'; reason: string }
runTrial(options: { case: TribunalCase; lineUp: LineUp; client: ModelClient; settings?: Partial<Settings> }): Promise<TrialResult>
checkFullPanel(record: TrialRecord): string[]        // in checks.ts
```
- [x] Not started, with zero calls made: 9 calls left (and the reason gives the reset time); a model not offered; a model without `:free`; the client cannot say how many calls are left.
- [x] Complete: 7 calls, 7 statements, all four advocates sent before any judge. Unique markers planted in each ruling and each argument, then every request searched for them.
- [x] Retries: a rejected answer is retried once with its own problems only; a second failure is incomplete and names the seat; four failing advocates use at most three retries; never an eleventh call; no judge is called when an argument is missing.
- [x] Review focus 1 to 4, and: a reported cost above 0 ends the trial; a retry does not start when less time is left than the first attempt took.
- [x] `checkFullPanel`: a record with six statements marked complete is a problem, and `runTrial` never returns one. Fail, implement, pass, commit.

### Task 7: The budget

**Produces:** `renderBudget(record: TrialRecord): string`, `checkBudget(csv: string, record: TrialRecord): string[]`.

Columns: `seat,model,attempt,result,input_tokens,output_tokens,reasoning_tokens,cost_usd`. Then the rows `TOTAL`, `CALLS USED` (`7 of 10`), `FREE CALLS LEFT TODAY` and `SOURCE`.
- [x] Tests on broken files: a missing retry row, a changed total, an unknown cost written as 0. Review focus 5. Good files give no problems. Fail, implement, pass, commit.

### Task 8: The protocol

**Produces:** `renderProtocol(record: TrialRecord): string`, `checkNoCombinedVerdict(protocol: string, record: TrialRecord): string[]`.

Order: title, stand-in label if it applies, `INCOMPLETE` and reasons if it applies, case and date, model per seat, charge sheet, four arguments, three rulings A to C. Nothing follows the last ruling. The check removes what the case and the agents wrote and inspects the app's own words, so a judge may still write "majority".
- [x] Tests: everything appears in full and in order; an incomplete trial is marked at the top and names the missing seat; the check catches `2-1`, "majority", "overall verdict", a repeated verdict and a paragraph after ruling C. Fail, implement, pass, commit.

### Task 9: The command

**Produces:** `npm run trial -- [--case <folder>] [--out <folder>]`; `runCli(args: string[], client: ModelClient, print: (line: string) => void): Promise<number>`. Exit code 0 complete, 1 incomplete, 2 not started or an error.

Files go to `runs/stand-in/<time>/`. The output lists seats and calls, and never compares verdicts.
- [x] Tests in a temporary folder: both files for a complete and for an incomplete trial; no files when not started; the budget and combined-verdict checks run on every trial, and a problem marks the trial incomplete. Fail, implement, pass, commit.

### Task 10: Show that every check can fail

- [x] For each check in `SPEC.md` section 7 except "One press, one trial" (a website check, turn 4): switch the check off, run the tests, note which fail, restore it. Fill in the table below. Commit.

### Task 11: The real case files

Needs `Tribunal_Jon_Snow_Case_Asset_Pack.docx` in this folder, SHA-256 `ff1af5391fb35dd5c4d53f330e1485a8aa0fc34d9c0fbc2f9863e8835c5c6ab4`. If it is missing when tasks 1 to 10 are done, stop and report.

`scripts/extract_case.py` uses only Python's standard library, because a Word file is a zip of XML and Node cannot open one without another package. The app never needs it.
- [x] Check the SHA-256, extract, relabel only the agreed facts as F1 to F8 and the open questions as Q1 to Q6, and write the fingerprints.
- [x] `--compare` reads the Word file again, undoes the relabeling, and requires every case file to match it word for word.
- [x] Test that `loadCase('case')` finds 8 facts and that `checkCaseFiles('case')` finds nothing. Commit the case files, never the Word file.

### Task 12: A full stand-in trial, and the documents

- [x] Run the command and read both files. Update `CLAUDE.md` (commands that were run, status), `SPEC.md` where the build taught us something, and `README.md`. Push. The turn's entry in `SPEC.md` section 9 waits for the owner's approval.

---

## Results: can each check fail?

Run on 2026-12-29. Each check was switched off alone, all tests were run, and the check was restored. All 21 changes were caught. The third row is different: the check stayed on and the prompt was made to leak another judge's verdict. The trial then stopped before sending the request.

"One press, one trial" belongs to the website and is not checked until turn 4.

| Switched off | Tests that failed | One of them |
| --- | --- | --- |
| Same start (separation check) | 3 | catches an advocate given a different charge sheet |
| Judges kept apart (separation check) | 7 | catches another judge's ruling in the instructions |
| Judges kept apart (prompt leaks a ruling, check still on) | 18 | has one row per call, retries included, then the totals |
| Complete statement: number of points | 3 | fails with 2 points |
| Complete statement: number of reasons | 1 | fails with one reason |
| Complete statement: closing length | 2 | allows a closing of 120 words and not 121 |
| Complete statement: one-sentence position | 1 | fails when the position is two sentences |
| Complete statement: missing or blank part | 5 | fails without its doubt |
| Verdict wording | 7 | fails with the verdict "PARTLY JUSTIFIED" |
| Facts exist: a fact that does not exist | 4 | fails when a point cites a fact that does not exist |
| Facts exist: a point without a fact | 1 | fails when a point cites no agreed fact |
| Facts exist: a guess without facts | 1 | fails when a guess lists no facts behind it |
| Full panel | 2 | cannot show six statements as a finished trial |
| No combined verdict | 11 | a protocol that combines the verdicts makes the trial incomplete |
| Budget adds up | 5 | catches a retry that is left out |
| No paid model: name | 2 | catches a model that is not free, and names the seat |
| No paid model: reported cost | 1 | a reported cost above zero ends the trial |
| Allowance kept: calls needed to start | 3 | writes nothing when the trial does not start |
| Allowance kept: ten calls at most | 1 | never makes an eleventh call, whatever the retry settings say |
| Case unchanged | 12 | catches one changed letter in charge-sheet.md, and does not load |
| No secrets | 2 | finds an OpenRouter-style key, without repeating it |

## Decisions made while building, and what failed

- **Two arguments swapped under each other's names** passed the first version of the separation check. It now treats each heading and its argument as one piece.
- **Commit `9a9ffde` was pushed with one failing test.** The stricter check reports two problems for a missing argument, the test expected one, and a filter on the output hid the exit code. The next commit fixes the test, and later runs stop on a failure.
- **`src/tribunal/files.ts` was added.** It makes and checks both files, so that the website in turn 4 can use the same step as the command.
- **The first test for "advocates before judges" was wrong,** not the code: it counted an earlier judge as an advocate.
- **A second review of the code found that the budget check accepted a blank amount as zero,** because the check turned the text into a number and a blank becomes 0. It now compares the written text exactly.
- **The first comparison of the case files raised a false alarm.** The title "Daenerys Targaryen" also stands in the charge sheet's table, and the script matched the wrong one. Every word had been copied correctly. The comparison was then tested with one word removed and with two facts swapped, and it caught both.
- **The evidence rules file also holds the pack's paragraph "What counts as evidence",** which stands in the pack's introduction. Agents need it, and it is the only place that says to use two sources of facts.
- **Left out of `case/`:** page labels, the introduction's other paragraphs (purpose, order of a trial, about the judges) and the list of sources. The design already follows them.
