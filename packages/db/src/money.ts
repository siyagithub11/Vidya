// Money and month helpers shared by the API and the web app.

const ONES = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve',
  'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];

function upTo99(n: number): string {
  if (n < 20) return ONES[n];
  return TENS[Math.floor(n / 10)] + (n % 10 ? '-' + ONES[n % 10] : '');
}
function upTo999(n: number): string {
  const h = Math.floor(n / 100), r = n % 100;
  return [h ? ONES[h] + ' hundred' : '', r ? upTo99(r) : ''].filter(Boolean).join(' ');
}

/** 990000 paise → "Nine thousand nine hundred rupees". Indian grouping: lakh, crore. */
export function paiseInWords(paise: number): string {
  if (!Number.isInteger(paise) || paise < 0) throw new Error('Invalid amount');
  let rupees = Math.floor(paise / 100);
  const p = paise % 100;
  const parts: string[] = [];
  const crore = Math.floor(rupees / 1_00_00_000); rupees %= 1_00_00_000;
  const lakh = Math.floor(rupees / 1_00_000); rupees %= 1_00_000;
  const thousand = Math.floor(rupees / 1000); rupees %= 1000;
  if (crore) parts.push(upTo999(crore) + ' crore');
  if (lakh) parts.push(upTo99(lakh) + ' lakh');
  if (thousand) parts.push(upTo99(thousand) + ' thousand');
  if (rupees) parts.push(upTo999(rupees));
  let out = (parts.join(' ') || 'zero') + (Math.floor(paise / 100) === 1 ? ' rupee' : ' rupees');
  if (p) out += ' and ' + upTo99(p) + ' paise';
  return out.charAt(0).toUpperCase() + out.slice(1);
}

/** "2026-04" for a date (in UTC). */
export function monthKey(d: Date): string {
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

/** Every month from `from` to `to`, both included: ("2026-04", "2026-06") → ["2026-04","2026-05","2026-06"] */
export function monthsBetween(from: string, to: string): string[] {
  const out: string[] = [];
  let [y, m] = from.split('-').map(Number);
  const [ty, tm] = to.split('-').map(Number);
  while (y < ty || (y === ty && m <= tm)) {
    out.push(`${y}-${String(m).padStart(2, '0')}`);
    m++;
    if (m > 12) { m = 1; y++; }
  }
  return out;
}

/** "2026-04" → "Apr 2026" */
export function monthLabel(key: string): string {
  const [y, m] = key.split('-').map(Number);
  return ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][m - 1] + ' ' + y;
}

// Hindi number names 0–99 are irregular, so they are listed in full.
const HI = ('शून्य एक दो तीन चार पाँच छह सात आठ नौ दस ग्यारह बारह तेरह चौदह पंद्रह सोलह सत्रह अठारह उन्नीस ' +
  'बीस इक्कीस बाईस तेईस चौबीस पच्चीस छब्बीस सत्ताईस अट्ठाईस उनतीस तीस इकतीस बत्तीस तैंतीस चौंतीस पैंतीस छत्तीस सैंतीस अड़तीस उनतालीस ' +
  'चालीस इकतालीस बयालीस तैंतालीस चवालीस पैंतालीस छियालीस सैंतालीस अड़तालीस उनचास पचास इक्यावन बावन तिरेपन चौवन पचपन छप्पन सत्तावन अट्ठावन उनसठ ' +
  'साठ इकसठ बासठ तिरेसठ चौंसठ पैंसठ छियासठ सड़सठ अड़सठ उनहत्तर सत्तर इकहत्तर बहत्तर तिहत्तर चौहत्तर पचहत्तर छिहत्तर सतहत्तर अठहत्तर उन्यासी ' +
  'अस्सी इक्यासी बयासी तिरासी चौरासी पचासी छियासी सत्तासी अट्ठासी नवासी नब्बे इक्यानवे बानवे तिरानवे चौरानवे पचानवे छियानवे सत्तानवे अट्ठानवे निन्यानवे').split(' ');

/** 2017 → "दो हज़ार सत्रह". Indian grouping: हज़ार, लाख, करोड़. */
export function numberInWordsHi(n: number): string {
  if (!Number.isInteger(n) || n < 0) throw new Error('Invalid number');
  if (n === 0) return HI[0];
  const parts: string[] = [];
  const crore = Math.floor(n / 1_00_00_000); n %= 1_00_00_000;
  const lakh = Math.floor(n / 1_00_000); n %= 1_00_000;
  const thousand = Math.floor(n / 1000); n %= 1000;
  const hundred = Math.floor(n / 100); n %= 100;
  if (crore) parts.push(numberInWordsHi(crore) + ' करोड़');
  if (lakh) parts.push(HI[lakh] + ' लाख');
  if (thousand) parts.push(HI[thousand] + ' हज़ार');
  if (hundred) parts.push(HI[hundred] + ' सौ');
  if (n) parts.push(HI[n]);
  return parts.join(' ');
}

/** 250050 paise → "दो हज़ार पाँच सौ रुपये और पचास पैसे" */
export function paiseInWordsHi(paise: number): string {
  if (!Number.isInteger(paise) || paise < 0) throw new Error('Invalid amount');
  const r = Math.floor(paise / 100), p = paise % 100;
  let out = numberInWordsHi(r) + ' रुपये';
  if (p) out += ' और ' + HI[p] + ' पैसे';
  return out;
}

const HI_MONTHS = ['जनवरी', 'फ़रवरी', 'मार्च', 'अप्रैल', 'मई', 'जून', 'जुलाई', 'अगस्त', 'सितंबर', 'अक्टूबर', 'नवंबर', 'दिसंबर'];
/** Month names in Hindi, January first. */
export const hindiMonths = HI_MONTHS;
