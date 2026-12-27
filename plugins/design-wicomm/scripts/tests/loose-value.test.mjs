// The loose-value patterns (CONV-04, PRIN-06, MOV-01, CTRL-09). Run: node --test scripts/tests/*.test.mjs
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { findings } from '../lib/loose-value.mjs';

const values = (t) => findings(t).map((a) => a.value).sort();

describe('findings — it bites and it does not bite (CONV-16)', () => {
  it('catches literal color, arbitrary value, loose duration and curve, and a foreign icon', () => {
    const t = [
      '<div className="bg-[#F30B42] text-[15px] h-[34px] md:w-[120px] z-[60] -mt-[3px]" />',
      '<p style={{ color: "#fff", background: "rgba(0, 0, 0, .4)" }} className="duration-200 ease-in-out" />',
      "import { FaBeer } from 'react-icons/fa';",
      "import { Check } from '@radix-ui/react-icons';",
    ].join('\n');
    assert.deepEqual(values(t), ['#F30B42', '#fff', '-mt-[3px]', '@radix-ui/react-icons', 'duration-200', 'ease-in-out', 'h-[34px]', 'md:w-[120px]', 'react-icons/fa', 'rgba(0', 'text-[15px]', 'z-[60]'].sort());
  });
  it('does not catch a token, var, lucide-react, an anchor that is not hex, nor the token declaration', () => {
    const t = [
      '<div className="bg-primary text-sm h-9 duration-modal-open ease-open bg-[var(--brand)] grid-cols-[1fr_2fr]" />',
      "import { Check } from 'lucide-react';",
      '<a href="#top">back</a>',
      '  --brand: #F30B42;',
      '  --shadow: 0 1px 2px rgba(0, 0, 0, .1);',
      'const id = "item#12";',
    ].join('\n');
    assert.deepEqual(values(t), []);
  });
  it('the same repeated value becomes a single finding', () => {
    assert.equal(findings('h-[34px] h-[34px]\nh-[34px]').length, 1);
  });
});
