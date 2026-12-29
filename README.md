# LLM Tribunal

Seven AI agents hold a trial on one question from *Game of Thrones*: was Jon Snow justified in killing Daenerys Targaryen? Four advocates argue separately, then three judges rule separately. The three verdicts are never combined. The reader decides.

**Where it stands:** a whole trial runs from the command line with a stand-in for the AI models. The code that calls real models is written and tested against a server on the same computer, but no real model has been called yet. There is no website yet. `PLAN.md` shows what comes next.

## Try it

You need Node 22.12 or newer. It is free, and the trial makes no network calls.

```
npm install
npm test
npm run trial
```

The last command writes two files to `runs/stand-in/`: `protocol.md`, with every argument and ruling, and `budget.csv`, with the tokens, cost and calls. Their text is made up by the stand-in and is not evidence.

## Where things are

- `FRAMING.md`: the problem, the reader and the definition of done.
- `SPEC.md`: the design, its checks and the history of the build.
- `PLAN.md`: the build steps.
- `case/`: the charge sheet, rules and profiles, copied word for word from the case pack.
- `src/`: the trial.
- `tests/`: the checks, each with input broken on purpose.
