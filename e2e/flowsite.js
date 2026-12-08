// Website flow: owner fills Settings → Website with photos, the public pages show it,
// a parent sends an enquiry, a school checks a TC, other roles are kept out.
// Usage: node e2e/flowsite.js <screenshot-dir> <db>   (website URL: SITE=http://localhost:3001)
const { chromium } = require('playwright');
const { execSync } = require('child_process');
const out = process.argv[2], DB = process.argv[3];
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) process.exitCode = 1; };
// Staff app (apps/web) on :3000 with the API behind /api; the public website (apps/site) on :3001.
const W = 'http://localhost:3000', A = W + '/api', P = process.env.SITE || 'http://localhost:3001';
const psql = (q) => execSync(`su postgres -c "psql -At -d ${DB} -c \\"${q}\\""`).toString().trim();
const DESK = { viewport: { width: 1280, height: 860 }, deviceScaleFactor: 2 };
const PHONE = { viewport: { width: 412, height: 915 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };

async function login(b, phone) {
  const ctx = await b.newContext(DESK);
  ctx.setDefaultTimeout(20000);
  const p = await ctx.newPage();
  p.on('pageerror', (e) => console.log('PAGEERR ' + e.message));
  await p.goto(W + '/login'); await p.fill('input[autocomplete="tel-national"]', phone); await p.fill('input[type=password]', 'vidya@123'); await p.click('button[type=submit]'); await p.waitForURL('**/home');
  return p;
}

// Simple drawn placeholder "photos" (scenes), made in the browser. Real photos replace them later.
async function makePhotos(b) {
  const p = await b.newPage({ viewport: { width: 1200, height: 800 } });
  const scenes = {
    campus: ['#bfe3f0', '#7fb069', `<rect x="250" y="260" width="700" height="360" fill="#f3e9d2"/><polygon points="220,270 600,120 980,270" fill="#b5523b"/><rect x="540" y="420" width="120" height="200" fill="#6b4f3a"/>${[300, 400, 740, 840].map((x) => `<rect x="${x}" y="330" width="70" height="70" fill="#8ecae6"/>`).join('')}<rect x="580" y="170" width="40" height="60" fill="#fff"/>`],
    class: ['#f6efe2', '#d9c7a7', `<rect x="200" y="120" width="800" height="300" fill="#2f4f3f" rx="10"/><text x="260" y="220" fill="#fff" font-size="64" font-family="sans-serif">A B C  1 2 3</text>${[0, 1, 2, 3].map((i) => `<rect x="${170 + i * 230}" y="560" width="180" height="90" fill="#a26b3d"/><circle cx="${260 + i * 230}" cy="520" r="42" fill="#e0a96d"/>`).join('')}`],
    lab: ['#e8f4f8', '#cfd8dc', `<rect x="150" y="480" width="900" height="40" fill="#455a64"/>${[0, 1, 2].map((i) => `<path d="M${330 + i * 250} 260 v120 l-70 100 h180 l-70 -100 v-120z" fill="${['#80deea', '#ffab91', '#c5e1a5'][i]}" stroke="#37474f" stroke-width="6"/>`).join('')}`],
    library: ['#fbf3e4', '#e7d3b0', [0, 1, 2].map((r) => `<rect x="150" y="${150 + r * 180}" width="900" height="16" fill="#7a5230"/>` + Array.from({ length: 22 }, (_, i) => `<rect x="${170 + i * 39}" y="${60 + r * 180}" width="30" height="${80 + (i % 4) * 6}" fill="${['#c0392b', '#2980b9', '#27ae60', '#f39c12', '#8e44ad'][i % 5]}"/>`).join('')).join('')],
    sports: ['#9fd3f5', '#5fae4e', `<ellipse cx="600" cy="600" rx="520" ry="150" fill="none" stroke="#fff" stroke-width="10"/><circle cx="600" cy="560" r="40" fill="#fff"/><path d="M600 520 l0 80 M560 560 h80" stroke="#333" stroke-width="5"/>${[0, 1, 2].map((i) => `<circle cx="${300 + i * 300}" cy="430" r="30" fill="#e0a96d"/><rect x="${280 + i * 300}" y="460" width="40" height="80" fill="${['#e63946', '#1d3557', '#f4a261'][i]}"/>`).join('')}`],
    computer: ['#eef2f7', '#c9d3df', [0, 1, 2].map((i) => `<rect x="${170 + i * 320}" y="260" width="240" height="160" rx="8" fill="#263238"/><rect x="${185 + i * 320}" y="275" width="210" height="130" fill="#4fc3f7"/><rect x="${270 + i * 320}" y="420" width="40" height="50" fill="#546e7a"/>`).join('') + `<rect x="120" y="470" width="960" height="30" fill="#8d6e63"/>`],
    event: ['#2b2d42', '#3d405b', `${Array.from({ length: 14 }, (_, i) => `<circle cx="${80 + i * 80}" cy="${120 + (i % 3) * 40}" r="18" fill="${['#ffd166', '#ef476f', '#06d6a0', '#118ab2'][i % 4]}"/>`).join('')}<rect x="250" y="420" width="700" height="60" fill="#8d5524"/>${[0, 1, 2, 3, 4].map((i) => `<circle cx="${350 + i * 125}" cy="370" r="34" fill="#e0a96d"/>`).join('')}`],
    art: ['#fff7e6', '#ffe0b2', [0, 1, 2].map((i) => `<rect x="${180 + i * 300}" y="170" width="220" height="280" fill="#fff" stroke="#795548" stroke-width="10"/><circle cx="${290 + i * 300}" cy="280" r="60" fill="${['#ff7043', '#42a5f5', '#66bb6a'][i]}"/>`).join('')],
    principal: ['#dfe7ea', '#c5d0d4', `<circle cx="600" cy="300" r="120" fill="#c68c53"/><path d="M380 800 q220 -340 440 0z" fill="#37474f"/><rect x="560" y="420" width="80" height="40" fill="#c68c53"/>`],
  };
  const out = {};
  for (const [k, [sky, ground, body]] of Object.entries(scenes)) {
    await p.setContent(`<body style="margin:0"><svg width="1200" height="800" xmlns="http://www.w3.org/2000/svg"><rect width="1200" height="520" fill="${sky}"/><rect y="520" width="1200" height="280" fill="${ground}"/>${body}</svg></body>`);
    out[k] = await p.screenshot({ type: 'jpeg', quality: 85 });
  }
  await p.close();
  return out;
}

(async () => {
  const b = await chromium.launch();
  const photos = await makePhotos(b);
  const file = (k) => ({ name: `${k}.jpg`, mimeType: 'image/jpeg', buffer: photos[k] });

  // ── Before any change: public site works with sample text, no login ──
  const anon = await b.newContext(DESK);
  const pub = await anon.newPage();
  pub.on('pageerror', (e) => console.log('PAGEERR ' + e.message));
  for (const path of ['/', '/about', '/apply', '/notices', '/gallery', '/contact', '/verify-tc']) {
    const r = await pub.goto(P + path);
    ok(r.status() === 200 && !pub.url().includes('/login'), `public ${path} opens without login`);
  }
  let body = await pub.locator('body').innerText();
  ok(!/parent login|Parent app/i.test(body), 'no parent login link on the site (comes later)');
  ok(/Staff login/.test(body), 'staff login link in footer');
  ok((await pub.locator('a', { hasText: 'Staff login' }).getAttribute('href')) === W + '/login', 'staff login goes to the Vidya app');
  ok((await anon.request.get(W + '/')).url().includes('/login'), 'staff app home still asks for login (no website inside it)');
  ok((await anon.request.get(P + '/home')).status() === 404, 'website has no staff pages');
  ok(!/100%|CCTV/i.test(body), 'no invented claims in sample text');
  ok((await (await anon.request.get(A + '/site/admin')).status()) === 401, 'editor API needs login');
  ok((await anon.request.get(W + '/home')).url().includes('/login'), 'staff pages still need login');

  // ── Owner fills Settings → Website ──
  const o = await login(b, '9999999999');
  await o.goto(W + '/settings/website');
  body = await o.locator('body').innerText();
  ok(/This is sample text/.test(body), 'sample-text banner before first save');
  ok(await o.locator('nav a[href="/settings/website"]').count() > 0, 'sidebar has School website');
  await o.getByRole('radio', { name: /Maroon/ }).click();
  const pick = async (label, k) => {
    const box = o.locator('div.flex.flex-col.gap-1\\.5', { has: o.locator(`span:text-is("${label}")`) }).first();
    await box.locator('input[type=file]').setInputFiles(file(k));
    await box.locator('img').first().waitFor();
  };
  await pick('Main photo (top of home page)', 'campus');
  await o.getByLabel('Big heading').fill('Learning with joy, growing with values');
  await o.getByLabel('Year founded').fill('1998');
  // facilities photos
  const fac = ['class', 'lab', 'library', 'sports'];
  for (let i = 0; i < 4; i++) {
    const card = o.locator('div.rounded-md.border.border-border.bg-surface', { has: o.locator('span:text-is("Photo")') }).nth(i);
    await card.locator('input[type=file]').setInputFiles(file(fac[i]));
    await card.locator('img').first().waitFor();
  }
  await o.getByRole('button', { name: 'About', exact: true }).click();
  await pick('Photo', 'campus');
  await o.getByLabel('Name', { exact: true }).fill('Mrs. Sunita Verma');
  const princ = o.locator('section', { hasText: 'Principal’s message' });
  await princ.locator('input[type=file]').setInputFiles(file('principal'));
  await princ.locator('img').first().waitFor();

  await o.getByRole('button', { name: 'Admissions', exact: true }).click();
  await o.getByLabel(/Show the fee structure/).check();

  await o.getByRole('button', { name: 'Notices', exact: true }).click();
  await o.getByRole('button', { name: '+ Add a notice' }).click();
  await o.getByLabel('Title').last().fill('Winter break: 25 Dec to 1 Jan');
  await o.getByLabel('Details').last().fill('School will reopen on 2 January.\n\nThe office stays open 10 am to 1 pm on 30 December for fee payment.');
  await o.getByRole('button', { name: '+ Add a notice' }).click();
  await o.getByLabel('Title').last().fill('Parent–teacher meeting on Saturday');
  await o.getByLabel('Important').last().check();

  await o.getByRole('button', { name: 'Photos', exact: true }).click();
  await o.locator('input[type=file][multiple]').setInputFiles(['event', 'art', 'computer', 'sports', 'class', 'library'].map(file));
  await o.locator('ul img').nth(5).waitFor();
  await o.getByLabel('Caption').first().fill('Annual day 2026');

  await o.getByRole('button', { name: 'Contact', exact: true }).click();
  await o.getByLabel('Google Maps link').fill('http://bad.example');
  await o.getByRole('button', { name: 'Save website' }).click();
  await o.locator('[role=status]', { hasText: /https/ }).waitFor();
  ok(true, 'http map link rejected with a message');
  await o.getByLabel('Google Maps link').fill('https://maps.app.goo.gl/example');
  await o.getByLabel('Address').fill('12 Station Road, Gomti Nagar\nLucknow 226010');
  await o.getByRole('button', { name: 'Save website' }).click();
  await o.locator('text=Saved. The website now shows these changes.').waitFor();
  ok(true, 'website saved');
  await o.getByRole('button', { name: 'Look and home' }).click();
  await o.screenshot({ path: `${out}/10-editor.png` });
  ok(psql("select count(*) from audit_logs where action='website.save'") === '1', 'save is in the audit log');
  ok(+psql('select count(*) from site_images') >= 12, 'photos stored in the database (covered by backup)');

  // ── Wrong image upload and other roles ──
  let r = await o.request.post(A + '/site/admin/images', { data: { dataUrl: 'data:image/jpeg;base64,' + Buffer.from('<svg></svg>').toString('base64'), width: 10, height: 10 } });
  ok(r.status() === 400, 'fake image refused: ' + r.status());
  for (const [who, ph] of [['accountant', '9777777777'], ['teacher', '9666666666']]) {
    const x = await login(b, ph);
    r = await x.request.get(A + '/site/admin');
    ok(r.status() === 403, `${who} cannot open website editor API: ${r.status()}`);
    r = await x.request.put(A + '/site/admin', { data: { content: {} } });
    ok(r.status() === 403, `${who} cannot save website: ${r.status()}`);
    await x.context().close();
  }

  // ── Public site shows the changes at once ──
  await pub.goto(P + '/');
  body = await pub.locator('body').innerText();
  ok(/Learning with joy/.test(body), 'new heading on home');
  ok(/Parent–teacher meeting/.test(body), 'notice on home');
  ok(await pub.locator('main img').count() >= 5, 'photos on home');
  const brand = await pub.evaluate(() => getComputedStyle(document.querySelector('main').parentElement).getPropertyValue('--brand').trim());
  ok(brand.toLowerCase() === '#7c1f2e', 'maroon theme applied: ' + brand);
  await pub.screenshot({ path: `${out}/01-home-desktop.png`, fullPage: true });
  await pub.goto(P + '/apply');
  body = await pub.locator('body').innerText();
  ok(/Fee structure/.test(body) && /₹/.test(body), 'fee table shown when turned on');
  await pub.goto(P + '/notices');
  const first = await pub.locator('details summary').first().innerText();
  ok(/Parent–teacher/.test(first), 'important notice first');
  await pub.screenshot({ path: `${out}/04-notices-desktop.png`, fullPage: true });
  await pub.goto(P + '/gallery');
  await pub.locator('ul button').first().click();
  await pub.locator('[role=dialog]').waitFor();
  ok(/Annual day 2026/.test(await pub.locator('[role=dialog]').innerText()), 'lightbox opens with caption');
  await pub.keyboard.press('ArrowRight');
  ok(/2 of 6/.test(await pub.locator('[role=dialog]').innerText()), 'arrow key moves to next photo');
  await pub.screenshot({ path: `${out}/05-lightbox.png` });
  await pub.keyboard.press('Escape');
  ok(await pub.locator('[role=dialog]').count() === 0, 'Escape closes lightbox');
  await pub.goto(P + '/about');
  await pub.screenshot({ path: `${out}/02-about-desktop.png`, fullPage: true });

  // ── Parent on phone: enquiry ──
  const ph = await b.newContext(PHONE);
  const m = await ph.newPage();
  m.on('pageerror', (e) => console.log('PAGEERR ' + e.message));
  await m.goto(P + '/');
  ok((await m.evaluate(() => document.documentElement.scrollWidth)) <= 412, 'home fits phone width');
  ok(await m.locator('a[href^="tel:"]').count() > 0 && await m.locator('a[href^="https://wa.me/"]').count() > 0, 'call and WhatsApp buttons on phone');
  await m.screenshot({ path: `${out}/06-home-phone.png`, fullPage: true });
  await m.getByRole('button', { name: /menu/i }).click();
  await m.screenshot({ path: `${out}/07-menu-phone.png` });
  await m.goto(P + '/apply#enquire');
  await m.getByRole('button', { name: 'Send enquiry' }).click();
  await m.locator('form [role=alert]').waitFor();
  ok(/fix the marked/i.test(await m.locator('form [role=alert]').innerText()), 'empty form shows errors');
  await m.getByLabel('Child’s name').fill('Aarav Mishra');
  await m.getByLabel('Class wanted').selectOption({ label: 'Class 2' });
  await m.getByLabel('Parent’s name').fill('Rohit Mishra');
  await m.getByLabel('Mobile number').fill('9811122233');
  await m.getByLabel(/Anything you want/).fill('Is there a school bus from Indira Nagar?');
  await m.getByRole('button', { name: 'Send enquiry' }).click();
  await m.locator('text=Thank you! We got your enquiry.').waitFor();
  ok(true, 'enquiry sent from phone');
  await m.screenshot({ path: `${out}/08-enquiry-done-phone.png`, fullPage: false });
  ok(psql("select count(*) from admissions where phone='9811122233' and source='Website'") === '1', 'enquiry is in Admissions with source Website');
  r = await ph.request.post(P + '/api/site/enquiry', { data: { childName: 'Aarav Mishra', grade: '2', guardianName: 'Rohit Mishra', phone: '9811122233' } });
  ok(r.ok() && psql("select count(*) from admissions where phone='9811122233'") === '1', 'same enquiry twice is not duplicated');
  r = await ph.request.post(P + '/api/site/enquiry', { data: { childName: 'Bot', grade: '2', guardianName: 'Bot', phone: '9000000001', website: 'http://spam' } });
  ok(r.status() === 400, 'bot (hidden field filled) refused');

  // ── Office sees it ──
  await o.goto(W + '/admissions');
  ok(/Aarav Mishra/.test(await o.locator('body').innerText()), 'office sees website enquiry on the Admissions board');

  // ── TC verify ──
  await m.goto(P + '/verify-tc');
  await m.getByLabel('TC number').fill('TC-NOPE-1');
  await m.getByLabel('Student’s first name').fill('Kabir');
  await m.getByRole('button', { name: 'Check' }).click();
  await m.locator('text=No matching TC found').waitFor();
  ok(true, 'unknown TC says no match');
  psql("update students set tc_no='TC/2026/0007', tc_issued_on='2026-11-20' where id=(select id from students order by name limit 1)");
  const tc = psql("select tc_no || '|' || split_part(name,' ',1) from students where tc_no is not null limit 1");
  if (tc) {
    const [no, nm] = tc.split('|');
    await m.getByLabel('TC number').fill(no);
    await m.getByLabel('Student’s first name').fill(nm);
    await m.getByRole('button', { name: 'Check' }).click();
    await m.locator('text=This TC is genuine').waitFor();
    ok(true, 'real TC confirmed with masked name');
    await m.getByLabel('Student’s first name').fill('Someoneelse');
    await m.getByRole('button', { name: 'Check' }).click();
    await m.locator('text=No matching TC found').waitFor();
    ok(true, 'right TC number + wrong name says no match');
  } else console.log('SKIP no TC in this DB');
  await m.screenshot({ path: `${out}/09-verify-tc-phone.png`, fullPage: true });

  // ── Hindi ──
  await ph.addCookies([{ name: 'vidya_lang', value: 'hi', url: P }]);
  await m.goto(P + '/');
  body = await m.locator('body').innerText();
  ok(/प्रवेश|सूचना/.test(body), 'site switches to Hindi');
  await m.screenshot({ path: `${out}/11-home-phone-hindi.png`, fullPage: false });

  await b.close();
})();
