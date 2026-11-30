export const OTMA_TICKET_BASE = 'https://otma.boomsoftware.com/ap/';

/**
 * Who is actually responsible for an OTMA ticket. An arrow means a handover in progress:
 * "HAM -> GRA" is passed from HAM to GRA, and GRA is the one responsible.
 */
export const otmaResponsibleNow = (responsible: string): string =>
  responsible.split('->').at(-1)!.trim();

/** The responsible person to show; null when nobody or only the support queue ("BRS Support -"). */
export function otmaResponsiblePerson(responsible: string | null): string | null {
  const now = responsible && otmaResponsibleNow(responsible);
  return now && now !== 'BRS Support -' ? now : null;
}

/**
 * "Grantner Dorian (GRA), Hammer Philipp (HAM)" (PL/TV as the daemon reads them from the wiki) →
 * one entry per person with its short name, for the same person chips as everywhere else.
 */
export const people = (list: string): { name: string; account: string | null }[] =>
  list.split(', ').map((p) => {
    const m = /^(.*?)\s*\(([^()]+)\)$/.exec(p);
    return m ? { name: m[1]!, account: m[2]! } : { name: p, account: null };
  });

const OTMA_STATUS_GROUPS: Record<string, string> = {
  Neu: 'In Arbeit',
  Zugewiesen: 'In Arbeit',
  Feedback: 'In Arbeit',
  Bestätigt: 'In Arbeit',
  Abgearbeitet: 'Abgearbeitet',
  Freigegeben: 'Freigegeben',
  Geschlossen: 'Erledigt',
};
/** OTMA status as shown: grouped for supporters; unknown ones as OTMA sends them. */
export const otmaStatusLabel = (status: string): string => OTMA_STATUS_GROUPS[status] ?? status;

/** CSS class of an OTMA status group (colors in app.css, per theme); "Unbekannt" = no status. */
const OTMA_STATUS_CLASSES: Record<string, string> = {
  'In Arbeit': 'otma-work',
  Abgearbeitet: 'otma-done',
  Freigegeben: 'otma-released',
  Erledigt: 'otma-closed',
  Unbekannt: 'otma-unknown',
};
/** '' for statuses without a color (plain chip). */
export const otmaStatusClass = (group: string): string => OTMA_STATUS_CLASSES[group] ?? '';
