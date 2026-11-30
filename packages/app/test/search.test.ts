import { describe, expect, it } from 'vitest';
import { DEFAULT_IDLE_SCALE, idleHue, parseSearch, validIdleScale } from '../src/lib/search';

describe('idleHue', () => {
  it('is green at 0 days, orange at 3, red from 7 on', () => {
    expect(idleHue(0)).toBe(120);
    expect(idleHue(1)).toBe(90);
    expect(idleHue(3)).toBe(30);
    expect(idleHue(5)).toBe(15);
    expect(idleHue(7)).toBe(0);
    expect(idleHue(400)).toBe(0);
  });
  it('follows a scale set in the settings', () => {
    const scale = { orange: 10, red: 20 };
    expect(idleHue(0, scale)).toBe(120);
    expect(idleHue(10, scale)).toBe(30);
    expect(idleHue(15, scale)).toBe(15);
    expect(idleHue(20, scale)).toBe(0);
  });
  it('falls back to the default for an unusable scale', () => {
    expect(validIdleScale({ orange: 5, red: 5 })).toEqual(DEFAULT_IDLE_SCALE);
    expect(validIdleScale({ orange: 0, red: 4 })).toEqual(DEFAULT_IDLE_SCALE);
    expect(validIdleScale({ orange: 2.5, red: 4 })).toEqual(DEFAULT_IDLE_SCALE);
    expect(validIdleScale(null)).toEqual(DEFAULT_IDLE_SCALE);
    expect(validIdleScale({ orange: 2, red: 4 })).toEqual({ orange: 2, red: 4 });
  });
});

const NOW = Date.parse('2026-11-30T12:00:00Z');
const ticket = (
  number: string,
  otmaNumber: string | null,
  otmaResponsible: string | null,
  otmaActivityAt: string | null = null,
  otmaStatus: string | null = null,
) => ({ number, otmaNumber, otmaResponsible, otmaActivityAt, otmaStatus });
const a = ticket('ELLBg0189', '179197', 'BRS Support - -> HAM', '2026-11-18T10:00:00Z'); // 12 days
const b = ticket('AMSVCg0055', '179084', 'CHB', '2026-11-30T09:00:00Z'); // 0 days
const c = ticket('NorthrailBRSg0098', null, 'BRS Support -');

describe('parseSearch', () => {
  it('matches BSM and OTMA numbers by regular expression, case-insensitive', () => {
    expect([a, b, c].filter(parseSearch('ellbg01').test)).toEqual([a]);
    expect([a, b, c].filter(parseSearch('^(ELL|AMS)').test)).toEqual([a, b]);
    expect([a, b, c].filter(parseSearch('1790').test)).toEqual([b]);
    expect([a, b, c].filter(parseSearch('').test)).toEqual([a, b, c]);
  });

  it('matches @SHORT against the OTMA responsible person (after a handover)', () => {
    expect([a, b, c].filter(parseSearch('@ham').test)).toEqual([a]);
    expect([a, b, c].filter(parseSearch('@HA').test)).toEqual([a]);
    // The support queue is nobody.
    expect([a, b, c].filter(parseSearch('@BRS').test)).toEqual([]);
  });

  it('needs all words to match', () => {
    expect([a, b, c].filter(parseSearch('@HAM ELL').test)).toEqual([a]);
    expect([a, b, c].filter(parseSearch('@HAM AMS').test)).toEqual([]);
  });

  it('searches an invalid regular expression as plain text and reports it', () => {
    const s = parseSearch('g0189(');
    expect(s.invalid).toEqual(['g0189(']);
    expect([a, b, c].filter(s.test)).toEqual([]);
    expect(parseSearch('g01.9').invalid).toEqual([]);
  });
});
describe('day comparisons', () => {
  const find = (q: string) => [a, b, c].filter(parseSearch(q, NOW).test);
  it('filters by days without OTMA change', () => {
    expect(find('>10')).toEqual([a]);
    expect(find('<5')).toEqual([b]);
    expect(find('>=12')).toEqual([a]);
    expect(find('<=12')).toEqual([a, b]);
    expect(find('=0')).toEqual([b]);
    expect(find('==12')).toEqual([a]);
    expect(find('>12')).toEqual([]);
  });
  it('leaves out tickets without a day count and combines with other words', () => {
    expect(find('>=0')).toEqual([a, b]); // c has no OTMA ticket
    expect(find('>5 @HAM')).toEqual([a]);
    expect(find('>5 @CHB')).toEqual([]);
  });
  it('compares days only for tickets that show the days chip', () => {
    const onlyA = (t: { number: string }) => t.number === a.number;
    expect([a, b, c].filter(parseSearch('>=0', NOW, onlyA).test)).toEqual([a]);
    // Other words are not affected.
    expect([a, b, c].filter(parseSearch('AMS', NOW, onlyA).test)).toEqual([b]);
  });
  it('reads "und" and a space after the operator as written by hand', () => {
    expect(find('@HAM und > 5')).toEqual([a]);
    expect(find('@ham AND >= 12 && ELL')).toEqual([a]);
    expect(find('und')).toEqual([a, b, c]);
  });
});
