import { ChecklistItem, Grant } from '../types';

/** Default pre-submission checklist, specialised lightly by grant type. */
export function defaultChecklist(grant: Grant): ChecklistItem[] {
  const items: ChecklistItem[] = [
    {
      id: 'call-text',
      done: false,
      label: { sv: 'Aktuell utlysningstext läst, datum kontrollerade', en: 'Current call text read, dates verified' },
    },
    {
      id: 'eligibility',
      done: false,
      label: { sv: 'Behörighet verifierad mot senaste årsbokslut', en: 'Eligibility checked against the latest annual report' },
    },
    {
      id: 'budget',
      done: false,
      label: { sv: 'Budget och medfinansiering godkända av ekonomi/revisor', en: 'Budget and co-funding approved by finance/auditor' },
    },
    {
      id: 'de-minimis',
      done: false,
      label: { sv: 'Statligt stöd (de minimis) senaste 3 åren sammanställt', en: 'State aid (de minimis) for the last 3 years compiled' },
    },
    {
      id: 'attachments',
      done: false,
      label: { sv: 'Bilagor: bolagsintyg, CV, intyg om stöd av mindre betydelse', en: 'Attachments: company certificate, CV, de minimis certificate' },
    },
  ];
  if (grant.type === 'eu' || grant.geography.includes('EU')) {
    items.push({
      id: 'consortium',
      done: false,
      label: { sv: 'Konsortieavtal / letter of intent från partnerländer', en: 'Consortium agreement / letters of intent from partner countries' },
    });
  }
  if (grant.type === 'tax') {
    items.push({
      id: 'time-logs',
      done: false,
      label: { sv: 'Tidsredovisning för FoU-personal dokumenterad', en: 'Time logs for R&D staff documented' },
    });
  }
  return items;
}
