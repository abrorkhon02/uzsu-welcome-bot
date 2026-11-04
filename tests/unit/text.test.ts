import { describe, expect, it } from 'vitest';
import { mention } from '../../src/copy';
import { escapeHtml, visibleLength } from '../../src/text';

describe('escapeHtml', () => {
  it('escapes the characters Telegram HTML reads as markup', () => {
    expect(escapeHtml('<b>"A" & B</b>')).toBe('&lt;b&gt;&quot;A&quot; &amp; B&lt;/b&gt;');
  });
});

describe('mention', () => {
  it('is @username when there is one', () => {
    expect(mention({ userId: 1, firstName: 'Ann', username: 'ann_k' })).toBe('@ann_k');
  });

  it('is a tg://user link with the escaped first name when there is no username', () => {
    expect(mention({ userId: 42, firstName: 'A <b> & Co', username: null })).toBe(
      '<a href="tg://user?id=42">A &lt;b&gt; &amp; Co</a>',
    );
  });
});

describe('visibleLength', () => {
  it('counts what the reader sees', () => {
    expect(visibleLength('<a href="https://x.y">ab</a> &amp; c')).toBe(6);
  });
});
