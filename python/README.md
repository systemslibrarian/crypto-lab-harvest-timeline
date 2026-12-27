# Harvest Timeline Python kit

This kit plays the same game as the
[Challenge on the page](https://systemslibrarian.github.io/crypto-lab-harvest-timeline/#challenge),
on your own computer. You need Python 3.10 or newer. There is nothing to install.

## Start here

1. Open `starters/how_long_can_it_wait.py` and read it. It prints the plan and starts every migration today.
2. Run it. Today is too early for some data and too late for other data, so it wins no games yet.

   ```sh
   python3 run_game.py starters/how_long_can_it_wait.py
   ```

3. Put the change into the plan. Then find the longest wait for each kind of data.

On Windows, type `py` instead of `python3`.

## The exercise

An organization has six kinds of data, called assets. An attacker may record the encrypted data today
and read it when a quantum computer can break the protection (a CRQC). You make the plan: for each
asset, how many years can the migration to post-quantum protection wait? One assumption of the plan
changes, and your answers must be right after the change.

`scenario.info()` returns a dictionary:

| Name | Value |
| --- | --- |
| `crqc_years` | years from today until the CRQC arrives, Z on the page |
| `migration_years` | years that a migration takes after it has started, Y on the page |
| `max_wait` | the longest wait that counts, always 10 |
| `assets` | a list of six assets, each with `name`, `protection` and `lifetime_years` (X on the page: how long the data must stay secret) |
| `change` | the one assumption that changes: `assumption` is the name of the field, `value` is its new value, and `asset` names the asset when only one asset changes |

Until its migration is finished, an asset is still written under its old protection. The plan passes
when no data is still secret after the CRQC arrives. If the last secret year ends exactly when the
CRQC arrives, the plan passes with no year to spare.

The CRQC breaks RSA, X25519 and ECDH, also when AES is written next to them. In this model it does
not break AES-128, AES-256 or ML-KEM on their own.

`predict(scenario)` must return a list of six whole numbers, in the order of `assets`: the longest
wait from 0 to 10 years with which the plan passes, or -1 if even a start today is too late.

You win a game when all six numbers are right. A guess without the plan wins less than 1 game in
40,000. You may call `scenario.info()` up to 8 times per game.

`run_game.py` prints what happened in each game, then your success rate with a 95% interval.
Add `--trials 20` to play more games.

As on the page, your program runs in its own Python process and gets only the methods of the scenario.
The answers are worked out only after yours are in. Your program may use 4 seconds for each game. An
error, a broken rule or more time than that ends the whole run, and the stopped game is not a win and
not a loss.

## One difference from the page

The page asks the code of its Exhibit 4, which uses the inequality X + Y > Z. This kit follows the
data year by year and looks for data that is still secret when the CRQC arrives. Both give the same
answers, and a test compares them.

## What is in the kit

- `starters/`: the program for you to finish.
- `solutions/`: a worked answer. Try it yourself first.
- `oracle.py`: the plans, the change and the model.
- `run_game.py`: plays the games and counts the wins.
- `labkit/`: the frame of the game, the separate process and small helper functions. You do not need
  to read it.
- `tests/` and `fixtures/`: checks for the kit itself. Run them with
  `python3 -m unittest discover -s tests`.

This is a teaching model and its numbers are invented. Do not use it to plan a real migration. A
result such as "can wait 5 years" does not postpone any official deadline.
