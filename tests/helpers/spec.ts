import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

// The texts as docs/SPEC.md writes them. Tests compare the bot's output with
// these, so a text that drifts from the spec fails a test.

const spec = readFileSync(resolve(process.cwd(), 'docs/SPEC.md'), 'utf8');

function specWelcomeTemplate(): string {
  const heading = spec.indexOf('Welcome, HTML');
  const start = spec.indexOf('```\n', heading) + 4;
  const end = spec.indexOf('\n```', start);
  return spec.slice(start, end);
}

function specLine(label: string): string {
  const match = new RegExp(`^${label}: \`(.+)\`$`, 'm').exec(spec);
  if (!match) throw new Error(`docs/SPEC.md has no line "${label}"`);
  return match[1]!;
}

const fill = (template: string, mention: string): string => template.replaceAll('{mention}', mention);

export const specWelcome = (mention: string): string => fill(specWelcomeTemplate(), mention);
export const specThanks = (mention: string): string => fill(specLine('Thanks line after Done'), mention);
export const specWelcomeBack = (mention: string): string => fill(specLine('Welcome back'), mention);
export const specReminder = (mention: string): string => fill(specLine('Reminder'), mention);
