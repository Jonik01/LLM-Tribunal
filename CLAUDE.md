# LLM Tribunal: rules for agents working here

A college assignment. Seven AI agents hold a trial on one question: was Jon Snow justified in killing Daenerys Targaryen? Four argue, three judge, and the reader decides.

**Status:** design approved on 2026-12-29. Turn 2 in `PLAN.md`, the trial with stand-in models, was approved on 2026-12-29. Turn 3, the first real trial, is built and waits for the owner's approval. Two real trials with one model have been run, both complete. The next model is proposed in `SPEC.md` section 5 and is not approved yet. There is no website yet.

## Read first

- `docs/assignment.md`: the assignment as given, and how it is graded.
- `FRAMING.md`: the problem, the reader, the definition of done and what is out of scope.
- `SPEC.md`: the design, the checks, the open questions and the turn history (section 9).
- `PLAN.md`: the build steps, how each is checked, and what has to be set up.

## Rules fixed by the assignment

- The case (TRB-JS-001), charge sheet, panel of seven and protocol do not change.
- Every advocate runs separately on the same charge sheet.
- Every judge runs separately on the charge sheet, all four arguments and the verdict format.
- Never show a judge another judge's ruling.
- Never combine the three verdicts. That includes tallies, majorities, summaries and "overall" wording in code, files or the site.
- Verdicts are `JUSTIFIED` or `NOT JUSTIFIED` and nothing else.
- Evidence is the agreed facts and the HBO series only. Guesses are labeled as guesses. No novels, interviews, fan theories, modern criminal law or later events.
- Judges apply ideas from books. They never claim to be Kant, Mill or Arendt, or to know how they would have ruled.
- Every trial produces two files: the protocol and the budget.

## How we work

- The repository's history is graded. Write documentation in the same session as the work, never afterwards.
- Commit the current state before starting an agent run, so its changes can be seen separately.
- Keep each commit to one change, with a message that says honestly what it does, failures included.
- Work on a branch. Pushing a working branch is fine. **Merging to `main` needs the owner's approval every time.** Never push straight to `main`.
- Commits carry the owner's git identity, because the owner directs the work; agents write most of the content. No Claude co-author line, and never add Claude as a collaborator.
- Show the reasoning behind design and implementation choices. Before relying on a tool, check that the owner knows what it is and how it is used, and explain it if not.
- Spend nothing. Use free plans and models whose OpenRouter name ends in `:free`. Never add credit or a payment card.
- Do not name people in documents or commit messages. Write 'the owner' where a person must be mentioned.
- Never commit keys or passwords. Never open or print `.env`. Only a command with `--real` reads it.
- `--real` uses up free calls. Run it only as the turn's plan says.
- Say "passed" only for a check that was run in this session.
- A model that fails is reported as failed. Never swap in another model or invent a statement to finish a trial.

## Keeping the documents current

- `SPEC.md` when a decision, check or open question changes.
- `FRAMING.md` when the problem, definition of done or scope changes, with a line in its revision log.
- This file when a rule or command changes. List only commands that exist and have been run.

## Commands

- `npm install`: install the packages.
- `npm test`: run all checks. Free, no network.
- `npm run typecheck`: check the types.
- `npm run try-models`: list the candidate models. With `-- --real` it calls each one once and writes the results to `runs/model-tests/`.
- `npm run trial`: run a trial with stand-in models and write both files to `runs/stand-in/`. Add `-- --case <folder> --out <folder>` to change the folders. With `-- --real --model <name>` it calls a real free model, uses 7 to 10 free calls, and writes to `runs/real/`.
- `python scripts/extract_case.py <Word file> --compare`: compare `case/` with the case pack. Without `--compare` it also writes `case/` again.
