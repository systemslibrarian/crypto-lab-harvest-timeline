import { expect, test } from '@playwright/test';

test('HNDL choices and profiles show confidentiality risk, not signature decryption', async ({ page }) => {
  await page.goto('.');
  const note = page.locator('#risk-boundary');
  await expect(note).toContainText('forge future signatures');
  await expect(note).toContainText('cannot decrypt stored data');
  await expect(note).toContainText('final report (27 October 2026)');
  await expect(note.locator('a')).toHaveAttribute('href', 'https://csrc.nist.gov/pubs/ir/8547/final');
  for (const picker of ['#e1-algo', '#e3-algo']) {
    const values = await page.locator(`${picker} option`).evaluateAll(options => options.map(o => (o as HTMLOptionElement).value));
    expect(values).toContain('ECDH + AES-256');
    for (const signature of ['ECDSA-P256', 'Ed25519', 'TLS-ECDSA', 'ML-DSA-65', 'SHA-256']) {
      expect(values, `${picker} must not offer ${signature} for decryption`).not.toContain(signature);
    }
  }
  await page.locator('#e1-algo').selectOption('ECDH + AES-256');
  await expect(page.locator('#e1-result')).toContainText('potential decryption');
  await page.locator('#e1-algo').selectOption('AES-128');
  await expect(page.locator('#e1-result')).toContainText('RISK: NONE');
  await expect(page.locator('#e1-result')).toContainText('NIST currently permits AES-128');
  await expect(page.locator('#e1-result')).not.toContainText('potential decryption');
  await page.locator('#e3-algo').selectOption('AES-128');
  await expect(page.locator('#e3-chart-title')).toContainText('not an AES decryption probability');
  await expect(page.locator('.chart-caption a[href="https://csrc.nist.gov/Projects/post-quantum-cryptography/faqs"]')).toBeVisible();
  await page.locator('#e2-org').selectOption({ index: 3 });
  await expect(page.locator('#e2-content table')).not.toContainText('ECDSA-P256 + AES-256');
  await expect(page.locator('#e2-content table')).not.toContainText('Ed25519 + AES-256');
});

/**
 * Exhibit 4's headline used to read "Every year of delay increases the exposure
 * window" over a table whose exposure columns were flat across all five delay
 * rows for 4 of 5 organization presets. The claim must now agree with the rows
 * rendered beneath it, for every preset and scenario.
 */
test('the cost-of-delay headline agrees with its own table', async ({ page }) => {
  await page.goto('.');

  const orgSel = page.locator('#e4-org');
  const scenSel = page.locator('#e4-scenario');
  const orgCount = await orgSel.locator('option').count();
  const scenCount = await scenSel.locator('option').count();

  for (let o = 0; o < orgCount; o++) {
    for (let s = 0; s < scenCount; s++) {
      await orgSel.selectOption({ index: o });
      await scenSel.selectOption({ index: s });

      const rows = page.locator('#e4-content .delay-table tbody tr');
      await expect(rows.first()).toBeVisible();

      // Column 4 is exposed TB, column 6 is the window past CRQC.
      const tb: number[] = [];
      const win: number[] = [];
      for (let r = 0; r < (await rows.count()); r++) {
        const cells = rows.nth(r).locator('td');
        tb.push(parseFloat(((await cells.nth(3).textContent()) ?? '0').replace(/[^\d.]/g, '')));
        win.push(parseFloat(((await cells.nth(5).textContent()) ?? '0').replace(/[^\d.]/g, '')));
      }

      const insight = (await page.locator('#e4-content .delay-insight').textContent()) ?? '';
      const where = `org ${o} scen ${s}`;

      // Assert the CLAIM against the table, not against a recomputation of the
      // branch condition. Mirroring the source's own if/else here is what let
      // the "no row is exposed" branch fire over a fully-exposed table: the
      // test agreed with the bug because it asked the same question.
      const exposureGrows = tb[tb.length - 1] > tb[0];
      const windowGrows = win[win.length - 1] > win[0];
      const anyExposure = tb.some((v) => v > 0);

      if (/no row is exposed/.test(insight)) {
        expect(tb.every((v) => v === 0), `${where}: claimed nothing exposed, table shows ${tb.join('/')} TB`).toBe(true);
        expect(win.every((v) => v === 0), `${where}: claimed no window opens, table shows ${win.join('/')} yr`).toBe(true);
      }
      if (/more data past the line/.test(insight)) {
        expect(exposureGrows, `${where}: claimed exposure rises, table is ${tb.join('/')} TB`).toBe(true);
      }
      if (/already exposed at zero delay/.test(insight)) {
        expect(anyExposure, `${where}: claimed already exposed, table shows no exposure`).toBe(true);
        expect(windowGrows, `${where}: claimed the window grows, table is ${win.join('/')} yr`).toBe(true);
      }
      if (/exposure is already at its maximum/.test(insight)) {
        expect(anyExposure, `${where}: claimed maximal exposure, table shows none`).toBe(true);
        expect(exposureGrows, `${where}: claimed exposure is flat, but it rises`).toBe(false);
      }

      // And every combination must say SOMETHING that matches the table.
      const claims = [
        /no row is exposed/,
        /more data past the line/,
        /already exposed at zero delay/,
        /exposure is already at its maximum/,
      ].filter((re) => re.test(insight));
      expect(claims.length, `${where}: headline made ${claims.length} recognizable claims`).toBe(1);
    }
  }
});

/**
 * Exhibit 5 used to recommend a "Signal Protocol V2" with a hybrid
 * X25519+ML-KEM design. No Signal publication describes such a protocol.
 * Signal's published post-quantum work is PQXDH for the initial key agreement
 * and the Triple Ratchet, which mixes the Sparse Post Quantum Ratchet (SPQR)
 * into the Double Ratchet. Each name below must stay tied to the dated source
 * it came from. Sources read 15 November 2026:
 *   - https://signal.org/docs/specifications/pqxdh/ — "The PQXDH Key Agreement
 *     Protocol", Revision 3, 2023-05-24, Last Updated: 2024-01-23.
 *   - https://signal.org/blog/pqxdh/ — "Quantum Resistance and the Signal
 *     Protocol", 19 Sep 2023, the PQXDH deployment announcement (X25519 with
 *     CRYSTALS-Kyber).
 *   - https://signal.org/blog/spqr/ — "Signal Protocol and Post-Quantum
 *     Ratchets", 02 Oct 2025, introducing SPQR and the Triple Ratchet.
 */
test('the messaging recommendation names protocols Signal has published, with their dates', async ({ page }) => {
  await page.goto('.');

  // A protocol that does not exist must not come back anywhere on the page.
  const whole = (await page.locator('body').textContent()) ?? '';
  expect(whole, 'no Signal publication describes a "Signal Protocol V2"').not.toContain('Signal Protocol V2');

  const exhibit = page.locator('#exhibit-5');
  const text = ((await exhibit.textContent()) ?? '').replace(/ /g, ' ').replace(/\s+/g, ' ').trim();

  // The real protocol names, in Signal's own spelling.
  expect(text).toContain('PQXDH');
  expect(text).toContain('Triple Ratchet');
  expect(text).toContain('Sparse Post Quantum Ratchet');

  // Every replacement claim carries the date of the source it rests on.
  expect(text, 'PQXDH spec revision and last-updated dates').toContain('Revision 3, 2023-05-24, last updated 2024-01-23');
  expect(text, 'PQXDH deployment announcement date').toContain('19 September 2023');
  expect(text, 'SPQR / Triple Ratchet announcement date').toContain('2 October 2025');

  // ...and links to that source, not to a protocol page that does not exist.
  for (const href of [
    'https://signal.org/docs/specifications/pqxdh/',
    'https://signal.org/blog/pqxdh/',
    'https://signal.org/blog/spqr/',
  ]) {
    await expect(exhibit.locator(`a[href="${href}"]`), `${href} must be cited`).not.toHaveCount(0);
  }
});

/**
 * Exhibit 5 used to say ML-KEM-768 has "No known quantum attack" and needs
 * "No migration needed". Anthropic's November 2026 paper "Galactic
 * quasi-polynomial quantum algorithms for integral and module lattices"
 * (anthropics/formal-math, lattices/papers/01-quasi-polynomial-quantum-
 * algorithms.pdf) gives asymptotic quantum algorithms for Module-LWE. Its
 * abstract says they "are not practical for the parameter sets of ML-KEM and
 * ML-DSA". So the claim is "no known practical quantum attack", and the
 * advice is hybrid and crypto-agile, not "never revisit".
 */
test('the ML-KEM verdict says "practical" and does not promise no migration', async ({ page }) => {
  await page.goto('.');
  const check = page.locator('#e5-mosca-check');
  await expect(check).toContainText('No known practical quantum attack');
  await expect(check).toContainText('crypto-agile');
  await expect(check).not.toContainText('No migration needed');

  const methodology = page.locator('.sources-panel');
  await expect(
    methodology.locator('a[href*="github.com/anthropics/formal-math/blob/"][href$="01-quasi-polynomial-quantum-algorithms.pdf"]'),
  ).toHaveCount(1);
  await expect(methodology).toContainText('not practical for the parameter sets of ML-KEM and ML-DSA');
});

/*
 * 8 December 2026 batch — NIST statement (3 December 2026) and NSA release
 * (2 December 2026). Expected strings come from the sources:
 *   NIST: https://www.nist.gov/pqc/nist-statement-implications-recent-research-cryptographic-security
 *     "aggressively accelerate", "prioritizing high-risk and critical
 *     applications and systems", "revised and more aggressive deprecation
 *     timeline"; the page does not contain "8547" and gives no dates.
 *   NSA: National Security Systems; CNSA 2.0 is the NSS suite.
 */
import { readFileSync as readGuidanceFile } from 'node:fs';
import { createHash as guidanceHash } from 'node:crypto';
import { dirname as guidanceDir, join as guidanceJoin } from 'node:path';
import { fileURLToPath as guidanceUrl } from 'node:url';

const GUIDANCE_DIR = guidanceDir(guidanceUrl(import.meta.url));
const NIST_URL = 'https://www.nist.gov/pqc/nist-statement-implications-recent-research-cryptographic-security';
const NSA_URL = 'https://www.nsa.gov/Press-Room/Press-Releases-Statements/Press-Release-View/Article/4662430/nsa-advises-immediate-transition-to-post-quantum-cryptography-to-protect-nation/';
const STATEMENT_DATES = ['3 December 2026', '2 December 2026'];
const STANDARDIZED = /(ML-KEM|ML-DSA|FN-DSA|SLH-DSA|AES|X25519|P-256|P-384|post-quantum standards)/;
const MONTHS = 'January|February|March|April|May|June|July|August|September|October|November|December';

/** Every date-like string must be one of the two statement dates; no other year may appear. */
function extraDates(text: string): string[] {
  const full = [...text.matchAll(new RegExp(`\\b\\d{1,2} (?:${MONTHS}) \\d{4}\\b|\\b(?:${MONTHS}) \\d{1,2},? \\d{4}\\b`, 'g'))].map((m) => m[0]);
  const bad = full.filter((d) => !STATEMENT_DATES.includes(d));
  let rest = text;
  for (const d of STATEMENT_DATES) rest = rest.split(d).join(' ');
  return [...bad, ...[...rest.matchAll(/\b(?:19|20)\d{2}\b/g)].map((m) => m[0])];
}
const guidanceNorm = (s: string) =>
  s.replace(/\s+/g, ' ').trim()
    .replace(/\b[0-9A-Fa-f]{8,}\b/g, '<hex>')
    .replace(/(?:\b[0-9A-F]{2}\b ){7}\b[0-9A-F]{2}\b/g, '<fingerprint>')
    .replace(/\b[0-9a-f]{6,}…/g, '<hex…>')
    .replace(/\b\d{8,}\b/g, '<num>')
    .replace(/\b6[34]-bit\b/g, '<6x>-bit');

test.describe('NIST / NSA guidance note (December 2026)', () => {
  const noteText = async (page: import('@playwright/test').Page) => {
    await page.goto('.');
    const note = page.locator('#guidance-dec-2026');
    await expect(note).toHaveCount(1);
    return (await note.evaluate((el) => el.textContent ?? '')).replace(/\s+/g, ' ');
  };

  test('(a) cites both official sources', async ({ page }) => {
    const t = await noteText(page);
    expect(t).toContain('NIST statement of 3 December 2026');
    expect(t).toContain('NSA release of 2 December 2026');
    const hrefs = await page.locator('#guidance-dec-2026 a').evaluateAll((as) => as.map((a) => a.getAttribute('href')));
    expect(hrefs).toEqual([NIST_URL, NSA_URL]);
    for (const h of hrefs) expect(h).not.toMatch(/utm_|opencryptology/);
  });

  test('(b) carries the classification', async ({ page }) => {
    expect(await noteText(page)).toContain('official guidance · revision published later in December');
  });

  test('(c) scope caveats: no IR 8547 amendment, no new deadline, NSS kept separate', async ({ page }) => {
    const t = await noteText(page);
    for (const s of ['aggressively accelerate', 'prioritizing high-risk and critical applications and systems', 'revised, more aggressive deprecation timeline', 'sets no dates', 'does not mention IR 8547', 'gives the dates that followed', 'no new deadline', 'National Security Systems', 'CNSA 2.0']) {
      expect(t).toContain(s);
    }
    expect(t).not.toMatch(/amend(s|ed|ing)? IR 8547/i);
    // NSA wording follows the advisory (CSA PP-26-4956), not the release headline.
    for (const s of ['Immediate Actions to Push Toward Post-Quantum', 'CSA PP-26-4956', 'planned, coordinated post-quantum transition', 'CNSA 2.0 as the post-quantum guidance specific to National Security Systems', 'sets no new deadline']) {
      expect(t).toContain(s);
    }
    expect(t).not.toMatch(/advises an immediate|immediate (CNSA 2\.0 )?transition|National Security Systems only/i);
  });

  test('(d) no break/insecure wording next to a standardized primitive', async ({ page }) => {
    const t = await noteText(page);
    for (const m of t.matchAll(/\b(broken|break|breaks|insecure)\b/gi)) {
      expect(STANDARDIZED.test(t.slice(Math.max(0, m.index! - 80), m.index! + 80))).toBe(false);
    }
  });

  test('extra: the note contains no date other than the two statement dates', async ({ page }) => {
    expect(extraDates(await noteText(page))).toEqual([]);
  });

  test('(e) lab outputs are unchanged apart from the note', async ({ page }) => {
    const baseline = JSON.parse(readGuidanceFile(guidanceJoin(GUIDANCE_DIR, 'claims-baseline.json'), 'utf8'));
    await page.goto('.');
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(800);
    const references = JSON.parse(readGuidanceFile(guidanceJoin(GUIDANCE_DIR, '..', 'src', 'reading.json'), 'utf8')) as {
      label: string; citation: string; doi: string; note: string;
    }[];
    const reading = page.locator('#further-reading');
    await expect(reading).toBeVisible();
    expect(await reading.evaluate(el => el.closest('main, details, [hidden]'))).toBeNull();
    await expect(reading.locator('li')).toHaveCount(references.length);
    for (const [i, reference] of references.entries()) {
      const item = reading.locator('li').nth(i);
      await expect(item.locator('a')).toHaveAttribute('href', `https://doi.org/${reference.doi}`);
      await expect(item.locator('a')).toHaveText(`doi:${reference.doi}`);
      expect((await item.innerText()).replace(/\s+/g, ' ').trim()).toBe(
        `${reference.label}. ${reference.citation} doi:${reference.doi}. ${reference.note}`.replace(/\s+/g, ' ').trim(),
      );
    }
    const policyHeading = page.locator('#curve-status-sources-title');
    await expect(policyHeading).toHaveText('Curve status sources');
    // Check the added copy and renamed heading, then compare the original copy.
    await reading.evaluate(el => el.remove());
    await page.locator('.related-demos').evaluate(el => el.remove());
    // The Challenge has its own spec. Leave out its callout, its strip entry and its panel.
    await expect(page.locator('#challenge h2').first()).toBeVisible();
    await page.evaluate(() => {
      document.querySelector('.exhibit-strip-item[href="#challenge"]')!.closest('li')!.remove();
      for (const added of document.querySelectorAll('.challenge-callout, #challenge')) added.remove();
    });
    await policyHeading.evaluate(el => { el.textContent = 'Further reading'; });
    const visible = String(await page.evaluate(`document.getElementById('guidance-dec-2026')?.remove(), document.getElementById('guidance-dec-30-2026')?.remove(), document.body.innerText`));
    const all = String(await page.evaluate(`document.body.textContent`));
    const sha = (s: string) => guidanceHash('sha256').update(guidanceNorm(s)).digest('hex');
    // Check the Q-Day copy explicitly. Keep the original whole-page snapshot for every other word.
    expect(all).toContain("Quantum computers already exist. Fault tolerance controls errors during a calculation. A CRQC also has the capacity and speed to break a deployed public-key system in practice. No one has publicly demonstrated that capability. Z is the assumed time to Q-Day, when that becomes possible. A hardware release date alone cannot tell us Z.");
    // X + Y > Z is a shortfall of the plan. Data sent today can expire in time even then, for example with X = 11, Y = 2 and Z = 12.
    expect(all).toContain('the last data you send under the old protection can be decrypted before it stops');
    expect(all).toContain('→ MIGRATION SCHEDULE SHORTFALL IN THIS SCENARIO');
    expect(all).not.toContain('YOUR DATA IS ALREADY AT RISK');
    const priorCopy = (text: string) => text
      .split('the last data you send under the old protection can be decrypted before it stops').join('data you send today is decrypted before it stops')
      .split('→ MIGRATION SCHEDULE SHORTFALL IN THIS SCENARIO').join('→ YOUR DATA IS ALREADY AT RISK')
      .split("Quantum computers already exist. Fault tolerance controls errors during a calculation. A CRQC also has the capacity and speed to break a deployed public-key system in practice. No one has publicly demonstrated that capability. Z is the assumed time to Q-Day, when that becomes possible. A hardware release date alone cannot tell us Z.").join("A quantum computer large and error-corrected enough to actually break real-world cryptography (e.g. factor an RSA-2048 key). None exists yet; Z is the estimated years until one does.");
    expect(sha(priorCopy(visible))).toBe(baseline.sha256);
    // The static fallback has its own check below. Keep the pre-fallback
    // snapshot comparison for the rest of the document, including hidden text.
    const textWithPriorFallback = all
      .replace('→ migration schedule shortfall in this scenario', '→ your data is already at risk')
      .replace('Z = assumed years until a cryptographically relevant quantum computer.<br>', 'Z = years until a cryptographically-relevant quantum computer.<br>')
      .replace(/\n +Exposure would require an adversary to retain the ciphertext, recover its session keys and recover the data while it still needs confidentiality\.<br>/, '');
    expect(sha(priorCopy(textWithPriorFallback))).toBe(baseline.textContentSha256);
  });

  test('(g) the 30 December note gives the published dates and cites both sources', async ({ page }) => {
    await page.goto('.');
    const added = page.locator('#guidance-dec-30-2026');
    await expect(added).toHaveCount(1);
    const t = (await added.evaluate((el) => el.textContent ?? '')).replace(/\s+/g, ' ');
    // Expected facts written out from csrc.nist.gov/projects/crypto-transitions (updated 30 December 2026)
    // and the joint statement at nist.gov/news-events/news/2026/12 of the same date.
    for (const s of ['supersede the transition guidelines in SP 800-131A and IR 8547', 'smaller than 384 bits, including P-256 and Ed25519, are deprecated now and disallowed after 2027', 'RSA, P-384 and P-521 are deprecated after 2028', 'generally after 2032', 'DSA, deprecated Diffie–Hellman groups and pairing-based cryptography', 'mitigated immediately']) {
      expect(t).toContain(s);
    }
    expect(t).not.toMatch(/\b2030\b|\b2035\b/);
    const hrefs = await added.locator('a').evaluateAll((as) => as.map((a) => a.getAttribute('href')));
    expect(hrefs).toEqual(['https://csrc.nist.gov/projects/crypto-transitions', 'https://www.nist.gov/news-events/news/2026/12/usg-follow-joint-statement-post-quantum-cryptography']);
  });

  test('(f) README carries the same citations, label and caveats', () => {
    const readme = readGuidanceFile(guidanceJoin(GUIDANCE_DIR, '..', 'README.md'), 'utf8');
    const start = readme.indexOf('## Official guidance — 3 December 2026');
    expect(start).toBeGreaterThan(-1);
    const section = readme.slice(start, readme.indexOf('\n## ', start + 5));
    expect(section).toContain(`(${NIST_URL})`);
    expect(section).toContain(`(${NSA_URL})`);
    expect(section).toContain('Official guidance · revision published later in December');
    expect(section).toContain('does not mention IR 8547');
    expect(extraDates(section.replace('## Official guidance — 3 December 2026', ''))).toEqual([]);
    // NSA wording follows the advisory (CSA PP-26-4956), not the release headline.
    for (const s of ['*Immediate Actions to Push Toward Post-Quantum*', 'CSA PP-26-4956', 'planned, coordinated post-quantum transition', 'CNSA 2.0 as the post-quantum guidance specific to National Security Systems', 'sets no new deadline']) {
      expect(section).toContain(s);
    }
    expect(section).not.toMatch(/advises an immediate|immediate (CNSA 2\.0 )?transition|National Security Systems only/i);
  });
});

test('the served calculator fallback describes a schedule shortfall and its exposure conditions', async ({ request }) => {
  const response = await request.get('./');
  expect(response.ok()).toBe(true);
  const html = await response.text();
  const fallback = html.match(/<noscript>([\s\S]*?)<\/noscript>/)?.[1];
  expect(fallback).toBeDefined();
  expect(fallback).toContain('migration schedule shortfall in this scenario');
  expect(fallback).toContain('retain the ciphertext');
  expect(fallback).not.toContain('your data is already at risk');
});
