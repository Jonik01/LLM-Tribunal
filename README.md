# LLM Tribunal

Seven AI agents hold a trial on one question from *Game of Thrones*: was Jon Snow justified in killing Daenerys Targaryen? Four advocates argue separately, then three judges rule separately. The three verdicts are never combined. The reader decides.

**Where it stands:** a whole trial runs from the command line with a stand-in for the AI models. Eight free AI models have been tried, and three of them answered: `runs/model-tests/` has the results. Two real trials have been run, with the same free model in every seat: `runs/real/` has their protocols, their budgets and a first reading of their weak points. There is no website yet. `PLAN.md` shows what comes next.

## Try it

You need Node 22.12 or newer. It is free, and the trial makes no network calls.

```
npm install
npm test
npm run trial
```

The last command writes two files to `runs/stand-in/`: `protocol.md`, with every argument and ruling, and `budget.csv`, with the tokens, cost and calls. Their text is made up by the stand-in and is not evidence.

A trial with a real model needs a free OpenRouter key in a file named `.env`:

```
npm run trial -- --real --model nvidia/nemotron-3.5-super-vl:free
```

## Where things are

- `FRAMING.md`: the problem, the reader and the definition of done.
- `SPEC.md`: the design, its checks and the history of the build.
- `PLAN.md`: the build steps.
- `case/`: the charge sheet, rules and profiles, copied word for word from the case pack.
- `src/`: the trial.
- `tests/`: the checks, each with input broken on purpose.
