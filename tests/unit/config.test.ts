import { describe, expect, it } from 'vitest';
import { ConfigError, parseEnv } from '../../src/config';

const GOOD_ENV = {
  BOT_TOKEN: '123456:TEST-TOKEN-NOT-A-REAL-TELEGRAM-TOKEN',
  DATABASE_URL: 'postgresql://welcome:secret@127.0.0.1:5432/uzsu_welcome?schema=public',
  GROUP_CHAT_ID: '-1001234567890',
};

describe('parseEnv', () => {
  it('reads the required variables and applies the defaults for the optional ones', () => {
    expect(parseEnv(GOOD_ENV)).toEqual({
      BOT_TOKEN: GOOD_ENV.BOT_TOKEN,
      DATABASE_URL: GOOD_ENV.DATABASE_URL,
      GROUP_CHAT_ID: -1001234567890,
      REMINDER_HOURS: 0,
      LOG_LEVEL: 'info',
    });
  });

  it('reads WACHTER_USER_ID as a number, and treats it as unset when empty', () => {
    expect(parseEnv({ ...GOOD_ENV, WACHTER_USER_ID: '615864162' }).WACHTER_USER_ID).toBe(615864162);
    expect(parseEnv({ ...GOOD_ENV, WACHTER_USER_ID: '' }).WACHTER_USER_ID).toBeUndefined();
    expect(() => parseEnv({ ...GOOD_ENV, WACHTER_USER_ID: '@wachter_bot' })).toThrow(/WACHTER_USER_ID/);
  });

  it('reads OBSERVER_USER_IDS as a list of numbers, allowing spaces, and treats it as none when unset or empty', () => {
    expect(parseEnv({ ...GOOD_ENV, OBSERVER_USER_IDS: '111,222' }).OBSERVER_USER_IDS).toEqual([111, 222]);
    expect(parseEnv({ ...GOOD_ENV, OBSERVER_USER_IDS: ' 111 ,  222,333 ' }).OBSERVER_USER_IDS).toEqual([111, 222, 333]);
    expect(parseEnv({ ...GOOD_ENV, OBSERVER_USER_IDS: '5123456789' }).OBSERVER_USER_IDS).toEqual([5123456789]);
    expect(parseEnv({ ...GOOD_ENV, OBSERVER_USER_IDS: '' }).OBSERVER_USER_IDS).toBeUndefined();
    expect(parseEnv({ ...GOOD_ENV, OBSERVER_USER_IDS: '   ' }).OBSERVER_USER_IDS).toBeUndefined();
    expect(parseEnv(GOOD_ENV).OBSERVER_USER_IDS).toBeUndefined();
  });

  it.each(['abc', '111,@bob', '111,,222', '111,', '-5', '1234567890123456', '12.5'])(
    'rejects OBSERVER_USER_IDS %s naming the rule and not the value',
    (value) => {
      expect(() => parseEnv({ ...GOOD_ENV, OBSERVER_USER_IDS: value })).toThrow(ConfigError);
      expect(() => parseEnv({ ...GOOD_ENV, OBSERVER_USER_IDS: value })).toThrow(/OBSERVER_USER_IDS: must be comma-separated numeric Telegram user ids/);
      try {
        parseEnv({ ...GOOD_ENV, OBSERVER_USER_IDS: value });
      } catch (error) {
        expect((error as Error).message).not.toContain(value);
      }
    },
  );

  it('treats variables left empty, as in .env.example, as not set', () => {
    const env = parseEnv({ ...GOOD_ENV, REMINDER_HOURS: '', LOG_LEVEL: '' });
    expect(env.REMINDER_HOURS).toBe(0);
    expect(env.LOG_LEVEL).toBe('info');
  });

  it('reads the optional variables', () => {
    const env = parseEnv({ ...GOOD_ENV, REMINDER_HOURS: '24', LOG_LEVEL: 'debug' });
    expect(env).toMatchObject({ REMINDER_HOURS: 24, LOG_LEVEL: 'debug' });
  });

  it.each(['BOT_TOKEN', 'DATABASE_URL', 'GROUP_CHAT_ID'])('refuses to start without %s', (name) => {
    const source: Record<string, string | undefined> = { ...GOOD_ENV };
    delete source[name];
    expect(() => parseEnv(source)).toThrow(ConfigError);
    expect(() => parseEnv(source)).toThrow(new RegExp(`${name}: is required`));
    expect(() => parseEnv({ ...source, [name]: '' })).toThrow(ConfigError);
  });

  it.each(['1001234567890', 'abc', '-100.5', '-1'])('rejects the group chat id %s', (value) => {
    expect(() => parseEnv({ ...GOOD_ENV, GROUP_CHAT_ID: value })).toThrow(/GROUP_CHAT_ID/);
  });

  it.each(['-1', '1.5', 'a day', '721'])('rejects the reminder delay %s', (value) => {
    expect(() => parseEnv({ ...GOOD_ENV, REMINDER_HOURS: value })).toThrow(/REMINDER_HOURS/);
  });

  it('rejects an unknown log level', () => {
    expect(() => parseEnv({ ...GOOD_ENV, LOG_LEVEL: 'loud' })).toThrow(/LOG_LEVEL/);
  });

  it('never echoes a value in its error', () => {
    try {
      parseEnv({ ...GOOD_ENV, BOT_TOKEN: 'super-secret-value', DATABASE_URL: 'mysql://user:hunter2@host/db' });
      expect.unreachable();
    } catch (error) {
      const message = (error as Error).message;
      expect(message).toContain('BOT_TOKEN');
      expect(message).toContain('DATABASE_URL');
      expect(message).not.toContain('super-secret-value');
      expect(message).not.toContain('hunter2');
    }
  });
});
