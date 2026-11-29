/**
 * A6 common test cases TC1–TC8: the same eight cases that were run by hand in
 * the Power Apps version. Each test enters the values through the UI as HH:MM
 * (pick a room, type Now / Start / End, click "Check availability") and checks
 * the observed status, reason and live warnings against the expected result in
 * the A6 test-case table.
 *
 * Fixture data (src/data/rooms.ts):
 *   lib-201: 09:00–10:00, 12:00–13:00, 17:00–18:00
 *   eng-110: 08:00–10:00 Robotics Workshop, 15:00–16:00
 *   bus-305: 10:30–11:30, 14:00–16:00 Guest Lecture, 19:00–21:00
 *   med-014: blocked, 10:00–11:00
 *   hum-102: no bookings
 */
import { describe, it, expect } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
import App from '@/App';

type Times = { now: string; start: string; end: string };

function timeInput(label: 'Now' | 'Start' | 'End'): HTMLInputElement {
  return screen.getByLabelText<HTMLInputElement>(label);
}

function selectRoom(roomId: string) {
  const radio = screen
    .getAllByRole<HTMLInputElement>('radio')
    .find((r) => r.value === roomId);
  if (!radio) throw new Error(`Room "${roomId}" is not in the list`);
  fireEvent.click(radio);
}

function setTime(label: 'Now' | 'Start' | 'End', value: string) {
  fireEvent.change(timeInput(label), { target: { value } });
}

function enter(roomId: string, times: Times) {
  selectRoom(roomId);
  setTime('Now', times.now);
  setTime('Start', times.start);
  setTime('End', times.end);
}

function clickCheck() {
  fireEvent.click(screen.getByRole('button', { name: /check availability/i }));
}

// Live warnings shown under the form ("Please fix these before checking").
function warnings(): string[] {
  const box = screen.queryByText(/please fix these before checking/i)?.parentElement;
  if (!box) return [];
  return within(box).queryAllByRole('listitem').map((li) => li.textContent ?? '');
}

// The result card: first line = status, second = reason, third = detail.
function observed() {
  const card = screen.getByRole('status');
  const [status, reason, detail] = Array.from(card.querySelectorAll('p')).map(
    (p) => p.textContent ?? '',
  );
  return { status, reason, detail };
}

function bookingItems(): string[] {
  const heading = screen.getByRole('heading', { name: /existing bookings today/i });
  const section = heading.closest('section');
  if (!section) throw new Error('Bookings section not found');
  return within(section)
    .getAllByRole('listitem')
    .map((li) => li.textContent ?? '');
}

describe('A6 common test cases (same as the Power Apps run)', () => {
  it('TC1 – normal: lib-201 14:00–15:00 is Available (AC1, AC4)', () => {
    render(<App />);
    enter('lib-201', { now: '08:00', start: '14:00', end: '15:00' });
    expect(warnings()).toEqual([]);
    clickCheck();
    const r = observed();
    expect(r.status).toBe('Available');
    expect(r.reason).toBe('Available');
    expect(r.detail).toContain('14:00–15:00 (60 min)');
  });

  it('TC2 – boundary: exactly 120 min (hum-102 09:00–11:00) is Available (AC2)', () => {
    render(<App />);
    enter('hum-102', { now: '08:00', start: '09:00', end: '11:00' });
    expect(warnings()).toEqual([]);
    clickCheck();
    const r = observed();
    expect(r.status).toBe('Available');
    expect(r.reason).toBe('Available');
    expect(r.detail).toContain('120 min');
  });

  it('TC3 – boundary: 121 min (hum-102 09:00–11:01) is Unavailable, Booking too long (AC2, AC5)', () => {
    render(<App />);
    enter('hum-102', { now: '08:00', start: '09:00', end: '11:01' });
    expect(warnings()).toEqual(['Duration must not exceed 120 minutes (2 hours).']);
    clickCheck();
    const r = observed();
    expect(r.status).toBe('Unavailable');
    expect(r.reason).toBe('Booking too long');
    expect(r.detail).toContain('Duration is 121 min');
  });

  it('TC4 – boundary: touching a booking end (eng-110 10:00–11:00) is Available (AC4)', () => {
    render(<App />);
    enter('eng-110', { now: '07:00', start: '10:00', end: '11:00' });
    expect(warnings()).toEqual([]);
    clickCheck();
    const r = observed();
    expect(r.status).toBe('Available');
    expect(r.reason).toBe('Available');
  });

  it('TC5 – boundary: start = now (hum-102 09:00) is Unavailable, not in the future (AC1, AC5)', () => {
    render(<App />);
    enter('hum-102', { now: '09:00', start: '09:00', end: '10:00' });
    expect(warnings()).toEqual(["Start must be strictly after 'now'."]);
    clickCheck();
    const r = observed();
    expect(r.status).toBe('Unavailable');
    expect(r.reason).toBe('Start is not in the future');
  });

  it('TC6 – invalid input: empty End shows an error and is Unavailable (AC5, AC1)', () => {
    render(<App />);
    enter('lib-201', { now: '08:00', start: '14:00', end: '' });
    expect(warnings()).toEqual(["'End' must be a valid time (HH:MM)."]);
    clickCheck();
    const r = observed();
    expect(r.status).toBe('Unavailable');
    expect(r.reason).toBe('Invalid time input');
    expect(screen.getByRole('status')).not.toHaveTextContent(/^Available/);
  });

  it('TC7 – blocked room: med-014 13:00–14:00 is Unavailable, Room is blocked (AC3)', () => {
    render(<App />);
    enter('med-014', { now: '08:00', start: '13:00', end: '14:00' });
    expect(warnings()).toEqual([]);
    clickCheck();
    const r = observed();
    expect(r.status).toBe('Unavailable');
    expect(r.reason).toBe('Room is blocked');
  });

  it('TC8 – repeated: overlap, edit End, check again, check once more (AC4, AC5)', () => {
    render(<App />);
    enter('bus-305', { now: '08:00', start: '13:00', end: '14:30' });
    const bookingsBefore = bookingItems();
    expect(bookingsBefore).toHaveLength(3);

    // (a) 13:00–14:30 overlaps Guest Lecture 14:00–16:00.
    clickCheck();
    const a = observed();
    expect(a.status).toBe('Unavailable');
    expect(a.reason).toBe('Overlaps an existing booking');
    expect(a.detail).toContain('Guest Lecture');
    expect(a.detail).toContain('14:00–16:00');

    // (b) Editing End removes the old result at once.
    setTime('End', '14:00');
    expect(screen.queryByRole('status')).toBeNull();

    // (c) 13:00–14:00 only touches Guest Lecture: Available.
    clickCheck();
    const c = observed();
    expect(c.status).toBe('Available');
    expect(c.reason).toBe('Available');
    expect(c.detail).toContain('13:00–14:00 (60 min)');

    // (d) Check again without changes: same result, bookings unchanged.
    clickCheck();
    expect(observed()).toEqual(c);
    expect(bookingItems()).toEqual(bookingsBefore);
  });
});
