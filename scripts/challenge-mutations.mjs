/**
 * One deliberate mistake per entry, in the code that decides who wins the Challenge.
 * check-challenge-mutations.mjs applies them one at a time and requires the named test to fail.
 */
export const sourceFile = 'src/challenge/how-long-can-it-wait.ts';
export const testFile = 'src/challenge';

const frame = 'src/challenge/scenario-game.ts';
const byHand = "reproduces every plan that was worked out by hand, with the function behind Exhibit 4";

export const mutations = [
  // The win and lose check.
  { name: 'a game with a wrong prediction is won', owner: 'is won only when every prediction is right', file: frame,
    before: 'won: right === cases.length',
    after: 'won: right >= cases.length - 1' },
  { name: 'a wrong prediction counts as right', owner: "is won in fresh games by counting back, and never by forgetting the lifetime",
    before: "agrees: (prediction, answer) => prediction === answer,",
    after: "agrees: (prediction, answer) => prediction !== answer," },
  // The lab's own outcome.
  { name: "a wait that already fails is still counted", owner: byHand,
    before: "if (whatIfMigrationDelay(profile, scenario, wait).exposedAssets > 0) break;\n    longest = wait;",
    after: "longest = wait;\n    if (whatIfMigrationDelay(profile, scenario, wait).exposedAssets > 0) break;" },
  { name: "the lab checks the plan before the change", owner: byHand,
    before: "const answer = longestWait(asset, final);",
    after: "const answer = longestWait(plan.assets[place]!, plan);" },
  { name: "the wait is not added to the migration", owner: byHand,
    before: "whatIfMigrationDelay(profile, scenario, wait)",
    after: "whatIfMigrationDelay(profile, scenario, 0)" },
];
