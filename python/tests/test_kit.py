"""Checks for the take-home kit. Run from the kit's folder: python3 -m unittest discover -s tests"""

import json
import unittest
from collections import Counter

from kit_checks import ROOT, FrameChecks, oracle, run_game

PLANS = json.loads((ROOT / "fixtures" / "plans.json").read_text(encoding="utf-8"))["plans"]


class HarvestTimelineTests(FrameChecks, unittest.TestCase):
    EXERCISE = "how-long-can-it-wait"
    SOLUTION = STARTER = "how_long_can_it_wait.py"
    # This program finishes the migration on the day the CRQC arrives. It forgets the data written just before.
    CONTROL = (' - asset["lifetime_years"]', "")
    WRONG_ITEMS = (True, 1.5, "3", None, [3], 11, -2)

    def wrong(self, answer):
        return answer + 1 if answer < oracle.MAX_WAIT else answer - 1

    def test_plans_worked_out_by_hand_are_reproduced(self):
        for one in PLANS:
            with self.subTest(one["why"]):
                plan = one["plan"]
                self.assertEqual([outcome.answer for outcome in oracle.run(plan)], one["waits"])
                self.assertEqual(oracle.waits(plan), one["before"])
                game = oracle.create_game(self.EXERCISE, plan)
                self.assertEqual(self.program()(run_game.open_oracle(game)[0]), one["waits"])

    def test_every_plan_makes_sense_and_catches_every_careless_rule(self):
        careless = {
            "forgets how long the data stays secret": self.program(*self.CONTROL),
            "ignores the change": self.program('place[change["assumption"]] = change["value"]', "pass"),
            "treats every protection as breakable": self.program('("RSA", "X25519", "ECDH")', '("",)'),
            "thinks that AES-256 always helps": self.program('for part in ("RSA", "X25519", "ECDH"))', 'for part in ("RSA", "X25519", "ECDH")) and "AES" not in asset["protection"]'),
            "wants one spare year": self.program("spare = plan", "spare = -1 + plan"),
        }
        changes, answers, kinds = Counter(), Counter(), Counter()
        for _ in range(1500):
            plan = oracle.draw_plan()
            game = oracle.create_game(self.EXERCISE, plan)
            right = [outcome.answer for outcome in oracle.run(plan)]
            for name, program in careless.items():
                self.assertNotEqual(program(run_game.open_oracle(game)[0]), right, name)
            self.assertEqual(len({asset["name"] for asset in plan["assets"]}), oracle.COUNT)
            for one in (plan, oracle.after_change(plan)):
                self.assertIn(one["crqc_years"], oracle.CRQC_YEARS)
                self.assertIn(one["migration_years"], oracle.MIGRATION_YEARS)
                self.assertTrue(all(asset["lifetime_years"] >= 1 for asset in one["assets"]))
            self.assertTrue(right.count(-1) >= 1 and right.count(10) >= 1)
            self.assertTrue(sum(0 <= answer < 10 for answer in right) >= 2)
            changes[plan["change"]["assumption"]] += 1
            answers.update(right)
            kinds[tuple(right)] += 1
        self.assertEqual(set(changes), {"crqc_years", "migration_years", "lifetime_years", "protection"})
        self.assertGreater(min(changes.values()), 100)
        self.assertEqual(set(answers), set(range(-1, 11)))
        # Each number from 0 to 9 stands in 8/3 / 10 of the places on average: 400 times in 1500 plans.
        self.assertTrue(all(280 < answers[wait] < 520 for wait in range(10)), answers)
        self.assertLess(max(kinds.values()), 5)

    def test_the_model_agrees_with_the_inequality_of_the_page(self):
        for crqc in oracle.CRQC_YEARS:
            for migration in (2, 5, 15):
                for lifetime in range(1, 40):
                    for wait in (0, 3, 10):
                        asset = {"name": "Emails", "protection": "RSA-2048", "lifetime_years": lifetime}
                        self.assertEqual(oracle.leaves_a_shortfall(asset, migration, crqc, wait), lifetime + migration + wait > crqc)

    def test_whole_numbers_may_be_written_as_floats(self):
        self.assertEqual([oracle.read_years(item, 0) for item in (3.0, 0, -1, 10)], [3, 0, -1, 10])


if __name__ == "__main__":
    unittest.main()
