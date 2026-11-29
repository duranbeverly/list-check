import { describe, expect, it } from 'vitest';
import { countOptOutSources, describeOptOutSources, toSolidarityTechCsv } from '../src/rules';
import type { CheckedMember } from '../src/types';

const member = (overrides: Partial<CheckedMember>): CheckedMember => ({
  row: 2, firstName: 'Maria', lastName: 'Lopez', email: 'maria@example.org', phoneValue: '(571) 555-0101',
  optOut: '', original: {}, reasons: [], phone: { ok: true, phone: '+15715550101' },
  ...overrides,
} as CheckedMember);

describe('Solidarity Tech download', () => {
  it('uses the column names Solidarity Tech detects and the clean phone number', () => {
    const csv = toSolidarityTechCsv([member({})]);
    expect(csv.split(/\r?\n/)).toEqual(['First Name,Last Name,Phone Number,Email', 'Maria,Lopez,+15715550101,maria@example.org']);
  });

  it('neutralizes spreadsheet formulas in names', () => {
    expect(toSolidarityTechCsv([member({ firstName: '=HYPERLINK("x")' })])).toContain(`"'=HYPERLINK(""x"")"`);
  });
});

describe('opt-outs by source', () => {
  const an = member({ reasons: ['opted out in Action Network'] });
  const file = member({ reasons: ['opted out: STOP'] });
  const both = member({ reasons: ['opted out: STOP', 'opted out in Action Network'] });
  const shared = member({ reasons: ['shared phone with opted-out row 4'] });

  it('counts each person once, by where they opted out', () => {
    expect(countOptOutSources([an, an, file, both, shared])).toEqual({ actionNetwork: 2, file: 1, both: 1, sharedPhone: 1 });
  });

  it('stays quiet when Action Network blocked no one', () => {
    expect(describeOptOutSources(countOptOutSources([file, shared]))).toBe('');
    expect(describeOptOutSources(countOptOutSources([an, file]))).toBe('Opted out by source. Action Network: 1 person. This file: 1 person.');
  });
});
