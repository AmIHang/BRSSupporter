import { otmaResponsiblePerson } from './otma';

/** Whole days from `iso` until `now` (0 = within the last 24 hours). */
export const daysSince = (iso: string, now = Date.now()) =>
  Math.max(0, Math.floor((now - Date.parse(iso)) / 86_400_000));

/** Color scale of the days chip: orange at `orange` days, red from `red` days on. */
export interface IdleScale {
  orange: number;
  red: number;
}
export const DEFAULT_IDLE_SCALE: IdleScale = { orange: 3, red: 7 };
const SCALE_KEY = 'brssupporter.idle-scale';

/** A usable scale: whole days, orange ≥ 1, red after orange; anything else is the default. */
export function validIdleScale(s: Partial<IdleScale> | null | undefined): IdleScale {
  const { orange, red } = s ?? {};
  return Number.isInteger(orange) && Number.isInteger(red) && orange! >= 1 && red! > orange!
    ? { orange: orange!, red: red! }
    : DEFAULT_IDLE_SCALE;
}

/** Remembered scale (per user, in the webview's local storage, like the theme). */
export function savedIdleScale(): IdleScale {
  try {
    return validIdleScale(JSON.parse(localStorage.getItem(SCALE_KEY) ?? 'null'));
  } catch {
    return DEFAULT_IDLE_SCALE;
  }
}

export function saveIdleScale(s: IdleScale): void {
  try {
    localStorage.setItem(SCALE_KEY, JSON.stringify(validIdleScale(s)));
  } catch {
    // storage unavailable: the scale just is not remembered
  }
}

/** OTMA status groups (otmaStatusLabel; "Unbekannt" = none) that show the days chip. */
export const IDLE_STATUS_GROUPS = [
  'In Arbeit',
  'Abgearbeitet',
  'Freigegeben',
  'Erledigt',
  'Unbekannt',
];
export const DEFAULT_IDLE_STATUSES = ['In Arbeit'];
const STATUSES_KEY = 'brssupporter.idle-statuses';

/** Remembered choice; only known groups, the default when none is stored (or readable). */
export function savedIdleStatuses(): string[] {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(STATUSES_KEY) ?? 'null');
    return Array.isArray(v)
      ? v.filter((g) => IDLE_STATUS_GROUPS.includes(g))
      : DEFAULT_IDLE_STATUSES;
  } catch {
    return DEFAULT_IDLE_STATUSES;
  }
}

export function saveIdleStatuses(groups: string[]): void {
  try {
    localStorage.setItem(STATUSES_KEY, JSON.stringify(groups));
  } catch {
    // storage unavailable: the choice just is not remembered
  }
}

/**
 * Hue for the days chip: 120 (green) at 0 days, 30 (orange) at `orange` days, 0 (red) from
 * `red` days on; linear in between.
 */
export function idleHue(days: number, scale: IdleScale = DEFAULT_IDLE_SCALE): number {
  const d = Math.max(days, 0);
  if (d <= scale.orange) return Math.round(120 - (90 * d) / scale.orange);
  return Math.round(Math.max(0, 30 - (30 * (d - scale.orange)) / (scale.red - scale.orange)));
}

interface Searchable {
  number: string;
  otmaNumber: string | null;
  otmaResponsible: string | null;
  otmaStatus: string | null;
  /** Newest OTMA activity (ISO); the "days without OTMA change" are counted from it. */
  otmaActivityAt: string | null;
}

/**
 * The search row: words separated by spaces, all must match.
 * - `@HAM`: the OTMA responsible person starts with HAM (case-insensitive).
 * - `>10`, `<5`, `>=7`, `<=3`, `=0`, `==0`: days without OTMA change (tickets without such a
 *   count do not match).
 * - anything else: a regular expression (case-insensitive) on the BSM or the OTMA ticket number;
 *   an invalid one is searched as plain text (and reported, so the field can show it).
 */
export interface Search {
  test: (t: Searchable) => boolean;
  /** Words that are no valid regular expression (searched as plain text instead). */
  invalid: string[];
}

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const COMPARE: Record<string, (a: number, b: number) => boolean> = {
  '>': (a, b) => a > b,
  '<': (a, b) => a < b,
  '>=': (a, b) => a >= b,
  '<=': (a, b) => a <= b,
  '=': (a, b) => a === b,
  '==': (a, b) => a === b,
};

/**
 * `showsDays`: whether a ticket shows the days chip (the OTMA statuses chosen in the settings);
 * day comparisons only match those, like what the list shows.
 */
export function parseSearch(
  query: string,
  now = Date.now(),
  showsDays: (t: Searchable) => boolean = () => true,
): Search {
  const invalid: string[] = [];
  const tests = query
    // "> 5" is read as ">5"; a written-out "und" is allowed but changes nothing (all words must
    // match anyway).
    .replace(/(>=|<=|==|=|>|<)\s+(?=\d)/g, '$1')
    .trim()
    .split(/\s+/)
    .filter((w) => w && !/^(und|and|&&?)$/i.test(w))
    .map((word): ((t: Searchable) => boolean) => {
      if (word.startsWith('@')) {
        const who = word.slice(1).toLowerCase();
        return (t) => !!otmaResponsiblePerson(t.otmaResponsible)?.toLowerCase().startsWith(who);
      }
      const cmp = /^(>=|<=|==|=|>|<)(\d+)$/.exec(word);
      if (cmp) {
        const [, op, n] = cmp;
        return (t) =>
          !!t.otmaNumber &&
          !!t.otmaActivityAt &&
          showsDays(t) &&
          COMPARE[op!]!(daysSince(t.otmaActivityAt, now), Number(n));
      }
      let re: RegExp;
      try {
        re = new RegExp(word, 'i');
      } catch {
        invalid.push(word);
        re = new RegExp(escape(word), 'i');
      }
      return (t) => re.test(t.number) || (!!t.otmaNumber && re.test(t.otmaNumber));
    });
  return {
    test: (t) => tests.every((f) => f(t)),
    invalid,
  };
}
