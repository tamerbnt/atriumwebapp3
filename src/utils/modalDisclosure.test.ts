import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  countConfiguredFields,
  findFirstInvalidSection,
  formatDisclosureSummary,
  resolveDisclosureAfterValidation,
  resolveInitialDisclosureState,
} from './modalDisclosure';

describe('modalDisclosure pure progressive disclosure helpers', () => {
  it('keeps advanced disclosures collapsed on create and expands on populated edit', () => {
    assert.equal(resolveInitialDisclosureState(false, ['ABC', 500, true]), false);
    assert.equal(resolveInitialDisclosureState(true, ['', '   ', 0, false, null, undefined, []]), false);
    assert.equal(resolveInitialDisclosureState(true, ['', '0012345678', 0]), true);
    assert.equal(resolveInitialDisclosureState(true, [false, true]), true);
    assert.equal(resolveInitialDisclosureState(true, [15]), true);
    assert.equal(resolveInitialDisclosureState(true, [['marker_1']]), true);
  });

  it('auto-expands collapsed sections that contain validation errors and preserves reference when clean', () => {
    const fieldToSection = {
      ccpNumber: 'advanced',
      ccpKey: 'advanced',
      pinCode: 'security',
      fullName: 'core',
    } as const;

    const current = {
      core: true,
      advanced: false,
      security: false,
    };

    const unchanged = resolveDisclosureAfterValidation(current, { fullName: 'Required' }, fieldToSection);
    assert.equal(unchanged, current);

    const expanded = resolveDisclosureAfterValidation(
      current,
      { ccpNumber: 'Invalid CCP', pinCode: '4 digits required' },
      fieldToSection
    );
    assert.deepEqual(expanded, {
      core: true,
      advanced: true,
      security: true,
    });
  });

  it('finds the first invalid section cleanly for focus/scroll orchestration', () => {
    const fieldToSection = {
      paymentDay: 'contract',
      pinCode: 'security',
    } as const;

    assert.equal(findFirstInvalidSection({}, fieldToSection), null);
    assert.equal(
      findFirstInvalidSection({ unrelated: 'err', pinCode: 'bad pin', paymentDay: 'bad day' }, fieldToSection),
      'security'
    );
  });

  it('formats concise collapsed disclosure summaries with overflow truncation', () => {
    assert.equal(
      formatDisclosureSummary(
        [
          { label: 'Timbre', active: false },
          { label: 'Discount', value: '' },
        ],
        'Default settings'
      ),
      'Default settings'
    );

    assert.equal(
      formatDisclosureSummary(
        [
          { label: 'Timbre', active: true },
          { label: 'Discount', value: '5%' },
          { label: 'Retention', value: '10%' },
          { label: 'Notes', active: true },
        ],
        'Default settings',
        3
      ),
      'Timbre · Discount: 5% · Retention: 10% (+1)'
    );
  });

  it('counts configured non-default fields accurately', () => {
    assert.equal(countConfiguredFields(['', '   ', 0, false, null, undefined, []]), 0);
    assert.equal(countConfiguredFields(['NIF123', 10, true, ['doc1'], 0, '']), 4);
  });
});
