import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { PLAN_WARNING_CODES, VERIFICATION_ERROR_CODES } from '../src/types.js';

const root = process.cwd();
const sourceDirectory = resolve(root, 'src');
const codesDocument = readFileSync(resolve(root, 'docs/CODES.md'), 'utf8');

function documentedCodes(title: string): string[] {
  const start = codesDocument.indexOf(`## \`${title}\` table`);
  expect(start, `missing ${title} table`).toBeGreaterThanOrEqual(0);
  const nextSection = codesDocument.indexOf('\n## ', start + 1);
  const section = codesDocument.slice(start, nextSection < 0 ? undefined : nextSection);
  return [...section.matchAll(/^\| `([^`]+)` \|/gm)].map((match) => match[1]!);
}

describe('warning and verification code catalog', () => {
  it('matches both TypeScript catalogs exactly', () => {
    expect([...PLAN_WARNING_CODES].sort()).toEqual(documentedCodes('PlanWarningCode').sort());
    expect([...VERIFICATION_ERROR_CODES].sort()).toEqual(documentedCodes('VerificationErrorCode').sort());
  });

  it('documents every code emitted by source and emits every documented code', () => {
    const source = readdirSync(sourceDirectory)
      .filter((file) => file.endsWith('.ts') && file !== 'types.ts')
      .map((file) => readFileSync(resolve(sourceDirectory, file), 'utf8'))
      .join('\n');
    const emitted = new Set<string>();
    for (const match of source.matchAll(/code:\s*'([a-z-]+)'|error\(\s*'([a-z-]+)'/g)) {
      emitted.add(match[1] ?? match[2]!);
    }
    const documented = new Set([
      ...documentedCodes('PlanWarningCode'),
      ...documentedCodes('VerificationErrorCode'),
    ]);

    expect([...emitted].sort()).toEqual([...documented].sort());
  });

  it('keeps verifier diagnostics neutral and free of trailing periods', () => {
    const verifierSource = ['verify-board.ts', 'verify-sheet.ts', 'verify-pools.ts']
      .map((file) => readFileSync(resolve(sourceDirectory, file), 'utf8'))
      .join('\n');
    expect(verifierSource.toLowerCase()).not.toContain('manual price');
    for (const line of verifierSource.split(/\r?\n/)) {
      if (!/(?:errors\.push\(\{\s*code:|error\()/.test(line)) continue;
      const message = line.match(/message:\s*(['`])(.+?)\1|error\([^,]+,\s*(['`])(.+?)\3/);
      const text = message?.[2] ?? message?.[4];
      if (text) expect(text, line).not.toMatch(/\.$/);
    }
  });
});
