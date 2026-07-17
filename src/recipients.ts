// Personalization by URL path: /zaid → recipients.zaid, etc.
// Add a new entry here to mint a new personalized link.

export interface Recipient {
  /** Who the note is addressed to, e.g. "Zaid & Family". */
  salutation: string
  /** A warm, personal note shown right after the curtains open. */
  message: string
}

export const recipients: Record<string, Recipient> = {
  zaid: {
    salutation: 'Zaid & Family',
    message:
      'Some blessings we hold closer than most — and yours is one of them. Before we share this joy with the world, we wanted you to be the first to know.',
  },
}

export const fallbackRecipient: Recipient = {
  salutation: 'Our Cherished Guest',
  message:
    'Some moments are meant to be shared with the people who matter most. Before we tell the world, we wanted you to know.',
}

/** Resolve the recipient from the current URL path (first segment). */
export function getRecipient(): Recipient {
  const slug = window.location.pathname
    .replace(/^\/+|\/+$/g, '')
    .split('/')[0]
    .toLowerCase()
  return recipients[slug] ?? fallbackRecipient
}
