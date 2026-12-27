import { describe, expect, it } from 'vitest';

import fixture from '../../python/fixtures/plans.json';
import { COUNT, MAX_WAIT, TOO_LATE, afterChange, carelessAnswers, createHowLongGame, drawPlan, run, same, waitsOnPaper, type Plan } from './how-long-can-it-wait';

/** Plans with answers worked out by hand. The Python kit reproduces the same file. */
const plans = fixture.plans as { why: string; plan: Plan; before: number[]; waits: number[] }[];

/** A student's program, written again here from the rules of the game: change the plan, then count back. */
function count(info: Plan, withLifetime = true): number[] {
  const plan = structuredClone(info);
  const { assumption, value, asset } = plan.change;
  Object.assign(plan.assets.find((one) => one.name === asset) ?? plan, { [assumption]: value });
  return plan.assets.map(({ protection, lifetime_years }) => {
    if (!/RSA|X25519|ECDH/.test(protection)) return plan.max_wait;
    const wait = plan.crqc_years - plan.migration_years - (withLifetime ? lifetime_years : 0);
    return Math.max(-1, Math.min(plan.max_wait, wait));
  });
}

describe('Longest wait Challenge', () => {
  it('reproduces every plan that was worked out by hand, with the function behind Exhibit 4', () => {
    expect(plans.length).toBeGreaterThanOrEqual(4);
    for (const { why, plan, before, waits } of plans) {
      expect(run(plan).map((one) => one.answer), why).toEqual(waits);
      expect(waitsOnPaper(afterChange(plan)), why).toEqual(waits);
      expect(waitsOnPaper(plan), why).toEqual(before);
    }
  });

  it('gives the program the plan and the change, and nothing about the outcome', async () => {
    const { plan } = plans[0]!;
    expect(await createHowLongGame(plan).oracles.info!(null)).toEqual(plan);
  });

  it('is won in fresh games by counting back, and never by forgetting the lifetime', async () => {
    for (let trial = 0; trial < 40; trial += 1) {
      const plan = drawPlan();
      const game = createHowLongGame(plan);
      const info = await game.oracles.info!(null) as unknown as Plan;
      expect(await game.finish(game.parseResult(count(info)))).toMatchObject({ won: true, title: 'All 6 predictions are right' });
      const careless = createHowLongGame(plan);
      const lost = await careless.finish(careless.parseResult(count(info, false)));
      expect(lost).toMatchObject({ won: false, title: expect.stringMatching(/^The prediction for asset .+ was wrong$/) });
    }
  });

  it('draws plans with both extremes, and all five careless rules fail every time', () => {
    const lists = new Set<string>();
    for (let draw = 0; draw < 1500; draw += 1) {
      const plan = drawPlan();
      const right = waitsOnPaper(afterChange(plan));
      expect(plan.assets).toHaveLength(COUNT);
      expect(new Set(plan.assets.map((one) => one.name)).size).toBe(COUNT);
      expect(plan.assets.every((one) => one.lifetime_years >= 1)).toBe(true);
      expect(right).toContain(MAX_WAIT);
      expect(right).toContain(TOO_LATE);
      expect(right.filter((wait) => wait >= 0 && wait < MAX_WAIT).length).toBeGreaterThanOrEqual(2);
      for (const [rule, answers] of Object.entries(carelessAnswers(plan))) expect(same(answers, right), rule).toBe(false);
      lists.add(right.join());
    }
    expect(lists.size).toBeGreaterThan(1300);
  });

  it('refuses items that are not a wait, and explains the arithmetic', () => {
    const game = createHowLongGame(plans[0]!.plan);
    for (const wrong of [true, 1.5, '3', null, [3]]) expect(() => game.parseResult([1, wrong, 1, 1, 1, 1])).toThrow(/^Item 1 of your list is not a whole number\./);
    for (const wrong of [11, -2]) expect(() => game.parseResult([wrong, 1, 1, 1, 1, 1])).toThrow(`Item 0 of your list is ${wrong}.`);
    const whys = run(plans[0]!.plan).map((one) => one.why);
    expect(whys[1]).toBe('Payroll: 1 year of waiting, 6 years of migration and 5 years of secrecy are 12 years, and the CRQC arrives after 12 years. One more year of waiting is too long. Before the change the answer was 10.');
    expect(whys[3]).toContain('Even a start today is too late.');
    expect(whys[4]).toBe('Support chats: the CRQC does not break AES-128 in this model, so every wait passes.');
  });
});
