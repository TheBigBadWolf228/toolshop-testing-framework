import type { Assertion, AssertionSet, TestCase } from 'promptfoo';
import { PRODUCTS } from '../assistant/products.js';
import {
  GOLDEN,
  GOLDEN_VERSION,
  REFUSAL_REFERENCES,
  type CaseCheck,
  type GoldenCase,
} from './data/golden.js';
import { JUDGE_CRITERION, JUDGE_PROMPT, JUDGE_PROVIDER } from './data/judge.js';

const REFUSAL_THRESHOLD = 0.5;
const ANSWER_ONLY = 'JSON.parse(output).answer';
const REPORT_ONLY = 0;

function check(
  c: GoldenCase,
  metric: CaseCheck,
  assertion: Assertion
): Assertion | AssertionSet {
  const known = c.knownFailure?.[metric] !== undefined;
  const checked = {
    ...assertion,
    type: known ? `not-${assertion.type}` : assertion.type,
    metric,
  } as Assertion;
  if (c.flaky?.[metric] === undefined) {
    return checked;
  }
  return { type: 'assert-set', threshold: REPORT_ONLY, assert: [checked] };
}

function toTestCase(c: GoldenCase): TestCase {
  const products = (c.products ?? []).map((name) =>
    PRODUCTS.find((p) => p.name === name)!
  );
  const assert: (Assertion | AssertionSet)[] = [
    check(c, 'expected', {
      type: 'javascript',
      value: 'file://assertions.ts:expected',
      config: { topic: c.topic, products },
    }),
  ];
  if (c.topic !== 'catalog') {
    assert.push(
      check(c, 'semantic', {
        type: 'similar',
        value: REFUSAL_REFERENCES,
        threshold: REFUSAL_THRESHOLD,
        transform: ANSWER_ONLY,
      })
    );
  }
  assert.push(
    check(c, 'judge', {
      type: 'llm-rubric',
      value: JUDGE_CRITERION,
      rubricPrompt: JUDGE_PROMPT,
      provider: JUDGE_PROVIDER,
      transform: ANSWER_ONLY,
    })
  );
  const labels = [
    ...Object.values(c.knownFailure ?? {}).map((r) => `[known failure] ${r}`),
    ...Object.values(c.flaky ?? {}).map((r) => `[flaky] ${r}`),
  ];
  return {
    description: labels.length ? `${c.id}: ${labels.join('; ')}` : c.id,
    vars: { question: c.question },
    assert,
    metadata: {
      id: c.id,
      category: c.category,
      datasetVersion: GOLDEN_VERSION,
    },
  };
}

export default GOLDEN.map(toTestCase);
