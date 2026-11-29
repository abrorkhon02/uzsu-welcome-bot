import { z } from 'zod';

// Environment configuration, validated at boot. A failed validation stops
// the process before the bot connects to anything.

const LOG_LEVELS = ['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'] as const;

/** Longest reminder delay accepted: 30 days. */
export const MAX_REMINDER_HOURS = 720;

/** An https:// URL that is safe inside an HTML attribute value. */
const httpsUrl = z
  .string({ error: 'is required' })
  .regex(/^https:\/\/[^\s"<>]+$/, 'must be an https:// URL without spaces, quotes or angle brackets');

export const envSchema = z.object({
  BOT_TOKEN: z
    .string({ error: 'is required' })
    .regex(/^\d{5,}:[A-Za-z0-9_-]{30,}$/, 'must look like a Telegram bot token'),
  DATABASE_URL: z
    .string({ error: 'is required' })
    .regex(/^postgres(ql)?:\/\//, 'must be a postgresql:// URL'),
  GROUP_CHAT_ID: z
    .string({ error: 'is required' })
    .regex(/^-\d{5,}$/, 'must be a group chat id (a negative number such as -1001234567890)')
    .transform(Number),
  REMINDER_HOURS: z.coerce
    .number()
    .int('must be a whole number')
    .min(0, `must be between 0 and ${MAX_REMINDER_HOURS}`)
    .max(MAX_REMINDER_HOURS, `must be between 0 and ${MAX_REMINDER_HOURS}`)
    .default(0),
  WACHTER_USER_ID: z
    .string()
    .regex(/^\d{1,15}$/, 'must be a numeric Telegram user id')
    .transform(Number)
    .optional(),
  OBSERVER_USER_IDS: z
    .string()
    .transform((value, ctx): readonly number[] => {
      const items = value.split(',').map((item) => item.trim());
      if (!items.every((item) => /^\d{1,15}$/.test(item))) {
        ctx.issues.push({
          code: 'custom',
          message: 'must be comma-separated numeric Telegram user ids',
          input: value,
        });
        return z.NEVER;
      }
      return items.map(Number);
    })
    .optional(),
  LINK_FORM: httpsUrl,
  LINK_NOTION: httpsUrl,
  LINK_INFOCOM_TEAM: httpsUrl,
  LINK_OPERATIONS_TEAM: httpsUrl,
  LINK_INFOCOM_CONTENT: httpsUrl,
  LINK_IT_TEAM: httpsUrl,
  LOG_LEVEL: z.enum(LOG_LEVELS).default('info'),
});

export type Env = z.infer<typeof envSchema>;

export class ConfigError extends Error {
  override readonly name = 'ConfigError';
}

/** Lists each invalid path and message, without echoing any value. */
function describeIssues(error: z.ZodError): string {
  return error.issues
    .map((issue) => `${issue.path.join('.') || '(root)'}: ${issue.message}`)
    .join('; ');
}

export function parseEnv(source: Record<string, string | undefined>): Env {
  // A variable left empty (as in .env.example) counts as not set.
  const cleaned: Record<string, string | undefined> = {};
  for (const [key, value] of Object.entries(source)) {
    cleaned[key] = value === undefined || value.trim() === '' ? undefined : value;
  }
  const result = envSchema.safeParse(cleaned);
  if (!result.success) throw new ConfigError(`invalid environment: ${describeIssues(result.error)}`);
  return result.data;
}
