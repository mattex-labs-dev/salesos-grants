/** Default retained for every existing Swedish/EU catalog row. */
export const DEFAULT_APPLICATION_TIME_ZONE = 'Europe/Stockholm';

const FORMATTERS = new Map<string, Intl.DateTimeFormat>();

function formatterFor(timeZone: string): Intl.DateTimeFormat {
  const cached = FORMATTERS.get(timeZone);
  if (cached) return cached;
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone,
    calendar: 'gregory',
    numberingSystem: 'latn',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  });
  FORMATTERS.set(timeZone, formatter);
  return formatter;
}

export function isValidTimeZone(timeZone: string): boolean {
  try {
    formatterFor(timeZone);
    return true;
  } catch {
    return false;
  }
}

function offsetMilliseconds(instantMs: number, timeZone: string): number {
  // Intl parts have whole-second precision; align the sample before subtraction.
  const sampleMs = Math.trunc(instantMs / 1000) * 1000;
  const values: Record<string, number> = {};
  for (const part of formatterFor(timeZone).formatToParts(new Date(sampleMs))) {
    if (part.type !== 'literal') values[part.type] = Number(part.value);
  }
  const representedAsUtc = Date.UTC(
    values.year,
    values.month - 1,
    values.day,
    values.hour,
    values.minute,
    values.second,
  );
  return representedAsUtc - sampleMs;
}

/** Convert one local calendar boundary in an IANA zone to its UTC instant. */
export function applicationWindowInstant(
  isoDate: string,
  endOfDay: boolean,
  timeZone = DEFAULT_APPLICATION_TIME_ZONE,
): Date {
  const [year, month, day] = isoDate.split('-').map(Number);
  const targetWallTime = Date.UTC(
    year,
    month - 1,
    day,
    endOfDay ? 23 : 0,
    endOfDay ? 59 : 0,
    endOfDay ? 59 : 0,
    0,
  );

  // Resolve the wall clock to UTC. Iterating handles dates around DST offset
  // changes without relying on the host process TZ.
  let instant = targetWallTime;
  for (let i = 0; i < 3; i += 1) {
    const resolved = targetWallTime - offsetMilliseconds(instant, timeZone);
    if (resolved === instant) break;
    instant = resolved;
  }
  return new Date(instant);
}
