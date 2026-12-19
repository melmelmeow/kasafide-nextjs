export const QUICK_PROMPTS = [
  {
    q: 'How do I get Verified as a Seller?',
    a: 'Open Seller Portal → Verification, choose your valid government ID (PhilSys, Driver’s License, Passport, or UMID), capture your live selfie, and sign the Seller MOA. An Admin reviews your submission before any listing goes live!',
  },
  {
    q: 'How do QR Ph, GCash, and Maya payments work?',
    a: 'When you and the seller agree on a deal, the seller sends a payment request card in your chat. Tap Pay now, pick QR Ph, E-Wallet, Bank Transfer, or Cash, and complete your payment. Confirmed payments are saved in Payments → Purchase History.',
  },
  {
    q: 'Which barangays are covered?',
    a: 'All 24 official barangays of Sta. Maria, Bulacan — including Poblacion, Cay Pombo, Pulong Buhangin, Guyong, Bagbaguin, Santa Clara, San Jose Patag, Parada, Catmon, and more!',
  },
  {
    q: 'Can I sign in with Google?',
    a: 'Yes! Both Sign In and Sign Up pages include Google OAuth alongside standard email & password accounts.',
  },
]

const RULES: Array<{ words: string[]; answer: string }> = [
  {
    words: ['agent', 'agents', 'human', 'person', 'tao', 'staff', 'support', 'representative'],
    answer: 'Sure! Tap “Chat now with Live Support” below and a Kasafide admin will reply in your Messages.',
  },
  {
    words: ['upgrade', 'become', 'switch', 'convert', 'maging', 'lipat'],
    answer:
      'Already a buyer and want to sell or rent out a property? Open your profile menu → Become a Seller, read and sign the Memorandum of Agreement, and your account switches to Seller. Your messages, payments and verification stay.',
  },
  {
    words: ['history', 'receipt', 'receipts', 'purchase', 'purchases', 'transactions', 'kasaysayan', 'resibo'],
    answer:
      'Your purchase history is inside Payments: the Purchase History tab lists every confirmed, rejected and refunded payment with its reference number and receipt. Requests you still need to pay are under To Pay.',
  },
  {
    words: ['bill', 'billing', 'singil', 'maningil', 'bank', 'payout', 'collect'],
    answer:
      'Sellers: set up Payments → Payout Settings first (any e-wallet and/or a bank account). Then in Messages, open the buyer’s chat, tap + Request Payment, choose what it’s for (rent, reservation, deposit, purchase) and the amount.',
  },
  {
    words: ['guide', 'tutorial', 'tour', 'walkthrough', 'gabay'],
    answer:
      'You can replay the Kasafide Guide anytime from your profile menu (top right) → Kasafide Guide. It walks you through verification, listings, messages and payments.',
  },
  {
    words: ['list', 'post', 'ilista', 'magbenta', 'benta', 'ipaupa', 'paupahan'],
    answer:
      'To list a property: 1) finish identity verification, 2) open Post a Property from your seller dashboard, 3) fill in the details and upload photos + required documents (TCT/CCT, Seller ID, Tax Declaration, Live Property Photo, and SPA if not owner), 4) wait for an admin to approve it before it goes public.',
  },
  {
    words: ['pay', 'paid', 'payment', 'payments', 'gcash', 'maya', 'qr', 'cash', 'bayad', 'magbayad', 'bayaran', 'deposit', 'downpayment'],
    answer: QUICK_PROMPTS[1].a,
  },
  {
    words: ['verify', 'verified', 'verification', 'id', 'selfie', 'moa', 'beripika', 'patunay'],
    answer: QUICK_PROMPTS[0].a,
  },
  {
    words: ['message', 'messages', 'chat', 'contact', 'seller', 'owner', 'viewing', 'kausapin', 'mensahe', 'may-ari'],
    answer:
      'Open a listing and tap Message Seller to chat with the owner inside Kasafide. You can ask about the place and send a viewing request — no phone numbers needed.',
  },
  {
    words: ['unit', 'units', 'multi', 'apartment', 'apartments'],
    answer:
      'For buildings with several units, turn on Multiple Units when posting and set the total and available units. You can adjust availability anytime from My Listings.',
  },
  {
    words: ['close', 'closed', 'sold', 'rented', 'isara', 'nabenta'],
    answer:
      'Once a deal is done you can close the listing from My Listings so it leaves public browse. For multi-unit properties, lower the available units instead.',
  },
  { words: ['barangay', 'barangays', 'map', 'location', 'saan', 'lugar'], answer: QUICK_PROMPTS[2].a },
  { words: ['google', 'signin', 'login', 'sign', 'mag-login'], answer: QUICK_PROMPTS[3].a },
  {
    words: ['hi', 'hello', 'hey', 'kumusta', 'kamusta', 'musta', 'meow'],
    answer:
      'Meow! I can help with listing a property, payments, verification, messaging sellers, and which barangays are covered. What would you like to know?',
  },
]

const FALLBACK =
  'Hmm, I’m not sure about that one yet. You can talk to a live agent (a Kasafide admin) below, or try asking about listing a property, payments, verification, or messaging a seller.'

export function answerFor(question: string): { text: string; offerAgent: boolean } {
  const words: string[] = question.toLowerCase().match(/[a-z0-9ñ-]+/g) ?? []
  for (const rule of RULES) {
    if (rule.words.some((w) => words.includes(w))) {
      return { text: rule.answer, offerAgent: rule === RULES[0] }
    }
  }
  return { text: FALLBACK, offerAgent: true }
}
