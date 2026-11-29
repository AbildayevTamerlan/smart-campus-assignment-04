// C1 (A6 review): the fictional catalog itself must only contain valid bookings,
// otherwise every check on that room would be Unavailable ("Booking data invalid").
import { describe, it, expect } from 'vitest';
import { isValidBooking } from '@/domain/availability';
import { ROOMS } from '@/data/rooms';

describe('rooms data – AC4 every booking is a valid interval (C1)', () => {
  it.each(ROOMS.flatMap((room) => room.bookings.map((b) => [room.id, b.id, b] as const)))(
    '%s / %s has integer minutes with 0 <= start < end <= 1440',
    (_roomId, _bookingId, booking) => {
      expect(isValidBooking(booking)).toBe(true);
    },
  );

  it('isValidBooking rejects reversed, empty, fractional and out-of-range bookings', () => {
    const b = (start: number, end: number) => ({ id: 'x', title: 'X', start, end });
    expect(isValidBooking(b(600, 660))).toBe(true);
    expect([b(700, 500), b(600, 600), b(600.5, 660), b(NaN, 660), b(-1, 60), b(1400, 1441)].map(isValidBooking))
      .toEqual([false, false, false, false, false, false]);
  });
});
