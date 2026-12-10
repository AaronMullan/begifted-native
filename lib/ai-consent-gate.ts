// Set while the consent screen is up. A warm deep link arrives through
// app/+native-intent.tsx, not the auth gate, so it reads this to park the link
// instead of opening a screen that calls the AI.
let aiConsentPending = false;

export function setAiConsentPending(pending: boolean): void {
  aiConsentPending = pending;
}

export function isAiConsentPending(): boolean {
  return aiConsentPending;
}
