import type { Lang, PipelineStatus } from '../types';

/**
 * Validation for mutable API payloads. Keeping this at the transport boundary
 * prevents malformed JSON from becoming a delayed runtime-state failure or a
 * silently defaulted pipeline status.
 */

const PIPELINE_STATUSES: readonly PipelineStatus[] = [
  'identified',
  'reviewing',
  'drafting',
  'submitted',
  'awarded',
  'rejected',
  'withdrawn',
];
const LANGS: readonly Lang[] = ['sv', 'en'];
const MAX_WEBHOOK_URL_LENGTH = 2_048;
const MAX_APPLICATION_NOTES_LENGTH = 100_000;
const MAX_CHECKLIST_ITEMS = 100;
const MAX_CHECKLIST_TEXT_LENGTH = 10_000;

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function invalid(message: string): never {
  throw Object.assign(new Error(message), { status: 400 });
}

function nonEmptyString(value: unknown, field: string): void {
  if (typeof value !== 'string' || value.trim() === '') invalid(`${field} must be a non-empty string`);
}

function optionalString(value: unknown, field: string, maxLength: number): void {
  if (value === undefined || value === null) return;
  if (typeof value !== 'string') invalid(`${field} must be a string when present`);
  if (value.length > maxLength) invalid(`${field} exceeds the maximum length of ${maxLength} characters`);
}

function optionalNonNegativeNumber(value: unknown, field: string): void {
  if (value === undefined || value === null) return;
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    invalid(`${field} must be a finite non-negative number when present`);
  }
}

function validateChecklist(value: unknown): void {
  if (!Array.isArray(value)) invalid('checklist must be an array');
  if (value.length > MAX_CHECKLIST_ITEMS) invalid(`checklist may contain at most ${MAX_CHECKLIST_ITEMS} items`);
  const seenIds = new Set<string>();
  value.forEach((item, index) => {
    if (!isRecord(item)) invalid(`checklist[${index}] must be an object`);
    nonEmptyString(item.id, `checklist[${index}].id`);
    // Checklist items are addressed by id (the console toggles by item id),
    // so a duplicate id makes items indistinguishable and they flip together.
    if (seenIds.has(item.id as string)) invalid(`checklist[${index}].id duplicates an earlier checklist item id`);
    seenIds.add(item.id as string);
    const itemId = item.id as string;
    if (itemId.length > 200) invalid(`checklist[${index}].id is too long`);
    if (typeof item.done !== 'boolean') invalid(`checklist[${index}].done must be a boolean`);
    if (!isRecord(item.label)) invalid(`checklist[${index}].label must be an object`);
    for (const lang of LANGS) {
      const text = item.label[lang];
      if (typeof text !== 'string' || text.trim() === '') {
        invalid(`checklist[${index}].label.${lang} must be a non-empty string`);
      }
      if (text.length > MAX_CHECKLIST_TEXT_LENGTH) {
        invalid(`checklist[${index}].label.${lang} is too long`);
      }
    }
  });
}

/** Validate a POST/PATCH application payload before it reaches persistence. */
export function validateApplicationPayload(input: unknown): void {
  if (!isRecord(input)) invalid('request body must be a JSON object');
  if (input.status !== undefined && !PIPELINE_STATUSES.includes(input.status as PipelineStatus)) {
    invalid(`status must be one of ${PIPELINE_STATUSES.join('|')}`);
  }
  if (input.lang !== undefined && !LANGS.includes(input.lang as Lang)) {
    invalid('lang must be sv or en');
  }
  optionalString(input.notes, 'notes', MAX_APPLICATION_NOTES_LENGTH);
  optionalNonNegativeNumber(input.requestedSEK, 'requestedSEK');
  if (input.checklist !== undefined) validateChecklist(input.checklist);
}

/** Validate a webhook URL before it is stored or resolved. */
export function validateWebhookUrl(value: unknown): string {
  if (typeof value !== 'string' || value.trim() === '') {
    invalid('url must be an absolute http(s) URL');
  }
  if (value.length > MAX_WEBHOOK_URL_LENGTH) {
    invalid(`url exceeds the maximum length of ${MAX_WEBHOOK_URL_LENGTH} characters`);
  }
  if (value !== value.trim()) invalid('url must not contain leading or trailing whitespace');
  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    invalid('url must be an absolute http(s) URL');
  }
  if (
    (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') ||
    !parsed.hostname ||
    parsed.username ||
    parsed.password
  ) {
    invalid('url must be an absolute http(s) URL without credentials');
  }
  return value;
}

export { MAX_APPLICATION_NOTES_LENGTH, MAX_CHECKLIST_ITEMS, MAX_WEBHOOK_URL_LENGTH };
