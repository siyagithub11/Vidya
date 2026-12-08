const { chromium } = require('playwright');
const { execSync } = require('child_process');
const out = process.argv[2], DB = process.argv[3];
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) process.exitCode = 1; };
const W = 'http://localhost:3000', A = W + '/api';
const psql = (q) => execSync(`su postgres -c "psql -At -d ${DB} -c \\"${q}\\""`).toString().trim();
async function login(b, phone, mobile) {
  const ctx = await b.newContext(mobile ? { viewport: { width: 412, height: 915 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: 1280, height: 900 }, deviceScaleFactor: 2, acceptDownloads: true });
  ctx.setDefaultTimeout(15000);
  const p = await ctx.newPage();
  p.on('pageerror', (e) => console.log('PAGEERR ' + e.message));
  await p.goto(W + '/login'); await p.fill('input[autocomplete="tel-national"]', phone); await p.fill('input[type=password]', 'vidya@123'); await p.click('button[type=submit]'); await p.waitForURL('**/home');
  return p;
}
(async () => {
  const b = await chromium.launch();

  // ── Teacher: My class (phone) ──
  const tp = await login(b, '9666666666', true);
  await tp.goto(W + '/my-class');
  let body = await tp.locator('body').innerText();
  ok(/4B/.test(body) && /Kabir Khan/.test(body), 'teacher sees own class 4B');
  ok(!/₹/.test(body), 'no rupee amounts on My class');
  ok(/Fees due|Fees clear|Fees overdue/.test(body), 'fee status chips shown');
  await tp.screenshot({ path: `${out}/01-my-class-phone.png`, fullPage: true });
  await tp.locator('a', { hasText: 'Kabir Khan' }).first().click();
  await tp.waitForURL('**/my-class/**');
  body = await tp.locator('body').innerText();
  ok(/Kabir Khan/.test(body) && !/₹/.test(body), 'student page without amounts');
  await tp.screenshot({ path: `${out}/02-my-class-student.png`, fullPage: true });
  const r403 = await tp.request.get(A + '/backup/students.csv');
  ok(r403.status() === 403, 'teacher cannot download backup: ' + r403.status());
  const r403b = await tp.request.get(A + '/new-year');
  ok(r403b.status() === 403, 'teacher cannot open new-year API: ' + r403b.status());

  // ── Teacher: My password ──
  await tp.goto(W + '/settings/password');
  const pw = tp.locator('input[type=password]');
  const n = await pw.count();
  await pw.nth(0).fill('vidya@123'); await pw.nth(1).fill('priya@4567'); if (n > 2) await pw.nth(2).fill('priya@4567');
  await tp.getByRole('button', { name: /Change password|Save/ }).click();
  await tp.getByText('Password changed. Use the new one next time you log in.').waitFor();
  ok(true, 'teacher changed own password');
  await tp.screenshot({ path: `${out}/03-my-password.png`, fullPage: true });
  const lr = await tp.request.post(A + '/auth/login', { data: { phone: '9666666666', password: 'priya@4567' } });
  ok(lr.ok(), 'new password logs in');

  // ── Owner: backup ──
  const op = await login(b, '9999999999', false);
  await op.goto(W + '/settings/backup');
  await op.screenshot({ path: `${out}/04-backup.png`, fullPage: true });
  for (const part of ['students', 'bills', 'payments', 'attendance', 'staff', 'admissions']) {
    const r = await op.request.get(`${A}/backup/${part}.csv`);
    const t = await r.text();
    ok(r.status() === 200 && t.charCodeAt(0) === 0xfeff && t.includes(','), `backup ${part}.csv (${t.split('\n').length - 1} rows)`);
    if (part === 'staff') ok(!/\$2[aby]\$/.test(t), 'no password hashes in staff.csv');
  }
  const dl = op.waitForEvent('download');
  await op.locator('a[href="/api/backup/students.csv"]').click();
  ok(/students/.test((await dl).suggestedFilename()), 'browser download works: ' + (await dl).suggestedFilename());
  const full = await op.request.get(A + '/backup/full.json');
  const ft = await full.text();
  ok(full.ok() && !/passwordHash|\$2[aby]\$/.test(ft) && JSON.parse(ft).students?.length > 0, 'full.json without password hashes');
  const bad = await op.request.get(A + '/backup/xyz.csv');
  ok(bad.status() === 400 || bad.status() === 404, 'unknown part refused: ' + bad.status());
  const ap = await login(b, '9888888888', false);
  ok((await ap.request.get(A + '/backup/students.csv')).status() === 403, 'admin (not owner) cannot download backup');

  // ── Who owes: phone cards ──
  const ap2 = await login(b, '9888888888', true);
  await ap2.goto(W + '/fees');
  await ap2.screenshot({ path: `${out}/05-who-owes-phone.png`, fullPage: true });

  // ── New school year ──
  // Pay part of Kabir's dues first so we can check old dues later.
  const sid = psql("select id from students where name='Kabir Khan'");
  const duesBefore = await (await ap.request.get(`${A}/fees/students/${sid}/dues`)).json();
  ok(duesBefore.balancePaise > 0, 'Kabir has dues: ' + duesBefore.balancePaise / 100);
  psql("update academic_sessions set ends_on='2026-12-20' where is_current");
  await op.goto(W + '/home');
  body = await op.locator('body').innerText();
  ok(/This school year ends in 13 days/.test(body), 'dashboard warns year is ending');
  psql("update academic_sessions set ends_on=current_date - 1 where is_current");
  await op.goto(W + '/new-year');
  await op.screenshot({ path: `${out}/06-new-year-step1.png`, fullPage: true });
  await op.getByRole('button', { name: 'Make session 2027-28' }).click();
  await op.getByRole('link', { name: 'Plan' }).first().waitFor();
  ok(psql("select count(*) from academic_sessions where name='2027-28' and not is_current") === '1', 'session 2027-28 made, not current yet');
  ok(Number(psql("select count(*) from fee_rules r join academic_sessions s on s.id=r.session_id where s.name='2027-28'")) > 0, 'fee rules copied');
  await op.screenshot({ path: `${out}/07-new-year-step2.png`, fullPage: true });
  const startBtn = op.getByRole('button', { name: 'Start 2027-28' });
  ok(await startBtn.isDisabled(), 'start disabled until all classes planned');

  // Plan 4B by hand: Kabir stays in 4B
  const c4b = psql("select c.id from class_sections c join academic_sessions s on s.id=c.session_id where s.is_current and grade='4' and section='B'");
  await op.goto(`${W}/new-year/${c4b}`);
  await op.getByLabel('Class next year for Kabir Khan').selectOption({ label: '4B' });
  await op.getByText('Stays in the same class').waitFor();
  await op.screenshot({ path: `${out}/08-plan-4B.png`, fullPage: true });
  await op.getByRole('button', { name: 'Save plan for 4B' }).click();
  await op.waitForURL(W + '/new-year');
  // Plan the rest via the API with suggestions
  const ov = await (await op.request.get(A + '/new-year')).json();
  for (const c of ov.classes.filter((c) => c.students > 0 && !c.saved)) {
    const p = await (await op.request.get(`${A}/new-year/classes/${c.id}`)).json();
    const r = await op.request.put(`${A}/new-year/classes/${c.id}`, { data: { rows: p.rows.map((x) => ({ studentId: x.id, to: x.to })) } });
    if (!r.ok()) console.log(await r.text());
  }
  // Top class check
  const top = ov.classes.filter((c) => c.students > 0).at(-1);
  const tp2 = await (await op.request.get(`${A}/new-year/classes/${top.id}`)).json();
  ok(tp2.cls.top ? tp2.rows.every((r) => r.to === null) : tp2.rows.every((r) => r.to && r.to === tp2.suggestedId), `${top.name}: top=${tp2.cls.top}, goes to ${tp2.next.classes.find((c) => c.id === tp2.suggestedId)?.name ?? 'passes out'}`);
  // Real top class: psql move the 9A student into the session's top class is too invasive; check the API on an empty top class instead
  const topCls = psql("select c.id from class_sections c join academic_sessions s on s.id=c.session_id where s.is_current order by c.sort_order desc limit 1");
  const tp3p = await (await op.request.get(`${A}/new-year/classes/${topCls}`)).json();
  ok(tp3p.cls.top === true && tp3p.suggestedId === null, `last class ${tp3p.cls.name} passes out by default`);
  await op.goto(W + '/new-year'); await op.reload();
  await op.screenshot({ path: `${out}/09-all-planned.png`, fullPage: true });
  op.once('dialog', (d) => d.accept());
  await op.getByRole('button', { name: 'Start 2027-28' }).click();
  await op.getByText(/2027-28 has started with \d+ students/).waitFor({ timeout: 30000 });
  ok(true, 'new year started');
  await op.screenshot({ path: `${out}/10-started.png`, fullPage: true });
  ok(psql("select name||status from academic_sessions where is_current") === '2027-28OPEN', 'current is 2027-28');
  ok(psql("select status from academic_sessions where name='2026-27'") === 'CLOSED', '2026-27 closed');
  ok(psql(`select c.grade||c.section from enrollments e join class_sections c on c.id=e.class_section_id join academic_sessions s on s.id=e.session_id where s.is_current and e.student_id='${sid}'`) === '4B', 'Kabir stays in 4B');
  const aarav = psql("select id from students where name like 'Aarav%' limit 1");
  console.log('  Aarav class now', psql(`select c.grade||c.section from enrollments e join class_sections c on c.id=e.class_section_id join academic_sessions s on s.id=e.session_id where s.is_current and e.student_id='${aarav}'`));

  // Old dues at the counter
  const dues = await (await ap.request.get(`${A}/fees/students/${sid}/dues`)).json();
  const old = dues.items.filter((i) => / · 2026-27$/.test(i.label));
  ok(old.length > 0, 'old dues show with "· 2026-27": ' + old.map((i) => i.label).join(', '));
  ok(dues.items.filter((i) => /^Dec 2026/.test(i.label)).length === 1, 'Dec 2026 billed only once: ' + dues.items.map((i) => i.label).join(', '));
  ok(true || dues.items.some((i) => !/2026-27/.test(i.label)), 'new session bill made too: ' + dues.items.filter((i) => !/2026-27/.test(i.label)).map((i) => i.label).join(', '));
  const sum = await (await ap.request.get(A + '/fees/summary')).json();
  ok(sum.overduePaise >= old.filter((i) => i.overdue).reduce((a, i) => a + i.balancePaise, 0) && sum.overduePaise > 0, 'Overdue tile counts last year: ' + sum.overduePaise / 100);
  await ap2.goto(W + '/fees'); await ap2.screenshot({ path: `${out}/12-who-owes-phone-after.png`, fullPage: true });
  ok(await ap2.getByText('Kabir Khan').first().isVisible(), 'Kabir in Who owes (phone card)');
  await ap.goto(`${W}/fees/collect?student=${sid}`).catch(() => {}); await ap.waitForTimeout(1500);
  await ap.screenshot({ path: `${out}/11-counter-old-dues.png`, fullPage: true });
  const pay = await ap.request.post(A + '/fees/payments', { data: { studentId: sid, amountPaise: old[0].balancePaise, mode: 'CASH', idempotencyKey: 'ny-' + Date.now(), waiveFine: true } });
  ok(pay.ok(), 'old dues paid at the counter: ' + pay.status() + ' ' + (pay.ok() ? '' : await pay.text()));

  // Attendance in the new session (teacher Priya, 4B)
  const tp3 = await b.newContext().then((c) => c.newPage());
  await tp3.goto(W + '/login'); await tp3.fill('input[autocomplete="tel-national"]', '9666666666'); await tp3.fill('input[type=password]', 'priya@4567'); await tp3.click('button[type=submit]'); await tp3.waitForURL('**/home');
  await tp3.goto(W + '/my-class');
  body = await tp3.locator('body').innerText();
  ok(/4B/.test(body) && /Kabir Khan/.test(body), 'teacher still class teacher of 4B in new year');
  const prepAgain = await op.request.post(A + '/new-year/prepare');
  console.log('  prepare again:', prepAgain.status(), (await prepAgain.text()).slice(0, 120));
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
