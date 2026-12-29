# Build plan

**Status: approved by the owner on 2026-12-29, with the daily trial limit adjustable.** The approval also covers the design in `SPEC.md`. Turns 1 and 2 are finished and approved. Turn 3 is built and waits for approval.

## What we are building

One web page where anyone can press a button and watch a trial. Four advocates argue at the same time, each seeing only the charge sheet. Then three judges rule at the same time, each seeing the charge sheet and all four arguments, and never each other's rulings. The page shows three separate verdicts, with no tally, and offers two downloads: the protocol and the budget.

```
visitor's browser ──> our app on Vercel ──> OpenRouter ──> the AI models
                      runs the trial,       passes each
                      checks every answer   call to a model
```

## The main choices, and why

| Choice | Why | What we give up |
| --- | --- | --- |
| **Free plans and free models only** | Decided by the owner. The account holds no money, so nothing can be charged | More than about 5 or 6 trials a day, and models we can rely on staying available |
| **Vercel** hosts the site | It is separate from the owner's other project. On Netlify, both projects could draw on the same free credits, and running out takes every site offline | A trial must finish within 5 minutes. Less help from class, where Netlify is the suggested tool |
| **No database** | The assignment asks for a live trial and two files. Neither needs one, and there is nothing to secure or keep awake | No saved trials, and no reliable limit per visitor |
| **Build the trial before the website** | The rules that matter, such as keeping judges apart, can be tested for free without a page | Nothing to look at until turn 4 |
| **Both sides use the same pair of models** | Neither side wins by having the stronger writer | Fewer different models among the advocates |
| **A failed trial is shown as incomplete** | A made-up statement would be worse than a missing one | A visitor may sometimes have to try again |

## The tools, in plain words

- **OpenRouter:** one account and one key that reach models from many companies. It reports the tokens and cost of every call, which is what our budget file needs. It offers some models for free, up to 50 calls a day.
- **Vercel:** takes the code from GitHub and puts it online. Each time we merge to `main`, it updates the site.
- **TypeScript and Next.js:** the language and the framework. Next.js lets one project hold both the page and the server code that keeps the key secret.
- **Vitest and GitHub Actions:** Vitest runs our checks. GitHub Actions runs them again on every push, so a broken change is seen before it is merged.

Any of these that is unfamiliar should be explained before the plan is approved.

## Build steps

Each turn is one pull request, merged only with the owner's approval. Before a turn starts, its detailed tasks are written and committed. When it ends, `SPEC.md` section 9 records what was built, checked and learned.

### Turn 1: framing and design
- **Result:** the documents in this pull request.
- **Checked by:** the owner's approval.

### Turn 2: the trial, without real models
- **Result:** a command that runs a whole trial with a stand-in for the models and writes both files. It costs nothing. The first change makes Git ignore the file that will hold the key.
- **Checked by:** every check in `SPEC.md` section 7 that does not need the website. Each one is shown to fail on a deliberately broken input. For example, we slip one judge's ruling into another judge's material, and the check must catch it.

### Turn 3: the first real trial, one model
- **Result:** a short test of eight free models, then a recorded trial with one model in all seven seats, timed. The daily trial limit is revisited against what the trials used.
- **Checked by:** the automatic checks, a person reading the protocol for what software cannot judge, the 280-second limit, and a cost of exactly zero. Spread over a few days, because about 5 real trials fit in a day.

### Turn 4: the website, online
- **Result:** the public page. Mockups come first, and the owner chooses a direction before it is built.
- **Checked by:** a full live trial on the public address, started without an account; the page when too few free calls are left that day to start a trial; a double click, a refresh and a dropped connection, none of which may start a second trial; and a phone-sized screen.

### Turn 5: several models
- **Result:** a recorded trial with five different free models, compared with turn 3. The daily trial limit is revisited again.
- **Checked by:** the same checks and the same reading.

### Turn 6: ready to submit
- **Result:** the address and the repository, submitted by the owner.
- **Checked by:** all 12 lines of the definition of done in `FRAMING.md`, one by one, with evidence for each.

If time runs short, the website's extras go first, and never turn 5, because the assignment asks for several models.

## Setup

| When | What |
| --- | --- |
| After approving | Make the GitHub repository public (done on 2026-12-29), and let GitHub enforce the checks on `main` |
| Before turn 3 | An OpenRouter account with no credit and no payment card, and one key |
| Before turn 4 | A Vercel account on the free plan, signed in with GitHub |

Exact steps are given when each one is due. Keys go only into the ignored file on the owner's computer and into Vercel's settings, never into the chat or the repository.

## What it costs

Nothing, and it cannot start costing anything by accident: the OpenRouter account has no credit and no payment card, and a check refuses any model that is not free.

What we have instead of a money budget is 50 free model calls a day. A clean trial uses 7. To start with, anyone can start a trial while at least 10 calls are left, which is the most one trial can use. That gives 5 or 6 trials a day.

That limit is a starting value, not a fixed rule. It is one setting in the code, and it can change if real trials show there is room. The 50 calls a day are OpenRouter's limit and outside our control.

## What could go wrong

- **A trial is too slow.** Measured in turn 3, before the page depends on it. If a trial does not fit in 280 seconds, we split it into several requests.
- **A free model refuses the topic, fails or disappears.** The trial is marked incomplete and says which seat failed. We replace the model in the repository, never silently during a trial. We record good trials early, so there is always one to show.
- **The day's calls are used up.** The page says when the count resets and offers recorded trials. We expect few visitors, so we accept that on a busy day the lecturer may find only recorded trials.
- **Free models write worse than paid ones.** We say which model wrote what, and judge the quality in turn 3.

## What the approval covers

The approval covers the design in `SPEC.md`, Vercel without a database, free models only, a daily limit on trials that is the same for everyone and can be adjusted, a public repository and this order of work. The models for the live site are settled in turn 5. Anything here can be changed: say what, and the plan is updated first.
