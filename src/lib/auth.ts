export const allowedEmails = [
  'abraaoulhoa@gmail.com',
  'brenaalvesdemesquita@gmail.com',
];

export function isAllowedEmail(email: string | null | undefined): boolean {
  return allowedEmails.includes(email?.trim().toLowerCase() ?? '');
}
