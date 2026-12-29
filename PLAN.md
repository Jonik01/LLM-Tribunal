# Build plan

**Status: waiting for Jonathan's approval, 2026-12-29.** Approving this plan also approves the design in `SPEC.md`. No code is written before that.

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
| **Vercel** hosts the site | It is separate from Jonathan's other project. On Netlify, both projects could draw on the same free credits, and running out takes every site offline | A trial must finish within 5 minutes. Less help from class, where Netlify is the suggested tool |
| **No database** | The assignment asks for a live trial and two files. Neither needs one, and there is nothing to secure or keep awake | No saved trials, and no reliable limit per visitor |
| **Build the trial before the website** | The rules that matter, such as keeping judges apart, can be tested for free without a page | Nothing to look at until turn 4 |
| **Both sides use the same pair of models** | Neither side wins by having the stronger writer | Fewer different models among the advocates |
| **A failed trial is shown as incomplete** | A made-up statement would be worse than a missing one | A visitor may sometimes have to try again |

## The tools, in plain words

- **OpenRouter:** one account and one key that reach models from many companies. It reports the tokens and cost of every call, which is what our budget file needs.
- **Vercel:** takes the code from GitHub and puts it online. Each time we merge to `main`, it updates the site.
- **TypeScript and Next.js:** the language and the framework. Next.js lets one project hold both the page and the server code that keeps the key secret.
- **Vitest and GitHub Actions:** Vitest runs our checks. GitHub Actions runs them again on every push, so a broken change is seen before it is merged.

If any of these is new to you, ask before approving and we will go through it.

## Build steps

Each turn is one pull request that you approve. Before a turn starts, its detailed tasks are written and committed. When it ends, `SPEC.md` section 9 records what was built, checked and learned.

### Turn 1: framing and design
- **Result:** the documents in this pull request.
- **Checked by:** your approval.

### Turn 2: the trial, without real models
- **Result:** a command that runs a whole trial with a stand-in for the models and writes both files. It costs nothing. The first change makes Git ignore the file that will hold the key.
- **Checked by:** every check in `SPEC.md` section 7 that does not need the website. Each one is shown to fail on a deliberately broken input. For example, we slip one judge's ruling into another judge's material, and the check must catch it.

### Turn 3: the first real trial, one model
- **Result:** a recorded trial with one model in all seven seats, and a measured time and cost for every candidate model.
- **Checked by:** the automatic checks, and one of us reading the protocol for what software cannot judge, such as guesses that are not labeled. The trial must fit in 280 seconds. If it does not, we split it into several requests before building the page.

### Turn 4: the website, online
- **Result:** the public page. You see mockups and choose a direction before it is built.
- **Checked by:** a full live trial on the public address, started without an account; the page at the daily limit; a double click, a refresh and a dropped connection, none of which may start a second paid trial; the lecturer's passcode, right and wrong; and a phone-sized screen.

### Turn 5: several models
- **Result:** one recorded trial with the low-cost models and one with the stronger ones, compared with turn 3. You choose which the site uses.
- **Checked by:** the same checks and the same reading, for both trials.

### Turn 6: ready to submit
- **Result:** the address and the repository, submitted by you.
- **Checked by:** all 12 lines of the definition of done in `FRAMING.md`, one by one, with evidence for each.

If time runs short, the comparison with the stronger models goes first. A trial with several low-cost models stays, because the assignment asks for it.

## What you need to set up

| When | What |
| --- | --- |
| After approving | Make the GitHub repository public, so GitHub can enforce the checks on `main` |
| Before turn 3 | An OpenRouter account with $10 of credit, automatic top-up off, and a key limited to $0.50 a day. Check the model names and prices in `SPEC.md` section 5 there, because ours come from another site |
| Before turn 4 | A Vercel account, signed in with GitHub |
| Before turn 4, for the lecturer | A second OpenRouter key, also limited to $0.50 a day, and a passcode you choose |

You get exact steps when each one is due. Keys go only into the ignored file on your computer and into Vercel's settings, never into the chat or the repository.

## What it should cost

| Item | Estimate |
| --- | --- |
| Hosting, GitHub and checks | Free |
| One trial, one model | About 1 cent |
| One trial, low-cost models | 2 to 3 cents |
| One trial, stronger models | 14 to 24 cents |
| The most the site can spend | $0.50 a day on the public button, plus $0.50 a day on the lecturer's passcode, and never more than the credit you loaded |

These are estimates from the length of the case files. Turn 3 replaces them with real numbers.

At $0.50 a day the public button allows about 15 to 30 trials with the low-cost models, but only 2 or 3 with the stronger ones.

## What could go wrong

- **A trial takes longer than 5 minutes.** Measured in turn 3, before the page depends on it.
- **A model refuses the topic or disappears.** The trial is marked incomplete and says which seat failed. We change the model in the repository, never silently during a trial.
- **Strangers use up the daily limit.** The page offers a recorded trial, and the lecturer has a passcode with its own limit.
- **The credit runs out during grading.** Both limits draw on the same credit, so check the balance once a week until the grade is published.

## What approving means

You agree to the design in `SPEC.md`, Vercel without a database, a public repository, the $10 credit and the $0.50 limits, and this order of work. The models for the live site are chosen in turn 5. Anything here can be changed: say what, and the plan is updated first.
