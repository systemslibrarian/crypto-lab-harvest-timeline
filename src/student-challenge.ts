import starter from '../python/starters/how_long_can_it_wait.py?raw';
import solution from '../python/solutions/how_long_can_it_wait.py?raw';
import { mountScenarioPanel } from './challenge/panel';
import { createHowLongGame } from './challenge/how-long-can-it-wait';

export function mountHarvestTimelineChallenge(panel: HTMLElement): void {
  mountScenarioPanel(panel, {
    lab: 'harvest-timeline',
    level: 'Intermediate',
    goal: 'Make a migration plan for six kinds of data, change one assumption, and say how long each migration can still wait.',
    intro:
      'An attacker can record encrypted data today and read it when a quantum computer can break the protection. So a migration must finish early enough for the last data under the old protection to become harmless in time. Here you get a plan with stated assumptions, and then one assumption changes. Your program says for each kind of data how long the migration can wait, and the lab checks every answer with the model of Exhibit 4.',
    rules:
      'Every game is a new plan with 6 assets and one change. At least one asset can wait 10 years and at least one is already too late. A guess without the plan wins less than 1 game in 40,000. You win a game when all 6 numbers are right. An exception, a wrong return type or a timeout stops the run as an error, and an error is never counted as a win.',
    exercise: {
      id: 'how-long-can-it-wait',
      label: 'Find the longest safe wait',
      description:
        'An organization has six assets. For each one you know how long the data must stay secret and what protects it now. Until the migration is finished, new data is still written under the old protection. The plan passes for an asset when none of its data is still secret after the quantum computer arrives. First put the changed assumption into the plan, then find the longest wait.',
      inputHint:
        'Return a list of 6 whole numbers, in the order of the assets: the longest wait in years, from 0 to 10, or -1 if even a start today is too late.',
      apiHint:
        'def predict(scenario) -> list[int]. Call scenario.info() with nothing between the parentheses. It returns a dictionary with "crqc_years" (years until the quantum computer arrives, Z above), "migration_years" (years that a migration takes, Y above), "max_wait" (always 10), "assets" and "change". Each asset has "name", "protection" and "lifetime_years" (how long its data must stay secret, X above). "change" has "assumption", the name of the field that changes, and "value", its new value. When only one asset changes, "asset" gives its name.',
      explanation:
        'The success rate is the percentage of fresh plans for which all your numbers were right. It shows that your rule agrees with the model of this lab. It does not show when a quantum computer will arrive, and it does not show that a real plan is safe.',
      card: {
        construction:
          'The model is the one of Exhibits 1 and 4. If the migration starts after a wait, it finishes after the wait plus the migration time. Data written until then must stay secret for its whole lifetime. If that time ends in the same year in which the quantum computer arrives, the plan still passes.',
        game: 'The quantum computer breaks RSA, X25519 and ECDH, also when AES is written next to them, because they protect the AES key. In this model it does not break AES-128, AES-256 or ML-KEM on their own, so those assets can wait the full 10 years.',
        budget: 'Reading the plan is free, and you may do it up to 8 times. You get one list of answers per game.',
        predict:
          'Suppose that a program plans every migration so that it finishes on the day the quantum computer arrives. Before you run anything, decide whether its waits are too long, too short, or right.',
        notes: [
          'The answer must be right for the plan after the change, not for the first plan.',
          'The numbers are invented. A long wait in this model does not postpone any official deadline.',
        ],
        links: [
          { href: 'https://doi.org/10.1109/msp.2018.3761723', label: 'Mosca 2018: how long the data must stay secret, how long the migration takes, and when the quantum computer comes' },
          { href: 'https://doi.org/10.6028/NIST.IR.8547', label: 'NIST IR 8547: the official transition guidance' },
        ],
      },
      starter,
      solution,
      solutionTitle: 'Count back from the arrival.',
      prediction: 'Every fresh game is won: 100% success.',
      solutionExplanation:
        'The program first puts the new value into the plan. Then it counts back from the arrival of the quantum computer. The last data under the old protection is written when the migration ends, and it must stay secret for its whole lifetime. So the program subtracts the migration time and also the lifetime. What is left is the longest wait. A negative number means that the start is already too late. RSA, X25519 and ECDH need this date, and AES or ML-KEM alone does not. A program that forgets the lifetime is wrong in every game: it finishes on time, but the data written shortly before the end is still secret when the quantum computer arrives.',
      createGame: () => createHowLongGame(),
    },
    returnShape:
      'In this lab, <code>predict(scenario)</code> returns a list of 6 whole numbers, for example <code>return [4, 0, -1, 10, 7, 2]</code>.',
    classroom: {
      steps: [
        'Run the starter without changing it. Take one printed plan and work out the six waits on paper, before and after the change.',
        'Set the same X, Y and Z in Exhibit 1 for one asset and compare the margin with your number.',
        'Finish the program and compare your measured success with your prediction.',
        'Remove the lifetime from the solution. Find an asset that it gets wrong and say which data is still secret, and in which year.',
        'Decide which change is worst for this organization: an earlier quantum computer, a slower migration, or a longer secret time. Explain with one plan.',
      ],
      handIn: 'Hand in your program, the exported results and your answers to the last two steps.',
    },
  });
}
