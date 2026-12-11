import { describe, expect, it } from 'vitest';

import {
  acceptChatMessage,
  appendChat,
  CHAT_LOG_LIMIT,
  CHAT_MAX_LENGTH,
  cleanChatBody,
  cleanChatName,
  unreadChatCount,
  type ChatLine,
} from './chat';

function line(patch: Partial<ChatLine> = {}): ChatLine {
  return {
    id: 'line-1',
    userId: 'ada',
    name: 'Ada',
    hue: 2,
    body: 'hello',
    at: 1,
    emote: null,
    ...patch,
  };
}

describe('cleanChatBody', () => {
  it('trims and flattens a message into one line', () => {
    expect(cleanChatBody('  nice\ntry  ')).toBe('nice try');
  });

  it('rejects empty and overlong text', () => {
    expect(cleanChatBody('   ')).toBeNull();
    expect(cleanChatBody('a'.repeat(CHAT_MAX_LENGTH + 1))).toBeNull();
  });
});

describe('cleanChatName', () => {
  it('keeps a short name and rejects a blank one', () => {
    expect(cleanChatName(' Ada ')).toBe('Ada');
    expect(cleanChatName('   ')).toBeNull();
    expect(cleanChatName('a'.repeat(17))).toBeNull();
  });
});

describe('acceptChatMessage', () => {
  const payload = {
    id: 'abc',
    name: 'Ada',
    hue: 3,
    body: 'hello',
    at: 10,
    emote: null,
  };

  it('keeps a well-formed line and stamps the sender', () => {
    expect(acceptChatMessage(payload, 'ada')).toEqual(line({ id: 'abc', hue: 3, at: 10 }));
  });

  it('keeps a reaction only when the body is that glyph', () => {
    expect(
      acceptChatMessage({ ...payload, body: '💀', emote: 'skull' }, 'ada')?.emote,
    ).toBe('skull');
    expect(acceptChatMessage({ ...payload, body: 'nope', emote: 'skull' }, 'ada')).toBeNull();
  });

  it('drops a forged or incomplete payload', () => {
    expect(acceptChatMessage(payload, '')).toBeNull();
    expect(acceptChatMessage({ ...payload, hue: 12 }, 'ada')).toBeNull();
    expect(acceptChatMessage({ ...payload, name: '' }, 'ada')).toBeNull();
    expect(acceptChatMessage({ ...payload, emote: 'wave' }, 'ada')).toBeNull();
    expect(acceptChatMessage(null, 'ada')).toBeNull();
  });
});

describe('appendChat', () => {
  it('ignores a duplicate id and caps the log', () => {
    const first = line();
    const log = appendChat([], first);
    expect(appendChat(log, first)).toBe(log);
    const many = Array.from({ length: CHAT_LOG_LIMIT }, (_, index) =>
      line({ id: `id-${index}`, at: index }),
    );
    const capped = appendChat(many, line({ id: 'fresh', at: 999 }));
    expect(capped).toHaveLength(CHAT_LOG_LIMIT);
    expect(capped[0]?.id).toBe('id-1');
    expect(capped[CHAT_LOG_LIMIT - 1]?.id).toBe('fresh');
  });
});

describe('unreadChatCount', () => {
  const lines = [
    line({ id: 'a', userId: 'bea' }),
    line({ id: 'b', userId: 'ada' }),
    line({ id: 'c', userId: 'bea' }),
  ];

  it('counts other people after the last seen line', () => {
    expect(unreadChatCount(lines, 'a', 'ada')).toBe(1);
    expect(unreadChatCount(lines, 'c', 'ada')).toBe(0);
    expect(unreadChatCount(lines, null, 'ada')).toBe(2);
  });

  it('counts the whole log when the seen line has scrolled away', () => {
    expect(unreadChatCount(lines, 'gone', 'ada')).toBe(2);
  });
});
