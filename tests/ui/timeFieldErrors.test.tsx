/**
 * C9 (A6 review): AC5 asks for a clear error. The live warnings were visual
 * only: a wrong time field was not marked invalid, its error was not linked to
 * it, and the warnings were not announced. These tests check the accessible
 * side: aria-invalid, the field's accessible description, and a live region.
 */
import { describe, it, expect } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import App from '@/App';

function timeInput(label: 'Now' | 'Start' | 'End'): HTMLInputElement {
  return screen.getByLabelText<HTMLInputElement>(label);
}

function setTimes(times: { now?: string; start?: string; end?: string }) {
  if (times.now !== undefined) fireEvent.change(timeInput('Now'), { target: { value: times.now } });
  if (times.start !== undefined) fireEvent.change(timeInput('Start'), { target: { value: times.start } });
  if (times.end !== undefined) fireEvent.change(timeInput('End'), { target: { value: times.end } });
}

const invalidFields = () =>
  (['Now', 'Start', 'End'] as const).filter((f) => timeInput(f).getAttribute('aria-invalid') === 'true');

describe('AC5 – time errors are linked to their fields (C9)', () => {
  it('valid default times: no field is marked invalid, descriptions are just the hints', () => {
    render(<App />);
    expect(invalidFields()).toEqual([]);
    expect(timeInput('End')).toHaveAccessibleDescription('booking end');
  });

  it('empty End: End is aria-invalid and described by its error', () => {
    render(<App />);
    setTimes({ now: '08:00', start: '14:00', end: '' });
    expect(invalidFields()).toEqual(['End']);
    expect(timeInput('End')).toHaveAccessibleDescription(/'End' must be a valid time \(HH:MM\)\./);
    expect(timeInput('Start')).toHaveAccessibleDescription('booking begin');
  });

  it('start = now: Start is aria-invalid and described by the "after now" error', () => {
    render(<App />);
    setTimes({ now: '09:00', start: '09:00', end: '10:00' });
    expect(invalidFields()).toEqual(['Start']);
    expect(timeInput('Start')).toHaveAccessibleDescription(/Start must be strictly after 'now'\./);
  });

  it('121 minutes: End is aria-invalid and described by the duration error', () => {
    render(<App />);
    setTimes({ now: '08:00', start: '09:00', end: '11:01' });
    expect(invalidFields()).toEqual(['End']);
    expect(timeInput('End')).toHaveAccessibleDescription(/Duration must not exceed 120 minutes/);
  });

  it('start after end: both Start and End are aria-invalid', () => {
    render(<App />);
    setTimes({ now: '08:00', start: '11:00', end: '10:00' });
    expect(invalidFields()).toEqual(['Start', 'End']);
    expect(timeInput('End')).toHaveAccessibleDescription(/Start must be strictly before end\./);
  });

  it('fixing the field removes aria-invalid and the error from its description', () => {
    render(<App />);
    setTimes({ now: '08:00', start: '14:00', end: '' });
    setTimes({ end: '15:00' });
    expect(invalidFields()).toEqual([]);
    expect(timeInput('End')).toHaveAccessibleDescription('booking end');
  });
});

describe('AC5 – live warnings are announced (C9)', () => {
  it('a polite live region exists before any warning and then receives the warning text', () => {
    const { container } = render(<App />);
    // No result card yet, so the only polite live region is the warnings region.
    const regions = container.querySelectorAll('[aria-live="polite"]');
    expect(regions).toHaveLength(1);
    expect(regions[0]).toHaveTextContent('');
    setTimes({ end: '' });
    expect(regions[0]).toHaveTextContent("'End' must be a valid time (HH:MM).");
  });
});
