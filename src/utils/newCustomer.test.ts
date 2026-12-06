import { describe, expect, it } from 'vitest';
import { EMPTY_NEW_CUSTOMER, NewCustomerForm, normaliseMobile, parseLocation, validateNewCustomer } from './newCustomer';

function futureDate(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

const VALID: NewCustomerForm = {
  ...EMPTY_NEW_CUSTOMER,
  name: '  Asha   Patil ',
  mobile: '98123 45678',
  email: 'asha@example.com',
  line1: 'Flat 402, Sai Heights',
  line2: '',
  city: 'Pune',
  state: 'Maharashtra',
  pincode: '411045',
  location: '18.5590, 73.7868',
};

describe('parseLocation', () => {
  it('reads "lat, lng" as copied from Google Maps', () => {
    expect(parseLocation('18.5590, 73.7868')).toEqual([18.559, 73.7868]);
    expect(parseLocation(' 18.5590 73.7868 ')).toEqual([18.559, 73.7868]);
  });

  it('rejects anything else', () => {
    expect(parseLocation('')).toBeNull();
    expect(parseLocation('Baner, Pune')).toBeNull();
    expect(parseLocation('118.5, 73.7')).toBeNull();
  });
});

describe('normaliseMobile', () => {
  it('drops spaces, dashes and a leading +91 or 0', () => {
    expect(normaliseMobile('+91-98123-45678')).toBe('9812345678');
    expect(normaliseMobile('09812345678')).toBe('9812345678');
  });
});

describe('validateNewCustomer', () => {
  it('builds the request for a valid Active customer', () => {
    const { errors, request } = validateNewCustomer(VALID);

    expect(errors).toEqual({});
    expect(request).toEqual({
      name: 'Asha Patil',
      mobile: '+919812345678',
      email: 'asha@example.com',
      address: {
        lines: ['Flat 402, Sai Heights'],
        landmark: null,
        city: 'Pune',
        state: 'Maharashtra',
        pincode: '411045',
        lat: 18.559,
        lng: 73.7868,
      },
      accountType: 'B2C',
      status: 'Active',
      reason: null,
      until: null,
    });
  });

  it('sends the chosen account type', () => {
    expect(validateNewCustomer({ ...VALID, accountType: 'B2B' }).request).toMatchObject({ accountType: 'B2B' });
  });

  it('reports each missing or invalid field', () => {
    const { errors, request } = validateNewCustomer({ ...EMPTY_NEW_CUSTOMER, email: 'nope' });

    expect(request).toBeNull();
    expect(Object.keys(errors).sort()).toEqual(
      ['city', 'email', 'line1', 'location', 'mobile', 'name', 'pincode', 'state'].sort(),
    );
  });

  it('needs a reason and a future end date to start Suspended', () => {
    expect(validateNewCustomer({ ...VALID, status: 'Suspended' }).errors).toEqual({
      reason: 'Reason is required.',
      until: 'An end date is required.',
    });

    const { request } = validateNewCustomer({ ...VALID, status: 'Suspended', reason: ' Dues ', until: futureDate(7) });
    expect(request).toMatchObject({ status: 'Suspended', reason: 'Dues', until: futureDate(7) });
  });

  it('needs only a reason to start Deactivated', () => {
    expect(validateNewCustomer({ ...VALID, status: 'Deactivated' }).errors).toEqual({ reason: 'Reason is required.' });
    expect(validateNewCustomer({ ...VALID, status: 'Deactivated', reason: 'Moved', until: '2020-01-01' }).request)
      .toMatchObject({ status: 'Deactivated', reason: 'Moved', until: null });
  });
});
