export type FieldErrors = Record<string, string>;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_RE = /^\+?[0-9]{10,15}$/;

export function validateLogin(input: { email: string; password: string }): FieldErrors {
  const errors: FieldErrors = {};
  if (!EMAIL_RE.test(input.email.trim())) errors.email = 'Enter a valid email address';
  if (!input.password) errors.password = 'Password is required';
  return errors;
}

export function validateRegister(input: {
  name: string;
  organizationName: string;
  email: string;
  password: string;
}): FieldErrors {
  const errors: FieldErrors = {};
  if (input.name.trim().length < 2) errors.name = 'Name must be at least 2 characters';
  if (input.organizationName.trim().length < 2) {
    errors.organizationName = 'Organization name must be at least 2 characters';
  }
  if (!EMAIL_RE.test(input.email.trim())) errors.email = 'Enter a valid email address';
  if (input.password.length < 6) errors.password = 'Password must be at least 6 characters';
  return errors;
}

export function validateEvent(input: {
  title: string;
  venue: string;
  datePart: string;
  tiers: Array<{ name: string; price: string; quantityCap: string; maxPerUser?: string }>;
}): FieldErrors {
  const errors: FieldErrors = {};
  if (input.title.trim().length < 2) errors.title = 'Event title must be at least 2 characters';
  if (input.venue.trim().length < 2) errors.venue = 'Venue must be at least 2 characters';
  if (!input.datePart) errors.eventDate = 'Please select an event date';
  if (input.tiers.length === 0) errors.ticketTypes = 'Add at least one ticket tier';

  input.tiers.forEach((tier, idx) => {
    if (!tier.name.trim()) errors[`ticketTypes.${idx}.name`] = 'Tier name is required';
    const price = Number(tier.price);
    if (Number.isNaN(price) || price < 0) errors[`ticketTypes.${idx}.price`] = 'Price cannot be negative';
    const cap = Number(tier.quantityCap);
    if (!Number.isInteger(cap) || cap < 1) {
      errors[`ticketTypes.${idx}.quantityCap`] = 'Quantity cap must be at least 1';
    }
    if (tier.maxPerUser !== undefined) {
      const maxU = Number(tier.maxPerUser);
      if (!Number.isInteger(maxU) || maxU < 1 || maxU > 50) {
        errors[`ticketTypes.${idx}.maxPerUser`] = 'Max per user must be 1–50';
      }
    }
  });
  return errors;
}

export function validateBooking(input: {
  ticketTypeId: string;
  buyerName: string;
  buyerContact: string;
  quantity: number;
  maxPerUser?: number;
}): FieldErrors {
  const errors: FieldErrors = {};
  const maxAllowed = input.maxPerUser ?? 10;
  if (!input.ticketTypeId) errors.ticketTypeId = 'Please select a ticket tier';
  if (input.buyerName.trim().length < 2) errors.buyerName = 'Full name must be at least 2 characters';
  const contact = input.buyerContact.trim();
  if (!EMAIL_RE.test(contact) && !PHONE_RE.test(contact)) {
    errors.buyerContact = 'Enter a valid email address or 10-digit phone number';
  }
  if (!Number.isInteger(input.quantity) || input.quantity < 1 || input.quantity > maxAllowed) {
    errors.quantity = `Quantity must be between 1 and ${maxAllowed}`;
  }
  return errors;
}
