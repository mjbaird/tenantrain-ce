import type { IEvergreenMessage } from './contract';
import {
  MAX_BODY_CHARS, PENDING_ASK_MS, askFactsText, askPrompt, contextText, forgetAsk, pendingAsk, rememberAsk
} from './copilotContext';

const msg = (id: string, extra: Partial<IEvergreenMessage> = {}): IEvergreenMessage => ({
  id, title: `Title ${id}`, service: 'Microsoft Teams', services: ['Microsoft Teams'], severity: 'normal', isMajor: false,
  tags: [], actionRequired: null, start: '2026-11-01T00:00:00Z', end: null, lastModified: '2026-11-20T00:00:00Z',
  body: '<p>Body of ' + id + '</p>', url: `https://admin.microsoft.com/#/MessageCenter/:/messages/${id}`, ...extra
} as IEvergreenMessage);

const src = { sample: false, dataAsOf: '2026-12-01T00:00:00Z', total: 3 };

describe('contextText', () => {
  it('lists what is on screen', () => {
    const t = contextText(src, [msg('MC1'), msg('MC2')], undefined);
    expect(t).toContain('The list shows 2 of 3 messages.');
    expect(t).toContain('- MC1 | Title MC1');
    expect(t).not.toContain('detail panel');
  });
  it('includes the open message in full, ahead of the list', () => {
    const t = contextText(src, [msg('MC1')], msg('MC9'));
    expect(t).toContain('The detail panel is open on MC9');
    expect(t).toContain('Body of MC9');
    expect(t.indexOf('MC9')).toBeLessThan(t.indexOf('- MC1'));
  });
  it('caps the body', () => {
    const t = contextText(src, [], msg('MC9', { body: 'x'.repeat(MAX_BODY_CHARS * 2) }));
    expect(t.length).toBeLessThan(MAX_BODY_CHARS + 1000);
  });
  it('flags sample data', () => {
    expect(contextText({ ...src, sample: true }, [], undefined)).toContain('SAMPLE DATA');
  });
});

describe('askPrompt', () => {
  it('names the message and the act-by date', () => {
    const p = askPrompt(msg('MC5', { actionRequired: '2027-01-15T00:00:00Z' }));
    expect(p).toContain('MC5');
    expect(p).toContain('Title MC5');
    expect(p).toContain('before');
  });
  it('includes the message text and says not to look it up again', () => {
    const p = askPrompt(msg('MC5'));
    expect(p).toContain('Message text from Evergreen:');
    expect(p).toContain('Body of MC5');
    expect(p).toMatch(/no need to look it up/);
  });
});

describe('askFactsText', () => {
  it('carries the full text of the message, under the label Truffle looks for', () => {
    const t = askFactsText(msg('MC5', { actionRequired: '2027-01-15T00:00:00Z' }));
    expect(t).toMatch(/^Message text from Evergreen:/);
    expect(t).toContain('Body of MC5');
    expect(t).toContain('Act by:');
  });
});

describe('pending ask', () => {
  beforeEach(() => forgetAsk());
  it('is remembered for a few minutes', () => {
    rememberAsk('MC7', 1000);
    expect(pendingAsk(1000 + PENDING_ASK_MS - 1)).toBe('MC7');
  });
  it('expires and is cleared', () => {
    rememberAsk('MC7', 1000);
    expect(pendingAsk(1000 + PENDING_ASK_MS + 1)).toBeUndefined();
    expect(pendingAsk(1001)).toBeUndefined();
  });
  it('ignores junk', () => {
    window.sessionStorage.setItem('evg-ce.copilot.pendingAsk', '{bad');
    expect(pendingAsk()).toBeUndefined();
  });
});
