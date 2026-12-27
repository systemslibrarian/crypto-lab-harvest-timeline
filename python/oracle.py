"""The Harvest Timeline game: a migration plan for six kinds of data, and one assumption that changes.

Your job is to say, for each kind of data, how many years its migration can wait.

This file is a separate Python version of the game on the page. The page asks the code of its
Exhibit 4 for every possible start. This kit follows the data year by year instead: as long as the
migration is not finished, new data is still written under the old protection, and all of it must
be out of date before the quantum computer (CRQC) arrives.
"""

import secrets

from labkit.scenario import Game, Outcome, Round, Rules, shuffled

EXERCISES = ("how-long-can-it-wait",)
MAX_WAIT = 10  # the longest wait that Exhibit 4 looks at
TOO_LATE = -1
COUNT = 6
SHAPE = f"A whole number of years from 0 to {MAX_WAIT}, or {TOO_LATE} if even a start today is too late."

NAMES = ("Contracts", "Payroll", "Emails", "Design files", "Support chats", "Audit logs",
         "Backups", "Research notes", "Customer list", "Meeting minutes")
BREAKABLE = ("RSA-2048", "RSA-4096", "X25519 ECDH", "RSA-2048 + AES-256", "RSA-4096 + AES-256", "ECDH + AES-256")
NOT_BREAKABLE = ("AES-128", "AES-256", "ML-KEM-768", "ML-KEM-1024")
SHOR_BREAKS = {"RSA-2048", "RSA-4096", "X25519 ECDH", "ECDH"}
CRQC_YEARS = (7, 12, 17, 25)  # the four arrival scenarios of the page
MIGRATION_YEARS = tuple(range(2, 16))
LIFETIME_YEARS = tuple(range(1, 61))


def read_years(item, place):
    if isinstance(item, float) and item.is_integer():
        item = int(item)  # as on the page, where 3.0 and 3 are the same number
    if isinstance(item, bool) or not isinstance(item, int):
        raise TypeError(f"Item {place} of your list is not a whole number. {SHAPE}")
    if not TOO_LATE <= item <= MAX_WAIT:
        raise ValueError(f"Item {place} of your list is {item}. {SHAPE}")
    return item


def years(count):
    return f"{count} year" if count == 1 else f"{count} years"


RULES = Rules("asset", SHAPE, read_years, lambda prediction, answer: prediction == answer,
              lambda wait: "that even a start today is too late" if wait == TOO_LATE else f"a longest wait of {years(wait)}")


# ---------- The model, followed year by year ----------

def can_be_broken(protection):
    """True when a part of this protection falls to Shor's algorithm. AES and ML-KEM do not, in this model."""
    return any(part in SHOR_BREAKS for part in protection.split(" + "))


def leaves_a_shortfall(asset, migration_years, crqc_years, wait):
    """Write data every year until the migration is finished. Is any of it still secret when the CRQC comes?"""
    if not can_be_broken(asset["protection"]):
        return False
    finished = wait + migration_years
    return any(written + asset["lifetime_years"] > crqc_years for written in range(finished + 1))


def longest_wait(asset, migration_years, crqc_years):
    """Try a start today, then in 1 year, in 2 years and so on."""
    longest = TOO_LATE
    for wait in range(MAX_WAIT + 1):
        if leaves_a_shortfall(asset, migration_years, crqc_years, wait):
            break
        longest = wait
    return longest


def after_change(plan):
    """The same plan with the one changed assumption put in."""
    change = plan["change"]
    new = {**plan, "assets": [dict(asset) for asset in plan["assets"]]}
    target = next((asset for asset in new["assets"] if asset["name"] == change.get("asset")), new)
    target[change["assumption"]] = change["value"]
    return new


def waits(plan):
    return [longest_wait(asset, plan["migration_years"], plan["crqc_years"]) for asset in plan["assets"]]


# ---------- Drawing a plan ----------

def another(values, old):
    return secrets.choice([value for value in values if value != old])


def draw_answers():
    """One asset that can wait as long as it likes, one that is too late, two with a date, and two more of any kind."""
    kinds = ["safe", "late", "date", "date"] + [secrets.choice(("safe", "late", "date")) for _ in range(2)]
    return [(kind, {"safe": MAX_WAIT, "late": TOO_LATE}.get(kind, secrets.randbelow(MAX_WAIT))) for kind in shuffled(kinds)]


def draw_plan():
    """Draw the answers first, then a plan that has them after its change."""
    wanted = draw_answers()
    answers = [wait for _, wait in wanted]
    names = shuffled(NAMES)[:COUNT]
    while True:
        crqc, migration = secrets.choice(CRQC_YEARS), secrets.choice(MIGRATION_YEARS)
        room = crqc - migration
        if room <= max(answers[place] for place, (kind, _) in enumerate(wanted) if kind == "date"):
            continue
        assets = []
        for name, (kind, wait) in zip(names, wanted):
            lifetime = {"date": room - wait, "late": room + 1 + secrets.randbelow(30)}.get(kind, secrets.choice(LIFETIME_YEARS))
            assets.append({"name": name, "protection": secrets.choice(NOT_BREAKABLE if kind == "safe" else BREAKABLE),
                           "lifetime_years": lifetime})
        plan = undo_one_assumption({"crqc_years": crqc, "migration_years": migration, "max_wait": MAX_WAIT, "assets": assets})
        if catches_careless_rules(plan, answers):
            return plan


def undo_one_assumption(final):
    """Give one assumption an earlier value, and name the change that leads to the final plan."""
    kind = secrets.choice(("crqc_years", "migration_years", "lifetime_years", "protection"))
    first = {**final, "assets": [dict(asset) for asset in final["assets"]]}
    if kind in final:
        first[kind] = another(CRQC_YEARS if kind == "crqc_years" else MIGRATION_YEARS, final[kind])
        return {**first, "change": {"assumption": kind, "value": final[kind]}}
    asset = secrets.choice(first["assets"])
    value = asset[kind]
    if kind == "lifetime_years":
        asset[kind] = another(LIFETIME_YEARS, value)
    else:
        asset[kind] = secrets.choice(NOT_BREAKABLE if value in BREAKABLE else BREAKABLE)
    return {**first, "change": {"assumption": kind, "asset": asset["name"], "value": value}}


def catches_careless_rules(plan, answers):
    """In every game, each careless rule must be wrong for at least one asset."""
    new = after_change(plan)
    room = new["crqc_years"] - new["migration_years"]
    treats_all_as_breakable = [max(TOO_LATE, min(MAX_WAIT, room - asset["lifetime_years"])) for asset in new["assets"]]
    aes_means_safe = [MAX_WAIT if "AES" in asset["protection"] else wait for asset, wait in zip(new["assets"], answers)]
    return answers not in (waits(plan), treats_all_as_breakable, aes_means_safe)


# ---------- Running it ----------

def explain(asset, plan, wait, before):
    name, lifetime = asset["name"], asset["lifetime_years"]
    migration, crqc = plan["migration_years"], plan["crqc_years"]
    if not can_be_broken(asset["protection"]):
        why = f"{name}: the CRQC does not break {asset['protection']} in this model, so every wait passes."
    elif wait == TOO_LATE:
        why = (f"{name}: {years(migration)} of migration and {years(lifetime)} of secrecy are {years(migration + lifetime)}, "
               f"but the CRQC arrives after {years(crqc)}. Even a start today is too late.")
    elif wait == MAX_WAIT:
        why = f"{name}: the plan passes with every wait up to {years(MAX_WAIT)}."
    else:
        why = (f"{name}: {years(wait)} of waiting, {years(migration)} of migration and {years(lifetime)} of secrecy are "
               f"{years(wait + migration + lifetime)}, and the CRQC arrives after {years(crqc)}. One more year of waiting is too long.")
    return why if before == wait else f"{why} Before the change the answer was {before}."


def run(plan):
    new = after_change(plan)
    return [Outcome(wait, explain(asset, new, wait, before)) for asset, wait, before in zip(new["assets"], waits(new), waits(plan))]


def create_game(exercise, plan=None):
    if exercise not in EXERCISES:
        raise ValueError(f"choose one of: {', '.join(EXERCISES)}")
    plan = plan or draw_plan()
    return Game(RULES, Round(plan, [f"asset {asset['name']}" for asset in plan["assets"]], lambda: run(plan)))
