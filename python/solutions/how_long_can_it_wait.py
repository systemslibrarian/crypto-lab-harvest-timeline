def predict(scenario) -> list[int]:
    plan = scenario.info()

    # Put the changed assumption into the plan. Some changes are about one asset only.
    change = plan["change"]
    place = plan
    for asset in plan["assets"]:
        if asset["name"] == change.get("asset"):
            place = asset
    place[change["assumption"]] = change["value"]

    answers = []
    for asset in plan["assets"]:
        # A quantum computer breaks RSA, X25519 and ECDH. AES alone and ML-KEM hold in this model.
        breakable = any(part in asset["protection"] for part in ("RSA", "X25519", "ECDH"))
        # The last data is written when the migration ends, and then it must still stay secret.
        spare = plan["crqc_years"] - plan["migration_years"] - asset["lifetime_years"]
        if not breakable:
            answers.append(plan["max_wait"])
        elif spare < 0:
            answers.append(-1)
        else:
            answers.append(min(spare, plan["max_wait"]))
    return answers
