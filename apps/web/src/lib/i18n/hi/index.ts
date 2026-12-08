// One file per area so the dictionary stays easy to find and review.
// GLOSSARY (use the same Hindi word everywhere):
//   Student विद्यार्थी · Class कक्षा · Section सेक्शन · Roll number रोल नंबर · Admission no. प्रवेश सं.
//   Fees फ़ीस · Bill बिल · Receipt रसीद · Due / dues बकाया · Paid जमा · Late fine लेट फ़ाइन · Waive माफ़ करें
//   Attendance हाज़िरी · Present उपस्थित · Absent अनुपस्थित · Late देर से · Leave छुट्टी · Holiday अवकाश
//   Parent अभिभावक · Phone फ़ोन · Teacher शिक्षक · Class teacher कक्षा अध्यापक · Owner मालिक · Office / Admin ऑफ़िस / एडमिन
//   Accountant अकाउंटेंट · Session सत्र · Admission प्रवेश · Enquiry पूछताछ · Report रिपोर्ट · Save सेव करें · Cancel रद्द करें
//   Search खोजें · Print प्रिंट · Download डाउनलोड · Date of birth जन्म तिथि · Address पता · Transfer certificate (TC) स्थानांतरण प्रमाण पत्र (TC)
//   Keep English where Indian schools use it: TC, RTE, UPI, OTP, UDISE+, Excel, PDF, Nursery, LKG, UKG, ₹.
import { common } from './common';
import { shell } from './shell';
import { api, apiPatterns } from './api';
import { attendance } from './attendance';
import { fees } from './fees';
import { students } from './students';
import { other } from './other';
import { reports } from './reports';
import { parent } from './parent';
import { year } from './year';
import { site } from './site';

export const hi: Record<string, string> = { ...common, ...shell, ...api, ...attendance, ...fees, ...students, ...other, ...reports, ...parent, ...year, ...site };
export const hiApiPatterns: [RegExp, (...m: string[]) => string][] = apiPatterns;
