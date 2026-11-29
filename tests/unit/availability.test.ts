import { describe, it, expect } from 'vitest';
import {
  type Booking,
  checkAvailability,
  durationStatus,
  exceedsMaxDuration,
  isValidWindow,
  overlap,
  validateTimes,
} from '@/domain/availability';

// One existing booking 10:00–11:00 (600–660).
const BOOKINGS: readonly Booking[] = Object.freeze([
  Object.freeze({ id: 'x1', title: 'Existing Meeting', start: 600, end: 660 }),
]);

const check = (now: number, start: number, end: number, blocked = false) =>
  checkAvailability({ now, start, end }, BOOKINGS, blocked);

describe('checkAvailability – AC2 duration', () => {
  it('accepts exactly 120 minutes', () => {
    const r = check(0, 780, 900);
    expect(r.ok).toBe(true);
    expect(r.detail).toContain('120 min');
  });

  it('rejects 121 minutes', () => {
    const r = check(0, 780, 901);
    expect(r.ok).toBe(false);
    expect(r.reason).toBe('Booking too long');
    expect(r.detail).toContain('121');
  });
});

describe('checkAvailability – AC4 touching vs overlapping', () => {
  it('accepts a slot that ends exactly when the booking starts (540–600)', () => {
    expect(check(0, 540, 600).ok).toBe(true);
  });

  it('accepts a slot that starts exactly when the booking ends (660–720)', () => {
    expect(check(0, 660, 720).ok).toBe(true);
  });

  it('rejects a partial overlap at the start (570–630) and names the booking', () => {
    const r = check(0, 570, 630);
    expect(r.ok).toBe(false);
    expect(r.reason).toBe('Overlaps an existing booking');
    expect(r.detail).toContain('Existing Meeting');
  });

  it('rejects a partial overlap at the end (630–690)', () => {
    expect(check(0, 630, 690).ok).toBe(false);
  });

  it('rejects a slot inside the booking (615–645)', () => {
    expect(check(0, 615, 645).ok).toBe(false);
  });

  it('rejects a slot that contains the booking (590–670)', () => {
    expect(check(0, 590, 670).ok).toBe(false);
  });

  it('rejects the identical slot (600–660)', () => {
    expect(check(0, 600, 660).ok).toBe(false);
  });

  it('overlap() treats touching endpoints as no overlap, in both orders', () => {
    expect(overlap(600, 660, 660, 720)).toBe(false);
    expect(overlap(660, 720, 600, 660)).toBe(false);
    expect(overlap(600, 661, 660, 720)).toBe(true);
  });
});

describe('checkAvailability – AC1 start strictly after now', () => {
  it('rejects start == now', () => {
    const r = check(780, 780, 840);
    expect(r.ok).toBe(false);
    expect(r.reason).toBe('Start is not in the future');
  });

  it('rejects start before now', () => {
    expect(check(800, 780, 840).ok).toBe(false);
  });

  it('accepts start == now + 1', () => {
    expect(check(779, 780, 840).ok).toBe(true);
  });

  it('rejects start == end and start > end', () => {
    expect(check(0, 780, 780).reason).toBe('Invalid time window');
    expect(check(0, 840, 780).reason).toBe('Invalid time window');
  });

  it('accepts end == 1440 at the domain level (the UI time input cannot enter 24:00)', () => {
    expect(check(0, 1380, 1440).ok).toBe(true);
  });

  it('rejects end > 1440 and start < 0', () => {
    expect(check(0, 1380, 1441).reason).toBe('Invalid time window');
    expect(checkAvailability({ now: -10, start: -1, end: 60 }, [], false).reason).toBe('Invalid time window');
  });

  it('rejects unparseable input (null fields)', () => {
    const r = checkAvailability({ now: null, start: 780, end: 840 }, BOOKINGS, false);
    expect(r.ok).toBe(false);
    expect(r.reason).toBe('Invalid time input');
  });
});

describe('checkAvailability – AC3 / F3 blocked', () => {
  it('rejects a valid, free slot when blocked', () => {
    const r = check(0, 780, 840, true);
    expect(r.ok).toBe(false);
    expect(r.reason).toBe('Room is blocked');
  });

  it('rejects when blocked even with no bookings at all', () => {
    expect(checkAvailability({ now: 0, start: 780, end: 840 }, [], true).ok).toBe(false);
  });

  it('still rejects invalid times on a blocked room (never Available)', () => {
    expect(check(0, 780, 1000, true).ok).toBe(false);
    expect(check(800, 780, 840, true).ok).toBe(false);
  });

  it('the same slot is available when not blocked', () => {
    expect(check(0, 780, 840, false).ok).toBe(true);
  });
});

describe('checkAvailability – AC5 read-only', () => {
  it('does not modify the bookings (frozen input, deep-equal afterwards)', () => {
    const copy = structuredClone(BOOKINGS);
    check(0, 630, 690);
    check(0, 780, 840);
    expect(BOOKINGS).toEqual(copy);
  });
});

describe('validateTimes – one source for warnings and result', () => {
  it('lists every issue in priority order', () => {
    const v = validateTimes({ now: 800, start: 780, end: 1000 });
    expect(v.ok).toBe(false);
    if (!v.ok) {
      expect(v.issues.map((i) => i.reason)).toEqual(['Start is not in the future', 'Booking too long']);
    }
  });

  it('reports each missing field separately', () => {
    const v = validateTimes({ now: null, start: null, end: null });
    expect(v.ok).toBe(false);
    if (!v.ok) expect(v.issues).toHaveLength(3);
  });

  it('returns the parsed times when valid', () => {
    expect(validateTimes({ now: 0, start: 60, end: 120 })).toEqual({
      ok: true,
      times: { now: 0, start: 60, end: 120 },
    });
  });
});

describe('validateTimes – AC1 / AC2 message texts', () => {
  const issueFor = (input: { now: number; start: number; end: number }) => {
    const v = validateTimes(input);
    if (v.ok) throw new Error('expected an issue');
    return v.issues[0];
  };

  it('AC1 out-of-range window names 00:00, 24:00 and 1440', () => {
    expect(issueFor({ now: -10, start: -1, end: 60 })).toEqual({
      message: 'Times must be between 00:00 and 24:00.',
      reason: 'Invalid time window',
      detail: 'Need 0 ≤ start < end ≤ 1440 (24:00).',
    });
  });

  it('AC1 start >= end has its own message', () => {
    expect(issueFor({ now: 0, start: 600, end: 600 }).message).toBe('Start must be strictly before end.');
  });

  it('AC2 too long names the 120-minute limit', () => {
    expect(issueFor({ now: 0, start: 600, end: 721 })).toEqual({
      message: 'Duration must not exceed 120 minutes (2 hours).',
      reason: 'Booking too long',
      detail: 'Duration is 121 min. Maximum allowed is 120 min.',
    });
  });
});

describe('shared rule helpers – AC1 / AC2', () => {
  it('isValidWindow: AC1 0 <= start < end <= 1440, boundaries included', () => {
    expect(isValidWindow(0, 1)).toBe(true);
    expect(isValidWindow(1380, 1440)).toBe(true);
    expect(isValidWindow(600, 600)).toBe(false);
    expect(isValidWindow(660, 600)).toBe(false);
    expect(isValidWindow(-1, 60)).toBe(false);
    expect(isValidWindow(1380, 1441)).toBe(false);
  });

  it('exceedsMaxDuration: AC2 120 is allowed, 121 is not', () => {
    expect(exceedsMaxDuration(780, 900)).toBe(false);
    expect(exceedsMaxDuration(780, 901)).toBe(true);
  });

  it('durationStatus: tooLong (AC2), notPositive (AC1 start < end), ok', () => {
    expect(durationStatus(780, 901)).toBe('tooLong');
    expect(durationStatus(780, 900)).toBe('ok');
    expect(durationStatus(780, 781)).toBe('ok');
    expect(durationStatus(780, 780)).toBe('notPositive');
    expect(durationStatus(900, 780)).toBe('notPositive');
  });
});

describe('checkAvailability – AC1 integer minutes', () => {
  const at = (now: number, start: number, end: number) =>
    checkAvailability({ now, start, end }, BOOKINGS, false);

  it('rejects a fractional start', () => {
    const r = at(0, 780.5, 840);
    expect(r.ok).toBe(false);
    expect(r.reason).toBe('Invalid time input');
    expect(r.detail).toBe('Times must be integer minutes after midnight.');
  });

  it('rejects a fractional end', () => {
    expect(at(0, 780, 840.5)).toMatchObject({ ok: false, reason: 'Invalid time input' });
  });

  it('rejects a fractional now', () => {
    expect(at(0.5, 780, 840)).toMatchObject({ ok: false, reason: 'Invalid time input' });
  });

  it('rejects a fractional slot that would otherwise be free (600.5–660.5 was "Available")', () => {
    expect(checkAvailability({ now: 0, start: 600.5, end: 660.5 }, [], false).ok).toBe(false);
  });

  it('rejects NaN and Infinity as invalid input', () => {
    expect(at(NaN, 780, 840).reason).toBe('Invalid time input');
    expect(at(0, Infinity, 840).reason).toBe('Invalid time input');
    expect(at(0, 780, -Infinity).reason).toBe('Invalid time input');
  });

  it('still accepts integer boundaries (start = now + 1, end = 1440)', () => {
    expect(at(779, 780, 840).ok).toBe(true);
    expect(at(0, 1380, 1440).ok).toBe(true);
  });

  it('a blocked room stays Unavailable with fractional input (AC3 unaffected)', () => {
    expect(checkAvailability({ now: 0, start: 780.5, end: 840 }, [], true).ok).toBe(false);
  });
});

describe('validateTimes – AC1 integer check keeps the priority order', () => {
  it('lists the integer issue first, then the existing issues in their order', () => {
    const v = validateTimes({ now: 800, start: 780.5, end: 1000 });
    expect(v.ok).toBe(false);
    if (!v.ok) {
      expect(v.issues.map((i) => i.message)).toEqual([
        "'Start' must be a whole number of minutes.",
        "Start must be strictly after 'now'.",
        'Duration must not exceed 120 minutes (2 hours).',
      ]);
    }
  });

  it('reports a missing field and a fractional field separately, in field order', () => {
    const v = validateTimes({ now: null, start: 780.5, end: 840 });
    expect(v.ok).toBe(false);
    if (!v.ok) {
      expect(v.issues.map((i) => i.message)).toEqual([
        "'Now' must be a valid time (HH:MM).",
        "'Start' must be a whole number of minutes.",
      ]);
    }
  });
});

// C1 (A6 review): booking data was never validated, so a reversed, empty,
// NaN or out-of-range booking never overlapped and the slot came back Available.
// The check now fails closed: any invalid booking in the room gives Unavailable.
describe('checkAvailability – AC4 / AC5 invalid booking data (C1)', () => {
  const slot = { now: 480, start: 600, end: 660 }; // 10:00–11:00, valid and free
  const withBooking = (start: number, end: number, blocked = false) =>
    checkAvailability(slot, [{ id: 'bad', title: 'Broken Booking', start, end }], blocked);

  it('rejects a reversed booking (start > end) instead of reporting Available', () => {
    const r = withBooking(700, 500);
    expect(r.ok).toBe(false);
    expect(r.reason).toBe('Booking data invalid');
    expect(r.detail).toContain('Broken Booking');
  });

  it('rejects a zero-length booking (start == end)', () => {
    expect(withBooking(630, 630)).toMatchObject({ ok: false, reason: 'Booking data invalid' });
  });

  it('rejects NaN, Infinity and fractional booking times', () => {
    expect(withBooking(NaN, 700).reason).toBe('Booking data invalid');
    expect(withBooking(500, Infinity).reason).toBe('Booking data invalid');
    expect(withBooking(500.5, 700).reason).toBe('Booking data invalid');
  });

  it('rejects booking times outside 0–1440', () => {
    expect(withBooking(-60, 30).reason).toBe('Booking data invalid');
    expect(withBooking(1400, 1500).reason).toBe('Booking data invalid');
  });

  it('rejects the whole room when only one of several bookings is invalid', () => {
    const r = checkAvailability(slot, [
      { id: 'ok', title: 'Fine Booking', start: 900, end: 960 },
      { id: 'bad', title: 'Broken Booking', start: 1000, end: 950 },
    ], false);
    expect(r).toMatchObject({ ok: false, reason: 'Booking data invalid' });
    expect(r.detail).toContain('Broken Booking');
  });

  it('keeps the rule order: time errors first, then blocked, then booking data', () => {
    expect(checkAvailability({ now: 480, start: 600, end: null }, [{ id: 'bad', title: 'B', start: 700, end: 500 }], false).reason)
      .toBe('Invalid time input');
    expect(withBooking(700, 500, true).reason).toBe('Room is blocked');
  });

  it('accepts valid boundary bookings (0–60 and 1380–1440)', () => {
    const r = checkAvailability(slot, [
      { id: 'a', title: 'Early', start: 0, end: 60 },
      { id: 'b', title: 'Late', start: 1380, end: 1440 },
    ], false);
    expect(r.ok).toBe(true);
  });
});

// C9 (A6 review): each issue names the field(s) it is about (issueFields[i] for
// issues[i]), so the UI can mark exactly those inputs invalid and link the
// message to them (AC5).
describe('validateTimes – AC5 issues name their fields (C9)', () => {
  const fieldsOf = (input: { now: number | null; start: number | null; end: number | null }) => {
    const v = validateTimes(input);
    return v.ok ? [] : v.issueFields;
  };

  it('missing or fractional fields name that field', () => {
    expect(fieldsOf({ now: null, start: 600.5, end: null })).toEqual([['Now'], ['Start'], ['End']]);
  });

  it('window, start-after-now and duration issues name the fields involved', () => {
    expect(fieldsOf({ now: 480, start: 660, end: 600 })).toEqual([['Start', 'End']]);
    expect(fieldsOf({ now: 600, start: 600, end: 660 })).toEqual([['Start']]);
    expect(fieldsOf({ now: 480, start: 540, end: 661 })).toEqual([['End']]);
  });
});
