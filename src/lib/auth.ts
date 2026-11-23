export const allowedEmails = [
  'abraaoulhoa@gmail.com',
  'brenaalvesdemesquita@gmail.com',
];

export function isAllowedEmail(email: string | null | undefined): boolean {
  return allowedEmails.includes(email?.trim().toLowerCase() ?? '');
}

export function isAllowedGoogleUser(
  email: string | null | undefined,
  provider: string | undefined,
): boolean {
  return isAllowedEmail(email) && provider === 'google';
}
