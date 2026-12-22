// Meowrie's built-in answers: used when no AI key is set or the model doesn't answer. Every rule
// has an English and a Filipino answer; Meowrie replies in Filipino when the question is in
// Filipino or Taglish (see languageOf). Facts here must match the app and the Terms (section 14).

export const QUICK_PROMPTS = [
  {
    q: 'How do I get Verified as a Seller?',
    a: 'Open Seller Portal → Verification, choose your valid government ID (PhilSys, Driver’s License, Passport, or UMID), capture your live selfie, and sign the Seller MOA. An Admin reviews your submission before any listing goes live!',
  },
  {
    q: 'How do QR Ph, GCash, and Maya payments work?',
    a: 'When you and the seller agree on a deal, the seller sends a payment request card in your chat. Tap Pay now, pick QR Ph, E-Wallet, Bank Transfer, or Cash, and complete your payment. QR Ph payments are held by Kasafide until an admin releases them to the seller; direct and cash payments go straight to the seller, who confirms them. Confirmed payments are saved in Payments → Purchase History.',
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

type Rule = { words: string[]; answer: string; fil: string; agent?: boolean }

const RULES: Rule[] = [
  {
    agent: true,
    words: ['agent', 'agents', 'human', 'person', 'tao', 'staff', 'support', 'representative'],
    answer: 'Sure! Tap “Chat now with Live Support” below and a Kasafide admin will reply in your Messages.',
    fil: 'Sige! I-tap ang “Chat now with Live Support” sa ibaba at sasagot ang Kasafide admin sa Messages mo.',
  },
  {
    words: ['refund', 'refunds', 'ibalik', 'bawiin', 'i-refund', 'irefund'],
    answer:
      'Request a refund on the payment inside Messages; a Kasafide admin reviews your chat and decides. A QR Ph payment not yet released to the seller is refunded to you online. Direct GCash/Maya/bank and cash payments went straight to the seller, so the seller must return them; if they don’t, file a complaint in Reports and the admin can suspend them and give you the transaction record for the barangay, DTI or court.',
    fil:
      'Mag-request ng refund sa payment sa loob ng Messages; titingnan ng Kasafide admin ang chat ninyo at siya ang magdedesisyon. Ang QR Ph payment na hindi pa nare-release sa seller ay ibabalik sa iyo online. Ang direct GCash/Maya/bank at cash ay diretsong napunta sa seller, kaya siya ang dapat magbalik; kung hindi, mag-file ng complaint sa Reports at puwedeng i-suspend siya ng admin at ibigay sa iyo ang transaction record para sa barangay, DTI o korte.',
  },
  {
    words: ['complaint', 'complaints', 'complain', 'report', 'reklamo', 'ireklamo', 'scam', 'fraud', 'niloko', 'dispute'],
    answer:
      'Open Reports and file a complaint: pick the category (Payment Dispute for payment problems), describe what happened and attach proof. The other side has 48 hours to answer, and a Kasafide admin decides within 7 days.',
    fil:
      'Buksan ang Reports at mag-file ng complaint: piliin ang category (Payment Dispute kung tungkol sa bayad), ikuwento ang nangyari at mag-attach ng proof. May 48 oras ang kabila para sumagot, at magdedesisyon ang Kasafide admin sa loob ng 7 araw.',
  },
  {
    words: ['cash', 'personal', 'kamay'],
    answer:
      'For cash: pay the seller in person, have them sign a receipt, then choose Cash on the payment request and upload the photo. The seller confirms and records a receipt number. If they don’t answer in 48 hours, file a complaint in Reports; a cash payment never becomes paid by itself. A Kasafide receipt is not a BIR official receipt.',
    fil:
      'Para sa cash: magbayad nang personal sa seller, papirmahin siya sa resibo, tapos piliin ang Cash sa payment request at i-upload ang picture. Kukumpirmahin ito ng seller at ilalagay ang receipt number. Kung hindi siya sumagot sa loob ng 48 oras, mag-file ng complaint sa Reports; hindi kusang magiging paid ang cash. Ang Kasafide receipt ay hindi BIR official receipt.',
  },
  {
    words: ['upgrade', 'become', 'switch', 'convert', 'maging', 'lipat'],
    answer:
      'Already a buyer and want to sell or rent out a property? Open your profile menu → Become a Seller, read and sign the Memorandum of Agreement, and your account switches to Seller. Your messages, payments and verification stay.',
    fil:
      'Buyer ka na at gusto mong magbenta o magpaupa? Buksan ang profile menu → Become a Seller, basahin at pirmahan ang Memorandum of Agreement, at magiging Seller ang account mo. Mananatili ang messages, payments at verification mo.',
  },
  {
    words: ['history', 'receipt', 'receipts', 'purchase', 'purchases', 'transactions', 'kasaysayan', 'resibo'],
    answer:
      'Your purchase history is inside Payments: the Purchase History tab lists every confirmed, rejected and refunded payment with its reference number and receipt. Requests you still need to pay are under To Pay.',
    fil:
      'Nasa Payments ang purchase history mo: sa Purchase History tab makikita ang bawat confirmed, rejected at refunded na bayad, kasama ang reference number at resibo. Ang mga babayaran mo pa ay nasa To Pay.',
  },
  {
    words: ['bill', 'billing', 'singil', 'maningil', 'bank', 'payout', 'collect', 'release', 'fee'],
    answer:
      'Sellers: set up Payments → Payout Settings first (any e-wallet and/or a bank account). Then in Messages, open the buyer’s chat, tap + Request Payment, choose what it’s for (rent, reservation, deposit, purchase) and the amount. QR Ph payments are released to your payout account by an admin, less a flat ₱10 fee.',
    fil:
      'Sellers: i-set up muna ang Payments → Payout Settings (e-wallet at/o bank account). Tapos sa Messages, buksan ang chat ng buyer, i-tap ang + Request Payment, piliin kung para saan (rent, reservation, deposit, purchase) at ang halaga. Ang QR Ph payments ay nire-release ng admin sa payout account mo, bawas ang ₱10 na fee.',
  },
  {
    words: ['guide', 'tutorial', 'tour', 'walkthrough', 'gabay'],
    answer:
      'You can replay the Kasafide Guide anytime from your profile menu (top right) → Kasafide Guide. It walks you through verification, listings, messages and payments.',
    fil:
      'Puwede mong ulitin ang Kasafide Guide anumang oras sa profile menu (kanang itaas) → Kasafide Guide. Ipinapakita nito ang verification, listings, messages at payments.',
  },
  {
    words: ['document', 'documents', 'dokumento', 'papeles', 'requirements', 'tct', 'cct', 'title', 'titulo', 'spa', 'deed'],
    answer:
      'To post a property you upload: the Land Title (TCT or CCT), your valid government ID, the latest Tax Declaration, and a live property photo. Add a Deed of Sale if the title isn’t in the owner’s name yet, and an SPA with the owner’s ID if you post for a family member. Only admins see these files; buyers see just the document names.',
    fil:
      'Para mag-post ng property, i-upload ang: Land Title (TCT o CCT), valid government ID mo, pinakabagong Tax Declaration, at live photo ng property. Magdagdag ng Deed of Sale kung hindi pa nakapangalan sa may-ari ang titulo, at SPA kasama ang ID ng may-ari kung nagpo-post ka para sa kapamilya. Admin lang ang nakakakita ng mga file; pangalan lang ng dokumento ang nakikita ng buyers.',
  },
  {
    words: ['list', 'post', 'ilista', 'magbenta', 'benta', 'ipaupa', 'paupahan', 'mag-post'],
    answer:
      'To list a property: 1) finish identity verification, 2) open Post a Property from your seller dashboard, 3) fill in the details and upload photos + required documents (TCT/CCT, Seller ID, Tax Declaration, Live Property Photo, and SPA if not owner), 4) wait for an admin to approve it before it goes public.',
    fil:
      'Para mag-list ng property: 1) tapusin ang identity verification, 2) buksan ang Post a Property sa seller dashboard, 3) ilagay ang detalye at i-upload ang mga picture at dokumento (TCT/CCT, Seller ID, Tax Declaration, Live Property Photo, at SPA kung hindi ikaw ang may-ari), 4) hintayin ang approval ng admin bago ito lumabas sa publiko.',
  },
  {
    words: ['pay', 'paid', 'payment', 'payments', 'gcash', 'maya', 'qr', 'bayad', 'magbayad', 'bayaran', 'deposit', 'downpayment', 'nagbayad'],
    answer: QUICK_PROMPTS[1].a,
    fil:
      'Kapag nagkasundo kayo ng seller, magpapadala siya ng payment request card sa chat. I-tap ang Pay now, piliin ang QR Ph, E-Wallet, Bank Transfer o Cash, at tapusin ang bayad. Ang QR Ph ay hawak muna ng Kasafide hanggang i-release ng admin sa seller; ang direct at cash ay diretso sa seller, na siyang magkukumpirma. Nasa Payments → Purchase History ang mga confirmed na bayad.',
  },
  {
    words: ['verify', 'verified', 'verification', 'id', 'selfie', 'moa', 'beripika', 'patunay', 'i-verify'],
    answer: QUICK_PROMPTS[0].a,
    fil:
      'Buksan ang Seller Portal → Verification, piliin ang valid government ID mo (PhilSys, Driver’s License, Passport o UMID), kunan ang live selfie, at pirmahan ang Seller MOA. Titingnan ng Admin ang submission mo bago lumabas ang anumang listing!',
  },
  {
    words: ['law', 'laws', 'batas', 'ra', 'legal', 'privacy', 'abogado'],
    answer:
      'Tap the “Laws” button at the bottom right of any page: it summarizes the laws Kasafide follows (Internet Transactions Act, Data Privacy Act, Rent Control Act, Civil Code and others) and what each means for you here. For legal advice, please talk to a lawyer.',
    fil:
      'Pindutin ang “Laws” button sa kanang ibaba ng kahit anong page: nandoon ang buod ng mga batas na sinusunod ng Kasafide (Internet Transactions Act, Data Privacy Act, Rent Control Act, Civil Code at iba pa) at ano ang ibig sabihin nito para sa iyo. Para sa legal advice, kumonsulta sa abogado.',
  },
  {
    words: ['age', 'old', 'edad', 'minor', 'menor', '18'],
    answer: 'You must be at least 18 years old to use Kasafide as a buyer or a seller.',
    fil: 'Dapat 18 taong gulang pataas ka para gumamit ng Kasafide bilang buyer o seller.',
  },
  {
    words: ['message', 'messages', 'chat', 'contact', 'seller', 'owner', 'viewing', 'kausapin', 'mensahe', 'may-ari'],
    answer:
      'Open a listing and tap Message Seller to chat with the owner inside Kasafide. You can ask about the place and send a viewing request — no phone numbers needed.',
    fil:
      'Buksan ang listing at i-tap ang Message Seller para makausap ang may-ari sa loob ng Kasafide. Puwede kang magtanong tungkol sa lugar at magpadala ng viewing request, hindi na kailangan ng phone number.',
  },
  {
    words: ['unit', 'units', 'multi', 'apartment', 'apartments'],
    answer:
      'For buildings with several units, turn on Multiple Units when posting and set the total and available units. You can adjust availability anytime from My Listings.',
    fil:
      'Para sa building na maraming unit, i-on ang Multiple Units sa pag-post at ilagay ang total at available na units. Puwede mo itong baguhin anumang oras sa My Listings.',
  },
  {
    words: ['close', 'closed', 'sold', 'rented', 'isara', 'nabenta', 'naupahan'],
    answer:
      'Once a deal is done you can close the listing from My Listings so it leaves public browse. For multi-unit properties, lower the available units instead.',
    fil:
      'Kapag tapos na ang deal, isara ang listing sa My Listings para mawala na ito sa public browse. Para sa maraming unit, bawasan na lang ang available units.',
  },
  {
    words: ['barangay', 'barangays', 'map', 'location', 'saan', 'lugar', 'address'],
    answer: `${QUICK_PROMPTS[2].a} The exact address, map pin and owner’s name show only to ID-verified members.`,
    fil:
      'Sakop ang lahat ng 24 na barangay ng Sta. Maria, Bulacan, kasama ang Poblacion, Cay Pombo, Pulong Buhangin, Guyong, Bagbaguin, Santa Clara, San Jose Patag, Parada, Catmon at iba pa. Ang eksaktong address, mapa at pangalan ng may-ari ay para lang sa ID-verified na members.',
  },
  {
    words: ['google', 'signin', 'login', 'sign', 'mag-login'],
    answer: QUICK_PROMPTS[3].a,
    fil: 'Oo! May Google sign-in sa Sign In at Sign Up pages, bukod sa email at password.',
  },
  {
    words: ['thanks', 'thank', 'ty', 'salamat'],
    answer: 'You’re welcome! Anything else I can help with?',
    fil: 'Walang anuman! May iba pa ba akong maitutulong?',
  },
  {
    words: ['hi', 'hello', 'hey', 'kumusta', 'kamusta', 'musta', 'meow'],
    answer:
      'Meow! I can help with listing a property, payments, refunds, complaints, verification, messaging sellers, and which barangays are covered. What would you like to know?',
    fil:
      'Meow! Matutulungan kita sa pag-list ng property, bayad, refund, complaints, verification, pag-message sa seller, at kung aling barangay ang sakop. Ano ang gusto mong malaman?',
  },
]

const FALLBACK = {
  en: 'Hmm, I’m not sure about that one yet. You can talk to a live agent (a Kasafide admin) below, or try asking about listing a property, payments, refunds, complaints, verification, or messaging a seller.',
  fil: 'Hmm, hindi pa ako sigurado diyan. Puwede mong kausapin ang live agent (Kasafide admin) sa ibaba, o magtanong tungkol sa pag-list ng property, bayad, refund, complaints, verification, o pag-message sa seller.',
}

// Filipino words that are not also English words, so an English question isn't misread.
const FIL_WORDS = new Set([
  'paano', 'pano', 'papaano', 'ano', 'anong', 'saan', 'bakit', 'kailan', 'magkano', 'pwede', 'puwede', 'po', 'opo',
  'yung', 'ung', 'kung', 'hindi', 'di', 'wala', 'walang', 'meron', 'naman', 'lang', 'kasi', 'gusto', 'kailangan',
  'ba', 'ko', 'ako', 'mo', 'niyo', 'nyo', 'kayo', 'ng', 'nang', 'mga', 'ito', 'yan', 'dito', 'kumusta', 'kamusta',
  'salamat', 'bayad', 'magbayad', 'nagbayad', 'bahay', 'paupahan', 'reklamo', 'resibo', 'papeles', 'dokumento', 'tulong',
])

export function languageOf(question: string): 'en' | 'fil' {
  const words: string[] = question.toLowerCase().match(/[a-z0-9ñ-]+/g) ?? []
  return words.some((w) => FIL_WORDS.has(w)) ? 'fil' : 'en'
}

export function answerFor(question: string): { text: string; offerAgent: boolean } {
  const words: string[] = question.toLowerCase().match(/[a-z0-9ñ-]+/g) ?? []
  const lang = languageOf(question)
  for (const rule of RULES) {
    if (rule.words.some((w) => words.includes(w))) {
      return { text: lang === 'fil' ? rule.fil : rule.answer, offerAgent: Boolean(rule.agent) }
    }
  }
  return { text: FALLBACK[lang], offerAgent: true }
}
