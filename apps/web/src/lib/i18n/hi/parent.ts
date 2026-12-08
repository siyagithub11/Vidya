// Parent app (/parent/*) and the office screens that make parent logins.
export const parent: Record<string, string> = {
  // Parent login and password
  'Parent login': 'अभिभावक लॉगिन',
  'See your child’s attendance, fees and receipts.': 'अपने बच्चे की हाज़िरी, फ़ीस और रसीदें देखें।',
  'Mobile number given to the school': 'स्कूल को दिया गया मोबाइल नंबर',
  'First time? Use the password on the slip from the school.': 'पहली बार? स्कूल से मिली पर्ची वाला पासवर्ड लिखें।',
  'No password, or forgot it? Ask the school office for a new one.': 'पासवर्ड नहीं है या भूल गए? स्कूल ऑफ़िस से नया पासवर्ड लें।',
  'School staff? Log in here →': 'स्कूल स्टाफ़? यहाँ लॉग इन करें →',
  'Parent? Log in here →': 'अभिभावक? यहाँ लॉग इन करें →',
  'Set your own password': 'अपना पासवर्ड बनाएँ',
  'Change password': 'पासवर्ड बदलें',
  'The school gave you a temporary password. Choose your own now; only you will know it.': 'स्कूल ने आपको एक अस्थायी पासवर्ड दिया है। अब अपना पासवर्ड चुनें; इसे सिर्फ़ आप जानेंगे।',
  'Password from the school': 'स्कूल से मिला पासवर्ड',
  'Current password': 'अभी वाला पासवर्ड',
  'New password': 'नया पासवर्ड',
  'At least 8 characters.': 'कम से कम 8 अक्षर।',
  'New password again': 'नया पासवर्ड दोबारा',
  'The two passwords are not the same.': 'दोनों पासवर्ड एक जैसे नहीं हैं।',
  'Save password': 'पासवर्ड सेव करें',

  // Parent home
  'Your child': 'आपका बच्चा',
  'Your children': 'आपके बच्चे',
  'Today, {date}': 'आज, {date}',
  'No student of this school has your phone number as the parent phone.': 'इस स्कूल में किसी विद्यार्थी के रिकॉर्ड में अभिभावक फ़ोन के रूप में आपका नंबर नहीं है।',
  'If this is wrong, ask the school office to check the parent phone on your child’s record.': 'अगर यह गलत है, तो स्कूल ऑफ़िस से अपने बच्चे के रिकॉर्ड में अभिभावक फ़ोन जँचवाएँ।',
  'Not taken yet': 'अभी नहीं ली गई',
  overdue: 'देर हो गई',
  'Nothing due': 'कुछ बकाया नहीं',
  'Call the school: {phone}': 'स्कूल को फ़ोन करें: {phone}',

  // Child page
  'This session: {pct}% present ({a} of {b} days)': 'इस सत्र में: {pct}% उपस्थित ({b} में से {a} दिन)',
  'Previous month': 'पिछला महीना',
  'Next month': 'अगला महीना',
  'Not in class': 'कक्षा में नहीं',
  'Not yet': 'अभी नहीं',
  'School closed': 'स्कूल बंद',
  '{month}: present {p}, absent {a} ({pct}%)': '{month}: {p} दिन उपस्थित, {a} दिन अनुपस्थित ({pct}%)',
  'No attendance in {month} yet.': '{month} में अभी कोई हाज़िरी नहीं।',
  'up to this month': 'इस महीने तक',
  'Total due now': 'अभी कुल बकाया',
  'Was due on {date}': '{date} तक जमा होनी थी',
  'Due by {date}': '{date} तक जमा करें',
  '{amount} already paid': '{amount} जमा हो चुके',
  'late fine {amount}': 'लेट फ़ाइन {amount}',
  'Pay at the school office. Online payment comes later.': 'फ़ीस स्कूल ऑफ़िस में जमा करें। ऑनलाइन भुगतान बाद में आएगा।',
  'No receipts yet.': 'अभी कोई रसीद नहीं।',

  // Slip
  'Parent login for {names}': '{names} के लिए अभिभावक लॉगिन',
  'You will choose your own password the first time you log in.': 'पहली बार लॉग इन करने पर आप अपना पासवर्ड चुनेंगे।',

  // Office: student page card
  'Parent app login': 'अभिभावक ऐप लॉगिन',
  'No login yet': 'अभी लॉगिन नहीं',
  'Waiting for first login': 'पहले लॉगिन का इंतज़ार',
  'In use': 'चालू',
  'Add the parent’s phone number to the student first.': 'पहले विद्यार्थी के रिकॉर्ड में अभिभावक का फ़ोन नंबर जोड़ें।',
  'The parent logs in with {phone} and sees attendance, fees and receipts.': 'अभिभावक {phone} से लॉग इन करके हाज़िरी, फ़ीस और रसीदें देखते हैं।',
  'Same login for: {names}.': 'यही लॉगिन इनके लिए भी: {names}।',
  'Made {date}': '{date} को बना',
  'last login {date}': 'आख़िरी लॉगिन {date}',
  'not logged in yet': 'अभी लॉग इन नहीं किया',
  'Give this slip to the parent. The password is shown only now.': 'यह पर्ची अभिभावक को दें। पासवर्ड सिर्फ़ अभी दिख रहा है।',
  'Print slip': 'पर्ची प्रिंट करें',
  'Give a new password': 'नया पासवर्ड दें',
  'Make parent login': 'अभिभावक लॉगिन बनाएँ',
  'Turn off': 'बंद करें',
  'Turn on': 'चालू करें',
  'Whole class at once →': 'पूरी कक्षा एक साथ →',

  // Office: class page
  'Parent logins': 'अभिभावक लॉगिन',
  'Only the owner and the office can make parent logins.': 'अभिभावक लॉगिन सिर्फ़ मालिक और ऑफ़िस बना सकते हैं।',
  'Parents log in on their phone to see attendance, fees and receipts. Make logins for a whole class, print the slips, and send them home.':
    'अभिभावक अपने फ़ोन पर लॉग इन करके हाज़िरी, फ़ीस और रसीदें देखते हैं। पूरी कक्षा के लॉगिन बनाएँ, पर्चियाँ प्रिंट करें और घर भेजें।',
  '{n} login made. Print the slip now: the password is shown only once.': '{n} लॉगिन बना। पर्ची अभी प्रिंट करें: पासवर्ड सिर्फ़ एक बार दिखता है।',
  '{n} logins made. Print the slips now: the passwords are shown only once.': '{n} लॉगिन बने। पर्चियाँ अभी प्रिंट करें: पासवर्ड सिर्फ़ एक बार दिखते हैं।',
  'Print slips': 'पर्चियाँ प्रिंट करें',
  '{a} of {b} parents using the app': '{b} में से {a} अभिभावक ऐप इस्तेमाल कर रहे हैं',
  'Make logins for {n} parents': '{n} अभिभावकों के लॉगिन बनाएँ',
  '{n} students have no parent phone. Add it on the student’s page first.': '{n} विद्यार्थियों का अभिभावक फ़ोन नहीं है। पहले विद्यार्थी के पेज पर जोड़ें।',
  'Parent app': 'अभिभावक ऐप',
  'Brothers and sisters with the same parent phone share one login. To give a parent a new password, open the student’s page.':
    'एक ही अभिभावक फ़ोन वाले भाई-बहनों का एक ही लॉगिन होता है। किसी अभिभावक को नया पासवर्ड देने के लिए विद्यार्थी का पेज खोलें।',

  // API messages (parent)
  'Please set your own password first.': 'पहले अपना पासवर्ड बनाएँ।',
  'Choose a new password, not the one the school gave you.': 'नया पासवर्ड चुनें, स्कूल वाला नहीं।',
  'No parent login': 'अभिभावक लॉगिन नहीं है',
};
