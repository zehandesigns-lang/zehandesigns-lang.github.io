// Personalization by URL path: /zaid → recipients.zaid, etc.
// Add a new entry here to mint a new personalized link.

export interface Recipient {
  /** Who the note is addressed to — rendered as "For {salutation}". */
  salutation: string
  /** Greeting beat shown after the salutation. */
  greeting: string
  /** The personal note. */
  message: string
}

const GREETING = 'Assalamualaikum'
const MESSAGE =
  'zindagi ki sabse ke khushi me aap unme se hai jo humare dil ke bhot kareeb hai'

export const recipients: Record<string, Recipient> = {
  zaid: {
    salutation: 'Zaid & Family',
    greeting: GREETING,
    message: MESSAGE,
  },
}

export const fallbackRecipient: Recipient = {
  salutation: 'Our Cherished Guest',
  greeting: GREETING,
  message: MESSAGE,
}

/** Resolve the recipient from the current URL path (first segment). */
export function getRecipient(): Recipient {
  const slug = window.location.pathname
    .replace(/^\/+|\/+$/g, '')
    .split('/')[0]
    .toLowerCase()
  return recipients[slug] ?? fallbackRecipient
}
