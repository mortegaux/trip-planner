import { describe, it, expect } from 'vitest';
import { generateTripICS } from '../utils/exportIcs';

describe('generateTripICS', () => {
  it('emits a timed VEVENT with DTSTART/DTEND for a valid time', () => {
    const ics = generateTripICS({ name: 'Lisbon' }, [
      { id: 'a1', title: 'Museum', date: '2027-04-02', time: '09:30', duration: 60 },
    ]);
    expect(ics).toContain('DTSTART:20270402T093000');
    expect(ics).toContain('DTEND:20270402T103000');
    expect(ics).toContain('SUMMARY:Museum');
    expect(ics).toContain('UID:a1@trip-planner.local');
  });

  it('rolls a duration past midnight into the next day', () => {
    const ics = generateTripICS({ name: 'Lisbon' }, [
      { id: 'a1', title: 'Late dinner', date: '2027-04-02', time: '23:30', duration: 90 },
    ]);
    expect(ics).toContain('DTSTART:20270402T233000');
    expect(ics).toContain('DTEND:20270403T010000');
  });

  it('emits an all-day VEVENT (VALUE=DATE) when no time is given', () => {
    const ics = generateTripICS({ name: 'Lisbon' }, [
      { id: 'a1', title: 'Free day', date: '2027-04-02' },
    ]);
    expect(ics).toContain('DTSTART;VALUE=DATE:20270402');
    expect(ics).toContain('DTEND;VALUE=DATE:20270403');
  });

  it('escapes RFC 5545 special characters in text values', () => {
    const ics = generateTripICS({ name: 'Lisbon' }, [
      { id: 'a1', title: 'Pasta, wine; fun\nnight', date: '2027-04-02', location: 'Alfama, Lisbon' },
    ]);
    expect(ics).toContain('SUMMARY:Pasta\\, wine\\; fun\\nnight');
    expect(ics).toContain('LOCATION:Alfama\\, Lisbon');
  });

  it('generates unique UIDs when activity ids are omitted', () => {
    const ics = generateTripICS({ name: 'Lisbon' }, [
      { title: 'First', date: '2027-04-02', time: '09:00' },
      { title: 'Second', date: '2027-04-02', time: '10:00' },
      { title: 'Third', date: '2027-04-02', time: '11:00' },
    ]);
    const uids = ics.split('\r\n').filter(line => line.startsWith('UID:'));
    expect(uids).toHaveLength(3);
    expect(new Set(uids).size).toBe(3);
    expect(uids).toContain('UID:evt-0-20270402@trip-planner.local');
    expect(uids).toContain('UID:evt-1-20270402@trip-planner.local');
    expect(uids).toContain('UID:evt-2-20270402@trip-planner.local');
  });

  it('never leaks notes or costs cast onto the input', () => {
    const ics = generateTripICS(
      { name: 'Lisbon', notes: 'SECRET TRIP NOTE' } as never,
      [
        {
          id: 'a1',
          title: 'Dinner',
          date: '2027-04-02',
          time: '19:00',
          notes: 'SECRET ACTIVITY NOTE',
          cost: 42.5,
        } as never,
      ],
    );
    expect(ics).not.toContain('SECRET TRIP NOTE');
    expect(ics).not.toContain('SECRET ACTIVITY NOTE');
    expect(ics).not.toContain('42.5');
    expect(ics).not.toContain('NOTE');
    expect(ics).not.toContain('cost');
  });

  it('falls back to a single all-day VEVENT spanning the trip when activities are empty', () => {
    const ics = generateTripICS({ name: 'Lisbon', startDate: '2027-04-02', endDate: '2027-04-05' }, []);
    expect(ics).toContain('BEGIN:VEVENT');
    expect(ics).toContain('DTSTART;VALUE=DATE:20270402');
    expect(ics).toContain('DTEND;VALUE=DATE:20270406');
    expect(ics).toContain('SUMMARY:Lisbon');
  });

  it('includes X-WR-CALNAME right after METHOD:PUBLISH', () => {
    const ics = generateTripICS({ name: 'Lisbon' }, []);
    expect(ics).toContain('METHOD:PUBLISH\r\nX-WR-CALNAME:Lisbon');
  });

  it('uses CRLF line endings and ends with a trailing CRLF', () => {
    const ics = generateTripICS({ name: 'Lisbon' }, [
      { id: 'a1', title: 'Museum', date: '2027-04-02', time: '09:30' },
    ]);
    expect(ics.endsWith('\r\n')).toBe(true);
    // No bare LF: every \n must be preceded by \r (escaped \n in text is \\n).
    const withoutCrlf = ics.replace(/\r\n/g, '');
    expect(withoutCrlf).not.toContain('\n');
  });
});