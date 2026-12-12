import { formatCalendarDate, parseCalendarDate } from './calendar-date.util';

describe('parseCalendarDate', () => {
  it('should parse a valid date to 00:00 UTC on that day', () => {
    expect(parseCalendarDate('2001-05-14')?.toISOString()).toBe('2001-05-14T00:00:00.000Z');
  });

  it('should reject a day that does not exist instead of rolling it over', () => {
    expect(parseCalendarDate('2001-02-30')).toBeNull();
    expect(parseCalendarDate('2001-04-31')).toBeNull();
  });

  it('should reject a month or day of zero, or a month over 12', () => {
    expect(parseCalendarDate('2001-00-10')).toBeNull();
    expect(parseCalendarDate('2001-05-00')).toBeNull();
    expect(parseCalendarDate('2001-13-01')).toBeNull();
  });

  it('should accept 29 February in a leap year', () => {
    expect(parseCalendarDate('2024-02-29')?.toISOString()).toBe('2024-02-29T00:00:00.000Z');
  });

  it('should reject 29 February in a non-leap year', () => {
    expect(parseCalendarDate('2023-02-29')).toBeNull();
  });

  it.each(['2001-2-3', '01-05-14', '14-05-2001', '2001/05/14', ' 2001-05-14', '2001-05-14 ', ''])(
    'should reject the non-YYYY-MM-DD string %j',
    (value) => {
      expect(parseCalendarDate(value)).toBeNull();
    },
  );

  it('should reject a timestamp, even one at midnight UTC', () => {
    expect(parseCalendarDate('2001-05-14T00:00:00.000Z')).toBeNull();
    expect(parseCalendarDate('2001-05-14T10:30:00')).toBeNull();
  });

  it('should reject years 0000-0099, which Date.UTC would read as 1900-1999', () => {
    expect(parseCalendarDate('0050-01-01')).toBeNull();
  });
});

describe('formatCalendarDate', () => {
  it('should format a UTC-midnight date as YYYY-MM-DD', () => {
    expect(formatCalendarDate(new Date('2001-05-14T00:00:00.000Z'))).toBe('2001-05-14');
  });

  it('should use the UTC day, not the local one, late in the UTC day', () => {
    expect(formatCalendarDate(new Date('2001-05-14T23:59:59.999Z'))).toBe('2001-05-14');
  });

  it('should round-trip with parseCalendarDate', () => {
    const parsed = parseCalendarDate('1999-12-31');

    expect(parsed).not.toBeNull();
    expect(formatCalendarDate(parsed as Date)).toBe('1999-12-31');
  });
});
