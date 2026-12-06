import { CreateCustomerRequest, CustomerAccountType, CustomerStatus } from '../api/types';
import { validateUntilField } from './futureDate';

/** The Add Customer form, as typed (all strings). */
export interface NewCustomerForm {
  name: string;
  /** 10 digits; +91 is shown as a fixed prefix. */
  mobile: string;
  email: string;
  line1: string;
  line2: string;
  landmark: string;
  city: string;
  state: string;
  pincode: string;
  /** "lat, lng" as copied from Google Maps. */
  location: string;
  accountType: CustomerAccountType;
  status: CustomerStatus;
  reason: string;
  until: string;
}

export type NewCustomerErrors = Partial<Record<keyof NewCustomerForm, string>>;

export const EMPTY_NEW_CUSTOMER: NewCustomerForm = {
  name: '',
  mobile: '',
  email: '',
  line1: '',
  line2: '',
  landmark: '',
  city: '',
  state: '',
  pincode: '',
  location: '',
  accountType: 'B2C',
  status: 'Active',
  reason: '',
  until: '',
};

const EMAIL_PATTERN = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

/** "18.5590, 73.7868" (Google Maps' right-click copy) -> [lat, lng]. */
export function parseLocation(value: string): [number, number] | null {
  const match = value.trim().match(/^(-?\d+(?:\.\d+)?)\s*[, ]\s*(-?\d+(?:\.\d+)?)$/);
  if (!match) return null;
  const lat = Number(match[1]);
  const lng = Number(match[2]);
  if (Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
  return [lat, lng];
}

/** Mobile as typed (spaces, dashes, a leading +91 or 0 allowed) -> 10 digits. */
export function normaliseMobile(value: string): string {
  let digits = value.replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) digits = digits.slice(2);
  if (digits.length === 11 && digits.startsWith('0')) digits = digits.slice(1);
  return digits;
}

/** Checks the form the same way the server does; returns the errors to
 * show, or the request to send when there are none. */
export function validateNewCustomer(
  form: NewCustomerForm,
): { errors: NewCustomerErrors; request: CreateCustomerRequest | null } {
  const errors: NewCustomerErrors = {};
  const name = form.name.trim().replace(/\s+/g, ' ');
  if (name.length < 2 || name.length > 100) errors.name = 'Enter a name (2-100 characters).';

  const mobile = normaliseMobile(form.mobile);
  if (mobile.length !== 10) errors.mobile = 'Enter a 10-digit mobile number.';

  const email = form.email.trim();
  if (email && !EMAIL_PATTERN.test(email)) errors.email = 'Enter a valid email address.';

  if (!form.line1.trim()) errors.line1 = 'Enter the house / flat / street.';
  if (!form.city.trim()) errors.city = 'Enter a city.';
  if (!form.state.trim()) errors.state = 'Enter a state.';
  if (!/^\d{6}$/.test(form.pincode.trim())) errors.pincode = 'Enter a 6-digit pincode.';
  const location = parseLocation(form.location);
  if (!location) errors.location = 'Paste the latitude and longitude, e.g. 18.5590, 73.7868.';

  if (form.status !== 'Active' && !form.reason.trim()) errors.reason = 'Reason is required.';
  if (form.status === 'Suspended') {
    const untilError = validateUntilField(form.until);
    if (untilError) errors.until = untilError;
  }

  if (Object.keys(errors).length > 0 || !location) return { errors, request: null };
  return {
    errors,
    request: {
      name,
      mobile: `+91${mobile}`,
      email: email || null,
      address: {
        lines: [form.line1, form.line2].map((l) => l.trim()).filter(Boolean),
        landmark: form.landmark.trim() || null,
        city: form.city.trim(),
        state: form.state.trim(),
        pincode: form.pincode.trim(),
        lat: location[0],
        lng: location[1],
      },
      accountType: form.accountType,
      status: form.status,
      reason: form.status === 'Active' ? null : form.reason.trim(),
      until: form.status === 'Suspended' ? form.until : null,
    },
  };
}
