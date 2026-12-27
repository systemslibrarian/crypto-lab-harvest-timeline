/**
 * Challenge game: how long can each migration still wait?
 *
 * Every game is a migration plan for six kinds of data, with every assumption stated. Then one
 * assumption changes. The student returns, for each asset, the longest wait with which the changed
 * plan still passes. Then the lab tries every wait with the function behind Exhibit 4.
 */
import type { StudentGame } from 'crypto-lab-hidden-bit/experiments';

import { CRQC_SCENARIOS } from '../risk-engine.ts';
import { whatIfMigrationDelay } from '../scenarios.ts';
import { createScenarioGame, pick, randomBelow, shuffled, type Outcome, type ScenarioRules } from './scenario-game';

export const MAX_WAIT = 10;
export const TOO_LATE = -1;
export const COUNT = 6;
const NAMES = ['Contracts', 'Payroll', 'Emails', 'Design files', 'Support chats', 'Audit logs', 'Backups', 'Research notes', 'Customer list', 'Meeting minutes'] as const;
export const BREAKABLE: readonly string[] = ['RSA-2048', 'RSA-4096', 'X25519 ECDH', 'RSA-2048 + AES-256', 'RSA-4096 + AES-256', 'ECDH + AES-256'];
export const NOT_BREAKABLE: readonly string[] = ['AES-128', 'AES-256', 'ML-KEM-768', 'ML-KEM-1024'];
const upTo = (first: number, last: number): number[] => Array.from({ length: last - first + 1 }, (_, place) => first + place);
const CRQC_YEARS = CRQC_SCENARIOS.map((one) => one.yearsFromNow);
const MIGRATION_YEARS = upTo(2, 15);
const LIFETIME_YEARS = upTo(1, 60);

export interface Asset { name: string; protection: string; lifetime_years: number }
type Assumption = 'crqc_years' | 'migration_years' | 'lifetime_years' | 'protection';
export interface Change { assumption: Assumption; value: number | string; asset?: string }
export interface Plan { crqc_years: number; migration_years: number; max_wait: number; assets: Asset[]; change: Change }
type Final = Omit<Plan, 'change'>;

const SHAPE = `A whole number of years from 0 to ${MAX_WAIT}, or ${TOO_LATE} if even a start today is too late.`;
const years = (count: number): string => (count === 1 ? '1 year' : `${count} years`);

export const rules: ScenarioRules<number> = {
  exercise: 'how-long-can-it-wait',
  noun: 'asset',
  shape: SHAPE,
  read(item, place) {
    if (typeof item !== 'number' || !Number.isInteger(item)) throw new Error(`Item ${place} of your list is not a whole number. ${SHAPE}`);
    if (item < TOO_LATE || item > MAX_WAIT) throw new Error(`Item ${place} of your list is ${item}. ${SHAPE}`);
    return item;
  },
  agrees: (prediction, answer) => prediction === answer,
  say: (wait) => (wait === TOO_LATE ? 'that even a start today is too late' : `a longest wait of ${years(wait)}`),
  toWire: (wait) => wait,
};

/** The same plan with the one changed assumption put in. */
export function afterChange({ change, ...plan }: Plan): Final {
  const { assumption, value, asset } = change;
  if (assumption === 'crqc_years' || assumption === 'migration_years') return { ...plan, [assumption]: value };
  return { ...plan, assets: plan.assets.map((one) => (one.name === asset ? { ...one, [assumption]: value } : one)) };
}

/** On paper: count back from the arrival of the CRQC. */
export const waitsOnPaper = (plan: Final): number[] => plan.assets.map((one) =>
  BREAKABLE.includes(one.protection) ? within(plan.crqc_years - plan.migration_years - one.lifetime_years) : MAX_WAIT);
const within = (wait: number): number => Math.max(TOO_LATE, Math.min(MAX_WAIT, wait));

/** Answers of programs that think one step too short. Each must be wrong somewhere in every game. */
export function carelessAnswers(plan: Plan): Record<'forgetsTheLifetime' | 'ignoresTheChange' | 'everythingBreaks' | 'aesMeansSafe' | 'keepsASpareYear', number[]> {
  const final = afterChange(plan);
  const room = final.crqc_years - final.migration_years;
  const right = waitsOnPaper(final);
  return {
    forgetsTheLifetime: final.assets.map((one, place) => (BREAKABLE.includes(one.protection) ? within(room) : right[place]!)),
    ignoresTheChange: waitsOnPaper(plan),
    everythingBreaks: final.assets.map((one) => within(room - one.lifetime_years)),
    aesMeansSafe: final.assets.map((one, place) => (one.protection.includes('AES') ? MAX_WAIT : right[place]!)),
    keepsASpareYear: final.assets.map((one) => (BREAKABLE.includes(one.protection) ? within(room - one.lifetime_years - 1) : MAX_WAIT)),
  };
}

export const same = (left: readonly number[], right: readonly number[]): boolean => left.every((one, place) => one === right[place]);
const another = <T>(values: readonly T[], old: T): T => pick(values.filter((value) => value !== old));

/** Give one assumption an earlier value, and name the change that leads to the final plan. */
function undoOneAssumption(final: Final): Plan {
  const assumption = pick(['crqc_years', 'migration_years', 'lifetime_years', 'protection'] as const);
  if (assumption === 'crqc_years' || assumption === 'migration_years') {
    const old = another(assumption === 'crqc_years' ? CRQC_YEARS : MIGRATION_YEARS, final[assumption]);
    return { ...final, [assumption]: old, change: { assumption, value: final[assumption] } };
  }
  const chosen = pick(final.assets);
  const before = assumption === 'lifetime_years'
    ? { ...chosen, lifetime_years: another(LIFETIME_YEARS, chosen.lifetime_years) }
    : { ...chosen, protection: pick(BREAKABLE.includes(chosen.protection) ? NOT_BREAKABLE : BREAKABLE) };
  return {
    ...final,
    assets: final.assets.map((one) => (one === chosen ? before : one)),
    change: { assumption, asset: chosen.name, value: chosen[assumption] },
  };
}

/** Draw the answers first, then a plan that has them after its change and in which every careless answer is wrong. */
export function drawPlan(): Plan {
  // One asset that can wait as long as it likes, one that is too late, two with a date, and two more of any kind.
  const kinds = shuffled(['safe', 'late', 'date', 'date', pick(['safe', 'late', 'date']), pick(['safe', 'late', 'date'])]);
  const answers = kinds.map((kind) => (kind === 'safe' ? MAX_WAIT : kind === 'late' ? TOO_LATE : randomBelow(MAX_WAIT)));
  const names = shuffled(NAMES).slice(0, COUNT);
  for (;;) {
    const crqc_years = pick(CRQC_YEARS);
    const migration_years = pick(MIGRATION_YEARS);
    const room = crqc_years - migration_years;
    if (kinds.some((kind, place) => kind === 'date' && room <= answers[place]!)) continue;
    const assets = kinds.map((kind, place): Asset => ({
      name: names[place]!,
      protection: pick(kind === 'safe' ? NOT_BREAKABLE : BREAKABLE),
      lifetime_years: kind === 'date' ? room - answers[place]! : kind === 'late' ? Math.max(1, room + 1 + randomBelow(30)) : pick(LIFETIME_YEARS),
    }));
    const plan = undoOneAssumption({ crqc_years, migration_years, max_wait: MAX_WAIT, assets });
    if (!Object.values(carelessAnswers(plan)).some((careless) => same(careless, answers))) return plan;
  }
}

/* ---------- Running it ---------- */

/** Try a start today, then in 1 year, in 2 years and so on, with the function behind Exhibit 4. */
function longestWait(asset: Asset, plan: Final): number {
  const scenario = CRQC_SCENARIOS.find((one) => one.yearsFromNow === plan.crqc_years);
  if (!scenario) throw new Error('This lab has no CRQC scenario with that arrival.');
  const profile = {
    name: asset.name, description: '', size: 'small' as const, typicalMigrationYears: plan.migration_years,
    assets: [{ name: asset.name, dataType: 'Challenge', algorithm: asset.protection, dataLifetimeYears: asset.lifetime_years, dataSizeTB: 1 }],
  };
  let longest = TOO_LATE;
  for (let wait = 0; wait <= plan.max_wait; wait += 1) {
    if (whatIfMigrationDelay(profile, scenario, wait).exposedAssets > 0) break;
    longest = wait;
  }
  return longest;
}

function explain({ name, protection, lifetime_years: lifetime }: Asset, { migration_years: migration, crqc_years: crqc }: Final, wait: number): string {
  if (NOT_BREAKABLE.includes(protection)) return `${name}: the CRQC does not break ${protection} in this model, so every wait passes.`;
  if (wait === TOO_LATE) return `${name}: ${years(migration)} of migration and ${years(lifetime)} of secrecy are ${years(migration + lifetime)}, but the CRQC arrives after ${years(crqc)}. Even a start today is too late.`;
  if (wait === MAX_WAIT) return `${name}: the plan passes with every wait up to ${years(MAX_WAIT)}.`;
  return `${name}: ${years(wait)} of waiting, ${years(migration)} of migration and ${years(lifetime)} of secrecy are ${years(wait + migration + lifetime)}, and the CRQC arrives after ${years(crqc)}. One more year of waiting is too long.`;
}

export function run(plan: Plan): Outcome<number>[] {
  const final = afterChange(plan);
  return final.assets.map((asset, place) => {
    const answer = longestWait(asset, final);
    const before = longestWait(plan.assets[place]!, plan);
    return {
      answer,
      why: explain(asset, final, answer) + (before === answer ? '' : ` Before the change the answer was ${before}.`),
      evidence: { crqc_years: final.crqc_years, migration_years: final.migration_years, lifetime_years: asset.lifetime_years, protection: asset.protection, before_change: before },
    };
  });
}

/** One fresh game for the browser Challenge. */
export function createHowLongGame(plan: Plan = drawPlan()): StudentGame<number[]> {
  return createScenarioGame(rules, {
    info: { ...plan, assets: plan.assets.map((one) => ({ ...one })), change: { ...plan.change } },
    names: plan.assets.map((one) => `asset ${one.name}`),
    run: () => run(plan),
  });
}
