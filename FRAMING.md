# Framing

First draft, 2026-12-29, written before any code. It is provisional. When the build shows that something here is wrong, change it and add a line to the revision log at the end, so the change stays visible.

## Primary usefulness

A reader can see how the same facts lead to different reasoned judgments, and can then make up their own mind. When a design choice is unclear, choose the option that leaves more of the judging to the reader.

## The reader we assume

- Knows how Game of Thrones ended and probably already has an opinion about Jon Snow.
- Has not studied philosophy, and may not know what separates Kant from Mill or Arendt.
- Opens a link, stays for a few minutes, and reads English.
- Is used to asking an AI a question and getting one answer.

If this picture is wrong, the design is probably wrong too. Correct it here first.

## Problem statement

People take hard moral questions to an AI model and get back one fluent answer. The answer rarely says which principle it rests on, which facts carried the weight, or what would have changed it. The side that lost may be missing, or may appear only in a weak form. The reader can accept the answer or reject it, but has little to argue with.

The killing of Daenerys Targaryen is that kind of question. The events are agreed. People still disagree about whether Jon Snow was justified, because they weigh duty, harm and power differently.

## Stakeholders

| Who | What they need, or what they risk |
| --- | --- |
| The reader | Both sides at full strength, and reasons they can check against the facts |
| The owner | A project that is easy to explain and defend, and costs nothing |
| The lecturer, who grades it | A working public trial, and a repository that shows how the work was directed |
| The parties written about: Jon, Daenerys, Tyrion, Grey Worm | They are fictional and cannot object. Each must be argued fairly, including what their profile says they must admit |
| Kant, Mill and Arendt, and the people who study them | Not to have invented verdicts put in their mouths. The judges apply ideas from their books and do not speak for them |
| The series' creators and rights holders | Facts from the series used accurately, with no suggestion that they endorse this |
| OpenRouter and the model makers (we depend on them, they do not work for us) | They can change prices, retire a model, slow down or refuse the topic at any time |
| The hosting company (same) | It sets time and usage limits that the app must live within |
| Strangers who find the address | We expect few of them, but they could still use up a day's free model calls |

## Definition of done

Each line can be checked by someone who did not build the app.

1. Anyone with the public address can start a trial of case TRB-JS-001 without an account and watch it finish.
2. A finished trial holds seven statements: four advocates and three judges. A trial with fewer is shown as incomplete and never as finished.
3. All four advocates receive an identical charge sheet, and no advocate receives another advocate's text.
4. Each judge receives the charge sheet, all four arguments and the verdict format. No judge receives any part of another judge's ruling.
5. Every advocate statement has the five required parts, with exactly three points, each citing at least one agreed fact, and a closing of 120 words or fewer.
6. Every ruling has the five required parts. The verdict is exactly `JUSTIFIED` or `NOT JUSTIFIED`, with at least two reasons, each citing an agreed fact or a scene from the series.
7. The protocol and the site show three separate verdicts. Neither contains a tally, a majority or an overall answer.
8. Every trial produces two files, a protocol and a budget. The budget has a line for every model call, retries included, and its total equals the sum of its lines.
9. One recorded trial used one model for every role, and a later one used several distinct models. Both are in the repository.
10. No trial costs money. When too few free calls are left that day for a full trial, the site says so and still shows a recorded trial. How many calls count as too few is a setting that can change.
11. Each automated check has been shown to fail on a deliberately broken input.
12. The repository is public, the checks pass on `main`, and the address and repository are submitted on the Submit projects page.

## Out of scope

Someone could reasonably expect each of these. We are leaving them out on purpose.

- **An overall verdict, a vote count or a recommendation.** It would hand the reader an answer to accept.
- **Other cases, or editing the charge sheet.** The assignment fixes the case, the charge sheet and the panel.
- **Asking the judges follow-up questions.** The reader sees what each judge ruled and does not negotiate with them.
- **Advocates replying to each other.** Advocates run separately. Each answers the strongest point against their own side.
- **Letting visitors choose the models.** The choice affects fairness and the free allowance, so it is made in the repository.
- **Checking that a cited scene really happened in the series.** Software can confirm that a cited agreed fact exists. It cannot confirm a memory of the show, so scenes are labeled and left for the reader to judge.
- **Accounts, saved history and public links to every trial.** The visitor downloads the two files.
- **Languages other than English.**

## Revision log

| Date | What changed | What taught us |
| --- | --- | --- |
| 2026-12-29 | First draft | The assignment, the case asset pack and the course's "Key ideas" text |
| 2026-12-29 | Item 6 of the definition of done lets a judge's reason rest on a scene from the series | A review of the design found that this file was stricter than the case pack |
| 2026-12-29 | Money is ruled out. Free models have a daily limit on calls, so the thing to protect is that allowance | The owner's decision to use only free plans and models |
| 2026-12-29 | No calls are kept back for the lecturer | The owner expects few visitors |
| 2026-12-29 | The number of free calls needed to start a trial is a starting value, not a fixed rule | The owner's condition when approving the plan: it can change if the build allows for it |
