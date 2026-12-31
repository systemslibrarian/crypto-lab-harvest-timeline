import './style.css';
import { curveStatusMarkup, initCurveStatus } from './curve-status.ts';
import { esc } from './escape.ts';
import {
  CURRENT_YEAR,
  SURVEY_YEAR,
  ALGORITHM_SECURITY,
  DATA_TYPES,
  CRQC_SCENARIOS,
  assessRisk,
  computeExposureCurve,
  formatYears,
} from './risk-engine.ts';
import {
  PRESET_ORGANIZATIONS,
  analyzeOrganization,
  whatIfMigrationDelay,
} from './scenarios.ts';
import { exposureAnchors, exposureModifier } from './risk-engine.ts';
import {
  attackRecord,
  factorPollardRho,
  generateToyRsaKey,
  migrateToLocalAes,
  protectWithRsaKem,
  type AttackOutcome,
  type FactorResult,
  type ProtectedItem,
  type ToyRsaKey,
} from './rekey.ts';

// ─── helpers ─────────────────────────────────────────────────────────────────

/**
 * Escape a value for either an HTML text position or a quoted attribute value.
 *
 * `"` and `'` are here because most of this file's 36 call sites interpolate
 * into `attr="..."`, where escaping only `&`, `<` and `>` lets a value close
 * the attribute and add its own. The order matters: `&` first, or the entities
 * the later replacements introduce get escaped again.
 *
 * Neither quote changes what a reader sees -- `&quot;` and `&#39;` render as
 * `"` and `'` -- so this is the same page with the hole closed.
 */


/**
 * Build <optgroup>-grouped <option> HTML for the algorithm catalog, split into
 * Broken (Shor-vulnerable) / Partial (Grover-affected) / Quantum-safe (NIST PQC).
 * The whole point of the tool is the contrast between these buckets — make it
 * visible in the picker.
 */
function buildAlgoOptgroups(): string {
  const eligible = ALGORITHM_SECURITY.filter(a => a.purpose === 'confidentiality');
  const broken  = eligible.filter(a => a.broken);
  const partial = eligible.filter(a => !a.broken && !a.longTermSafe);
  const safe    = eligible.filter(a => !a.broken && a.longTermSafe);

  const opts = (algs: typeof ALGORITHM_SECURITY): string =>
    algs.map(a => `<option value="${esc(a.algorithm)}">${esc(a.algorithm)}</option>`).join('');

  return [
    broken.length  ? `<optgroup label="⚠ Broken by Shor (urgent migration)">${opts(broken)}</optgroup>`  : '',
    partial.length ? `<optgroup label="~ Partially affected by Grover">${opts(partial)}</optgroup>`      : '',
    safe.length    ? `<optgroup label="✓ Quantum-safe (NIST PQC)">${opts(safe)}</optgroup>`              : '',
  ].join('');
}

/**
 * The CRQC scenario picker, shared by exhibits 1, 2 and 4.
 *
 * `median` is marked selected explicitly. It used to be built without a
 * `selected` attribute anywhere, so every one of these three menus opened on
 * whatever `CRQC_SCENARIOS[0]` happens to be — `aggressive`, a CRQC in seven
 * years — while every other statement of intent in this file said median:
 * each `update()` falls back to `CRQC_SCENARIOS[1]`, exhibit 5's Mosca check is
 * hardcoded to `CRQC_SCENARIOS[1]`, and exhibit 1's Reset button sets
 * `median` by name. So the page loaded on the most alarming projection it
 * models without the reader choosing it, exhibits 1 and 5 disagreed at first
 * paint, and "Reset to defaults" moved the verdict rather than restoring it.
 *
 * For a page whose README is largely about not overstating what the GRI survey
 * supports, opening on the optimistic-reading extrapolation was the wrong
 * default to have arrived at by accident.
 */
function buildScenarioOptions(): string {
  return CRQC_SCENARIOS.map(
    (s) => `<option value="${esc(s.label)}"${s.label === 'median' ? ' selected' : ''}>${esc(s.label.charAt(0).toUpperCase() + s.label.slice(1))} (~${CURRENT_YEAR + s.yearsFromNow})</option>`
  ).join('');
}

function riskIcon(level: string): string {
  const icons: Record<string, string> = {
    critical: '🔴', high: '🟠', medium: '🟡', low: '🟢', none: '✅',
  };
  return icons[level] ?? '⚪';
}

function actionLabel(action: string): string {
  const labels: Record<string, string> = {
    emergency_migration: 'EMERGENCY MIGRATE',
    urgent_migration:    'URGENT MIGRATE',
    plan_migration:      'Plan Migration',
    monitor:             'Monitor',
  };
  return labels[action] ?? action;
}

// ─── exhibit strip (jump menu) ────────────────────────────────────────────────

function initExhibitNav(): void {
  const nav = document.getElementById('exhibit-nav');
  if (!nav) return;
  const links = Array.from(nav.querySelectorAll<HTMLAnchorElement>('a[data-target]'));
  const sections = links
    .map(l => document.getElementById(l.dataset.target ?? ''))
    .filter((el): el is HTMLElement => el !== null);

  if (sections.length === 0 || typeof IntersectionObserver === 'undefined') return;

  function setActive(id: string): void {
    for (const l of links) {
      if (l.dataset.target === id) l.setAttribute('aria-current', 'true');
      else l.removeAttribute('aria-current');
    }
  }

  // Track the section closest to the top of the viewport
  const observer = new IntersectionObserver(
    (entries) => {
      const visible = entries
        .filter(e => e.isIntersecting)
        .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
      if (visible[0]) setActive(visible[0].target.id);
    },
    { rootMargin: '-120px 0px -55% 0px', threshold: 0 },
  );

  sections.forEach(s => observer.observe(s));
  setActive(sections[0].id);
}

// ─── Jargon glosses ──────────────────────────────────────────────────────────
//
// The tool renders verdicts using load-bearing terms — CRQC, Shor, Grover — that
// a newcomer has never met. A one-line, hover/focus-expandable gloss on each
// closes the causal gap ("why is RSA broken?") without a wall of prose. Rendered
// as a native <abbr>-style trigger with a popover: keyboard-focusable (tabindex),
// screen-reader-labelled (aria-describedby → the gloss text), and it links out to
// the dedicated Shor/Grover demos for the full mechanism.

interface Gloss {
  term: string;
  full: string;
  body: string;
  href?: string;
  hrefLabel?: string;
}

const GLOSSES: Record<string, Gloss> = {
  crqc: {
    term: 'CRQC',
    full: 'Cryptographically-Relevant Quantum Computer',
    body:
      'Quantum computers already exist. Fault tolerance controls errors during a calculation. ' +
      'A CRQC also has the capacity and speed to break a deployed public-key system in practice. ' +
      'No one has publicly demonstrated that capability. Z is the assumed time to Q-Day, ' +
      'when that becomes possible. A hardware release date alone cannot tell us Z.',
  },
  shor: {
    term: "Shor's algorithm",
    full: "Shor's algorithm (1994)",
    body:
      "A quantum algorithm that factors large integers and solves discrete logarithms in " +
      'polynomial time. That is exactly the hard problem RSA, Diffie-Hellman and elliptic-curve ' +
      'keys rely on — so a CRQC running Shor recovers the private key outright. This is why ' +
      'those algorithms are marked BROKEN, not merely weakened.',
    href: 'https://systemslibrarian.github.io/crypto-lab-shor/',
    hrefLabel: 'See Shor in action',
  },
  grover: {
    term: "Grover's algorithm",
    full: "Grover's algorithm (1996)",
    body:
      'An ideal quantum search uses about √N sequential queries instead of N, giving ' +
      '2^64 queries for AES-128 and 2^128 for AES-256 in the abstract model. ' +
      'Real quantum hardware and parallel attack costs matter: NIST says AES-128 ' +
      'may continue and this query count is not a practical break.',
    href: 'https://systemslibrarian.github.io/crypto-lab-grover/',
    hrefLabel: 'See Grover in action',
  },
};

let glossSeq = 0;

/** Render an inline, hover/focus-expandable gloss trigger for a jargon term. */
function gloss(key: keyof typeof GLOSSES, display?: string): string {
  const g = GLOSSES[key];
  if (!g) return esc(display ?? String(key));
  const id = `gloss-${key}-${glossSeq++}`;
  const link = g.href
    ? `<br><a class="gloss-link" href="${esc(g.href)}" target="_blank" rel="noopener">${esc(g.hrefLabel ?? 'Learn more')} →</a>`
    : '';
  // The trigger is a focusable, generic span (NOT role=button) so the popover's
  // "Learn more" link can live inside without a nested-interactive violation. The
  // gloss text is exposed to AT via aria-description on the term itself; the popover
  // is a supplementary role=note revealed on hover/focus for sighted users.
  const linkNote = g.href ? ` ${g.hrefLabel ?? ''}: ${g.href}` : '';
  return `<span class="gloss" tabindex="0" aria-description="${esc(g.full)}. ${esc(g.body)}${esc(linkNote)}">${esc(display ?? g.term)}<span class="gloss-pop" id="${id}" role="note"><strong>${esc(g.full)}</strong><br>${esc(g.body)}${link}</span></span>`;
}

// ─── HIGH: "How the harvest works" mini-timeline ─────────────────────────────
//
// The timeline illustrates the conditions for retrospective exposure and
// shows how X, Y and Z affect migration planning.

function renderHarvestTimeline(): string {
  return `
<section class="harvest-explainer" id="harvest-explainer" aria-labelledby="harvest-explainer-h">
  <h2 id="harvest-explainer-h">How "harvest now, decrypt later" actually works</h2>
  <p class="harvest-lede">
    An adversary can copy encrypted traffic <em>today</em> and keep it for later.
    This illustration assumes the chosen protection prevents decryption at collection time.
    It explores a future ${gloss('crqc')} scenario; it does not assess current weaknesses in every algorithm.
  </p>
  <ol class="harvest-steps" role="list">
    <li class="harvest-step step-harvest" role="listitem">
      <span class="harvest-step-icon" aria-hidden="true">📥</span>
      <span class="harvest-step-year">Today · ${CURRENT_YEAR}</span>
      <h3 class="harvest-step-title">1 · Harvest</h3>
      <p class="harvest-step-body">
        An adversary copies your <strong>ciphertext</strong> off the wire or a breached backup.
        This scenario assumes they cannot read it yet. They keep the bytes. Your data must stay secret for
        <span class="hl-x">X years</span>.
      </p>
    </li>
    <li class="harvest-step step-store" role="listitem">
      <span class="harvest-step-icon" aria-hidden="true">🗄️</span>
      <span class="harvest-step-year">${CURRENT_YEAR}–${CURRENT_YEAR + 12}…</span>
      <h3 class="harvest-step-title">2 · Store &amp; wait</h3>
      <p class="harvest-step-body">
        The captured ciphertext sits in a vault for years. Meanwhile you may still be
        <span class="hl-y">migrating (Y years)</span> to quantum-safe crypto — every asset not yet
        migrated keeps piling into that vault.
      </p>
    </li>
    <li class="harvest-step step-decrypt" role="listitem">
      <span class="harvest-step-icon" aria-hidden="true">🔓</span>
      <span class="harvest-step-year">CRQC · <span class="hl-z">Z years</span></span>
      <h3 class="harvest-step-title">3 · Decrypt</h3>
      <p class="harvest-step-body">
        A ${gloss('crqc')} arrives and runs ${gloss('shor')} on recorded RSA or ECDH
        public values, recovers the data-encryption key, then reads the stored ciphertext.
        A recorded ciphertext protected only by AES-256 has no such public-key shortcut.
      </p>
    </li>
  </ol>
  <p class="harvest-payoff">
    So if shelf-life <span class="hl-x">X</span> + migration <span class="hl-y">Y</span> outruns the
    CRQC clock <span class="hl-z">Z</span>, the last data you send under the old protection can be decrypted before it stops
    being sensitive. That inequality — <strong>X + Y &gt; Z</strong> — is what the calculator below resolves.
  </p>
</section>`;
}

// ─── Exhibit 1: Personal Risk Calculator ─────────────────────────────────────

interface QuickScenario {
  id: string;
  label: string;
  hint: string;
  dt: string;
  algo: string;
  x: number;
  y: number;
  z: 'aggressive' | 'median' | 'pessimistic' | 'ultra-pessimistic';
}

const QUICK_SCENARIOS: QuickScenario[] = [
  { id: 'medical-rsa',    label: 'Medical · RSA-2048',    hint: 'EHR encrypted with legacy RSA', dt: 'Medical records',        algo: 'RSA-2048',          x: 30, y: 5,  z: 'median' },
  { id: 'genomic-rsa',    label: 'Genomic · RSA-4096',    hint: '100-year sensitivity horizon',  dt: 'Genetic/genomic data',   algo: 'RSA-4096',          x: 80, y: 8,  z: 'median' },
  { id: 'classified-ec',  label: 'Classified · ECDH',     hint: 'Classical key establishment for sensitive traffic', dt: 'Classified government', algo: 'ECDH + AES-256', x: 50, y: 15, z: 'median' },
  { id: 'finance-ecdh',   label: 'Financial · ECDH',      hint: 'Banking traffic in transit',    dt: 'Financial transactions', algo: 'ECDH + AES-256',    x: 10, y: 10, z: 'median' },
  { id: 'pii-mlkem',      label: 'PII · ML-KEM-768',      hint: 'Quantum-safe baseline',         dt: 'Personal data (PII)',    algo: 'ML-KEM-768',        x: 10, y: 2,  z: 'median' },
];

function renderExhibit1(): string {
  const dataTypeOptions = DATA_TYPES.map(
    (dt) => `<option value="${esc(dt.name)}">${esc(dt.name)} (${dt.typicalLifetimeMin}–${dt.typicalLifetimeMax}y)</option>`
  ).join('');

  const algoOptions = buildAlgoOptgroups();

  const scenarioOptions = buildScenarioOptions();

  return `
<div class="exhibit" id="exhibit-1">
  <div class="exhibit-header">
    <span class="exhibit-number">EXHIBIT 1</span>
    <h3>Personal Risk Calculator — Mosca Inequality for Your Data</h3>
  </div>
  <div class="exhibit-body">
    <aside class="card" id="risk-boundary" role="note">
      <strong>Two quantum risks, two jobs:</strong> recorded ciphertext protected by a vulnerable
      key exchange or key transport can be read later; a vulnerable signing key can let an
      attacker forge future signatures, but breaking it alone cannot decrypt stored data.
      This calculator accepts only confidentiality paths. Signature migration still matters,
      especially for long-lived firmware and trust anchors.
      <a href="https://csrc.nist.gov/pubs/ir/8547/final" target="_blank" rel="noopener">NIST IR 8547, final report (27 October 2026), §§3–3.1.3</a>.
    </aside>
    <div class="quick-scenarios" role="group" aria-label="Quick scenarios">
      <span class="quick-label">Try:</span>
      ${QUICK_SCENARIOS.map(s => `
        <button type="button" class="chip" data-preset="${esc(s.id)}" title="${esc(s.hint)}" aria-pressed="false">
          ${esc(s.label)}
        </button>`).join('')}
    </div>
    <div class="calc-grid">
      <div class="calc-inputs">
        <div class="field-group">
          <label class="field-label" for="e1-datatype">Data Type</label>
          <select id="e1-datatype">${dataTypeOptions}</select>
          <span class="field-sublabel" id="e1-lifetime-hint"></span>
        </div>
        <div class="field-group">
          <label class="field-label" for="e1-algo">Current confidentiality algorithm / key establishment</label>
          <select id="e1-algo">${algoOptions}</select>
          <div class="algo-status" id="e1-algo-status" role="status" aria-live="polite"></div>
        </div>
        <div class="field-group">
          <label class="field-label" for="e1-x">Data Lifetime X = <span id="e1-x-label" aria-hidden="true"></span></label>
          <div class="range-row">
            <input type="range" id="e1-x" min="0" max="100" step="1" value="30"
              aria-valuemin="0" aria-valuemax="100" aria-valuenow="30" aria-valuetext="30 years"
              aria-describedby="e1-x-val" />
            <span class="range-value" id="e1-x-val" aria-live="polite">30 yrs</span>
          </div>
        </div>
        <div class="field-group">
          <label class="field-label" for="e1-y">Migration Time Y = <span id="e1-y-label" aria-hidden="true"></span></label>
          <div class="range-row">
            <input type="range" id="e1-y" min="1" max="20" step="1" value="5"
              aria-valuemin="1" aria-valuemax="20" aria-valuenow="5" aria-valuetext="5 years"
              aria-describedby="e1-y-val" />
            <span class="range-value" id="e1-y-val" aria-live="polite">5 yrs</span>
          </div>
        </div>
        <div class="field-group">
          <label class="field-label" for="e1-scenario">CRQC Arrival Scenario (Z)</label>
          <select id="e1-scenario">${scenarioOptions}</select>
          <span class="field-sublabel" id="e1-scenario-hint"></span>
        </div>
      </div>
      <!-- role="status" is load-bearing, not decoration. aria-label is
           PROHIBITED on a role-less div: the name is silently discarded, and
           axe files that under "incomplete" rather than "violations", so a gate
           that only asserts violations never sees it. status is also the correct
           role for what this already declared with aria-live="polite" - a polite
           live region that re-narrates the verdict on every slider move - and it
           accepts an accessible name. -->
      <div class="mosca-result" id="e1-result" role="status" aria-live="polite" aria-label="Mosca inequality risk result">
        <!-- filled dynamically -->
      </div>
    </div>
    <div class="exhibit-toolbar">
      <button class="toolbar-btn" id="e1-share" type="button" aria-label="Copy share link: a shareable URL for this scenario">
        <span aria-hidden="true">🔗</span> <span class="btn-label">Copy share link</span>
      </button>
      <button class="toolbar-btn" id="e1-reset" type="button" aria-label="Reset calculator to defaults">
        <span aria-hidden="true">↺</span> Reset
      </button>
    </div>
  </div>
</div>`;
}

function initExhibit1(): void {
  const dtSel  = document.getElementById('e1-datatype') as HTMLSelectElement;
  const algoSel = document.getElementById('e1-algo')    as HTMLSelectElement;
  const xRange  = document.getElementById('e1-x')       as HTMLInputElement;
  const yRange  = document.getElementById('e1-y')       as HTMLInputElement;
  const scenSel = document.getElementById('e1-scenario') as HTMLSelectElement;
  const shareBtn = document.getElementById('e1-share')  as HTMLButtonElement;
  const resetBtn = document.getElementById('e1-reset')  as HTMLButtonElement;

  // ── URL state: dt, algo, x, y, z ─────────────────────────────────────────
  const params = new URLSearchParams(window.location.search);
  const findOption = (sel: HTMLSelectElement, value: string | null): boolean => {
    if (!value) return false;
    const match = Array.from(sel.options).find(
      (o) => o.value.toLowerCase() === value.toLowerCase(),
    );
    if (match) { sel.value = match.value; return true; }
    return false;
  };
  findOption(dtSel, params.get('dt'));
  findOption(algoSel, params.get('algo'));
  findOption(scenSel, params.get('z'));
  const urlX = parseInt(params.get('x') ?? '');
  if (Number.isFinite(urlX) && urlX >= 0 && urlX <= 100) xRange.value = String(urlX);
  const urlY = parseInt(params.get('y') ?? '');
  if (Number.isFinite(urlY) && urlY >= 1 && urlY <= 20) yRange.value = String(urlY);

  function syncURL(): void {
    const p = new URLSearchParams();
    p.set('dt',   dtSel.value);
    p.set('algo', algoSel.value);
    p.set('x',    xRange.value);
    p.set('y',    yRange.value);
    p.set('z',    scenSel.value);
    const next = `${window.location.pathname}?${p.toString()}${window.location.hash}`;
    window.history.replaceState(null, '', next);
  }

  function update(): void {
    const xVal = parseInt(xRange.value);
    const yVal = parseInt(yRange.value);
    const scenario = CRQC_SCENARIOS.find(s => s.label === scenSel.value) ?? CRQC_SCENARIOS[1];
    const algoName = algoSel.value;

    // Update value displays + ARIA attributes
    (document.getElementById('e1-x-val') as HTMLElement).textContent = `${xVal} yrs`;
    (document.getElementById('e1-y-val') as HTMLElement).textContent = `${yVal} yrs`;
    xRange.setAttribute('aria-valuenow', String(xVal));
    xRange.setAttribute('aria-valuetext', `${xVal} years`);
    yRange.setAttribute('aria-valuenow', String(yVal));
    yRange.setAttribute('aria-valuetext', `${yVal} years`);

    // Update data type hint
    const dt = DATA_TYPES.find(d => d.name === dtSel.value);
    if (dt) {
      (document.getElementById('e1-lifetime-hint') as HTMLElement).textContent =
        `Typical: ${dt.typicalLifetimeMin}–${dt.typicalLifetimeMax} years — ${dt.regulatoryBasis}`;
    }

    // Update X label
    (document.getElementById('e1-x-label') as HTMLElement).textContent = `${xVal} years`;
    (document.getElementById('e1-y-label') as HTMLElement).textContent = `${yVal} years`;

    // Update algo status
    const algInfo = ALGORITHM_SECURITY.find(a => a.algorithm === algoName);
    const statusEl = document.getElementById('e1-algo-status') as HTMLElement;
    if (algInfo) {
      // The status badge is the first place a learner meets "Shor"/"Grover" as a
      // load-bearing verdict, so gloss the mechanism inline (hover/focus popover).
      if (algInfo.broken) {
        statusEl.className = 'algo-status broken';
        statusEl.innerHTML = `⚠ BROKEN by ${gloss('shor')}: ${esc(algInfo.notes)}`;
      } else if (algoName === 'AES-128') {
        statusEl.className = 'algo-status safe';
        statusEl.innerHTML = `✓ CURRENTLY PERMITTED (idealized ${gloss('grover')} speedup): ${esc(algInfo.notes)}`;
      } else if (algInfo.longTermSafe) {
        statusEl.className = 'algo-status safe';
        const g = algInfo.quantumStrength < algInfo.classicalStrength ? ` (weathers ${gloss('grover')})` : '';
        statusEl.innerHTML = `✓ QUANTUM-SAFE${g}: ${esc(algInfo.notes)}`;
      } else {
        statusEl.className = 'algo-status partial';
        statusEl.innerHTML = `~ PARTIAL — weakened by ${gloss('grover')}: ${esc(algInfo.notes)}`;
      }
    }

    // Update scenario hint
    (document.getElementById('e1-scenario-hint') as HTMLElement).textContent =
      `Z = ${scenario.yearsFromNow}y (${CURRENT_YEAR + scenario.yearsFromNow}) — ${scenario.citation}`;

    // Compute and render result
    const result = assessRisk(algoName, algoName, xVal, yVal, scenario);
    const resultEl = document.getElementById('e1-result') as HTMLElement;

    const X = result.moscaInequality.X;
    const Y = result.moscaInequality.Y;
    const Z = result.moscaInequality.Z;
    const inequalityCrossed = result.moscaInequality.exposed;
    const noModeledDecryption = result.riskLevel === 'none';
    const exposed = inequalityCrossed && !noModeledDecryption;
    const margin = result.moscaInequality.marginYears;
    const boundary = margin === 0;
    const maxBar = Math.max(X + Y, Z, 1) * 1.1;
    const pctXY = Math.min(100, ((X + Y) / maxBar) * 100);
    const pctX  = Math.min(100, (X / maxBar) * 100);
    const pctY  = Math.min(100, (Y / maxBar) * 100);
    const pctZ  = Math.min(100, (Z / maxBar) * 100);
    const pctXYsafe = Math.max(pctXY, 0.01);

    // LOW: a live plain-English sentence that re-narrates cause-and-effect on
    // every slider move — the primary, human-readable output above the algebra.
    const dtName = dt ? esc(dt.name) : 'This data';
    const plainSentence = noModeledDecryption
      ? `Your <strong>${dtName}</strong> must stay secret for <span class="hl-x">${X} yrs</span>; ` +
        `migration takes <span class="hl-y">${Y} yrs</span>; the model assumes a CRQC in ` +
        `<span class="hl-z">${Z} yrs</span> (${CURRENT_YEAR + Z}). ` +
        `The timing comparison <strong>${X} + ${Y} ${inequalityCrossed ? '&gt;' : boundary ? '=' : '&lt;'} ${Z}</strong> ` +
        `does not by itself establish decryption risk for ${esc(algoName)}.`
      : exposed
      ? `Your <strong>${dtName}</strong> must stay secret for <span class="hl-x">${X} yrs</span>; ` +
        `you need <span class="hl-y">${Y} yrs</span> to migrate; the ` +
        `model assumes a <span class="gloss-inline">CRQC</span> arrives in <span class="hl-z">${Z} yrs</span> (${CURRENT_YEAR + Z}) — ` +
        `so <strong>${X} + ${Y} = ${X + Y} &gt; ${Z}</strong>, giving a planning shortfall of <strong>${formatYears(-margin)}</strong>.`
      : boundary
        ? `Your <strong>${dtName}</strong> must stay secret for <span class="hl-x">${X} yrs</span>; ` +
          `you need <span class="hl-y">${Y} yrs</span> to migrate; the model assumes a ` +
          `<span class="gloss-inline">CRQC</span> in <span class="hl-z">${Z} yrs</span> (${CURRENT_YEAR + Z}) — ` +
          `<strong>${X} + ${Y} = ${Z}</strong>: at the planning boundary, with no spare time; strict exposure is not established.`
      : `Your <strong>${dtName}</strong> must stay secret for <span class="hl-x">${X} yrs</span>; ` +
        `you finish migrating in <span class="hl-y">${Y} yrs</span>; the model assumes a ` +
        `<span class="gloss-inline">CRQC</span> arrives in <span class="hl-z">${Z} yrs</span> (${CURRENT_YEAR + Z}) — ` +
        `so <strong>${X} + ${Y} = ${X + Y} ≤ ${Z}</strong>, with <strong>${formatYears(margin)}</strong> of margin to spare.`;

    resultEl.innerHTML = `
      <p class="plain-sentence ${exposed ? 'exposed' : 'safe'}">${plainSentence}</p>
      <div class="mosca-vars">
        <div class="row"><span class="label">X (data lifetime)</span><span class="value" style="color:var(--color-lifetime)">${X} years</span></div>
        <div class="row"><span class="label">Y (migration time)</span><span class="value" style="color:var(--color-migration)">${Y} years</span></div>
        <div class="row"><span class="label">Z (CRQC arrival)</span><span class="value" style="color:var(--color-crqc)">${Z} years (${CURRENT_YEAR + Z})</span></div>
        <div class="row"><span class="label">X + Y</span><span class="value">${X + Y} years ${inequalityCrossed ? '&gt;' : boundary ? '=' : '&lt;'} Z = ${Z}</span></div>
        <div class="row"><span class="label">${noModeledDecryption ? 'Decryption exposure' : 'Planning margin'}</span><span class="value" style="color:${exposed ? 'var(--color-critical)' : 'var(--color-safe)'}">${noModeledDecryption ? 'Not established by this timing' : `${exposed ? '−' : '+'}${formatYears(Math.abs(margin))}`}</span></div>
      </div>
      <div class="mosca-bar-container" role="img"
           aria-label="X+Y of ${X + Y} years versus CRQC arrival in ${Z} years — ${noModeledDecryption ? 'timing does not establish decryption exposure for this choice' : exposed ? 'planning shortfall of ' + formatYears(-margin) : boundary ? 'at the planning boundary with no spare time; strict exposure is not established' : 'positive margin of ' + formatYears(margin)}">
        <div class="mosca-bar-xy" style="width:${pctXYsafe}%;">
          <div class="seg-x" style="width:${(pctX / pctXYsafe) * 100}%;" title="X = ${X} years (data lifetime)"></div>
          <div class="seg-y" style="width:${(pctY / pctXYsafe) * 100}%;" title="Y = ${Y} years (migration time)"></div>
        </div>
        <span class="mosca-bar-label label-top" style="left:${pctXYsafe}%;">X+Y = ${X + Y}y</span>
        <div class="mosca-bar-z" style="width:${pctZ}%;"></div>
        <span class="mosca-bar-label label-bottom" style="left:${Math.max(pctZ, 6)}%;">Z = ${Z}y (${CURRENT_YEAR + Z})</span>
        <div class="mosca-bar-axis"></div>
      </div>
      <div class="result-verdict ${result.riskLevel}">
        <div class="verdict-level">${riskIcon(result.riskLevel)} RISK: ${result.riskLevel.toUpperCase()}</div>
        <div class="verdict-detail">
          ${noModeledDecryption
            ? X === 0
              ? 'A zero-year confidentiality lifetime leaves no sensitive interval after encryption.'
              : algoName === 'AES-128'
              ? 'NIST currently permits AES-128. The idealized Grover query bound is not a measured or forecast decryption attack; this CRQC arrival clock alone does not justify replacing AES-128.'
              : 'The chosen protection does not have a modeled retrospective decryption break from this CRQC arrival clock. Keep monitoring its assumptions and implementation.'
            : exposed
            ? `Data encrypted today stays sensitive for <strong>${X} years</strong>. <br>
               You need <strong>${Y} years</strong> to migrate. <br>
               Modelled CRQC arrival in <strong>${Z} years</strong> (${CURRENT_YEAR + Z}). <br>
               For a record encrypted today, the potential decryption window while it still requires secrecy is <strong>${formatYears(result.exposureWindow.duration)}</strong>.`
            : boundary
              ? 'At the planning boundary: no spare time. Strict exposure is not established; this is not a safety guarantee.'
            : `Margin of <strong>${formatYears(margin)}</strong> before CRQC threat arrives. <br>
               Data lifetime + migration completed before the assumed CRQC.`}
        </div>
      </div>
      <div class="recommendation">
        <strong>Model recommendation:</strong> ${esc(result.recommendation)}
        <p class="model-guidance">This result describes the selected timing scenario. A low or zero modeled exposure does not establish current algorithm security or postpone <a href="#guidance-dec-2026">applicable official migration guidance</a>.</p>
      </div>`;

    syncURL();
  }

  // A preset chip stays highlighted only while every input still matches it.
  // The moment the user touches any control by hand, the inputs have diverged
  // from the preset, so clear the active chip to avoid a misleading highlight.
  function clearActiveChips(): void {
    document.querySelectorAll('#exhibit-1 .chip[data-preset]').forEach(b => {
      b.classList.remove('active');
      b.setAttribute('aria-pressed', 'false');
    });
  }

  // Sync data type → X slider default (unless URL already pinned X)
  dtSel.addEventListener('change', () => {
    clearActiveChips();
    const dt = DATA_TYPES.find(d => d.name === dtSel.value);
    if (dt) {
      xRange.value = String(Math.round((dt.typicalLifetimeMin + dt.typicalLifetimeMax) / 2));
    }
    update();
  });

  const onManualEdit = (): void => { clearActiveChips(); update(); };
  algoSel.addEventListener('change', onManualEdit);
  xRange.addEventListener('input', onManualEdit);
  yRange.addEventListener('input', onManualEdit);
  scenSel.addEventListener('change', onManualEdit);

  shareBtn.addEventListener('click', async () => {
    syncURL();
    const url = window.location.href;
    let copied = false;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(url);
        copied = true;
      }
    } catch { /* fall through to manual prompt */ }
    const lbl = shareBtn.querySelector('.btn-label') as HTMLElement | null;
    if (copied && lbl) {
      const orig = lbl.textContent;
      lbl.textContent = 'Copied!';
      shareBtn.classList.add('copied');
      setTimeout(() => {
        lbl.textContent = orig ?? 'Copy share link';
        shareBtn.classList.remove('copied');
      }, 1800);
    } else {
      window.prompt('Copy this URL:', url);
    }
  });

  resetBtn.addEventListener('click', () => {
    clearActiveChips();
    dtSel.selectedIndex = 0;
    algoSel.selectedIndex = 0;
    scenSel.value = 'median';
    const dt = DATA_TYPES.find(d => d.name === dtSel.value);
    xRange.value = dt ? String(Math.round((dt.typicalLifetimeMin + dt.typicalLifetimeMax) / 2)) : '30';
    yRange.value = '5';
    update();
  });

  // Quick-scenario chips: one-click presets that hydrate all five inputs
  document.querySelectorAll('#exhibit-1 .chip[data-preset]').forEach(btn => {
    btn.addEventListener('click', () => {
      const id = (btn as HTMLElement).dataset.preset;
      const preset = QUICK_SCENARIOS.find(p => p.id === id);
      if (!preset) return;
      const dtOpt = Array.from(dtSel.options).find(o => o.value === preset.dt);
      if (dtOpt) dtSel.value = dtOpt.value;
      const algoOpt = Array.from(algoSel.options).find(o => o.value === preset.algo);
      if (algoOpt) algoSel.value = algoOpt.value;
      xRange.value = String(preset.x);
      yRange.value = String(preset.y);
      scenSel.value = preset.z;
      document.querySelectorAll('#exhibit-1 .chip[data-preset]').forEach(b => {
        b.classList.remove('active');
        b.setAttribute('aria-pressed', 'false');
      });
      btn.classList.add('active');
      btn.setAttribute('aria-pressed', 'true');
      update();
    });
  });

  update();
}

// ─── Exhibit 2: Organization Risk Profile ────────────────────────────────────

function renderExhibit2(): string {
  const orgOptions = PRESET_ORGANIZATIONS.map(
    (o, i) => `<option value="${i}">${esc(o.name)}</option>`
  ).join('');

  const scenarioOptions = buildScenarioOptions();

  return `
<div class="exhibit" id="exhibit-2">
  <div class="exhibit-header">
    <span class="exhibit-number">EXHIBIT 2</span>
    <h3>Organization Risk Profile — Multi-Asset Mosca Analysis</h3>
  </div>
  <div class="exhibit-body">
    <p class="small-note">These illustrative profiles specify the mechanism protecting each asset's confidentiality. Their certificate and code-signing keys require a separate authenticity migration; a signature does not encrypt these TB of data.</p>
    <div class="org-controls">
      <div class="field-group">
        <label class="field-label" for="e2-org">Organization Profile</label>
        <select id="e2-org">${orgOptions}</select>
      </div>
      <div class="field-group">
        <label class="field-label" for="e2-scenario">CRQC Scenario</label>
        <select id="e2-scenario">${scenarioOptions}</select>
      </div>
    </div>
    <div id="e2-content" aria-live="polite"></div>
    <div class="exhibit-toolbar">
      <button class="toolbar-btn" id="e2-csv" type="button" aria-label="Export CSV: download the organization risk analysis">
        <span aria-hidden="true">⬇</span> Export CSV
      </button>
    </div>
  </div>
</div>`;
}

function csvEscape(v: string | number): string {
  const s = String(v);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function triggerDownload(filename: string, content: string | Blob, mime?: string): void {
  const blob = content instanceof Blob ? content : new Blob([content], { type: `${mime ?? 'text/plain'};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Export an inline <svg> element as a PNG.
 * CSS variables in the SVG are resolved against the live document so the
 * exported image matches whatever theme is currently active.
 */
async function exportSVGAsPNG(svgEl: SVGSVGElement, filename: string): Promise<void> {
  const rootStyle = getComputedStyle(document.documentElement);
  const resolveVar = (name: string): string => rootStyle.getPropertyValue(name).trim() || '#000';
  const bg = '#141d2e'; // chart is a fixed dark panel (see initExhibit3)

  // Clone so we don't mutate the live SVG
  const clone = svgEl.cloneNode(true) as SVGSVGElement;
  // Remove interactive layers (crosshair, dot group, overlay) — they shouldn't appear in the export
  clone.querySelector('#e3-crosshair')?.remove();
  clone.querySelector('#e3-crosshair-dots')?.remove();
  clone.querySelector('#e3-overlay')?.remove();

  // Serialize and substitute any var(--…) refs with resolved values
  let svgStr = new XMLSerializer().serializeToString(clone);
  svgStr = svgStr.replace(/var\(\s*(--[\w-]+)\s*\)/g, (_, name: string) => resolveVar(name));
  if (!svgStr.includes('xmlns="http://www.w3.org/2000/svg"')) {
    svgStr = svgStr.replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" ');
  }

  // Read viewBox to size the canvas
  const vb = clone.getAttribute('viewBox')?.split(/\s+/).map(Number) ?? [0, 0, 800, 340];
  const [, , w, h] = vb.length === 4 ? vb : [0, 0, 800, 340];
  const scale = 2;

  const svgBlob = new Blob([svgStr], { type: 'image/svg+xml;charset=utf-8' });
  const objURL = URL.createObjectURL(svgBlob);

  try {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error('SVG image failed to load'));
      img.src = objURL;
    });
    const canvas = document.createElement('canvas');
    canvas.width = w * scale;
    canvas.height = h * scale;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('canvas 2d context unavailable');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    await new Promise<void>((resolve) => {
      canvas.toBlob((blob) => {
        if (blob) triggerDownload(filename, blob);
        resolve();
      }, 'image/png');
    });
  } finally {
    URL.revokeObjectURL(objURL);
  }
}

/** Map a 0-100 risk score to a themed CSS variable for the headline number. */
function riskScoreColor(score: number): string {
  if (score >= 81) return 'var(--color-critical)';
  if (score >= 61) return 'var(--color-danger)';
  if (score >= 41) return 'var(--color-amber)';
  if (score >= 21) return 'var(--color-low)';
  return 'var(--color-safe)';
}

const RISK_LEVEL_VALUE: Record<'none' | 'low' | 'medium' | 'high' | 'critical', number> = {
  none: 0, low: 20, medium: 50, high: 80, critical: 100,
};

type E2SortKey = 'asset' | 'algo' | 'x' | 'y' | 'risk' | 'action';

function initExhibit2(): void {
  const orgSel  = document.getElementById('e2-org')      as HTMLSelectElement;
  const scenSel = document.getElementById('e2-scenario') as HTMLSelectElement;

  let sortKey: E2SortKey | null = 'risk';
  let sortDir: 'asc' | 'desc' = 'desc';

  function sortArrow(key: E2SortKey): string {
    if (sortKey !== key) return '<span class="sort-arrow inactive" aria-hidden="true">⇅</span>';
    return sortDir === 'asc'
      ? '<span class="sort-arrow" aria-hidden="true">↑</span>'
      : '<span class="sort-arrow" aria-hidden="true">↓</span>';
  }
  function ariaSort(key: E2SortKey): string {
    if (sortKey !== key) return 'none';
    return sortDir === 'asc' ? 'ascending' : 'descending';
  }

  function update(): void {
    const orgIdx = parseInt(orgSel.value);
    const profile = PRESET_ORGANIZATIONS[orgIdx];
    const scenario = CRQC_SCENARIOS.find(s => s.label === scenSel.value) ?? CRQC_SCENARIOS[1];
    const analysis = analyzeOrganization(profile, scenario);
    const { aggregateRisk, priorityOrder, topRecommendation } = analysis;
    let { assetAssessments } = analysis;

    if (sortKey) {
      const keyFn: Record<E2SortKey, (a: typeof assetAssessments[number]) => string | number> = {
        asset:  a => a.assetName.toLowerCase(),
        algo:   a => a.algorithm.toLowerCase(),
        x:      a => a.moscaInequality.X,
        y:      a => a.moscaInequality.Y,
        risk:   a => RISK_LEVEL_VALUE[a.riskLevel],
        action: a => a.recommendedAction,
      };
      const dir = sortDir === 'asc' ? 1 : -1;
      const fn = keyFn[sortKey];
      assetAssessments = [...assetAssessments].sort((a, b) => {
        const va = fn(a);
        const vb = fn(b);
        if (va < vb) return -1 * dir;
        if (va > vb) return  1 * dir;
        return 0;
      });
    }

    const tableRows = assetAssessments.map(a => `
      <tr>
        <td>${esc(a.assetName)}</td>
        <td style="font-family:var(--font-mono);font-size:0.78rem">${esc(a.algorithm)}</td>
        <td style="font-family:var(--font-mono)">${a.moscaInequality.X}y</td>
        <td style="font-family:var(--font-mono)">${a.moscaInequality.Y}y</td>
        <td><span class="risk-badge ${a.riskLevel}">${riskIcon(a.riskLevel)} ${a.riskLevel.toUpperCase()}</span></td>
        <td><span class="action-label ${a.recommendedAction}">${esc(actionLabel(a.recommendedAction))}</span></td>
      </tr>`).join('');

    const priorityList = priorityOrder.map((p, i) =>
      `<div style="display:flex;align-items:center;gap:0.5rem;padding:0.35rem 0;border-bottom:1px solid var(--color-border);font-size:0.82rem;">
        <span style="font-family:var(--font-mono);color:var(--color-text-muted);min-width:1.5rem">${i + 1}.</span>
        <span class="risk-badge ${p.riskLevel}">${riskIcon(p.riskLevel)}</span>
        <span>${esc(p.name)}</span>
      </div>`
    ).join('');

    const exposedPct = aggregateRisk.percentExposed.toFixed(1);
    const safePct = (100 - aggregateRisk.percentExposed).toFixed(1);

    // TB-weighted 0-100 risk score: critical=100, high=80, medium=50, low=20, none=0
    let weightedSum = 0;
    let weightedTB = 0;
    for (const a of assetAssessments) {
      const asset = profile.assets.find(p => p.name === a.assetName);
      if (asset) {
        weightedSum += RISK_LEVEL_VALUE[a.riskLevel] * asset.dataSizeTB;
        weightedTB  += asset.dataSizeTB;
      }
    }
    const riskScore = weightedTB > 0 ? Math.round(weightedSum / weightedTB) : 0;
    const scoreLabel =
      riskScore >= 81 ? 'CRITICAL' :
      riskScore >= 61 ? 'HIGH'     :
      riskScore >= 41 ? 'MEDIUM'   :
      riskScore >= 21 ? 'LOW'      : 'BELOW MODEL THRESHOLD';

    const contentEl = document.getElementById('e2-content') as HTMLElement;
    contentEl.innerHTML = `
      <p style="margin-bottom:1rem;font-size:0.85rem;color:var(--color-text-muted)">${esc(profile.description)} — Migration horizon: ~${profile.typicalMigrationYears} years. Asset volumes, lifetimes, migration times and risk-score cutoffs are illustrative planning assumptions.</p>

      <div class="aggregate-panel">
        <div class="agg-stat risk-score-stat" title="TB-weighted Mosca risk score under the selected scenario (0 = minimum, 100 = maximum)">
          <div class="stat-value" style="color:${riskScoreColor(riskScore)}">${riskScore}<span class="stat-unit">/100</span></div>
          <div class="stat-label">Risk Score · ${scoreLabel}</div>
        </div>
        <div class="agg-stat">
          <div class="stat-value">${aggregateRisk.totalDataTB.toFixed(1)} TB</div>
          <div class="stat-label">Total Data</div>
        </div>
        <div class="agg-stat">
          <div class="stat-value" style="color:var(--color-danger)">${aggregateRisk.exposedDataTB.toFixed(1)} TB</div>
          <div class="stat-label">Exposed (${exposedPct}%)</div>
        </div>
        <div class="agg-stat">
          <div class="stat-value" style="color:var(--color-safe)">${(aggregateRisk.totalDataTB - aggregateRisk.exposedDataTB).toFixed(1)} TB</div>
          <div class="stat-label">Below or at the planning boundary (${safePct}%)</div>
        </div>
      </div>

      <div class="table-scroll" role="region" aria-label="Asset risk table">
      <table class="asset-table sortable">
        <thead><tr>
          <th scope="col" data-sort="asset"  aria-sort="${ariaSort('asset')}"  tabindex="0">Asset ${sortArrow('asset')}</th>
          <th scope="col" data-sort="algo"   aria-sort="${ariaSort('algo')}"   tabindex="0">Algorithm ${sortArrow('algo')}</th>
          <th scope="col" data-sort="x"      aria-sort="${ariaSort('x')}"      tabindex="0">X (Lifetime) ${sortArrow('x')}</th>
          <th scope="col" data-sort="y"      aria-sort="${ariaSort('y')}"      tabindex="0">Y (Migration) ${sortArrow('y')}</th>
          <th scope="col" data-sort="risk"   aria-sort="${ariaSort('risk')}"   tabindex="0">Risk ${sortArrow('risk')}</th>
          <th scope="col" data-sort="action" aria-sort="${ariaSort('action')}" tabindex="0">Action ${sortArrow('action')}</th>
        </tr></thead>
        <tbody>${tableRows}</tbody>
      </table>
      </div>

      <div class="two-col-grid">
        <div>
          <div class="field-label" style="margin-bottom:0.5rem">Priority Migration Order</div>
          ${priorityList}
        </div>
        <div>
          <div class="field-label" style="margin-bottom:0.5rem">Highest-Priority Asset</div>
          <div style="font-size:0.85rem;color:var(--color-danger);font-family:var(--font-mono);padding:0.5rem 0">
            ${esc(aggregateRisk.worstAsset)}
          </div>
        </div>
      </div><!-- /.two-col-grid -->

      <div class="top-recommendation">
        <strong style="font-family:var(--font-mono);font-size:0.75rem;color:var(--color-crqc)">TOP MODEL RECOMMENDATION</strong><br>
        ${esc(topRecommendation)}
        <p class="model-guidance">Any suggested wait or roadmap is conditional on this timing model. It does not override <a href="#guidance-dec-2026">current official guidance to accelerate migration</a> or assess present-day cryptographic weaknesses.</p>
      </div>`;

    // Wire sortable headers (re-attached after innerHTML re-renders the table)
    contentEl.querySelectorAll<HTMLTableCellElement>('th[data-sort]').forEach((th) => {
      const handleSort = (): void => {
        const key = th.dataset.sort as E2SortKey;
        if (sortKey === key) {
          sortDir = sortDir === 'asc' ? 'desc' : 'asc';
        } else {
          sortKey = key;
          sortDir = key === 'asset' || key === 'algo' ? 'asc' : 'desc';
        }
        update();
      };
      th.addEventListener('click', handleSort);
      th.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          handleSort();
        }
      });
    });
  }

  orgSel.addEventListener('change', update);
  scenSel.addEventListener('change', update);

  const csvBtn = document.getElementById('e2-csv') as HTMLButtonElement;
  csvBtn.addEventListener('click', () => {
    const orgIdx = parseInt(orgSel.value);
    const profile = PRESET_ORGANIZATIONS[orgIdx];
    const scenario = CRQC_SCENARIOS.find(s => s.label === scenSel.value) ?? CRQC_SCENARIOS[1];
    const analysis = analyzeOrganization(profile, scenario);

    const header = [
      'Organization',
      'CRQC Scenario',
      'CRQC Year (Z)',
      'Asset',
      'Algorithm',
      'Data Lifetime X (yrs)',
      'Migration Time Y (yrs)',
      'X + Y',
      'Crosses planning boundary (X+Y > Z)',
      'Margin Years',
      'Risk Level',
      'Action',
      'Recommendation',
    ];
    const rows = analysis.assetAssessments.map(a => [
      profile.name,
      scenario.label,
      String(CURRENT_YEAR + scenario.yearsFromNow),
      a.assetName,
      a.algorithm,
      String(a.moscaInequality.X),
      String(a.moscaInequality.Y),
      String(a.moscaInequality.X + a.moscaInequality.Y),
      a.moscaInequality.exposed ? 'YES' : 'NO',
      a.moscaInequality.marginYears.toFixed(0),
      a.riskLevel,
      a.recommendedAction,
      a.recommendation,
    ]);

    const totals = [
      '',
      '',
      '',
      'TOTAL',
      '',
      '',
      '',
      '',
      '',
      '',
      `${analysis.aggregateRisk.percentExposed.toFixed(1)}% crosses planning boundary`,
      analysis.aggregateRisk.immediateActionRequired ? 'ACTION REQUIRED' : 'OK',
      `Total ${analysis.aggregateRisk.totalDataTB.toFixed(1)} TB · Planning-boundary data ${analysis.aggregateRisk.exposedDataTB.toFixed(1)} TB`,
    ];

    const csv = [header, ...rows, totals]
      .map(r => r.map(csvEscape).join(','))
      .join('\r\n');

    const slug = profile.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    triggerDownload(`hndl-risk-${slug}-${scenario.label}.csv`, csv, 'text/csv');
  });

  update();
}

// ─── Exhibit 3: Exposure Curve Over Time ─────────────────────────────────────

/**
 * Curve hues for the exposure chart, judged against the chart's own fixed dark
 * panel (`C_PANEL`, #141d2e) rather than against the page background.
 *
 * `ultra-pessimistic` was #9d4edd. `style.css` had already lightened exactly
 * that hue to #b178e3 for its `--color-crqc` token — with the comment "lightened
 * from #9d4edd so its small uppercase labels clear AA on dark" — but the chart
 * kept its own copy of the old value, and the chart is where the hue is used at
 * 9px. Measured on the panel: #9d4edd 3.67:1, #b178e3 5.36:1.
 */
const CURVE_COLORS: Record<string, string> = {
  aggressive:       '#ff3366',
  median:           '#ffaa00',
  pessimistic:      '#4a90e2',
  'ultra-pessimistic': '#b178e3',
};

function renderExhibit3(): string {
  const algoOptions = buildAlgoOptgroups();

  return `
<div class="exhibit" id="exhibit-3">
  <div class="exhibit-header">
    <span class="exhibit-number">EXHIBIT 3</span>
    <h3>Exposure Probability Curve — Year-by-Year Risk</h3>
  </div>
  <div class="exhibit-body">
    <div class="curve-controls">
      <div class="field-group">
        <label class="field-label" for="e3-algo">Algorithm</label>
        <select id="e3-algo">${algoOptions}</select>
      </div>
      <fieldset class="field-group" style="flex:0;border:none;padding:0;min-width:0">
        <legend class="field-label">Show Scenarios</legend>
        <div style="display:flex;gap:0.5rem;flex-wrap:wrap;margin-top:0.3rem">
          ${CRQC_SCENARIOS.map(s => `
            <label style="display:flex;align-items:center;gap:0.4rem;font-size:0.78rem;cursor:pointer;color:var(--color-text);min-height:44px">
              <input type="checkbox" id="e3-chk-${s.label}" checked style="accent-color:${CURVE_COLORS[s.label]}">
              <span aria-hidden="true" style="width:10px;height:10px;border-radius:2px;background-color:${CURVE_COLORS[s.label]};flex-shrink:0"></span>
              ${s.label.charAt(0).toUpperCase() + s.label.slice(1)}
            </label>`).join('')}
        </div>
      </fieldset>
    </div>
    <div class="svg-chart-wrap" id="e3-chart"></div>
    <p class="chart-caption">
      This chart models <strong>retrospective decryption</strong> for confidentiality paths only.
      It does not predict when an old signature could be forged.
      For AES-128, the nonzero line is only a hypothetical 0.5 scaling exercise, not a measured
      AES decryption probability or a reason to migrate from AES-128 solely for quantum risk.
      <a href="https://csrc.nist.gov/Projects/post-quantum-cryptography/faqs" target="_blank" rel="noopener">NIST PQC FAQ, AES question (added 18 November 2018)</a>
      explains why the idealized Grover query count need not translate to a practical attack.
      <strong>Reading this chart:</strong> the ringed dots sit on the horizons the
      historical 2024 GRI/evolutionQ expert survey asked about. The 10-, 15- and 20-year points fall in 2034, 2039 and 2044. The survey also asked about five and 30 years. This chart omits the five-year point and uses a lab-generated value at 30 years (2054). The planner as-of year is ${CURRENT_YEAR}.
      Published values are <em>averaged</em> probabilities that a CRQC exists by that year,
      not a share of experts — the report averages the experts' likelihood bands two
      ways, giving ~19–34% at 10 years. Ringed dots identify survey horizons;
      solid rings mark published numeric values and dashed rings mark lab estimates. The pessimistic curve uses published values at 10, 15 and 20 years.
      Other scenario values are modelled midpoints or extrapolations. The line between the dots is a smoothed
      <em>interpolation</em>, not a measured forecast — treat the exact percentage
      under the crosshair as an illustration, not a calibrated forecast or individualized
      decryption probability. These are historical 2024 estimates; the distinct
      <a href="https://globalriskinstitute.org/publication/quantum-threat-timeline-report-2025b/" target="_blank" rel="noopener">2025 expert survey</a>,
      published 9 March 2026, reports newer estimates that are not used in these curves.
    </p>
    <div class="chart-legend" id="e3-legend"></div>
    <div class="exhibit-toolbar">
      <button class="toolbar-btn" id="e3-png" type="button" aria-label="Download PNG: the exposure curve as a PNG image">
        <span aria-hidden="true">⬇</span> Download PNG
      </button>
    </div>
  </div>
</div>`;
}

function initExhibit3(): void {
  const algoSel = document.getElementById('e3-algo') as HTMLSelectElement;
  const chartEl = document.getElementById('e3-chart') as HTMLElement;
  const legendEl = document.getElementById('e3-legend') as HTMLElement;

  // The SVG scales to its container width, so on a phone the fixed-size internal
  // text shrinks to ~5px. In "compact" mode (narrow viewports) we enlarge fonts,
  // paddings and stroke widths and thin out the year ticks so the chart stays
  // legible. The chart re-renders when crossing the breakpoint (see resize wiring).
  const isCompact = (): boolean =>
    (typeof window !== 'undefined' ? window.innerWidth : 1024) <= 640;

  function update(): void {
    const algoName = algoSel.value;
    const horizonYears = 50;
    const compact = isCompact();
    const svgW = 800, svgH = compact ? 400 : 340;
    const padL = compact ? 66 : 55, padR = compact ? 34 : 30;
    const padT = compact ? 24 : 20, padB = compact ? 70 : 50;
    const chartW = svgW - padL - padR;
    const chartH = svgH - padT - padB;
    const fLabel = compact ? 18 : 11; // axis tick labels
    const fToday = compact ? 15 : 10;
    const fCrqc = compact ? 14 : 9;   // per-scenario CRQC year markers
    const fTitle = compact ? 17 : 12;
    const yearStep = compact ? 10 : 5;
    const wCurve = compact ? 3.5 : 2.5;
    const rEnd = compact ? 5 : 3.5;

    const yearStart = CURRENT_YEAR;

    function xPx(year: number): number {
      return padL + ((year - yearStart) / horizonYears) * chartW;
    }
    function yPx(prob: number): number {
      return padT + chartH - prob * chartH;
    }

    // The chart is a fixed dark panel in BOTH themes. The four curves use a
    // bright multi-hue palette (CURVE_COLORS); on a light background the amber
    // and blue lines would fall below the WCAG 1.4.11 3:1 non-text-contrast
    // floor. Pinning the panel + its axes/labels to fixed colors keeps the data
    // viz legible regardless of the page theme. (The CSS sets the same panel bg.)
    const C_AXIS = '#2a3a5c';
    const C_LABEL = '#8094b4';
    const C_TODAY = '#00d4ff';
    const C_TEXT = '#e2e8f0';
    const C_PANEL = '#141d2e';

    let svgContent = '';

    // Grid lines
    for (let y = 0; y <= 4; y++) {
      const p = y / 4;
      const yy = yPx(p);
      svgContent += `<line x1="${padL}" y1="${yy}" x2="${svgW - padR}" y2="${yy}" stroke="${C_AXIS}" stroke-width="1"/>`;
      svgContent += `<text x="${padL - 6}" y="${yy + 4}" text-anchor="end" font-size="${fLabel}" fill="${C_LABEL}">${(p * 100).toFixed(0)}%</text>`;
    }

    // Year axis ticks (every 5 years; every 10 on compact to avoid crowding)
    for (let i = 0; i <= horizonYears; i += yearStep) {
      const xx = xPx(yearStart + i);
      svgContent += `<line x1="${xx}" y1="${padT}" x2="${xx}" y2="${padT + chartH}" stroke="${C_AXIS}" stroke-width="1" stroke-dasharray="3,3"/>`;
      svgContent += `<text x="${xx}" y="${padT + chartH + fLabel + 6}" text-anchor="middle" font-size="${fLabel}" fill="${C_LABEL}">${yearStart + i}</text>`;
    }

    // Today marker
    const todayX = xPx(CURRENT_YEAR);
    svgContent += `<line x1="${todayX}" y1="${padT}" x2="${todayX}" y2="${padT + chartH}" stroke="${C_TODAY}" stroke-width="2" stroke-dasharray="6,3"/>`;
    svgContent += `<text x="${todayX + 4}" y="${padT + fToday + 4}" font-size="${fToday}" fill="${C_TODAY}">Today</text>`;

    const algInfo = ALGORITHM_SECURITY.find(a => a.algorithm === algoName);
    // The AES-128 curve is a deliberately hypothetical 0.5 scaling of the
    // public-key CRQC model, not a real-world AES decryption probability.
    // The dashed reference visualizes this pedagogical multiplier; it must not
    // be confused with Grover's separate square-root query complexity.
    const modifier = exposureModifier(algoName);
    const isGroverPartial = !!algInfo && !algInfo.broken && modifier < 1;
    // Muted steel-blue for the ghost reference curve. Was #5e7bb0, which
    // measured 3.96:1 against C_PANEL as label text (and 3.24:1 once its own
    // `opacity: 0.85` was composited in) — both under the 4.5:1 floor. 6.59:1.
    const C_GHOST = '#8fa3c4';

    // CRQC markers and curves for each scenario — collect active curves for tooltip
    const legendItems: string[] = [];
    const activeCurves: Array<{
      label: string;
      pretty: string;
      color: string;
      crqcYear: number;
      data: Array<{ year: number; probDecryptable: number }>;
    }> = [];

    let ghostDrawn = false;

    for (const scenario of CRQC_SCENARIOS) {
      const chk = document.getElementById(`e3-chk-${scenario.label}`) as HTMLInputElement | null;
      if (!chk?.checked) continue;

      const color = CURVE_COLORS[scenario.label];
      const curve = computeExposureCurve(algoName, scenario, horizonYears);

      // Ghost "full-strength" reference: the same scenario's curve WITHOUT the
      // Grover 0.5 modifier (i.e. what a Shor-broken key would show). Draw it once,
      // for the first active scenario, so the panel isn't cluttered.
      if (isGroverPartial && !ghostDrawn) {
        const ghost = curve.map(pt => `${xPx(pt.year)},${yPx(Math.min(1, pt.probDecryptable / modifier))}`).join(' ');
        // 0.55 put the composited stroke at 2.91:1 against the panel — under
        // the 3:1 WCAG 1.4.11 floor for a graphical object the exhibit exists
        // to show. 0.7 keeps it visibly recessive at 3.92:1.
        svgContent += `<polyline points="${ghost}" fill="none" stroke="${C_GHOST}" stroke-width="${wCurve}" stroke-dasharray="2,4" opacity="0.7"/>`;
        ghostDrawn = true;
      }

      activeCurves.push({
        label: scenario.label,
        pretty: scenario.label.charAt(0).toUpperCase() + scenario.label.slice(1),
        color,
        crqcYear: CURRENT_YEAR + scenario.yearsFromNow,
        data: curve,
      });

      const points = curve.map(pt => `${xPx(pt.year)},${yPx(pt.probDecryptable)}`).join(' ');
      svgContent += `<polyline points="${points}" fill="none" stroke="${color}" stroke-width="${wCurve}" opacity="0.9"/>`;

      // Ring style identifies the provenance of the displayed scenario value.
      for (const a of exposureAnchors(scenario)) {
        if (!a.surveyed) continue;
        if (a.year < yearStart || a.year > yearStart + horizonYears) continue;
        const ax = xPx(a.year);
        const ay = yPx(a.prob * modifier);
        const rAnchor = compact ? 5.5 : 4;
        svgContent += `<circle cx="${ax}" cy="${ay}" r="${rAnchor}" fill="${C_PANEL}" stroke="${color}" stroke-width="2"${a.reportedValue ? '' : ' stroke-dasharray="3 2"'}><title>${a.label}: ${a.reportedValue ? 'published value' : 'lab estimate'}</title></circle>`;
      }

      // CRQC arrival year marker
      const crqcX = xPx(CURRENT_YEAR + scenario.yearsFromNow);
      if (crqcX >= padL && crqcX <= svgW - padR) {
        svgContent += `<line x1="${crqcX}" y1="${padT}" x2="${crqcX}" y2="${padT + chartH}" stroke="${color}" stroke-width="1.5" stroke-dasharray="4,3" opacity="0.5"/>`;
        // The dashed RULE is dimmed; its label is not. `opacity` on 9px text
        // bought nothing here — the dash pattern and the hue already say
        // "this is a marker, not data" — and it cost 0.8x of the ratio on every
        // one of the four hues. Measured with it: aggressive 3.4:1,
        // pessimistic 3.77:1, ultra-pessimistic 2.8:1, all against 4.5:1.
        svgContent += `<text x="${crqcX + 3}" y="${padT + chartH - 8}" font-size="${fCrqc}" fill="${color}">${CURRENT_YEAR + scenario.yearsFromNow}</text>`;
      }

      // Annotation at end of line
      const last = curve[curve.length - 1];
      const endY = yPx(last.probDecryptable);
      svgContent += `<circle cx="${xPx(last.year)}" cy="${endY}" r="${rEnd}" fill="${color}"/>`;

      legendItems.push(`<div class="legend-item"><div class="legend-dot" style="background-color:${color}"></div><span>${scenario.label.charAt(0).toUpperCase() + scenario.label.slice(1)} scenario (CRQC ~${CURRENT_YEAR + scenario.yearsFromNow})</span></div>`);
    }

    // Ghost-curve annotation (only when a Grover-partial algorithm is selected)
    if (isGroverPartial && ghostDrawn) {
      const noteY = padT + fToday + 4;
      svgContent += `<text x="${svgW - padR - 4}" y="${noteY}" text-anchor="end" font-size="${fCrqc + 1}" fill="${C_GHOST}">Grover halves idealized key-search bits; curve ×${modifier} is illustrative</text>`;
      svgContent += `<text x="${svgW - padR - 4}" y="${noteY + fCrqc + 5}" text-anchor="end" font-size="${fCrqc}" fill="${C_GHOST}">dashed = unscaled model reference</text>`;
      legendItems.push(`<div class="legend-item"><div class="legend-dot" style="background-color:${C_GHOST}"></div><span>Unscaled hypothetical reference (×${modifier} is illustrative)</span></div>`);
    }
    // Survey-anchor legend note: ringed dots = surveyed horizons, line = interpolation.
    legendItems.push(`<div class="legend-item"><div class="legend-dot" style="background:${C_PANEL};border:2px solid ${C_LABEL}"></div><span>Survey horizons: solid rings = published values, dashed rings = lab estimates. Lines interpolate between points.</span></div>`);

    // Axis border
    svgContent += `<rect x="${padL}" y="${padT}" width="${chartW}" height="${chartH}" fill="none" stroke="${C_AXIS}" stroke-width="1"/>`;

    // Fixed (bright) status hues to match the always-dark panel.
    const titleColor = algInfo?.broken ? '#ff6a8e' : algInfo?.longTermSafe ? '#00ff88' : '#ffaa00';
    const titleText = algoName === 'AES-128'
      ? 'AES-128 — hypothetical scaling, not a decryption forecast'
      : compact
        ? `${algoName} — decryptability over time`
        : `${algoName} — probability that harvested ciphertext becomes decryptable`;
    // titleText embeds the algorithm select's value, so it is escaped here. This
    // is the visible chart heading, and it was the one interpolation in this
    // template with no escaping at all -- the reason completing esc() closed the
    // seven attribute alerts and left this one open.
    svgContent += `<text x="${padL + chartW / 2}" y="${svgH - 5}" text-anchor="middle" font-size="${fTitle}" fill="${titleColor}">${esc(titleText)}</text>`;

    // Crosshair (hidden by default) + dot group + transparent overlay for pointer events
    svgContent += `<line id="e3-crosshair" x1="0" y1="${padT}" x2="0" y2="${padT + chartH}" stroke="${C_TEXT}" stroke-width="1" stroke-dasharray="3,3" opacity="0" pointer-events="none"/>`;
    svgContent += `<g id="e3-crosshair-dots" opacity="0" pointer-events="none"></g>`;
    svgContent += `<rect id="e3-overlay" x="${padL}" y="${padT}" width="${chartW}" height="${chartH}" fill="transparent" style="cursor:crosshair"/>`;

    const algStatusText = algoName === 'AES-128' ? 'current NIST use permitted; hypothetical scaling' : algInfo?.broken ? 'broken (Shor-vulnerable)' : algInfo?.longTermSafe ? 'quantum-safe' : 'partially affected';
    const curveKind = algoName === 'AES-128'
      ? 'Hypothetical 0.5 scaling exercise, not an AES decryption probability'
      : 'Historical illustrative exposure probability curve';
    // The accessible title is the one string here taken from the DOM (the
    // algorithm select's value), so it is written as TEXT rather than parsed as
    // markup. Everything interpolated below is a number or a literal from this
    // file. Escaping it would also have been safe, but this keeps the value off
    // the HTML-parsing path altogether, which is what the title element wants
    // anyway -- SVG <title> holds text, not elements.
    chartEl.innerHTML = `<svg viewBox="0 0 ${svgW} ${svgH}" style="width:100%;display:block" role="img" aria-labelledby="e3-chart-title">
      <title id="e3-chart-title"></title>
      ${svgContent}</svg><div class="chart-tooltip" id="e3-tooltip" role="tooltip" aria-hidden="true"></div>`;
    const chartTitleEl = chartEl.querySelector('#e3-chart-title');
    if (chartTitleEl) {
      chartTitleEl.textContent =
        `${curveKind} for ${algoName} (${algStatusText}), showing modelled survey-based scenarios ` +
        `from ${CURRENT_YEAR} to ${CURRENT_YEAR + horizonYears} across 4 CRQC scenarios`;
    }

    legendEl.innerHTML = legendItems.join('');

    // ── Hover/touch crosshair wiring ─────────────────────────────────────────
    const svg = chartEl.querySelector('svg') as SVGSVGElement;
    const overlay = svg.querySelector('#e3-overlay') as SVGRectElement;
    const crosshair = svg.querySelector('#e3-crosshair') as SVGLineElement;
    const dotGroup = svg.querySelector('#e3-crosshair-dots') as SVGGElement;
    const tooltip = chartEl.querySelector('#e3-tooltip') as HTMLElement;

    function showAt(clientX: number, clientY: number): void {
      const rect = svg.getBoundingClientRect();
      if (rect.width === 0) return;
      const scaleX = svgW / rect.width;
      const svgX = (clientX - rect.left) * scaleX;
      const clampedX = Math.max(padL, Math.min(svgW - padR, svgX));
      const yearF = yearStart + ((clampedX - padL) / chartW) * horizonYears;
      const year = Math.max(yearStart, Math.min(yearStart + horizonYears, Math.round(yearF)));
      const xx = xPx(year);

      crosshair.setAttribute('x1', String(xx));
      crosshair.setAttribute('x2', String(xx));
      crosshair.setAttribute('opacity', '0.55');

      let dotsHTML = '';
      const rows: string[] = [];
      for (const c of activeCurves) {
        const pt = c.data[year - yearStart];
        if (!pt) continue;
        const cy = yPx(pt.probDecryptable);
        dotsHTML += `<circle cx="${xx}" cy="${cy}" r="4.5" fill="${c.color}" stroke="${C_PANEL}" stroke-width="1.5"/>`;
        const pct = (pt.probDecryptable * 100).toFixed(1);
        const crqcTag = year >= c.crqcYear ? ' <span style="color:var(--color-danger)">⚠</span>' : '';
        rows.push(`<div class="tt-row"><div class="tt-dot" style="background-color:${c.color}"></div><span class="tt-label">${c.pretty}</span><span class="tt-value">${pct}%${crqcTag}</span></div>`);
      }
      dotGroup.innerHTML = dotsHTML;
      dotGroup.setAttribute('opacity', activeCurves.length > 0 ? '1' : '0');

      const yearsFromNow = year - CURRENT_YEAR;
      tooltip.innerHTML = `<div class="tt-year">${year} <span style="color:var(--color-text-muted);font-weight:400">(${yearsFromNow >= 0 ? '+' : ''}${yearsFromNow}y)</span></div>${algoName === 'AES-128' ? '<div class="tt-row">Hypothetical scaling, not AES decryption odds</div>' : ''}${rows.join('') || '<div class="tt-row" style="color:var(--color-text-muted)">No scenarios selected</div>'}`;
      tooltip.classList.add('visible');
      tooltip.setAttribute('aria-hidden', 'false');

      // Position tooltip near pointer, clamp inside chart wrap
      const wrapRect = chartEl.getBoundingClientRect();
      const tw = tooltip.offsetWidth;
      const th = tooltip.offsetHeight;
      let tx = clientX - wrapRect.left + 14;
      let ty = clientY - wrapRect.top + 14;
      if (tx + tw > wrapRect.width - 6) tx = clientX - wrapRect.left - tw - 14;
      if (ty + th > wrapRect.height - 6) ty = wrapRect.height - th - 6;
      tooltip.style.left = `${Math.max(6, tx)}px`;
      tooltip.style.top = `${Math.max(6, ty)}px`;
    }

    function hide(): void {
      crosshair.setAttribute('opacity', '0');
      dotGroup.setAttribute('opacity', '0');
      tooltip.classList.remove('visible');
      tooltip.setAttribute('aria-hidden', 'true');
    }

    overlay.addEventListener('pointermove', (e) => showAt(e.clientX, e.clientY));
    overlay.addEventListener('pointerdown',  (e) => showAt(e.clientX, e.clientY));
    overlay.addEventListener('pointerleave', hide);
    overlay.addEventListener('pointercancel', hide);
  }

  algoSel.addEventListener('change', update);
  CRQC_SCENARIOS.forEach(s => {
    document.getElementById(`e3-chk-${s.label}`)?.addEventListener('change', update);
  });

  // Re-render only when the viewport crosses the compact breakpoint, so the
  // chart's font/padding sizing switches without re-rendering on every pixel.
  let lastCompact = isCompact();
  window.addEventListener('resize', () => {
    const c = isCompact();
    if (c !== lastCompact) { lastCompact = c; update(); }
  });

  document.getElementById('e3-png')?.addEventListener('click', async () => {
    const svg = chartEl.querySelector('svg');
    if (!svg) return;
    const algoSlug = algoSel.value.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    await exportSVGAsPNG(svg, `hndl-exposure-curve-${algoSlug}.png`);
  });

  update();
}

// ─── Exhibit 4: Cost of Delay ─────────────────────────────────────────────────

function renderExhibit4(): string {
  const orgOptions = PRESET_ORGANIZATIONS.map(
    (o, i) => `<option value="${i}">${esc(o.name)}</option>`
  ).join('');

  const scenarioOptions = buildScenarioOptions();

  return `
<div class="exhibit" id="exhibit-4">
  <div class="exhibit-header">
    <span class="exhibit-number">EXHIBIT 4</span>
    <h3>Cost of Delay — What Does Waiting 1, 2, 5, 10 Years Look Like?</h3>
  </div>
  <div class="exhibit-body">
    <div class="delay-controls">
      <div class="field-group">
        <label class="field-label" for="e4-org">Organization</label>
        <select id="e4-org">${orgOptions}</select>
      </div>
      <div class="field-group">
        <label class="field-label" for="e4-scenario">CRQC Scenario</label>
        <select id="e4-scenario">${scenarioOptions}</select>
      </div>
    </div>
    <div id="e4-content" aria-live="polite"></div>
  </div>
</div>`;
}

type E4SortKey = 'start' | 'complete' | 'assets' | 'tb' | 'pct' | 'window' | 'miss';

function initExhibit4(): void {
  const orgSel  = document.getElementById('e4-org')      as HTMLSelectElement;
  const scenSel = document.getElementById('e4-scenario') as HTMLSelectElement;

  let sortKey: E4SortKey | null = null;
  let sortDir: 'asc' | 'desc' = 'asc';

  function sortArrow(key: E4SortKey): string {
    if (sortKey !== key) return '<span class="sort-arrow inactive" aria-hidden="true">⇅</span>';
    return sortDir === 'asc'
      ? '<span class="sort-arrow" aria-hidden="true">↑</span>'
      : '<span class="sort-arrow" aria-hidden="true">↓</span>';
  }
  function ariaSort(key: E4SortKey): string {
    if (sortKey !== key) return 'none';
    return sortDir === 'asc' ? 'ascending' : 'descending';
  }

  function update(): void {
    const orgIdx = parseInt(orgSel.value);
    const profile = PRESET_ORGANIZATIONS[orgIdx];
    const scenario = CRQC_SCENARIOS.find(s => s.label === scenSel.value) ?? CRQC_SCENARIOS[1];

    const delays = [0, 1, 2, 5, 10];

    interface DelayRow {
      delay: number;
      startYear: number;
      completeYear: number;
      exposedAssets: number;
      exposedDataTB: number;
      pctExposed: number;
      missesWindow: boolean;
      /**
       * Years the migration finishes AFTER a CRQC arrives. Exposure counts are
       * per-asset booleans (Mosca: X + Y > Z), so once every at-risk asset is
       * already over the line they saturate and stop growing with delay. This
       * is the quantity that keeps growing, and it is what "exposure window"
       * actually means.
       */
      windowYears: number;
    }
    const totalTB = profile.assets.reduce((s, a) => s + a.dataSizeTB, 0);
    const crqcYear = CURRENT_YEAR + scenario.yearsFromNow;

    let dataRows: DelayRow[] = delays.map(d => {
      const result = whatIfMigrationDelay(profile, scenario, d);
      const completeYear = CURRENT_YEAR + d + profile.typicalMigrationYears;
      return {
        delay: d,
        startYear: CURRENT_YEAR + d,
        completeYear,
        exposedAssets: result.exposedAssets,
        exposedDataTB: result.exposedDataTB,
        pctExposed: totalTB > 0 ? (result.exposedDataTB / totalTB) * 100 : 0,
        missesWindow: completeYear > crqcYear,
        windowYears: Math.max(0, completeYear - crqcYear),
      };
    });

    if (sortKey) {
      const keyFn: Record<E4SortKey, (r: DelayRow) => number> = {
        start:    r => r.startYear,
        complete: r => r.completeYear,
        assets:   r => r.exposedAssets,
        tb:       r => r.exposedDataTB,
        pct:      r => r.pctExposed,
        window:   r => r.windowYears,
        miss:     r => r.missesWindow ? 1 : 0,
      };
      const dir = sortDir === 'asc' ? 1 : -1;
      const fn = keyFn[sortKey];
      dataRows = [...dataRows].sort((a, b) => (fn(a) - fn(b)) * dir);
    }

    const rows = dataRows.map(r => {
      let exposedClass = 'delay-cell-safe';
      if (r.exposedDataTB > 0) {
        const pct = r.exposedDataTB / totalTB;
        if (pct >= 0.6) exposedClass = 'delay-cell-critical';
        else if (pct >= 0.3) exposedClass = 'delay-cell-danger';
        else exposedClass = 'delay-cell-amber';
      }
      return `<tr>
        <td style="text-align:left;font-family:var(--font-mono)">Start ${r.startYear}${r.delay === 0 ? ' (Now)' : ''}</td>
        <td style="font-family:var(--font-mono)">${r.completeYear}</td>
        <td class="${exposedClass}">${r.exposedAssets}</td>
        <td class="${exposedClass}">${r.exposedDataTB.toFixed(1)} TB</td>
        <td class="${exposedClass}">${r.pctExposed.toFixed(0)}%</td>
        <td class="${r.windowYears > 0 ? 'delay-cell-danger' : 'delay-cell-safe'}">${r.windowYears === 0 ? '0' : `+${r.windowYears}`} yr</td>
        <td style="color:${r.missesWindow ? 'var(--color-danger)' : 'var(--color-safe)'};">${r.missesWindow ? '⚠ MISS' : '✓ BEAT'} CRQC</td>
      </tr>`;
    });

    // The headline has to describe THIS table. Exposure counts are per-asset
    // booleans, so for most profiles every at-risk asset is already exposed at
    // zero delay and those columns stay flat no matter how long you wait —
    // claiming they rise would be contradicted by the rows directly below.
    // What always grows is how far past a CRQC the migration finishes.
    const byDelay = [...dataRows].sort((a, b) => a.delay - b.delay);
    const first = byDelay[0];
    const last = byDelay[byDelay.length - 1];
    const exposureGrows = last.exposedDataTB > first.exposedDataTB;
    const windowGrows = last.windowYears > first.windowYears;
    // "Nothing is exposed" has to be read off the rows, not inferred from the
    // absence of growth: exposure that is already total at zero delay is flat
    // AND maximal, and calling that "no row is exposed" contradicts a table
    // reading 100% on every line.
    const anyExposure = byDelay.some((r) => r.exposedDataTB > 0 || r.exposedAssets > 0);
    const insightLead = exposureGrows
      ? `Delay puts more data past the line: waiting ${last.delay} years takes exposure from
         ${first.exposedDataTB.toFixed(1)} TB to ${last.exposedDataTB.toFixed(1)} TB.`
      : windowGrows
        ? `For ${esc(profile.name)}, every at-risk asset is already exposed at zero delay, so
           those columns cannot climb any further — what grows is the window: waiting
           ${last.delay} years finishes ${last.windowYears} years past a CRQC instead of
           ${first.windowYears}.`
        : anyExposure
          ? `For ${esc(profile.name)} under this scenario, exposure is already at its maximum
             before any delay — ${first.exposedDataTB.toFixed(1)} TB across
             ${first.exposedAssets} asset${first.exposedAssets === 1 ? '' : 's'} at zero delay,
             unchanged at ${last.delay} years. Waiting adds no new exposure here only because
             there is none left to add.`
          : `For ${esc(profile.name)} under this scenario, migration beats a CRQC at every delay
             shown, so no row is exposed and no window opens. Try a nearer CRQC scenario or a
             slower-migrating profile.`;

    const contentEl = document.getElementById('e4-content') as HTMLElement;
    contentEl.innerHTML = `
      <div class="table-scroll" role="region" aria-label="Cost of delay table">
      <table class="delay-table sortable">
        <thead><tr>
          <th scope="col" data-sort="start"    aria-sort="${ariaSort('start')}"    tabindex="0">Migration Start ${sortArrow('start')}</th>
          <th scope="col" data-sort="complete" aria-sort="${ariaSort('complete')}" tabindex="0">Completes By ${sortArrow('complete')}</th>
          <th scope="col" data-sort="assets"   aria-sort="${ariaSort('assets')}"   tabindex="0">Exposed Assets ${sortArrow('assets')}</th>
          <th scope="col" data-sort="tb"       aria-sort="${ariaSort('tb')}"       tabindex="0">Exposed Data ${sortArrow('tb')}</th>
          <th scope="col" data-sort="pct"      aria-sort="${ariaSort('pct')}"      tabindex="0">% Exposed ${sortArrow('pct')}</th>
          <th scope="col" data-sort="window"   aria-sort="${ariaSort('window')}"   tabindex="0">Window Past CRQC ${sortArrow('window')}</th>
          <th scope="col" data-sort="miss"     aria-sort="${ariaSort('miss')}"     tabindex="0">vs CRQC (~${CURRENT_YEAR + scenario.yearsFromNow}) ${sortArrow('miss')}</th>
        </tr></thead>
        <tbody>${rows.join('')}</tbody>
      </table>
      </div>`;
      contentEl.innerHTML += `
      <div class="delay-insight">
        <strong>Key Insight:</strong> ${insightLead}
        Data encrypted <em>today</em> under classical algorithms may already be harvested
        by adversaries waiting for a CRQC. "Waiting to see" is a choice to accept exposure —
        not a neutral decision. The ${esc(scenario.label)} scenario puts CRQC arrival around
        <strong>${CURRENT_YEAR + scenario.yearsFromNow}</strong>.
        ${profile.name}'s migration takes ~${profile.typicalMigrationYears} years —
        starting now means completing by <strong>${CURRENT_YEAR + profile.typicalMigrationYears}</strong>.
        <br><br>
        <em>Source: Mosca &amp; Piani, GRI/evolutionQ Quantum Threat Timeline Report 2024.
        The per-organization migration durations are illustrative planning estimates, not NIST figures.
        For the standards deadlines see <a href="https://csrc.nist.gov/pubs/ir/8547/final" target="_blank" rel="noopener">NIST IR 8547, final report (27 October 2026), §4</a>:
        it had quantum-vulnerable public-key cryptography deprecated after 2030 and disallowed after 2035. NIST replaced those dates on 30 December 2026; see the note below.</em>
        <p id="guidance-dec-2026"><strong>Official guidance — 3 December 2026 (official guidance · revision published later in December).</strong>
        In a <a href="https://www.nist.gov/pqc/nist-statement-implications-recent-research-cryptographic-security" target="_blank" rel="noopener">NIST statement of 3 December 2026</a>, NIST says organizations should
        “aggressively accelerate” their planned transition to post-quantum cryptography, prioritizing high-risk and critical applications and systems,
        and that it would soon release a revised, more aggressive deprecation timeline. NIST also says it remains confident in the security of its
        post-quantum standards. The statement itself sets no dates and does not mention IR 8547; the next note gives the dates that followed. Separately, an
        <a href="https://www.nsa.gov/Press-Room/Press-Releases-Statements/Press-Release-View/Article/4662430/nsa-advises-immediate-transition-to-post-quantum-cryptography-to-protect-nation/" target="_blank" rel="noopener">NSA release of 2 December 2026</a> and its advisory <em>Immediate Actions to Push Toward Post-Quantum</em> (CSA PP-26-4956) list interim steps, such as a cryptographic inventory and TLS and signing updates, to take as part of an organization’s planned, coordinated post-quantum transition; the advisory names CNSA 2.0 as the post-quantum guidance specific to National Security Systems and sets no new deadline.
        That NSS-specific guidance is not applied to the general planning these calculators model.</p>
        <p id="guidance-dec-30-2026"><strong>Official guidance — 30 December 2026.</strong> NIST published the revised timeline. Its <a href="https://csrc.nist.gov/projects/crypto-transitions" target="_blank" rel="noopener noreferrer">transition page</a> says that its dates supersede the transition guidelines in SP 800-131A and IR 8547. Elliptic curves smaller than 384 bits, including P-256 and Ed25519, are deprecated now and disallowed after 2027, except to verify signatures and recompute keys for information already protected. RSA, P-384 and P-521 are deprecated after 2028. NIST plans to disallow quantum-vulnerable public-key algorithms generally after 2032. The same day, a <a href="https://www.nist.gov/news-events/news/2026/12/usg-follow-joint-statement-post-quantum-cryptography" target="_blank" rel="noopener noreferrer">joint statement</a> from ODNI, ONCD, NSA, CISA and NIST listed DSA, deprecated Diffie–Hellman groups and pairing-based cryptography as the most vulnerable, to be mitigated immediately. These are rules about approved use, not a forecast of when a quantum computer will break a key, so the calculations on this page are unchanged.</p>
      </div>`;

    contentEl.querySelectorAll<HTMLTableCellElement>('th[data-sort]').forEach((th) => {
      const handleSort = (): void => {
        const key = th.dataset.sort as E4SortKey;
        if (sortKey === key) {
          sortDir = sortDir === 'asc' ? 'desc' : 'asc';
        } else {
          sortKey = key;
          sortDir = 'asc';
        }
        update();
      };
      th.addEventListener('click', handleSort);
      th.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          handleSort();
        }
      });
    });
  }

  orgSel.addEventListener('change', update);
  scenSel.addEventListener('change', update);
  update();
}

// ─── Exhibit 5: Personal Application ─────────────────────────────────────────

function renderExhibit5(): string {
  return `
<div class="exhibit" id="exhibit-5">
  <div class="exhibit-header">
    <span class="exhibit-number">EXHIBIT 5</span>
    <h3>Personal Application — New Systems & Your Own Projects</h3>
  </div>
  <div class="exhibit-body">
    <div class="tldr-panel">
      <h4>TL;DR — Building New Systems Quantum-Safe From Day&nbsp;1</h4>
      <ul class="tldr-list">
        <li>For a general-purpose application, <strong>ML-KEM-768</strong> is one key-establishment option in FIPS 203.</li>
        <li>Use <strong>AES-256-GCM</strong> for symmetric encryption (Grover → 128-bit, still safe)</li>
        <li>General-purpose signature examples include <strong>ML-DSA-65</strong> and <strong>SLH-DSA</strong> (FIPS 204/205). U.S. national security systems covered by CNSA 2.0 use ML-KEM-1024 and ML-DSA-87. <a href="https://www.nsa.gov/Portals/75/documents/CNSA%20Suite%20documents%2009-2026/CSI_CNSA_2.0_FAQ_.pdf" target="_blank" rel="noopener">NSA suite parameters</a>.</li>
        <li>Design for <strong>crypto-agility</strong>: abstract all crypto behind an interface so algorithms can be swapped</li>
        <li>For long-lived confidentiality, migrate classical RSA key transport and X25519 key agreement. Separately plan migration of RSA, ECDSA and Ed25519 signing for future authenticity.</li>
        <li>For messaging: use Signal's <strong>PQXDH</strong> initial key agreement (<a href="https://signal.org/docs/specifications/pqxdh/" target="_blank" rel="noopener">spec Revision 3, 2023-05-24, last updated 2024-01-23</a>) with the <strong>Triple Ratchet</strong>, which mixes a Sparse Post Quantum Ratchet (SPQR, ML-KEM-768) into the Double Ratchet (<a href="https://signal.org/blog/spqr/" target="_blank" rel="noopener">announced 2 October 2025</a>), or MLS protocol with PQC</li>
        <li>For firmware/IoT: LMS or XMSS (stateful hash-based) — CNSA 2.0 recommends LMS SHA-256/192 and wants firmware transitions beginning now with LMS/XMSS, while ML-DSA is approved for all signing use cases, firmware included</li>
      </ul>
    </div>

    <section aria-labelledby="mail-route-title" class="tldr-panel">
      <h4 id="mail-route-title">Worked example: follow an email through two relays</h4>
      <p>Alice submits a message to her mail provider using hybrid TLS. The provider forwards it to Bob’s mail server using classical TLS. Each connection negotiates its own keys. Both servers can advertise hybrid support while this particular delivery still uses classical key agreement on the second hop.</p>
      <p>Under the planner’s harvest-now-decrypt-later assumption, a recording of the second hop is exposed if its key agreement later becomes breakable. If delivery policy permits plaintext fallback and TLS is unavailable, that hop exposes the message immediately. An applicable, enforced MTA-STS policy requires authenticated TLS or deferred delivery. It does not require a post-quantum group.</p>
      <p>End-to-end message encryption is a separate layer. A relay can see the encrypted message and routing information. Reading its body then also depends on the message encryption and how the recipient’s keys are protected. This two-hop example illustrates one possible delivery. It gives no estimate of how often providers negotiate hybrid TLS.</p>
      <p><a href="https://www.rfc-editor.org/rfc/rfc3207.html#section-6" target="_blank" rel="noopener">SMTP STARTTLS and hop-by-hop protection</a> · <a href="https://www.rfc-editor.org/rfc/rfc8461.html#section-5" target="_blank" rel="noopener">MTA-STS policy enforcement</a></p>
    </section>

    <h4 style="font-family:var(--font-mono);font-size:0.85rem;color:var(--color-crqc);margin-bottom:1rem;text-transform:uppercase;letter-spacing:0.06em">
      Example: PrayerWarriors — Ministry App Analysis
    </h4>

    <!-- tabindex="0": this wrapper scrolls at narrow widths and, unlike the
         exhibit 2 and 4 tables, holds nothing focusable (no sortable headers),
         so without it the table is unreachable by keyboard (WCAG 2.1.1). -->
    <div class="table-scroll" role="region" aria-label="PrayerWarriors data asset recommendations" tabindex="0">
    <table class="personal-table">
      <thead><tr>
        <th scope="col">Data Asset</th>
        <th scope="col">Sensitivity Lifetime</th>
        <th scope="col">Recommended Algorithm(s)</th>
        <th scope="col">Notes</th>
      </tr></thead>
      <tbody>
        <tr>
          <td>Prayer requests<br><small style="color:var(--color-text-muted)">(personal, often deeply private)</small></td>
          <td>Permanent (user lifetime)</td>
          <td>
            <span class="algo-recommended">AES-256-GCM</span><br>
            <span class="algo-recommended">ML-KEM-768 (KEM)</span><br>
            <small>E2E encrypted at rest</small>
          </td>
          <td>Users' spiritual and personal concerns — indefinite sensitivity. E2E encryption by design; server sees only ciphertext.</td>
        </tr>
        <tr>
          <td>User accounts<br><small style="color:var(--color-text-muted)">(email, name, identity)</small></td>
          <td>3–5 years active</td>
          <td>
            <span class="algo-recommended">AES-256-GCM</span><br>
            <span class="algo-recommended">Argon2id (passwords)</span><br>
            <small>With crypto-agile abstraction</small>
          </td>
          <td>Low-medium sensitivity. Wrap in a crypto-agile interface so you can upgrade when needed. No RSA for key wrapping.</td>
        </tr>
        <tr>
          <td>Partner messages<br><small style="color:var(--color-text-muted)">(prayer partner chat)</small></td>
          <td>Indefinite (E2E)</td>
          <td>
            <span class="algo-recommended">Signal PQXDH + Triple Ratchet</span><br>
            <span class="algo-recommended">X25519 + ML-KEM-768 hybrid</span><br>
            <span class="algo-recommended">AES-256-GCM</span>
          </td>
          <td>Use an analyzed hybrid whose protection depends on its component, combiner and protocol assumptions. A classical fallback depends on the classical component still holding. <a href="https://blog.google/security/keeping-https-connections-safe-in-chrome/" target="_blank" rel="noopener">Chrome recommends X25519MLKEM768</a>; that recommendation is not a finding about a particular curve. <a href="https://csrc.nist.gov/pubs/ir/8547/final" target="_blank" rel="noopener">NIST IR 8547 §3.2.1</a> allows this composite mode — an SP 800-56C key derivation over a classical shared secret concatenated with the FIPS 203 one. Signal's own deployment pairs PQXDH for session setup — X25519 with CRYSTALS-Kyber, per its <a href="https://signal.org/blog/pqxdh/" target="_blank" rel="noopener">19 September 2023 announcement</a> — with the Triple Ratchet, which runs the Sparse Post Quantum Ratchet (SPQR, ML-KEM-768) alongside the Double Ratchet (<a href="https://signal.org/blog/spqr/" target="_blank" rel="noopener">2 October 2025</a>).</td>
        </tr>
        <tr>
          <td>Media attachments<br><small style="color:var(--color-text-muted)">(voice prayers, photos)</small></td>
          <td>10+ years (personal albums)</td>
          <td>
            <span class="algo-recommended">AES-256-GCM</span><br>
            <small>Keys wrapped with ML-KEM-768</small>
          </td>
          <td>AES-256 symmetric is quantum-safe (Grover → 128-bit). Protect the key transport with PQ-safe KEM. This is already safe.</td>
        </tr>
        <tr>
          <td>Relationship graph<br><small style="color:var(--color-text-muted)">(who prays with whom)</small></td>
          <td>5–10 years</td>
          <td>
            <span class="algo-recommended">AES-256-GCM</span><br>
            <small>Application-level access control</small>
          </td>
          <td>Social graph can reveal community structure — warrants encryption at rest. Medium sensitivity horizon — AES-256 is sufficient.</td>
        </tr>
      </tbody>
    </table>
    </div><!-- /.table-scroll -->

    <div style="margin-bottom:1.5rem">
      <div class="field-label" style="margin-bottom:0.75rem">Mosca Check: PrayerWarriors Prayer Requests</div>
      <div id="e5-mosca-check"></div>
    </div>

    <div style="margin-bottom:1.5rem">
      <div class="field-label" style="margin-bottom:0.5rem">Related Tools in This Series</div>
      <div class="related-links">
        <a class="related-link" href="https://systemslibrarian.github.io/crypto-lab-harvest-vault/">crypto-lab-harvest-vault</a>
        <a class="related-link" href="https://systemslibrarian.github.io/crypto-lab-pq-rotation/">crypto-lab-pq-rotation</a>
        <a class="related-link" href="https://systemslibrarian.github.io/crypto-lab-pq-tls-handshake/">crypto-lab-pq-tls-handshake</a>
        <a class="related-link" href="https://systemslibrarian.github.io/crypto-lab-shor/">crypto-lab-shor</a>
        <a class="related-link" href="https://systemslibrarian.github.io/crypto-lab-grover/">crypto-lab-grover</a>
        <a class="related-link" href="https://systemslibrarian.github.io/crypto-lab-kyber-vault/">crypto-lab-kyber-vault</a>
        <a class="related-link" href="https://systemslibrarian.github.io/crypto-lab-dilithium-seal/">crypto-lab-dilithium-seal</a>
        <a class="related-link" href="https://systemslibrarian.github.io/crypto-lab-lms-xmss/">crypto-lab-lms-xmss</a>
      </div>
    </div>
  </div>
</div>`;
}

function initExhibit5(): void {
  // Show Mosca check for PrayerWarriors prayer requests using ML-KEM-768 vs RSA-2048
  const resultEl = document.getElementById('e5-mosca-check') as HTMLElement;

  const vulnerable = assessRisk('Prayer Requests (RSA-2048)', 'RSA-2048', 50, 3, CRQC_SCENARIOS[1]);
  const safe       = assessRisk('Prayer Requests (ML-KEM-768)', 'ML-KEM-768', 50, 3, CRQC_SCENARIOS[1]);

  resultEl.innerHTML = `
    <div class="two-col-grid" style="gap:1rem;margin-bottom:0">
      <div class="result-verdict ${vulnerable.riskLevel}">
        <div class="verdict-level" style="font-size:0.95rem">${riskIcon(vulnerable.riskLevel)} If using RSA-2048</div>
        <div class="verdict-detail">X=50y + Y=3y = 53y &gt; Z=${vulnerable.moscaInequality.Z}y<br>
        <strong>Planning shortfall of ${formatYears(-vulnerable.moscaInequality.marginYears)}.</strong><br>
        User's prayer history harvested today, decrypted when CRQC arrives.</div>
      </div>
      <div class="result-verdict ${safe.riskLevel}">
        <div class="verdict-level" style="font-size:0.95rem">${riskIcon(safe.riskLevel)} If using ML-KEM-768</div>
        <div class="verdict-detail">No known practical quantum attack.<br>
        <strong>Harvest-now risk: NONE under this model.</strong><br>
        Quantum-safe from deployment, but not a reason to stop maintaining it. Deploy it as a hybrid with X25519 and keep the system crypto-agile, so the KEM can be swapped if lattice cryptanalysis advances.</div>
      </div>
    </div>`;
}

// ─── Exhibit 6 — Migration, Executed ─────────────────────────────────────────
//
// Exhibits 1-5 project *when* an asset crosses the line. None of them showed
// what "migrate" does to bytes — and that gap hides the distinction planners
// most need: re-keying fixes the data you still hold and does nothing at all
// for the data that already left. This exhibit makes the learner do both and
// then measures the difference under one real attack. See src/rekey.ts for the
// cryptography and its stated scale.

interface E6State {
  key: ToyRsaKey | null;
  items: ProtectedItem[];
  migrated: boolean;
  factors: FactorResult | null;
  outcomes: Map<string, AttackOutcome> | null;
  busy: boolean;
  status: string;
}

const e6: E6State = {
  key: null,
  items: [],
  migrated: false,
  factors: null,
  outcomes: null,
  busy: false,
  status: 'Setting up the scenario…',
};

function e6Hex(bytes: Uint8Array, n: number): string {
  return Array.from(bytes.slice(0, n), (b) => b.toString(16).padStart(2, '0')).join('');
}

function renderExhibit6(): string {
  const orgOptions = PRESET_ORGANIZATIONS.map(
    (o, i) => `<option value="${i}">${esc(o.name)}</option>`
  ).join('');

  return `
<div class="exhibit" id="exhibit-6">
  <div class="exhibit-header">
    <span class="exhibit-number">EXHIBIT 6</span>
    <h3>Migration, Executed — What Re-Keying Actually Protects</h3>
  </div>
  <div class="exhibit-body">
    <p class="e6-intro">Every other exhibit here projects <em>when</em> an asset crosses the line. This one runs the
      cryptography. Your organization's records are protected with a real (tiny) RSA-KEM. Migrate them to a locally held
      AES-256 key, then let a CRQC arrive and factor the modulus for real. The records you still hold survive it. The
      sessions an adversary copied off the wire in 2026 do not — and no migration you perform afterwards changes that.</p>

    <p class="e6-scale"><strong>Toy scale, stated plainly.</strong> The modulus here is two 32-bit primes; RSA-2048 is
      2048 bits. It is small so Pollard's rho finishes in this tab — not an argument that RSA-2048 is weak today. It
      stands in for what Shor's period finding does to a real modulus, which is not a search at all. The AES-256-GCM and
      the RSA-KEM construction (SHA-256 over the recovered integer) are production shape.</p>

    <div class="delay-controls">
      <div class="field-group">
        <label class="field-label" for="e6-org">Organization</label>
        <select id="e6-org">${orgOptions}</select>
      </div>
    </div>

    <div class="e6-buttons">
      <button type="button" class="toolbar-btn" id="e6-migrate">Migrate the archive to AES-256</button>
      <button type="button" class="toolbar-btn" id="e6-attack">CRQC arrives — factor the modulus</button>
      <button type="button" class="toolbar-btn" id="e6-reset">Reset scenario</button>
    </div>

    <p class="e6-status" id="e6-status" role="status" aria-live="polite">${esc(e6.status)}</p>
    <div id="e6-content"></div>
  </div>
</div>`;
}

function e6VerdictHtml(): string {
  if (!e6.outcomes || !e6.factors || !e6.key) return '';
  const rows = e6.items.map((item) => ({ item, outcome: e6.outcomes!.get(item.record.id)! }));
  const archive = rows.filter((r) => r.item.record.holding === 'archive');
  const captured = rows.filter((r) => r.item.record.holding === 'captured');
  const archiveRead = archive.filter((r) => r.outcome.recovered);
  const capturedRead = captured.filter((r) => r.outcome.recovered);
  const exact = rows.filter((r) => r.outcome.recovered && r.outcome.plaintext === r.item.plaintext);

  const took = e6.factors.elapsedMs < 1 ? 'under 1' : String(Math.round(e6.factors.elapsedMs));
  const lines: string[] = [
    `Factored the ${e6.key.modulusBits}-bit modulus in <strong>${e6.factors.iterations.toLocaleString('en-US')}</strong> Pollard's-rho iterations (${took} ms) and recovered the private exponent.`,
    `Records you still hold: <strong>${archiveRead.length} of ${archive.length}</strong> read. Sessions already captured off the wire: <strong>${capturedRead.length} of ${captured.length}</strong> read.`,
  ];

  if (!e6.migrated) {
    lines.push(
      'Nothing was migrated before the CRQC arrived, so every record still had an RSA wrapper to break. This is the row of the cost-of-delay table you do not want to be standing on.'
    );
  } else if (archiveRead.length === 0 && capturedRead.length === captured.length) {
    lines.push(
      'The migration held for everything inside the perimeter and for nothing outside it. Same attacker, same factorization, same run — the only difference is who already had a copy.'
    );
  }
  lines.push(
    `${exact.length} recovered record(s) came back byte-identical to the original text. Re-keyed records were still attacked: the attacker derived a key from the private exponent it had just recovered, and AES-GCM rejected it.`
  );

  const good = e6.migrated && archiveRead.length === 0;
  return `<div class="delay-insight e6-verdict ${good ? 'e6-good' : 'e6-bad'}">
    <strong>What this run showed.</strong> ${lines.join(' ')}
  </div>`;
}

function e6ContentHtml(): string {
  if (e6.items.length === 0 || !e6.key) return '<p class="e6-intro">No scenario loaded.</p>';

  const rows = e6.items
    .map((item) => {
      const outcome = e6.outcomes?.get(item.record.id);
      const at = !outcome
        ? '<span class="e6-pending">not attacked yet</span>'
        : outcome.recovered
          ? `<span class="e6-read">READ</span> <span class="e6-plain">${esc(outcome.plaintext ?? '')}</span><br><small>${esc(outcome.method)}</small>`
          : `<span class="e6-held">NOT READ</span><br><small>${esc(outcome.method)}</small>`;
      return `<tr>
        <th scope="row">${esc(item.record.label)}</th>
        <td>${item.record.holding === 'archive' ? 'Archive — you still hold it' : 'Wire — the adversary holds a copy'}</td>
        <td>${item.record.protection === 'rsa-kem' ? `RSA-KEM (${e6.key?.modulusBits ?? 0}-bit n) + AES-256-GCM` : 'AES-256-GCM, locally held key'}</td>
        <td class="e6-bytes">${e6Hex(item.record.ciphertext, 8)}…</td>
        <td>${at}</td>
      </tr>`;
    })
    .join('');

  return `
    <div class="table-scroll" role="region" aria-label="Protected records and what the CRQC could read" tabindex="0">
      <table class="asset-table e6-table">
        <caption>Modulus n = ${esc(e6.key.n.toString())} · e = 65537 · every byte below was produced in this tab</caption>
        <thead><tr>
          <th scope="col">Record</th>
          <th scope="col">Where it lives</th>
          <th scope="col">Protected by</th>
          <th scope="col">Stored bytes</th>
          <th scope="col">At CRQC</th>
        </tr></thead>
        <tbody>${rows}</tbody>
      </table>
    </div>
    ${e6VerdictHtml()}`;
}

function e6Paint(): void {
  const content = document.getElementById('e6-content');
  if (content) content.innerHTML = e6ContentHtml();
  const status = document.getElementById('e6-status');
  if (status) status.textContent = e6.status;
  const migrate = document.getElementById('e6-migrate') as HTMLButtonElement | null;
  if (migrate) {
    migrate.disabled = e6.busy || e6.migrated || e6.items.length === 0;
    migrate.textContent = e6.migrated
      ? 'Archive migrated to AES-256'
      : 'Migrate the archive to AES-256';
  }
  const attack = document.getElementById('e6-attack') as HTMLButtonElement | null;
  if (attack) attack.disabled = e6.busy || e6.items.length === 0;
  const reset = document.getElementById('e6-reset') as HTMLButtonElement | null;
  if (reset) reset.disabled = e6.busy;
}

async function e6Setup(orgIndex: number): Promise<void> {
  if (e6.busy) return;
  e6.busy = true;
  e6.status = 'Generating a toy RSA key and protecting the scenario…';
  e6Paint();
  const org = PRESET_ORGANIZATIONS[orgIndex] ?? PRESET_ORGANIZATIONS[0];
  const key = generateToyRsaKey();
  const assets = org.assets.slice(0, 3);
  const items: ProtectedItem[] = [];
  for (let i = 0; i < assets.length; i += 1) {
    items.push(
      await protectWithRsaKem(
        key,
        `a${i}`,
        assets[i].name,
        'archive',
        `${assets[i].name} — ${assets[i].dataType}, ${assets[i].dataLifetimeYears}-year shelf life`
      )
    );
  }
  for (let i = 0; i < Math.min(2, assets.length); i += 1) {
    items.push(
      await protectWithRsaKem(
        key,
        `c${i}`,
        `2026 session: ${assets[i].name}`,
        'captured',
        `TLS session to ${org.name} carrying ${assets[i].name}`
      )
    );
  }
  e6.key = key;
  e6.items = items;
  e6.migrated = false;
  e6.factors = null;
  e6.outcomes = null;
  e6.status = `${items.length} records protected under one ${key.modulusBits}-bit RSA-KEM key. Nothing has been attacked yet.`;
  e6.busy = false;
  e6Paint();
}

async function e6Migrate(): Promise<void> {
  if (e6.busy || !e6.key || e6.migrated) return;
  e6.busy = true;
  e6.status = 'Unwrapping each record you hold and re-encrypting it under a fresh AES-256 key…';
  e6Paint();
  const localKey = crypto.getRandomValues(new Uint8Array(32));
  const migrated: ProtectedItem[] = [];
  for (const item of e6.items) {
    // Only what you still hold can be re-keyed. The adversary's copies are not
    // yours to touch — that is the exhibit.
    migrated.push(
      item.record.holding === 'archive' ? await migrateToLocalAes(item, e6.key, localKey) : item
    );
  }
  e6.items = migrated;
  e6.migrated = true;
  e6.outcomes = null;
  const count = migrated.filter((i) => i.record.protection === 'aes-local').length;
  e6.status = `${count} archived record(s) re-keyed to AES-256-GCM under a key that never touched RSA. The ${migrated.length - count} already-captured session(s) were not reachable.`;
  e6.busy = false;
  e6Paint();
}

async function e6Attack(): Promise<void> {
  if (e6.busy || !e6.key || e6.items.length === 0) return;
  e6.busy = true;
  e6.outcomes = null;
  e6.status = 'CRQC arrives: factoring the modulus…';
  e6Paint();
  await new Promise((resolve) => window.setTimeout(resolve, 0));
  const key = e6.key;
  const factors = factorPollardRho(key.n);
  const outcomes = new Map<string, AttackOutcome>();
  for (const item of e6.items) {
    outcomes.set(item.record.id, await attackRecord(item.record, key.n, key.e, factors));
  }
  e6.factors = factors;
  e6.outcomes = outcomes;
  const read = [...outcomes.values()].filter((o) => o.recovered).length;
  e6.status = `CRQC complete: ${read} of ${e6.items.length} record(s) read.`;
  e6.busy = false;
  e6Paint();
}

function initExhibit6(): void {
  const orgSel = document.getElementById('e6-org') as HTMLSelectElement | null;
  orgSel?.addEventListener('change', () => {
    void e6Setup(parseInt(orgSel.value, 10));
  });
  document.getElementById('e6-migrate')?.addEventListener('click', () => {
    void e6Migrate();
  });
  document.getElementById('e6-attack')?.addEventListener('click', () => {
    void e6Attack();
  });
  document.getElementById('e6-reset')?.addEventListener('click', () => {
    void e6Setup(parseInt(orgSel?.value ?? '0', 10));
  });
  // WebCrypto is required for this exhibit; every other exhibit works without it.
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    void e6Setup(parseInt(orgSel?.value ?? '0', 10));
  } else {
    e6.status = 'This exhibit needs WebCrypto (a secure context). The rest of the page is unaffected.';
    e6Paint();
  }
}

// ─── Bootstrap ────────────────────────────────────────────────────────────────

/**
 * Keep an OPEN jargon popover inside the viewport.
 *
 * `.gloss-pop` is absolutely positioned at `left: 0` against an inline trigger
 * and is 20rem wide, so a trigger anywhere in the right-hand half of the
 * content column opens a box that runs off the right edge of the page — a WCAG
 * 1.4.10 reflow failure and, at 380px, a popover you cannot read the end of.
 * The closed case is handled in CSS by taking the box out of layout entirely
 * (see the note on `.gloss-pop`); this handles the open one.
 *
 * Delegated from `document`, deliberately: several exhibits re-render their
 * glosses through `innerHTML` on every control change (exhibit 1's algorithm
 * status is rebuilt on every keystroke of the sliders), so per-element
 * listeners attached once at boot would be discarded within seconds of load.
 * By the time `pointerover` or `focusin` fires, the CSS `:hover` / `:focus`
 * state has already applied and the box has real geometry to measure.
 */
function initGlosses(): void {
  const MARGIN = 8;
  const place = (trigger: HTMLElement): void => {
    const pop = trigger.querySelector<HTMLElement>('.gloss-pop');
    if (!pop) return;
    pop.style.left = '0px';
    const anchor = trigger.getBoundingClientRect();
    const width = pop.offsetWidth;
    if (width === 0) return;
    const viewport = document.documentElement.clientWidth;
    // How far left the box must move to end before the right edge, never past
    // the left edge — a box wider than the viewport is pinned to the left.
    const overshoot = anchor.left + width + MARGIN - viewport;
    const shift = Math.max(MARGIN - anchor.left, Math.min(0, -overshoot));
    pop.style.left = `${Math.round(shift)}px`;
  };
  const onEnter = (event: Event): void => {
    const target = event.target as Element | null;
    const trigger = target?.closest?.('.gloss');
    if (trigger) place(trigger as HTMLElement);
  };
  document.addEventListener('pointerover', onEnter);
  document.addEventListener('focusin', onEnter);
}

function buildApp(): void {
  const app = document.getElementById('app');
  if (!app) return;

  app.innerHTML = `
<main class="app-main" id="main-content" role="main">
  <header class="cl-hero">
    <div class="cl-hero-main">
      <h1 class="cl-hero-title">HNDL Timeline</h1>
      <p class="cl-hero-sub">Mosca Inequality · X + Y &gt; Z · Harvest-Now-Decrypt-Later</p>
      <p class="cl-hero-desc">Explore a data asset's shelf life, PQC migration time and an assumed CRQC arrival. The Mosca Inequality produces a timing-model result for the selected scenario, not an assessment of current algorithm security.</p>
      <div class="hero-actions">
        <button class="print-btn" id="print-btn" type="button" aria-label="Print this report">🖶 Print</button>
      </div>
    </div>
    <aside class="cl-hero-why" aria-label="Why it matters">
      <span class="cl-hero-why-label">WHY IT MATTERS</span>
      <p class="cl-hero-why-text">An adversary can record encrypted traffic now for a possible future quantum attack. Governments and browsers are also accelerating migration today. Use the timing model alongside current policy and advisories; its assumed dates do not set an official deadline.</p>
    </aside>
  </header>

  <nav class="exhibit-strip exhibit-nav" aria-label="Exhibits" id="exhibit-nav">
    <ol role="list">
      <li><a class="exhibit-strip-item" href="#exhibit-1" data-target="exhibit-1"><span class="exhibit-strip-num" aria-hidden="true">01</span> Calculator</a></li>
      <li><a class="exhibit-strip-item" href="#exhibit-2" data-target="exhibit-2"><span class="exhibit-strip-num" aria-hidden="true">02</span> Org Profile</a></li>
      <li><a class="exhibit-strip-item" href="#exhibit-3" data-target="exhibit-3"><span class="exhibit-strip-num" aria-hidden="true">03</span> Exposure Curve</a></li>
      <li><a class="exhibit-strip-item" href="#exhibit-4" data-target="exhibit-4"><span class="exhibit-strip-num" aria-hidden="true">04</span> Cost of Delay</a></li>
      <li><a class="exhibit-strip-item" href="#exhibit-5" data-target="exhibit-5"><span class="exhibit-strip-num" aria-hidden="true">05</span> Personal</a></li>
      <li><a class="exhibit-strip-item" href="#exhibit-6" data-target="exhibit-6"><span class="exhibit-strip-num" aria-hidden="true">06</span> Migration Executed</a></li>
      <li><a class="exhibit-strip-item" href="#challenge" data-target="challenge"><span class="exhibit-strip-num" aria-hidden="true">07</span> Challenge</a></li>
    </ol>
  </nav>

  ${curveStatusMarkup}

  <section class="model-scope" aria-labelledby="model-scope-title">
    <h2 id="model-scope-title" tabindex="-1">What this timing model can tell you</h2>
    <p>The calculators explore the harvest-now-decrypt-later scenario you choose. They do not test for current cryptographic weaknesses. Their dates, risk scores and recommendations are model outputs. A low or zero modeled exposure does not postpone applicable migration guidance. The dated notice above and <a href="#guidance-dec-2026">official guidance below</a> are separate from the unchanged timeline assumptions.</p>
  </section>

  <div class="mosca-banner">
    <h2>The Mosca Inequality — Is Your Data Already at Risk?</h2>
    <div class="mosca-formula">
      <span class="var-x">X</span>
      <span class="op">+</span>
      <span class="var-y">Y</span>
      <span class="op">&gt;</span>
      <span class="var-z">Z</span>
      <span class="op" style="margin-left:2rem;font-size:0.9rem;color:var(--color-text-muted)">→ MIGRATION SCHEDULE SHORTFALL IN THIS SCENARIO</span>
    </div>
    <dl class="mosca-legend">
      <div><dt class="term-x">X</dt> <dd>= years data must stay secret (shelf life)</dd></div>
      <div><dt class="term-y">Y</dt> <dd>= years to complete PQC migration</dd></div>
      <div><dt class="term-z">Z</dt> <dd>= years until ${gloss('crqc')} arrives</dd></div>
    </dl>
    <p style="font-size:0.75rem;color:var(--color-text-dim);margin-top:0.75rem">
      Citation: Michele Mosca, "Cybersecurity in an era with quantum computers: will we be ready?" IEEE Security &amp; Privacy, 2018.
      CRQC estimates: Mosca &amp; Piani, GRI/evolutionQ Quantum Threat Timeline Report 2024 —
      averaged probability that a CRQC exists by each horizon, not the share of experts
      (10-year: ~19–34% across the report's pessimistic and optimistic readings ·
      15-year: ~39% · 20-year: ~60%, both pessimistic reading).
    </p>
  </div>

  <details class="sources-panel">
    <summary>Sources &amp; Methodology</summary>
    <div class="sources-grid">
      <div>
        <h3>Foundational Citations</h3>
        <ul>
          <li><strong>Mosca, M. (2018).</strong> "Cybersecurity in an era with quantum computers: will we be ready?" <em>IEEE Security &amp; Privacy</em> 16(5), 38–41.</li>
          <li><strong>Mosca, M. &amp; Piani, M. (2024).</strong> <em>Quantum Threat Timeline Report 2024.</em> Global Risk Institute / evolutionQ. Historical survey retained for this teaching scenario. The <a href="https://globalriskinstitute.org/publication/quantum-threat-timeline-report-2025b/" target="_blank" rel="noopener">2025 report</a>, published 9 March 2026, is a distinct survey of 26 experts; its executive-perspectives companion is separate.</li>
          <li><strong>Brassard, Høyer &amp; Tapp (1997).</strong> Quantum cryptanalysis of hash functions — collision resistance.</li>
          <li><strong>Gidney (2025).</strong> Sub-million-qubit RSA-2048 factoring estimate.</li>
        </ul>
      </div>
      <div>
        <h3>NIST PQC Standards (2024)</h3>
        <ul>
          <li><a href="https://csrc.nist.gov/pubs/fips/203/final" target="_blank" rel="noopener"><strong>FIPS 203</strong></a> — ML-KEM, shared-secret establishment for encryption (final, 13 August 2024).</li>
          <li><a href="https://csrc.nist.gov/pubs/fips/204/final" target="_blank" rel="noopener"><strong>FIPS 204</strong></a> — ML-DSA, authenticity and integrity (final, 13 August 2024).</li>
          <li><strong>FIPS 205</strong> — SLH-DSA (Hash-Based Signature).</li>
        </ul>
      </div>
      <div>
        <h3>Government Guidance</h3>
        <ul>
          <li><strong>NSA CNSA 2.0 (2022)</strong> — Commercial National Security Algorithm Suite 2.0; firmware guidance per the CNSA 2.0 FAQ (October 2026 Ver. 2.2).</li>
          <li><strong>IETF RFC 8391</strong> — XMSS hash-based signatures.</li>
          <li><strong>NIST SP 800-208</strong> — Stateful hash-based signature schemes.</li>
          <li><strong>NIST SP 1800-38B</strong> — <em>Quantum Readiness: Cryptographic Discovery</em>, an NCCoE practice guide (Volume B of the SP 1800-38 migration series). It covers discovery tooling, not hybrid TLS or migration timelines.</li>
        </ul>
      </div>
      <div>
        <h3>Methodology Notes</h3>
        <ul>
          <li>The Mosca Inequality is a <em>planning</em> framework, not a compliance tool — satisfying it does not guarantee security.</li>
          <li>The HNDL calculators exclude signature-only and hash choices. A signing-key break creates future forgery and verification risk, not retrospective plaintext recovery. <a href="https://csrc.nist.gov/pubs/ir/8547/final" target="_blank" rel="noopener">NIST IR 8547, final report (27 October 2026)</a>, distinguishes these migration use cases.</li>
          <li>The 2024 survey covered five horizons. The chart omits five years. At 10, 15 and 20 years some scenarios use reported averages. At 30 years every curve uses the lab’s 20-year value plus five percentage points, capped at 99%.</li>
          <li>Quantum-safe algorithms are pinned to 0% exposure regardless of Mosca math. That pin models the CRQC threat this page is about. It is not a claim that the underlying math can never weaken. In November 2026 <a href="https://github.com/anthropics/formal-math/blob/487d55985d80f85f6b749248c513ec43eae38336/lattices/papers/01-quasi-polynomial-quantum-algorithms.pdf" target="_blank" rel="noopener"><em>Galactic quasi-polynomial quantum algorithms for integral and module lattices</em> (Anthropic)</a> gave quantum algorithms for Module-LWE that are asymptotically fast as the ring degree grows. The paper states they are not practical for the parameter sets of ML-KEM and ML-DSA, so the pin stands. It is the reason the recommendations here are hybrid and crypto-agile.</li>
          <li>The abstract Grover query bound is 2^64 for AES-128, but this is not a practical AES break. <a href="https://csrc.nist.gov/Projects/post-quantum-cryptography/faqs" target="_blank" rel="noopener">NIST's PQC FAQ (AES question added 18 November 2018)</a> says current AES-128/192/256 can continue and practical Grover advantage may be little or none. The AES-128 chart's 0.5 multiplier is an illustrative model choice, not a quantitative forecast or migration directive.</li>
          <li>Planner as-of year is fixed at <strong>${CURRENT_YEAR}</strong>. Historical survey horizons remain anchored to <strong>${SURVEY_YEAR}</strong> (2034/2039/2044/2054 on the chart); illustrative arrival offsets are separate model assumptions. Neither date silently follows the system clock.</li>
        </ul>
      </div>
    </div>
  </details>

  ${renderHarvestTimeline()}
  ${renderExhibit1()}
  ${renderExhibit2()}
  ${renderExhibit3()}
  ${renderExhibit4()}
  ${renderExhibit5()}
  ${renderExhibit6()}
  <section id="curve-status-sources" class="further-reading" aria-labelledby="curve-status-sources-title">
    <h2 id="curve-status-sources-title">Curve status sources</h2>
    <p><a href="https://github.com/systemslibrarian/crypto-lab/blob/main/docs/curve-status-2026-12.md">Curve status · Dec 2026</a> — shared policy and advisory notice, source links, and the OFFICIAL ACTION / REPORTED / NOT NAMED distinction.</p>
  </section>
</main>`;

  initCurveStatus();
  initGlosses();
  document.getElementById('print-btn')?.addEventListener('click', () => window.print());
  initExhibitNav();
  initExhibit1();
  initExhibit2();
  initExhibit3();
  initExhibit4();
  initExhibit5();
  initExhibit6();
}

buildApp();

// The unit tests mount the exhibits alone, without the Challenge's place in index.html.
const challenge = document.getElementById('challenge');
if (challenge) void import('./student-challenge.ts').then((panel) => panel.mountHarvestTimelineChallenge(challenge));
