/**
 * Core risk calculation following the Mosca Inequality.
 * Mosca durations are in years from the fixed planner as-of year (2026).
 * Probability curve horizons instead retain the historical survey base (2024).
 *
 * Mosca Inequality: X + Y > Z
 *   X = data shelf life (years data must remain secret)
 *   Y = migration time (years to deploy PQC)
 *   Z = CRQC arrival (years until cryptographically-relevant quantum computer)
 *
 * Citation: Michele Mosca, "Cybersecurity in an era with quantum computers:
 * will we be ready?" IEEE Security & Privacy, 2018.
 */

/** Fixed planner as-of year, distinct from the historical survey's base year. */
export const CURRENT_YEAR = 2026;
/** Year-level base of the intentionally retained historical 2024 survey. */
export const SURVEY_YEAR = 2024;

/**
 * Historical 2024 probability brackets and illustrative arrival assumptions.
 * yearsFromNow is a planner assumption from CURRENT_YEAR, not a survey horizon.
 * These are not calibrated forecasts or individualized decryption probabilities.
 *
 * The probability fields are *averaged cumulative probabilities* that a CRQC
 * exists by the given horizon — not the share of experts holding some view.
 * The GRI survey asks each expert for a likelihood band, then averages those
 * bands two ways: an "optimistic" reading (upper edge of each band) and a
 * "pessimistic" reading (lower edge). Those two curves bracket the average.
 *
 * Directly reported by the report: the pessimistic reading (~19% / ~39% / ~60%
 * at 10 / 15 / 20 years) and the optimistic reading at 10 years (~34%). The
 * remaining values are this demo's own modelled midpoints and extrapolations
 * and are flagged as such in each scenario's citation. The report plots a
 * mid-point curve too, but cautions it "should not be interpreted as best
 * estimate" — so treat the median scenario as a bracket, not a forecast.
 *
 * Citation: Mosca, M. & Piani, M., "Quantum Threat Timeline Report 2024",
 * Global Risk Institute / evolutionQ, December 2024.
 */
export interface CRQCScenario {
  label: 'aggressive' | 'median' | 'pessimistic' | 'ultra-pessimistic';
  yearsFromNow: number;
  probabilityBy10Years: number;
  probabilityBy15Years: number;
  probabilityBy20Years: number;
  description: string;
  citation: string;
}

export const CRQC_SCENARIOS: CRQCScenario[] = [
  {
    label: 'aggressive',
    yearsFromNow: 7, // 2033
    probabilityBy10Years: 0.34, // GRI 2024 optimistic reading, 10-year average
    probabilityBy15Years: 0.85, // modelled — report publishes no 15y optimistic figure
    probabilityBy20Years: 0.95, // modelled — report publishes no 20y optimistic figure
    description:
      'Aggressive: assumes continued quantum breakthroughs (Google Willow trajectory,' +
      ' Gidney sub-million-qubit RSA factoring, error-correction acceleration)',
    citation: 'GRI/evolutionQ 2024, optimistic reading (10y reported; 15y/20y modelled)',
  },
  {
    label: 'median',
    yearsFromNow: 12, // 2038
    probabilityBy10Years: 0.27, // midpoint of the two reported 10y readings (19% / 34%)
    probabilityBy15Years: 0.62, // modelled midpoint between the curves below and above
    probabilityBy20Years: 0.78, // modelled midpoint between the curves below and above
    description:
      'Median: midpoint between the optimistic and pessimistic readings of the same' +
      ' GRI expert survey — the lab models values beyond ten years',
    citation: 'GRI/evolutionQ 2024, midpoint of the two published readings (modelled)',
  },
  {
    label: 'pessimistic',
    yearsFromNow: 17, // 2043
    probabilityBy10Years: 0.19, // GRI 2024 pessimistic reading, 10-year average
    probabilityBy15Years: 0.39, // GRI 2024 pessimistic reading, 15-year average
    probabilityBy20Years: 0.6,  // GRI 2024 pessimistic reading, 20-year average
    description:
      'Pessimistic: assumes hard engineering challenges remain (qubit coherence,' +
      ' error-correction overhead, fault-tolerant scaling)',
    citation: 'GRI/evolutionQ 2024, pessimistic reading (10y/15y/20y all reported)',
  },
  {
    label: 'ultra-pessimistic',
    yearsFromNow: 25, // 2051
    probabilityBy10Years: 0.05,
    probabilityBy15Years: 0.15,
    probabilityBy20Years: 0.3,
    description:
      'Ultra-pessimistic: assumes fundamental physical limits prevent near-term CRQC',
    citation: 'Academic skeptics: Scholten et al. 2024, Gagliardoni 2017',
  },
];

/**
 * How different algorithms fare against quantum attacks.
 */
export interface AlgorithmQuantumSecurity {
  algorithm: string;
  /** Only confidentiality mechanisms belong in the HNDL/decryption model. */
  purpose: 'confidentiality' | 'signature' | 'hash' | 'unspecified-key-establishment';
  classicalStrength: number; // bits
  quantumStrength: number;   // bits (post-Grover/Shor)
  broken: boolean;           // completely broken by quantum
  longTermSafe: boolean;     // safe for 50+ year horizons
  notes: string;
}

export const ALGORITHM_SECURITY: AlgorithmQuantumSecurity[] = [
  // BROKEN by Shor's algorithm (need urgent migration)
  {
    algorithm: 'RSA-2048',
    purpose: 'confidentiality',
    classicalStrength: 112,
    quantumStrength: 0,
    broken: true,
    longTermSafe: false,
    notes: "RSA key transport/encryption is vulnerable to Shor's algorithm; RSA signatures are a separate authenticity risk",
  },
  {
    algorithm: 'RSA-4096',
    purpose: 'confidentiality',
    classicalStrength: 152,
    quantumStrength: 0,
    broken: true,
    longTermSafe: false,
    notes: 'RSA key transport/encryption remains Shor-vulnerable despite the larger key',
  },
  {
    algorithm: 'ECDSA-P256',
    purpose: 'signature',
    classicalStrength: 128,
    quantumStrength: 0,
    broken: true,
    longTermSafe: false,
    notes: 'Broken by Shor (ECDLP)',
  },
  {
    algorithm: 'ECDSA-P384',
    purpose: 'signature',
    classicalStrength: 192,
    quantumStrength: 0,
    broken: true,
    longTermSafe: false,
    notes: 'Same attack as P-256, larger key only slows classical attack',
  },
  {
    algorithm: 'Ed25519',
    purpose: 'signature',
    classicalStrength: 128,
    quantumStrength: 0,
    broken: true,
    longTermSafe: false,
    notes: 'Broken by Shor (ECDLP)',
  },
  {
    algorithm: 'X25519 ECDH',
    purpose: 'confidentiality',
    classicalStrength: 128,
    quantumStrength: 0,
    broken: true,
    longTermSafe: false,
    notes: 'Broken by Shor (ECDLP)',
  },
  {
    algorithm: 'TLS-ECDSA',
    purpose: 'signature',
    classicalStrength: 128,
    quantumStrength: 0,
    broken: true,
    longTermSafe: false,
    notes: 'ECDSA component broken by Shor (ECDLP)',
  },
  {
    algorithm: 'RSA-2048 + AES-256',
    purpose: 'confidentiality',
    classicalStrength: 112,
    quantumStrength: 0,
    broken: true,
    longTermSafe: false,
    notes: "Assumes RSA transports the AES key: Shor's can recover the key despite AES-256",
  },
  {
    algorithm: 'RSA-4096 + AES-256',
    purpose: 'confidentiality',
    classicalStrength: 152,
    quantumStrength: 0,
    broken: true,
    longTermSafe: false,
    notes: "Assumes RSA transports the AES key: Shor's can recover the key despite AES-256",
  },
  {
    algorithm: 'ECDSA-P256 + AES-256',
    purpose: 'unspecified-key-establishment',
    classicalStrength: 128,
    quantumStrength: 0,
    broken: true,
    longTermSafe: false,
    notes: 'ECDSA is a signature; the separately established AES key determines confidentiality',
  },
  {
    algorithm: 'ECDSA-P384 + AES-256',
    purpose: 'unspecified-key-establishment',
    classicalStrength: 192,
    quantumStrength: 0,
    broken: true,
    longTermSafe: false,
    notes: 'ECDSA is a signature; the separately established AES key determines confidentiality',
  },
  {
    algorithm: 'Ed25519 + AES-256',
    purpose: 'unspecified-key-establishment',
    classicalStrength: 128,
    quantumStrength: 0,
    broken: true,
    longTermSafe: false,
    notes: 'Ed25519 is a signature; the separately established AES key determines confidentiality',
  },
  {
    algorithm: 'ECDH + AES-256',
    purpose: 'confidentiality',
    classicalStrength: 128,
    quantumStrength: 0,
    broken: true,
    longTermSafe: false,
    notes: 'ECDH key agreement broken by Shor (ECDLP)',
  },

  // PARTIALLY AFFECTED by Grover's algorithm
  {
    algorithm: 'AES-128',
    purpose: 'confidentiality',
    classicalStrength: 128,
    quantumStrength: 64,
    broken: false,
    longTermSafe: false,
    notes: 'Idealized Grover query count is 2^64, but practical attack cost is higher; NIST currently permits AES-128',
  },
  {
    algorithm: 'AES-256',
    purpose: 'confidentiality',
    classicalStrength: 256,
    quantumStrength: 128,
    broken: false,
    longTermSafe: true,
    notes: 'Grover gives 128-bit effective security; still quantum-safe for decades',
  },
  {
    algorithm: 'SHA-256',
    purpose: 'hash',
    classicalStrength: 128,
    quantumStrength: 85,
    broken: false,
    longTermSafe: true,
    notes:
      'Preimage ~128 bits post-Grover; collision ~85 bits (Brassard-Høyer-Tapp).' +
      ' Still safe for short-lived signatures but consider SHA-384 for long horizons.',
  },
  {
    algorithm: 'SHA-384',
    purpose: 'hash',
    classicalStrength: 192,
    quantumStrength: 128,
    broken: false,
    longTermSafe: true,
    notes:
      'Preimage ~192 bits post-Grover; collision ~128 bits (BHT). CNSA 2.0 baseline.',
  },

  // QUANTUM-SAFE (NIST PQC standards — migrate TO these)
  {
    algorithm: 'ML-KEM-768',
    purpose: 'confidentiality',
    classicalStrength: 192,
    quantumStrength: 192,
    broken: false,
    longTermSafe: true,
    notes:
      'NIST FIPS 203 (2024); lattice-based KEM, no known practical quantum attack.' +
      ' A November 2026 quantum algorithm for Module-LWE is asymptotic only, far slower than known attacks at these parameters.' +
      ' Security category 3 — pegged to key search on AES-192, not a flat 128 bits.',
  },
  {
    algorithm: 'ML-KEM-1024',
    purpose: 'confidentiality',
    classicalStrength: 256,
    quantumStrength: 256,
    broken: false,
    longTermSafe: true,
    notes:
      'Security category 5 (pegged to AES-256); CNSA 2.0 requirement for TOP SECRET',
  },
  {
    algorithm: 'ML-DSA-65',
    purpose: 'signature',
    classicalStrength: 192,
    quantumStrength: 192,
    broken: false,
    longTermSafe: true,
    notes:
      'NIST FIPS 204 (2024); lattice-based signatures.' +
      ' Security category 3 — pegged to key search on AES-192, not a flat 128 bits.',
  },
  {
    algorithm: 'ML-DSA-87',
    purpose: 'signature',
    classicalStrength: 256,
    quantumStrength: 256,
    broken: false,
    longTermSafe: true,
    notes:
      'NIST FIPS 204 (2024); highest ML-DSA parameter set.' +
      ' Security category 5 (pegged to AES-256) — the signature counterpart to ML-KEM-1024.',
  },
  {
    algorithm: 'SLH-DSA',
    purpose: 'signature',
    classicalStrength: 128,
    quantumStrength: 128,
    broken: false,
    longTermSafe: true,
    notes: 'Hash-based signatures (FIPS 205); minimal cryptographic assumptions',
  },
  {
    algorithm: 'LMS_H10',
    purpose: 'signature',
    classicalStrength: 128,
    quantumStrength: 128,
    broken: false,
    longTermSafe: true,
    notes: 'Stateful hash-based signatures; firmware signing use case',
  },
  {
    algorithm: 'XMSS_H10',
    purpose: 'signature',
    classicalStrength: 128,
    quantumStrength: 128,
    broken: false,
    longTermSafe: true,
    notes: 'Stateful hash-based; IETF RFC 8391',
  },
];

/**
 * Data type catalog with typical sensitivity lifetimes.
 */
export interface DataTypeCategory {
  name: string;
  typicalLifetimeMin: number; // years
  typicalLifetimeMax: number;
  examples: string[];
  regulatoryBasis: string;
}

export const DATA_TYPES: DataTypeCategory[] = [
  {
    name: 'Medical records',
    typicalLifetimeMin: 20,
    typicalLifetimeMax: 50,
    examples: ['Patient history', 'Diagnostic imaging', 'Treatment plans'],
    regulatoryBasis: 'HIPAA (US), GDPR Art 9 (EU) — typically 10+ years minimum',
  },
  {
    name: 'Genetic/genomic data',
    typicalLifetimeMin: 70,
    typicalLifetimeMax: 100,
    examples: ['DNA sequences', 'Ancestry data', 'Pharmacogenomic profiles'],
    regulatoryBasis: 'GINA (US), lifetime + heirs (EU)',
  },
  {
    name: 'Financial transactions',
    typicalLifetimeMin: 7,
    typicalLifetimeMax: 30,
    examples: ['Bank transactions', 'Tax records', 'Audit trails'],
    regulatoryBasis: 'SOX (US), GDPR, tax retention',
  },
  {
    name: 'Intellectual property',
    typicalLifetimeMin: 20,
    typicalLifetimeMax: 70,
    examples: ['Patents', 'Trade secrets', 'Designs'],
    regulatoryBasis: 'Trade secret law (indefinite for some)',
  },
  {
    name: 'Classified government',
    typicalLifetimeMin: 25,
    typicalLifetimeMax: 75,
    examples: ['TOP SECRET', 'National defense info', 'Intelligence sources'],
    regulatoryBasis: 'NARA declassification schedules',
  },
  {
    name: 'Personal data (PII)',
    typicalLifetimeMin: 3,
    typicalLifetimeMax: 10,
    examples: ['User accounts', 'Email addresses', 'Phone numbers'],
    regulatoryBasis: 'GDPR, CCPA, various',
  },
  {
    name: 'Critical infrastructure',
    typicalLifetimeMin: 30,
    typicalLifetimeMax: 50,
    examples: ['SCADA configs', 'Power grid designs', 'Water system schematics'],
    regulatoryBasis: 'NERC CIP, CISA critical infrastructure',
  },
  {
    name: 'Legal documents',
    typicalLifetimeMin: 7,
    typicalLifetimeMax: 80,
    examples: ['Wills', 'Contracts', 'Court records'],
    regulatoryBasis: 'Varies: statute of limitations, perpetual for some',
  },
  {
    name: 'Corporate comms',
    typicalLifetimeMin: 1,
    typicalLifetimeMax: 7,
    examples: ['Internal email', 'Slack/Teams chat', 'Meeting notes'],
    regulatoryBasis: 'Discovery / e-discovery typical retention',
  },
  {
    name: 'Research data',
    typicalLifetimeMin: 5,
    typicalLifetimeMax: 50,
    examples: ['Clinical trials', 'Academic datasets', 'Experimental results'],
    regulatoryBasis: 'NIH, NSF, journal requirements',
  },
];

/**
 * Compute the Mosca Inequality for a specific data asset.
 * Returns the core risk assessment.
 */
export interface RiskAssessment {
  assetName: string;
  algorithm: string;
  dataLifetimeYears: number; // X
  migrationTimeYears: number; // Y
  crqcYear: number;           // T0 + Z
  today: number;

  moscaInequality: {
    X: number;
    Y: number;
    Z: number;
    exposed: boolean;    // X + Y > Z?
    marginYears: number; // Z - (X + Y), negative = exposed
  };

  riskLevel: 'none' | 'low' | 'medium' | 'high' | 'critical';
  exposureWindow: {
    startYear: number;  // earliest year of risk
    endYear: number;    // latest year of risk
    duration: number;
  };

  recommendation: string;
  recommendedAction:
    | 'monitor'
    | 'plan_migration'
    | 'urgent_migration'
    | 'emergency_migration';
}

function getAlgorithmSecurity(algorithm: string): AlgorithmQuantumSecurity | undefined {
  return ALGORITHM_SECURITY.find(
    (a) => a.algorithm.toLowerCase() === algorithm.toLowerCase(),
  );
}

function requireConfidentialityAlgorithm(algorithm: string): AlgorithmQuantumSecurity {
  const item = getAlgorithmSecurity(algorithm);
  if (!item || item.purpose !== 'confidentiality') {
    throw new Error(`${algorithm} is not a supported confidentiality mechanism for a decryption-risk calculation`);
  }
  return item;
}

function computeRiskLevel(
  algInfo: AlgorithmQuantumSecurity | undefined,
  X: number,
  Y: number,
  Z: number,
): RiskAssessment['riskLevel'] {
  // NIST's PQC FAQ says the idealized Grover query bound does not establish a
  // practical AES-128 break or a quantum-driven requirement to replace it.
  // Do not apply a Shor/CRQC arrival clock to this symmetric key-search case.
  if (algInfo?.algorithm === 'AES-128') return 'none';
  // Quantum-safe algorithms: no risk regardless of lifetimes
  if (algInfo && !algInfo.broken && algInfo.longTermSafe) {
    return 'none';
  }

  const margin = Z - (X + Y);

  if (algInfo?.broken === false && algInfo.quantumStrength >= 128) {
    // Partially affected but still strong (e.g. AES-256)
    if (margin > 10) return 'low';
    if (margin > 0) return 'medium';
    return 'high';
  }

  // Broken algorithms
  if (margin > 15) return 'low';
  if (margin > 5) return 'medium';
  if (margin > -10) return 'high';
  return 'critical';
}

export function formatYears(years: number): string {
  return `${years} ${years === 1 ? 'year' : 'years'}`;
}

export function assessRisk(
  assetName: string,
  algorithm: string,
  dataLifetimeYears: number,
  migrationTimeYears: number,
  scenario: CRQCScenario,
): RiskAssessment {
  const algInfo = requireConfidentialityAlgorithm(algorithm);
  const X = dataLifetimeYears;
  const Y = migrationTimeYears;
  const Z = scenario.yearsFromNow;
  const today = CURRENT_YEAR;
  const crqcYear = today + Z;

  const exposed = X + Y > Z;
  const marginYears = Z - (X + Y);

  const riskLevel = X === 0 ? 'none' : computeRiskLevel(algInfo, X, Y, Z);

  // Exposure window: the period during which harvested data can be decrypted
  // Starts at CRQC arrival (or earlier if already past), ends at data expiry
  const dataExpiryYear = today + X;
  const startYear = riskLevel === 'none' ? dataExpiryYear : Math.min(crqcYear, dataExpiryYear);
  const endYear = dataExpiryYear;
  const duration = Math.max(0, endYear - startYear);

  let recommendation: string;
  let recommendedAction: RiskAssessment['recommendedAction'];

  if (X === 0) {
    recommendation = 'This record has no confidentiality lifetime after encryption. Assess records that still require secrecy separately.';
    recommendedAction = 'monitor';
  } else if (riskLevel === 'none') {
    recommendation = algInfo.algorithm === 'AES-128'
      ? 'NIST currently permits AES-128. The idealized Grover query bound is not a practical decryption forecast; do not replace AES-128 solely because of this CRQC timeline. Monitor NIST guidance.'
      : 'No retrospective decryption risk is modeled for this mechanism under the stated assumptions. Continue monitoring NIST PQC guidance.';
    recommendedAction = 'monitor';
  } else if (riskLevel === 'low') {
    recommendation =
      `Margin of ${marginYears.toFixed(0)} years. Include in planned PQC migration roadmap.` +
      ' Implement crypto-agility layer for future flexibility.';
    recommendedAction = 'plan_migration';
  } else if (riskLevel === 'medium') {
    recommendation =
      `Margin of ${marginYears.toFixed(0)} years. Begin PQC migration planning now.` +
      ' As a teaching assumption, this scenario uses a 12–18 month planning target. Set an actual schedule from the asset inventory and deployment constraints.';
    recommendedAction = 'plan_migration';
  } else if (riskLevel === 'high') {
    let timing = 'At the planning boundary (X + Y = Z): no spare time; strict exposure is not established.';
    if (marginYears > 0) timing = `Planning margin of ${formatYears(marginYears)}.`;
    if (marginYears < 0) timing = `Planning shortfall of ${formatYears(-marginYears)}.`;
    recommendation = timing +
      ' Begin PQC migration immediately. Select a key-establishment profile appropriate for the system.' +
      ' Prioritize fresh protection for high-value assets; previously copied ciphertext cannot be recalled.';
    recommendedAction = 'urgent_migration';
  } else {
    // critical
    recommendation =
      `Critical planning shortfall of ${formatYears(-marginYears)}.` +
      ' Assess the confidentiality lifetime of records encrypted before migration completes.' +
      ' Migrate key establishment to an appropriate ML-KEM or hybrid profile; plan signature migration separately.';
    recommendedAction = 'emergency_migration';
  }

  return {
    assetName,
    algorithm,
    dataLifetimeYears: X,
    migrationTimeYears: Y,
    crqcYear,
    today,
    moscaInequality: { X, Y, Z, exposed, marginYears },
    riskLevel,
    exposureWindow: { startYear, endYear, duration },
    recommendation,
    recommendedAction,
  };
}

/**
 * Compute a year-by-year illustrative decryption curve for vulnerable public-key
 * establishment. For AES-128 this is a hypothetical teaching overlay only:
 * its 0.5 scaling does not estimate an AES key-search attack, despite the
 * shared `probDecryptable` interface used by the chart.
 *
 * For broken algorithms: follows S-curve growth from known probability anchors.
 * For quantum-safe: constant ~0%.
 * Returns array of (year, probability) pairs.
 */
/**
 * The 2024 survey asked about 5, 10, 15, 20 and 30 years. The chart omits
 * five years and adds a synthetic origin. Survey coverage and the provenance
 * of each scenario's numeric value are independent.
 */
export interface ExposureAnchor {
  yearsFromSurvey: number;
  year: number;
  prob: number;
  surveyed: boolean;
  reportedValue: boolean;
  label: string;
}

export function exposureAnchors(scenario: CRQCScenario): ExposureAnchor[] {
  const pessimistic = scenario.label === 'pessimistic';
  const reportedAtTen = pessimistic || scenario.label === 'aggressive';
  return [
    { yearsFromSurvey: 0,  prob: 0,                              surveyed: false, reportedValue: false, label: '2024 synthetic origin (0%)' },
    { yearsFromSurvey: 10, prob: scenario.probabilityBy10Years, surveyed: true, reportedValue: reportedAtTen, label: '10-year horizon' },
    { yearsFromSurvey: 15, prob: scenario.probabilityBy15Years, surveyed: true, reportedValue: pessimistic, label: '15-year horizon' },
    { yearsFromSurvey: 20, prob: scenario.probabilityBy20Years, surveyed: true, reportedValue: pessimistic, label: '20-year horizon' },
    { yearsFromSurvey: 30, prob: Math.min(0.99, scenario.probabilityBy20Years + 0.05), surveyed: true, reportedValue: false, label: '30-year horizon, lab extrapolation' },
  ].map(anchor => ({ ...anchor, year: SURVEY_YEAR + anchor.yearsFromSurvey }));
}

/**
 * The Grover "partial" modifier. Algorithms that are only *weakened* by Grover
 * (AES-128) rather than *broken* by Shor never reach the full harvested-and-
 * decryptable probability in this model — Grover reduces idealized search
 * complexity, it does not
 * hand the adversary the key outright. We scale the reported CRQC probability by
 * this factor so a symmetric cipher's exposure curve sits below a public-key
 * algorithm's. This 0.5 scaling is an illustrative heuristic, not a probability
 * derived from Grover or an individualized security estimate. Returns 1.0 for
 * Shor-broken algorithms in this model.
 */
export const GROVER_PARTIAL_MODIFIER = 0.5;

export function exposureModifier(algorithm: string): number {
  const algInfo = requireConfidentialityAlgorithm(algorithm);
  // Partially-broken algorithms (AES-128) have reduced risk vs. a Shor-broken key.
  return algInfo && !algInfo.broken ? GROVER_PARTIAL_MODIFIER : 1.0;
}

export function computeExposureCurve(
  algorithm: string,
  scenario: CRQCScenario,
  horizonYears: number = 50,
  asOfYear: number = CURRENT_YEAR,
): Array<{ year: number; probDecryptable: number }> {
  const algInfo = requireConfidentialityAlgorithm(algorithm);

  // Quantum-safe: negligible probability
  if (algInfo && !algInfo.broken && algInfo.longTermSafe) {
    return Array.from({ length: horizonYears + 1 }, (_, i) => ({
      year: asOfYear + i,
      probDecryptable: 0,
    }));
  }

  // Build probability curve using known anchors from the GRI 2024 report
  // Anchor points: (0, 0%), (10y, p10), (15y, p15), (20y, p20), (30y, extrap.)
  // We interpolate with a smoothstep S-curve between anchors.
  const anchors = exposureAnchors(scenario);

  // Illustrative 0.5 modifier for AES-128; not a calibrated attack probability.
  const modifier = exposureModifier(algorithm);

  const result: Array<{ year: number; probDecryptable: number }> = [];
  let lastProb = 0;

  for (let i = 0; i <= horizonYears; i++) {
    const yearsFromSurvey = asOfYear + i - SURVEY_YEAR;
    let prob = interpolateAnchors(anchors, yearsFromSurvey) * modifier;
    // Ensure monotonically increasing
    prob = Math.max(prob, lastProb);
    prob = Math.min(prob, 1);
    lastProb = prob;
    result.push({ year: asOfYear + i, probDecryptable: prob });
  }

  return result;
}

function interpolateAnchors(
  anchors: Array<{ yearsFromSurvey: number; prob: number }>,
  t: number,
): number {
  if (t <= anchors[0].yearsFromSurvey) return anchors[0].prob;
  // Find surrounding anchors
  for (let i = 0; i < anchors.length - 1; i++) {
    const a = anchors[i];
    const b = anchors[i + 1];
    if (t >= a.yearsFromSurvey && t <= b.yearsFromSurvey) {
      const span = b.yearsFromSurvey - a.yearsFromSurvey;
      const frac = (t - a.yearsFromSurvey) / span;
      // Smooth step (cubic) for S-curve feel
      const smooth = frac * frac * (3 - 2 * frac);
      return a.prob + smooth * (b.prob - a.prob);
    }
  }
  // Beyond last anchor
  return anchors[anchors.length - 1].prob;
}

/**
 * Compute an aggregate organizational risk score.
 * Input: multiple assets with their own X, Y.
 * Output: overall exposure percentage.
 */
export function aggregateOrgRisk(
  assets: Array<{
    name: string;
    algorithm: string;
    X: number;
    Y: number;
    dataSizeTB: number;
  }>,
  scenario: CRQCScenario,
): {
  totalDataTB: number;
  exposedDataTB: number;
  percentExposed: number;
  worstAsset: string;
  immediateActionRequired: boolean;
} {
  let totalDataTB = 0;
  let exposedDataTB = 0;
  let worstAsset = '';
  let worstScore = -Infinity;
  let immediateActionRequired = false;

  for (const asset of assets) {
    totalDataTB += asset.dataSizeTB;
    const assessment = assessRisk(
      asset.name,
      asset.algorithm,
      asset.X,
      asset.Y,
      scenario,
    );

    const riskScore = riskLevelScore(assessment.riskLevel);
    if (riskScore > worstScore) {
      worstScore = riskScore;
      worstAsset = asset.name;
    }

    // Only count as exposed if the algorithm is actually vulnerable to quantum attack.
    // Quantum-safe algorithms (riskLevel 'none') are never exposed regardless of Mosca math.
    if (assessment.moscaInequality.exposed && assessment.riskLevel !== 'none') {
      exposedDataTB += asset.dataSizeTB;
    }

    if (
      assessment.riskLevel === 'critical' ||
      assessment.riskLevel === 'high'
    ) {
      immediateActionRequired = true;
    }
  }

  const percentExposed =
    totalDataTB > 0 ? (exposedDataTB / totalDataTB) * 100 : 0;

  return {
    totalDataTB,
    exposedDataTB,
    percentExposed,
    worstAsset,
    immediateActionRequired,
  };
}

function riskLevelScore(level: RiskAssessment['riskLevel']): number {
  const scores: Record<RiskAssessment['riskLevel'], number> = {
    none: 0,
    low: 1,
    medium: 2,
    high: 3,
    critical: 4,
  };
  return scores[level];
}
