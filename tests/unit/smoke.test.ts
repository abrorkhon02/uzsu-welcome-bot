import { describe, expect, it } from 'vitest';
import {
  checkGroupMember,
  checkMigrations,
  describeError,
  formatResult,
  missingVariables,
  redact,
  runSmoke,
  secretsFrom,
  type SmokeDeps,
  type SmokeServices,
} from '../../src/smoke';

const ENV = {
  BOT_TOKEN: '123456:TEST-TOKEN-NOT-A-REAL-TELEGRAM-TOKEN',
  DATABASE_URL: 'postgresql://welcome:s3cretpw@127.0.0.1:5432/uzsu_welcome?schema=public',
  GROUP_CHAT_ID: '-1001234567890',
  LINK_FORM: 'https://forms.example/form',
  LINK_NOTION: 'https://notion.example/page',
  LINK_INFOCOM_TEAM: 'https://t.example/+infocom-team',
  LINK_OPERATIONS_TEAM: 'https://t.example/+operations',
  LINK_INFOCOM_CONTENT: 'https://t.example/+infocom-content',
  LINK_IT_TEAM: 'https://t.example/+it-team',
};

const finished = { finishedAt: new Date(), rolledBackAt: null };

function deps(over: Partial<SmokeDeps> & { services?: Partial<SmokeServices> } = {}): SmokeDeps {
  const services: SmokeServices = {
    telegram: {
      getMe: () => Promise.resolve({ id: 4242, username: 'welcome_test_bot' }),
      getChatMember: () => Promise.resolve({ status: 'administrator', can_delete_messages: true }),
    },
    ping: () => Promise.resolve(),
    readApplied: () => Promise.resolve([{ name: '20261104120000_init', ...finished }]),
    ...over.services,
  };
  return {
    env: over.env ?? ENV,
    build: () => services,
    migrationsOnDisk: over.migrationsOnDisk ?? (() => ['20261104120000_init']),
  };
}

const lines = (results: Awaited<ReturnType<typeof runSmoke>>) => results.map(formatResult);

describe('runSmoke', () => {
  it('passes every check on a healthy setup', async () => {
    const results = await runSmoke(deps());

    expect(lines(results)).toEqual([
      'PASS environment: all required variables are set and well-formed',
      'PASS telegram getMe: @welcome_test_bot',
      'PASS group administrator: administrator, may delete messages',
      'PASS database reachable: answered',
      'PASS database migrations: 1 applied, none pending',
    ]);
  });

  it('asks Telegram about the bot itself in the configured group, and nothing else', async () => {
    const asked: unknown[] = [];
    const calls: string[] = [];
    await runSmoke(
      deps({
        services: {
          telegram: {
            getMe: () => {
              calls.push('getMe');
              return Promise.resolve({ id: 4242 });
            },
            getChatMember: (chatId, userId) => {
              calls.push('getChatMember');
              asked.push([chatId, userId]);
              return Promise.resolve({ status: 'creator' });
            },
          },
        },
      }),
    );

    expect(calls).toEqual(['getMe', 'getChatMember']);
    expect(asked).toEqual([[-1001234567890, 4242]]);
  });

  it('names the missing variables and skips the checks that need them', async () => {
    const results = await runSmoke(deps({ env: { BOT_TOKEN: ENV.BOT_TOKEN } }));

    expect(results[0]).toEqual({ name: 'environment', ok: false, detail: 'missing: DATABASE_URL, GROUP_CHAT_ID, LINK_FORM, LINK_NOTION, LINK_INFOCOM_TEAM, LINK_OPERATIONS_TEAM, LINK_INFOCOM_CONTENT, LINK_IT_TEAM' });
    expect(results.slice(1).every((r) => !r.ok && r.detail.startsWith('skipped'))).toBe(true);
  });

  it('fails when the bot is not an administrator of the group', async () => {
    const results = await runSmoke(
      deps({ services: { telegram: { getMe: () => Promise.resolve({ id: 1 }), getChatMember: () => Promise.resolve({ status: 'member' }) } } }),
    );

    expect(lines(results)).toContain('FAIL group administrator: the bot is a member but not an administrator');
  });

  it('fails when the administrator may not delete messages', async () => {
    const results = await runSmoke(
      deps({
        services: {
          telegram: {
            getMe: () => Promise.resolve({ id: 1 }),
            getChatMember: () => Promise.resolve({ status: 'administrator', can_delete_messages: false }),
          },
        },
      }),
    );

    expect(lines(results)).toContain('FAIL group administrator: administrator without the right to delete messages');
  });

  it('fails the group check when getMe failed', async () => {
    const results = await runSmoke(
      deps({
        services: {
          telegram: { getMe: () => Promise.reject(new Error('401 Unauthorized')), getChatMember: () => Promise.resolve({ status: 'creator' }) },
        },
      }),
    );

    expect(lines(results)).toContain('FAIL telegram getMe: Error: 401 Unauthorized');
    expect(lines(results)).toContain('FAIL group administrator: skipped, getMe failed');
  });

  it('fails when the database cannot be reached, and skips the migration check', async () => {
    const results = await runSmoke(deps({ services: { ping: () => Promise.reject(new Error('connect ECONNREFUSED')) } }));

    expect(lines(results).slice(-2)).toEqual([
      'FAIL database reachable: Error: connect ECONNREFUSED',
      'FAIL database migrations: skipped, database not reachable',
    ]);
  });

  it('fails when a migration of the release is not applied', async () => {
    const results = await runSmoke(deps({ migrationsOnDisk: () => ['20261104120000_init', '20261201000000_next'] }));

    expect(lines(results).at(-1)).toBe('FAIL database migrations: pending: 20261201000000_next');
  });

  it('never prints the token, the database URL or its password, even in an error', async () => {
    const results = await runSmoke(
      deps({
        services: {
          telegram: {
            getMe: () => Promise.reject(new Error(`request to https://api.telegram.org/bot${ENV.BOT_TOKEN}/getMe failed`)),
            getChatMember: () => Promise.resolve({ status: 'creator' }),
          },
          ping: () => Promise.reject(new Error(`cannot reach ${ENV.DATABASE_URL}`)),
        },
      }),
    );

    const output = lines(results).join('\n');
    expect(output).not.toContain(ENV.BOT_TOKEN);
    expect(output).not.toContain('TEST-TOKEN-NOT-A-REAL');
    expect(output).not.toContain('s3cretpw');
    expect(output).not.toContain('postgresql://');
  });
});

describe('helpers', () => {
  it('missingVariables treats blank values as missing', () => {
    expect(missingVariables({ ...ENV, BOT_TOKEN: ' ' })).toEqual(['BOT_TOKEN']);
  });

  it('redact removes the secrets and token-shaped text', () => {
    expect(redact('a s3cret b', ['s3cret'])).toBe('a [redacted] b');
    expect(redact('https://api.telegram.org/bot123456:ABCDEFGHIJKLMNOPQRSTUVWXYZabcdef/getMe', [])).not.toContain('ABCDEF');
  });

  it('secretsFrom includes the URL password, decoded too', () => {
    const secrets = secretsFrom({ DATABASE_URL: 'postgresql://u:p%40ss@127.0.0.1/db' });
    expect(secrets).toContain('p%40ss');
    expect(secrets).toContain('p@ss');
  });

  it('describeError shortens long messages', () => {
    expect(describeError(new Error('x'.repeat(500)), []).length).toBeLessThan(260);
  });

  it('checkGroupMember accepts the owner', () => {
    expect(checkGroupMember({ status: 'creator' }).ok).toBe(true);
  });

  it('checkMigrations flags a failed migration and one the release does not have', () => {
    expect(checkMigrations([{ name: 'a', finishedAt: null, rolledBackAt: null }], ['a']).detail).toBe('failed: a');
    expect(checkMigrations([{ name: 'z', ...finished }], []).detail).toBe('applied but not in this release: z');
  });
});
