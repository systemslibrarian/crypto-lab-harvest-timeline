# crypto-lab-harvest-timeline

[![Deploy](https://github.com/systemslibrarian/crypto-lab-harvest-timeline/actions/workflows/deploy.yml/badge.svg)](https://github.com/systemslibrarian/crypto-lab-harvest-timeline/actions/workflows/deploy.yml)

Exhibit 5 follows an email through two relays. It distinguishes each hop’s negotiated transport protection, policy on TLS failure, and end-to-end encryption of the body.

## What It Is

This tool explores Harvest-Now-Decrypt-Later timing under selected assumptions for data types, algorithms, and organizations. Its risk scores and migration suggestions are model outputs, not assessments of current algorithm security. A low or zero modeled exposure does not postpone applicable official migration guidance. It is built around the **Mosca Inequality**:

The HNDL calculators and exposure chart accept **confidentiality paths** only: a vulnerable public-key encryption/key-establishment step can expose recorded ciphertext after a future quantum attack. ECDSA, Ed25519, ML-DSA, and hash functions are excluded from those decryption estimates. Classical signature keys do need a post-quantum migration for future authenticity and forgery resistance, especially for long-lived firmware, trust anchors, and signing infrastructure; breaking such a signing key alone does not reveal old encrypted plaintext. This separation follows [NIST IR 8547, final report, §§3–3.1.3 (27 October 2026)](https://csrc.nist.gov/pubs/ir/8547/final), alongside final [FIPS 203](https://csrc.nist.gov/pubs/fips/203/final) for ML-KEM key establishment and [FIPS 204](https://csrc.nist.gov/pubs/fips/204/final) for ML-DSA signatures (both 13 August 2024).

The preset portfolios are illustrative confidentiality configurations: `ECDH + AES-256` means their encryption keys came through classical elliptic-curve key agreement, `RSA + AES-256` assumes the RSA key transports the AES key, and AES-256 alone models a separately managed symmetric key. Their certificate or code-signing mechanisms are independent inventory items, not a cause of the displayed TB decryption. Migration advice for those signatures belongs to a separate authenticity plan.

**AES is a different quantum question.** Grover's square-root query bound gives an idealized `2^64` search for AES-128 and `2^128` for AES-256, but says little about the resources and sequential depth of an actual attack. [NIST's PQC FAQ, “should we double the key length for AES?” (question added 18 November 2018)](https://csrc.nist.gov/Projects/post-quantum-cryptography/faqs) says current AES-128/192/256 may continue and AES-128 is likely secure for decades under its stated assumptions. The calculator therefore does not classify AES-128 as a harvest-now-decrypt-later break or prescribe an AES-only migration. Its chart retains a clearly labeled *hypothetical* 0.5 probability scaling as a visual teaching exercise; that factor is not derived from Grover or NIST and is not a forecast of AES ciphertext recovery.

```
X + Y > Z  →  MIGRATION SCHEDULE SHORTFALL IN THIS SCENARIO

  X = data shelf life (years data must stay secret)
  Y = migration time (years to deploy PQC protection)
  Z = CRQC arrival time (years until cryptographically-relevant quantum computer)
```

*Citation: Michele Mosca, "Cybersecurity in an era with quantum computers: will we be ready?" IEEE Security & Privacy, 2018.*

The model calls the arrival of a cryptographically relevant quantum computer (CRQC) **Q-Day**. Fault tolerance controls errors. A CRQC also has the scale and speed to compromise a deployed public-key system in practice. A hardware release date alone cannot tell us Z.

CRQC arrival probabilities use the **GRI/evolutionQ Quantum Threat Timeline Report 2024** (Mosca & Piani, December 2024) — an intentionally **historical 2024** teaching scenario, not the latest survey. The survey asks each expert for a likelihood band, then averages those bands two ways: an "optimistic" reading takes the upper edge of each band, a "pessimistic" reading the lower edge. The figures below are those **averaged probabilities that a CRQC exists by each horizon** — they are not the share of experts holding a view:

| Horizon | 10-year | 15-year | 20-year |
|---------|---------|---------|---------|
| Averaged probability | ~19% (pessimistic) to ~34% (optimistic) | ~39% (pessimistic) | ~60% (pessimistic) |

The report publishes the pessimistic reading at all three horizons but the optimistic reading only at 5 years (~14%) and 10 years (~34%), so this demo's aggressive and median scenarios extrapolate beyond 10 years rather than quoting the report. Separately, the report also counts respondents — at 15 years, 21 of 32 experts put the likelihood at about 50% or more — but that is a different statistic from the averaged probability and is not what the curves plot.

The 2024 survey asked about 5, 10, 15, 20 and 30 years. The chart omits the five-year point. At 10, 15 and 20 years the chart mixes reported values with scenario assumptions. At 30 years (2054) every curve uses its own 20-year value plus five percentage points, capped at 99%. All horizons use 2024 as their origin, independently of the planner’s 2026 as-of year. Arrival offsets used by the Mosca calculator are separate illustrative assumptions. The smooth curves and Grover modifier are models, not calibrated forecasts or individualized decryption probabilities.

The [2025 expert survey](https://globalriskinstitute.org/publication/quantum-threat-timeline-report-2025b/), published 9 March 2026, surveyed 26 experts and reports newer estimates: 28–49% at ten years and 51–70% at fifteen years. Those estimates are not silently substituted into the historical curves; the executive-perspectives companion is a separate report.

The simulator compares supported confidentiality mechanisms across illustrative CRQC scenarios and organizational profiles.

The harvest illustration assumes that the selected protection prevents decryption at collection time. It does not assert that every curve is currently protected against classical attacks. The hybrid recommendation is conditional on component, combiner and protocol assumptions; a classical fallback requires that component to hold.

It also teaches the *mechanism* behind the accounting, not just the arithmetic: a **"How the harvest works" mini-timeline** shows ciphertext being copied today, stored for years, and potentially decrypted after a CRQC breaks the recorded classical key establishment; the terms **CRQC**, **Shor's algorithm**, and **Grover's algorithm** carry inline hover/focus glosses; the exposure chart distinguishes surveyed 2024 anchor horizons from smoothed interpolation. Selecting AES-128 overlays an **unscaled reference curve** to make the chart's arbitrary 0.5 teaching multiplier visible, with an explicit warning that it is not a Grover-derived decryption probability.

## Curve status · Dec 2026

Reviewed **31 December 2026**. These entries record policy and advisory status. They do not disclose an attack.

### OFFICIAL ACTION

- **U.S. joint statement · 30 December:** ODNI, ONCD, NSA, CISA and NIST list what to move to post-quantum cryptography first. **Mitigate immediately:** DSA, deprecated Diffie–Hellman groups (such as IKE groups 22, 23 and 24) and **pairing-based cryptography**. **Transition quickly:** prime-field elliptic curves other than **P-384 and P-521**, such as P-256 and Ed25519. The statement publishes no attack, cost, or security level, and does not mention RSA. [Joint statement](https://www.nist.gov/news-events/news/2026/12/usg-follow-joint-statement-post-quantum-cryptography)
- **NIST transition dates · 30 December:** These replace the dates in SP 800-131A and IR 8547. Elliptic curves smaller than 384 bits, including P-256 and Ed25519, are **deprecated now** and **disallowed after 2027**, except to verify signatures and recompute keys for information already protected. RSA, P-384 and P-521 are **deprecated after 2028**. NIST plans to disallow quantum-vulnerable public-key algorithms generally **after 2032**. The tables do not list X25519, secp256k1, pairings or hybrids by name. [NIST overview](https://csrc.nist.gov/projects/crypto-transitions) · [timelines](https://csrc.nist.gov/projects/crypto-transitions/timelines)
- **NSA · 2 December:** National Security Systems must accelerate their move to post-quantum cryptography. The advisory's inventory step flags elliptic curves other than **P-384 and P-521** for ECDH or ECDSA, and separately flags EdDSA and pairing-based cryptography. Those two exceptions apply to that inventory wording; they are not post-quantum protection. **RSA-3072 or P-384** are named as interim classical roots. [NSA press release](https://www.nsa.gov/Press-Room/Press-Releases-Statements/Press-Release-View/Article/4662430/nsa-advises-immediate-transition-to-post-quantum-cryptography-to-protect-nation/) · [advisory, §§1–3](https://media.defense.gov/2026/Dec/01/2004039413/-1/-1/0/CSA_Immediate_Actions_Push_Toward_PQC.PDF)
- **Chrome · 3 December, clarified 11 December:** From **15 March 2027**, Chrome intends to reject chains to a **Chrome Root Store** root if **any CA key**, including an intermediate, uses **ECDSA P-256 (secp256r1)**. Affected sites will show a full-page certificate warning. Replacement chains must have no P-256 CA key; CNSA 1.0 compliance is preferred. **Leaf P-256 keys are encouraged to migrate but are not blocked by this rule. Locally trusted private PKIs are excluded.** Chrome recommends hybrid **X25519MLKEM768** and plans Merkle Tree Certificate support in early 2027. It identifies no specific finding behind this policy. [Chrome announcement](https://blog.google/security/keeping-https-connections-safe-in-chrome/) · [Root Program scope](https://groups.google.com/a/ccadb.org/g/public/c/E4M_IG6VT_o)
- **Ethereum Foundation · 6 December:** “BN254 should now be treated as insecure, including against classical, non-quantum attackers.” The warning publishes no attack, cost, or security level. It states that Ethereum L1 and ordinary wallets are unaffected. [EF warning](https://blog.ethereum.org/2026/12/06/bn254-security-warning)

### REPORTED

The **New York Times** reported on 7 December that an unnamed source described a weakness in a weaker form of elliptic-curve cryptography. The curve was not named. Neither AI lab has confirmed that detail. [Original report](https://www.nytimes.com/2026/12/07/us/politics/nsa-encryption-ai.html) · [NYT reporting republished by the Inquirer, 8 December](https://www.inquirer.com/news/nation-world/ai-national-security-break-encryption-elliptic-curve-cryptography-anthropic-openai-china-20261208.html)

### NOT NAMED

**Anthropic and OpenAI's 5 December joint statement** says tests of unreleased models found weaknesses in some internet cryptography. It names no affected curve or algorithm. **secp256k1 and BLS12-381 are not named as affected curves in that statement or the EF warning.** The 30 December statement names neither, but its categories cover both: BLS12-381 is a pairing curve, and secp256k1 is a prime-field curve other than P-384 or P-521. “Not named” is not a security guarantee. [Joint statement](https://www.anthropic.com/news/joint-statement-cryptography)

The page presents this notice with a keyboard-accessible dismiss button. Dismissal lasts for the current page view; reload shows it again. Curve status sources retains the shared source link. The numerical model, historical survey assumptions, generated recommendations and cryptographic demonstration are unchanged. The earlier NIST/NSA guidance note remains separate.

## Curve status sources

- [Curve status · Dec 2026](https://github.com/systemslibrarian/crypto-lab/blob/main/docs/curve-status-2026-12.md) — shared notice and source verification, using OFFICIAL ACTION / REPORTED / NOT NAMED.
- [Chrome announcement](https://blog.google/security/keeping-https-connections-safe-in-chrome/) — current hybrid recommendation and CA-key policy.

## When to Use It

- Answering **"do I need to migrate, and when?"** for specific data assets in your organization
- Communicating the HNDL threat to non-technical executives or board members (regulatory risk + data exposure framing)
- Planning **migration priorities** based on data sensitivity lifetime, not just algorithm age
- Comparing the **cost of migrating now vs. waiting** 1, 2, 5, or 10 years
- **Building new systems** quantum-safe from day 1 (personal application section)
- Do NOT use it for making binding legal/regulatory compliance decisions without independent expert review — the Mosca Inequality is a planning framework and this is a teaching demo, not a compliance tool.

## Live Demo

**[systemslibrarian.github.io/crypto-lab-harvest-timeline](https://systemslibrarian.github.io/crypto-lab-harvest-timeline/)**

Six interactive exhibits let you compute X+Y vs Z for a single asset, profile a whole organization's portfolio, watch year-by-year exposure curves from 2026 to 2076 across all four CRQC scenarios, run a cost-of-delay what-if table, and generate quantum-safe architecture recommendations for new systems. Results update live as you change data type, algorithm, lifetimes, and scenario. Exhibit 6 then leaves projection behind and runs the cryptography: protect the organization's records under a real (toy) RSA-KEM, re-key what you still hold to AES-256, and let a CRQC factor the modulus for real. The [Challenge](#challenge-how-long-can-it-wait) after the exhibits asks for a Python program that makes a migration plan and adapts it when one assumption changes.

## Challenge: How Long Can It Wait?

The [Challenge panel](https://systemslibrarian.github.io/crypto-lab-harvest-timeline/#challenge) lets students write and run Python in the page. It has one exercise, at intermediate level.

| The program receives | It must return |
| --- | --- |
| a migration plan for six assets, with every assumption stated, and one change of an assumption | a list of six whole numbers, in the order of the assets: the longest wait in years, from 0 to 10, or -1 if even a start today is too late |

A game is won only when all answers agree with the lab. The lab computes no outcome before it has the answers. It then puts the change into the plan and tries every wait with the function behind Exhibit 4.

| Program | Predicted wins | Why |
| --- | --- | --- |
| The worked solution | every game | It counts back from the arrival of the quantum computer: minus the migration time, minus the time for which the data must stay secret. |
| The starter, which answers 0 for every asset | none | In every game at least one asset can wait 10 years and at least one is too late. |
| A program that forgets how long the data stays secret | none | Every plan has at least two assets for which this gives a wait that is too long. |
| The best guess without the plan | less than 1 in 40,000 | The answers are drawn first, and the likeliest list has a chance of 1 in 40,500. |

The page counts wins over 10 to 20 fresh games and shows the success rate with a 95% interval. An exception, a wrong return type or a timeout stops the run as an error and is never counted as a win. The result shows that the student's rule agrees with this lab's model. It does not show when a quantum computer will arrive.

The rules of the game are in `src/challenge/how-long-can-it-wait.ts`. Python runs in the browser with Pyodide, which is served from this site and is loaded only after the first run.

**Python kit.** The panel links to `harvest-timeline-python-kit.zip`, which plays the same game on your own computer. It needs Python 3.10 or newer and nothing else. Its source is in [`python/`](python/), with its own [README](python/README.md).

## What Can Go Wrong

- **CRQC estimates are uncertain.** The 2024 GRI survey gives ranges (~19–34% at 10 years, not point estimates), and averaging coarse likelihood bands is itself a simplification the report warns about. The aggressive scenario assumes breakthroughs that might not happen. The pessimistic assumes engineering bottlenecks that might be solved.
- **Data sensitivity lifetimes vary.** "30 years for medical records" is typical but specific records may be shorter or longer. Regulatory minimums are floors, not averages.
- **Migration times are estimates.** Actual migration time depends heavily on organizational maturity, vendor support, and crypto-agility. 5 years for a small org could be 2 with good architecture or 10 with legacy constraints.
- **Mosca Inequality is a planning tool, not a proof.** Satisfying the inequality doesn't guarantee safety — implementation vulnerabilities (like KyberSlash) could still leak data even with quantum-safe algorithms.
- **Simplifications.** Real organizations have thousands of cryptographic dependencies, complex migration sequencing, and technical debt. This tool gives first-order estimates.
- **Regulatory changes.** CNSA 2.0, NIS2, and other frameworks may update their timelines. "By 2030" or "by 2035" dates are current as of 2025–2026 but subject to political change.

## Real-World Usage

The Mosca Inequality was formalized by Michele Mosca in "Cybersecurity in an era with quantum computers: will we be ready?" (IEEE Security & Privacy, 2018), building on his earlier work at the University of Waterloo and evolutionQ. The Global Risk Institute / evolutionQ Quantum Threat Timeline Report has been published annually since 2019; this demo retains the historical 2024 edition for transparent comparison. The newer 2025 expert survey and its distinct executive-perspectives companion are linked above.

At `X + Y = Z`, the strict inequality is false, but there is no spare time. The UI and recommendation state the planning boundary rather than claiming zero-year exposure or a positive safety margin.

## How to Run Locally

```bash
git clone https://github.com/systemslibrarian/crypto-lab-harvest-timeline
cd crypto-lab-harvest-timeline
npm install
npm run dev
```

## Six Exhibits

Above the exhibits, a **"How the harvest works" mini-timeline** shows how a migration schedule shortfall can create a period of potential exposure — three color-coded steps (harvest → store → decrypt) using the same X/Y/Z palette as the inequality, before any algebra appears.

### Exhibit 1 — Personal Risk Calculator
Interactive single-asset Mosca Inequality calculator. Choose a data type, algorithm, data lifetime (X), migration time (Y), and CRQC scenario (Z). Results update live. A **live plain-English sentence** re-narrates the cause-and-effect on every slider move ("Your medical records must stay secret for 30 yrs; you need 5 yrs to migrate; a CRQC is assumed to arrive in 12 yrs, so the migration schedule is 23 years short. A record encrypted today would still need confidentiality for 18 years after that arrival"), above the visual X+Y vs Z bar and a specific recommendation. The algorithm status badge glosses the **Shor/Grover** mechanism inline.

The planning margin is Z − (X + Y). A record encrypted today needs secrecy for X years from today, so its remaining sensitive lifetime at the assumed arrival is max(0, X − Z). For a susceptible key exchange with X = 11, Y = 2 and Z = 12, migration has a one-year shortfall even though today’s record expires before arrival. [Mosca’s planning model](https://docbox.etsi.org/Workshop/2017/201709_ETSI_IQC_QUANTUMSAFE/EXECUTIVE_TRACK/UNIofWATERLOO_MOSCA.pdf).

### Exhibit 2 — Organization Risk Profile
Multi-asset dashboard for 5 preset organizations (small medical clinic, mid-size bank, government intelligence agency, tech startup, research university). Shows per-asset confidentiality risk, aggregate TB exposure, and priority migration order. It does not count signature-only vulnerabilities as decryptable TB.

### Exhibit 3 — Exposure Curve Over Time
SVG year-by-year decryption exposure illustration (2026–2076) for confidentiality mechanisms. Overlays all 4 CRQC scenarios. Switch algorithms to see how curves shift. ML-KEM choices hold flat at 0% in this model. The **surveyed 2024 anchor horizons** are drawn as solid rings for reported numeric values and dashed rings for lab-generated values (line between them is smoothed interpolation, captioned as such — not a forecast). AES-128 alone overlays a **dashed unscaled reference curve** for a hypothetical 0.5 multiplier; its nonzero line is not a practical AES decryption probability and does not override current NIST guidance. The chart does not predict signature forgery.

### Exhibit 4 — Cost of Delay
What-if table: what does starting migration now vs. in 1, 2, 5, or 10 years look like? Shows exposed assets, exposed TB, and whether you beat or miss the CRQC arrival window.

### Exhibit 5 — Personal Application
Concrete quantum-safe architecture recommendations for new systems. Includes a worked example for a ministry app (PrayerWarriors) with asset-by-asset algorithm recommendations, cross-linked to other tools in this series.

### Exhibit 6 — Migration, Executed
The one exhibit that performs cryptography rather than projecting it (`src/rekey.ts`). The selected organization's first three assets are encrypted under a real RSA-KEM (random integer wrapped with RSA, SHA-256 of that integer as the AES-256-GCM data key), plus two 2026 "wire sessions" the adversary is holding a copy of. You then choose the order of two buttons:

- **Migrate the archive to AES-256** — unwraps each record you still hold with the private key and re-encrypts it under a locally held symmetric key, discarding the RSA wrapper. Symmetric-only protection for data at rest is quantum-safe: Grover halves AES-256 to 128-bit work.
- **CRQC arrives** — really factors the modulus with Pollard's rho, recovers the private exponent, and attempts every record. Re-keyed records are attacked too: the attacker derives a key from the recovered exponent and AES-GCM rejects it.

Migrate first and it reads 2 of 5 (the two copies that already left). Skip the migration and it reads 5 of 5. Every figure in the verdict — iteration count, elapsed time, read counts, byte-identical checks — is measured from that run.

**Toy scale, stated on the page:** the modulus is two 32-bit primes so rho terminates in a browser tab. RSA-2048 is 2048 bits and is not factorable this way; the exhibit stands in for what Shor's period finding does to a real modulus, which is not a search.

## Algorithm Coverage

**Confidentiality paths vulnerable to Shor (HNDL calculator):**
RSA-2048/4096 **when used for key transport or encryption**, X25519 ECDH, `ECDH + AES-256`, and `RSA + AES-256` when RSA transports the AES key. AES-256 does not rescue a session key derived from vulnerable RSA/ECDH public values recorded with the ciphertext.

**Symmetric confidentiality paths in the calculator:**
AES-128 (idealized Grover query exponent 64; current NIST use still allowed) and AES-256 (idealized exponent 128). These exponents are not real-world attack costs or decryption probabilities. SHA-256/SHA-384 hash functions have separate preimage/collision properties and are not encryption choices.

**Post-quantum confidentiality choices in the calculator:**
ML-KEM-768 and ML-KEM-1024 (NIST FIPS 203, 2024), used to establish a key for symmetric encryption.

**Separate authenticity migration:** ECDSA-P256/P384, Ed25519 and TLS-ECDSA authentication remain quantum-vulnerable, while ML-DSA-65/87 (FIPS 204), SLH-DSA (FIPS 205), and stateful LMS/XMSS are post-quantum signature options. They do not have retrospective decryption probabilities in this lab.

## Stack

- **Vite** + **TypeScript strict** + **Vanilla CSS**
- **Vitest** for unit + DOM + a11y tests (Mosca math including equality and adjacent boundaries, fixed historical survey calendar anchors across as-of years, exposure curves / explicitly heuristic Grover-modifier invariants, aggregate risk, catalog invariants, happy-dom smoke tests that mount the UI and verify all six exhibits plus the harvest mini-timeline, jargon glosses, plain-English narration and the exposure-chart ghost line render, a WCAG-AA contrast guard that parses the CSS palette and asserts every text color clears 4.5:1 in both light and dark themes, and Exhibit 6's cryptography — Miller-Rabin known answers, RSA key/inverse invariants, Pollard's rho recovering exactly the generated primes, and the migrate-then-attack comparison in both orders)
- SVG for timeline visualization (no canvas dependencies)
- No backends, no tracking, no `Math.random()`. Every projection is deterministic; Exhibit 6 draws real key material from `crypto.getRandomValues`, so its keys and ciphertexts differ on every run by design
- GitHub Pages deployment

## Accessibility & Mobile

Built to meet **WCAG 2.1 AA** and work on a phone:

- **Contrast:** every text color is verified ≥4.5:1 against the surfaces it sits on, in **both** light and dark themes (a CSS-parsing contrast test in CI fails the build on any regression). Severity and accent colors are themed per mode so nothing relies on a bright-on-white pairing.
- **Color is never the only signal:** risk levels carry an icon + text label, scenario curves carry a legend and labels, and the exposure chart renders on a fixed dark panel so its multi-hue lines stay legible regardless of theme.
- **Keyboard & screen reader:** skip link, single `banner`/`main`/`nav` landmarks, labelled form controls, `aria-live` result regions, `aria-sort` + keyboard-operable sortable tables, `aria-pressed` preset chips, an SVG `<title>` describing the chart, keyboard-focusable jargon glosses with `aria-description` (no nested-interactive traps), and a visible focus ring (`:focus-visible`).
- **Motion & output:** honors `prefers-reduced-motion`, ships a print stylesheet, and degrades to a styled `<noscript>` fallback when JavaScript is off.
- **Touch & layout:** ≥44px touch targets, responsive breakpoints at 900/640px, horizontally scrollable tables, and `dvh`-based sizing.

## Development

```bash
npm install        # install dependencies
npm run dev        # start Vite dev server (http://localhost:5173)
npm test           # run the Python kit's tests and the Vitest suite once
npm run test:watch # run tests in watch mode
npm run build      # type-check + build to dist/
npm run preview    # preview the production build
```

CI runs `npm test` and `npm run build` on every push and PR to `main`. The
`deploy.yml` workflow publishes `dist/` to GitHub Pages on push to `main`.

The Challenge adds:

- 11 unit tests: scenarios worked out by hand and run with the lab's own code, the win and lose check, fresh scenarios, and every refused answer.
- 15 tests of the Python kit, which run with `npm test` and need only Python 3.10 or newer.
- 13 browser tests that run real Python in the page, with an axe check of the finished panel at three widths.
- `npm run test:challenge-mutations`, which makes 5 deliberate mistakes in the rules, one at a time, and requires a named test to fail for each. The record is `mutation-evidence-challenge.json`.

---

*Part of the [Crypto Lab](https://crypto-lab.systemslibrarian.dev/) suite.*

*"So whether you eat or drink or whatever you do, do it all for the glory of God." — 1 Corinthians 10:31*

## Research update — 28 October 2026

[NIST IR 8547](https://csrc.nist.gov/pubs/ir/8547/final) was published as a final report on 27 October 2026. The risk-boundary and methodology notes now cite the final report, §§3–3.1.3. Confidentiality and signature migration remain separate; no risk-calculator formulas changed.

## Official guidance — 3 December 2026

**Official guidance · revision published later in December.** In a [NIST statement of 3 December 2026](https://www.nist.gov/pqc/nist-statement-implications-recent-research-cryptographic-security), NIST says organizations should “aggressively accelerate” their planned transition to post-quantum cryptography, prioritizing high-risk and critical applications and systems, and that it would soon release a revised, more aggressive deprecation timeline. NIST also says it remains confident in the security of its post-quantum standards. The statement itself sets no dates and does not mention IR 8547; the next section gives the dates that followed. Separately, an [NSA release of 2 December 2026](https://www.nsa.gov/Press-Room/Press-Releases-Statements/Press-Release-View/Article/4662430/nsa-advises-immediate-transition-to-post-quantum-cryptography-to-protect-nation/) and its advisory *Immediate Actions to Push Toward Post-Quantum* (CSA PP-26-4956) list interim steps, such as a cryptographic inventory and TLS and signing updates, to take as part of an organization’s planned, coordinated post-quantum transition; the advisory names CNSA 2.0 as the post-quantum guidance specific to National Security Systems and sets no new deadline. That NSS-specific guidance is not applied to the general planning these calculators model.

## Official guidance — 30 December 2026

NIST published the revised timeline. Its [transition page](https://csrc.nist.gov/projects/crypto-transitions) says that its dates supersede the transition guidelines in SP 800-131A and IR 8547. Elliptic curves smaller than 384 bits, including P-256 and Ed25519, are deprecated now and disallowed after 2027, except to verify signatures and recompute keys for information already protected. RSA, P-384 and P-521 are deprecated after 2028. NIST plans to disallow quantum-vulnerable public-key algorithms generally after 2032. The same day, a [joint statement](https://www.nist.gov/news-events/news/2026/12/usg-follow-joint-statement-post-quantum-cryptography) from ODNI, ONCD, NSA, CISA and NIST listed DSA, deprecated Diffie–Hellman groups and pairing-based cryptography as the most vulnerable, to be mitigated immediately. These are rules about approved use, not a forecast of when a quantum computer will break a key, so the calculations in this lab are unchanged.

## Citation review — 15 November 2026

Four standards citations named the wrong document.

Three pointed at **NIST SP 1800-38B**, which is *Quantum Readiness: Cryptographic Discovery* — the NCCoE practice guide on discovery tooling (Volume B of the SP 1800-38 *Migration to Post-Quantum Cryptography* series, alongside Volume C, *Quantum Readiness: Testing Draft Standards for Interoperability and Performance*). Volume B gives neither a hybrid TLS recommendation nor migration timelines. Exhibit 4's source line now attributes the per-organization migration durations to the lab itself as planning estimates and cites [NIST IR 8547](https://csrc.nist.gov/pubs/ir/8547/final) §4, *Toward a PQC Standards Transition Timeline*, for the deadlines (quantum-vulnerable public-key cryptography deprecated after 2030, disallowed after 2035, until NIST replaced those dates on 30 December 2026). The hybrid key-agreement row now cites IR 8547 §3.2.1, which allows the generic composite mode — an SP 800-56C key derivation over a classical shared secret concatenated with a FIPS 203 one. SP 1800-38B keeps a correctly titled entry under Government Guidance rather than under the 2024 standards list.

The fourth said LMS or XMSS are "CNSA 2.0 required for firmware signing". In the NSA CNSA 2.0 FAQ (U/OO/6072712-26 | PP-26-3194, October 2026 Ver. 2.2) the LMS/XMSS row sits under "Algorithms Allowed in Specific Applications" and reads "All parameters approved for all classification levels. LMS SHA-256/192 is recommended." Asked "Can I use ML-DSA for firmware or software signing?" the FAQ answers "Yes, however, firmware roots of trust are a critical component to upgrade… Given validated LMS and XMSS have been commercially available longer, NSA wants to ensure this transition can begin now (using LMS and XMSS) whenever possible, rather than wait for ML-DSA", and "Validated ML-DSA is approved for all signing use cases". The bullet now says recommended-and-available-now rather than required, and notes ML-DSA is approved for firmware too.

`tests/ui.test.ts` gates all four statements against the mounted DOM.

## Further reading

<!-- BEGIN GENERATED FURTHER READING -->

The research papers and specifications behind this lab: where each construction comes from, the attacks and analyses that test it, and the standards it follows. Each note says what that source adds to this lab.

- **Origin of the Mosca inequality.** Michele Mosca. Cybersecurity in an Era with Quantum Computers: Will We Be Ready? IEEE Security & Privacy 16(5), 2018, pp. 38-41. [doi:10.1109/msp.2018.3761723](https://doi.org/10.1109/msp.2018.3761723). Bases the quantum-risk assessment on three quantities: how long the data must stay secure, how long migration takes, and how long until quantum computers break the security. These are the X, Y and Z of the Mosca inequality this lab computes.
- **Quantum factoring and discrete logarithms.** Peter W. Shor. Polynomial-Time Algorithms for Prime Factorization and Discrete Logarithms on a Quantum Computer. SIAM Journal on Computing 26(5), 1997, pp. 1484-1509. [doi:10.1137/s0097539795293172](https://doi.org/10.1137/s0097539795293172). Gives polynomial-time quantum algorithms for factoring and discrete logarithms, the attack a CRQC would run on recorded RSA and Diffie-Hellman key establishment; Exhibit 6 stands in for it with Pollard's rho on a toy modulus.
- **Cost of factoring RSA-2048 on a quantum computer.** Craig Gidney. How to factor 2048 bit RSA integers with less than a million noisy qubits. arXiv preprint 2505.15917, 2025. [doi:10.48550/arxiv.2505.15917](https://doi.org/10.48550/arxiv.2505.15917). Estimates that a 2048-bit RSA integer could be factored in less than a week by a quantum computer with less than a million noisy qubits, the sub-million-qubit estimate cited in the lab's Sources & Methodology panel; it is a resource estimate, not a date for Z.
- **Quantum search behind the AES question.** Lov K. Grover. A fast quantum mechanical algorithm for database search. Proceedings of the 28th Annual ACM Symposium on Theory of Computing (STOC '96), 1996, pp. 212-219. [doi:10.1145/237814.237866](https://doi.org/10.1145/237814.237866). Finds one marked record among N in about the square root of N steps, the bound behind the idealized 2^64 and 2^128 query counts the lab gives for AES-128 and AES-256 and then declines to treat as a practical break.
- **Cost of a harvest-now, decrypt-later attack.** Javier Blanco-Romero, Florina Almenares Mendoza, Carlos García Rubio, Celeste Campo, Daniel Díaz Sánchez. On the Practical Feasibility of Harvest-Now, Decrypt-Later Attacks. arXiv preprint 2603.01091, 2026. [doi:10.48550/arxiv.2603.01091](https://doi.org/10.48550/arxiv.2603.01091). Reproduces the full attack against TLS 1.2, TLS 1.3, QUIC and SSH and finds that archiving intercepted traffic costs the adversary little, while rekeying and larger key-exchange parameters multiply the quantum work: the harvest step this lab's timeline and Exhibit 6's captured sessions show.
- **Official transition guidance.** Dustin Moody, Ray Perlner, Andrew Regenscheid, Angela Robinson, David Cooper. Transition to Post-Quantum Cryptography Standards. NIST IR 8547, National Institute of Standards and Technology, 2026. [doi:10.6028/NIST.IR.8547](https://doi.org/10.6028/NIST.IR.8547). The final NIST migration report already cited by the lab. Model dates and scores remain separately identified as assumptions.
- **Standardized key establishment.** National Institute of Standards and Technology (US). Module-lattice-based key-encapsulation mechanism standard. FIPS 203, National Institute of Standards and Technology (U.S.), 2024. [doi:10.6028/NIST.FIPS.203](https://doi.org/10.6028/NIST.FIPS.203). The defining ML-KEM standard used in the transition discussion.
- **Timing attack on ML-KEM implementations.** Daniel J. Bernstein, Karthikeyan Bhargavan, Shivam Bhasin, Anupam Chattopadhyay, Tee Kiah Chia, Matthias J. Kannwischer, Franziskus Kiefer, Thales Bandiera Paiva, Prasanna Ravi, Goutam Tamvada. KyberSlash: Exploiting secret-dependent division timings in Kyber implementations. IACR Transactions on Cryptographic Hardware and Embedded Systems 2025(2), 2025, pp. 209-234. [doi:10.46586/tches.v2025.i2.209-234](https://doi.org/10.46586/tches.v2025.i2.209-234). Recovers Kyber secret keys from secret-dependent division timings in several implementations, including the reference code; it is the example this lab's README gives of why a quantum-safe choice in the timing model does not rule out an implementation leak.

<!-- END GENERATED FURTHER READING -->

## Related demos

<!-- BEGIN GENERATED RELATED DEMOS -->

- [Harvest Vault](https://systemslibrarian.github.io/crypto-lab-harvest-vault/)
- [PQ Rotation](https://systemslibrarian.github.io/crypto-lab-pq-rotation/)
- [PQ TLS Handshake](https://systemslibrarian.github.io/crypto-lab-pq-tls-handshake/)
- [Shor](https://systemslibrarian.github.io/crypto-lab-shor/)
- [Kyber Vault](https://systemslibrarian.github.io/crypto-lab-kyber-vault/)

<!-- END GENERATED RELATED DEMOS -->

The page and these two lists share `src/reading.json` and `src/related.json`. Run `npm run reading:write` after editing either; the build runs `npm run reading:check`. [The verification record](docs/doi-verification.json) records bibliographic metadata and editions. Existing cryptographic code and dated research claims are unchanged.
