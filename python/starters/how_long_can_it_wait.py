def predict(scenario) -> list[int]:
    info = scenario.info()
    print("Years until the quantum computer arrives:", info["crqc_years"])
    print("Years that a migration takes:", info["migration_years"])
    for asset in info["assets"]:
        print(asset["name"], "|", asset["protection"], "| secret for", asset["lifetime_years"], "years")
    print("One assumption changes:", info["change"])

    answers = []
    for asset in info["assets"]:
        # TODO: put the change into the plan first. Then find the longest wait for this asset:
        # a whole number from 0 to info["max_wait"], or -1 if even a start today is too late.
        # For now this says that every migration must start today.
        answers.append(0)
    return answers
