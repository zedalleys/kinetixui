/**
 * fixtures.d.mts — the types of fixtures.mjs: the five application fixtures and their expectations.
 *
 * Every identifier in a fixture is a real component or block id, or a measured Pro capability row,
 * or plainly not a thing — which is what keeps the two unsupported diagnostics distinguishable.
 */
export type FixtureExpectation = {
  domain: string;
  unsupportedRequirements: number;
  unverifiedPro: number;
};

export type Fixture = {
  id: string;
  label: string;
  description: string;
  requirements: string[];
  expect: FixtureExpectation;
};

export declare const FIXTURES: Fixture[];
export declare const fixture: (id: string) => Fixture | null;
