const { request } = require('playwright');
const { execSync } = require('child_process');
const DB = process.argv[2], B = 'http://localhost:3000/api';
let fails = 0, passes = 0;
const ok = (c, m, extra = '') => { if (c) passes++; else { fails++; console.log('FAIL ' + m + (extra !== '' ? '  → ' + extra : '')); } };
const q = (s) => execSync(`su postgres -c "psql -At -d ${DB} -c \\"${s}\\""`).toString().trim();
const login = async (phone, pw = 'vidya@123') => { const r = await request.newContext({ baseURL: 'http://localhost:3000' }); const x = await r.post('/api/auth/login', { data: { phone, password: pw } }); if (!x.ok()) throw new Error('login ' + phone); return r; };
const j = async (r) => { try { return await r.json(); } catch { return {}; } };
const today = () => new Date(Date.now() + 330 * 60000).toISOString().slice(0, 10);
(async () => {
  const own = await login('9999999999'), adm = await login('9888888888'), pri = await login('9666666666');
  const c4b = q("select c.id from class_sections c join academic_sessions s on s.id=c.session_id where s.is_current and grade='4' and section='B'");
  // Too early: year ends 31 Mar 2027
  let r = await own.post(B + '/new-year/start'); ok(r.status() === 400, 'start before preparing refused', r.status());
  r = await own.get(`${B}/new-year/classes/${c4b}`); ok(r.status() === 400, 'plan before preparing refused', r.status());
  r = await own.post(B + '/new-year/prepare'); ok(r.ok(), 'prepare');
  r = await own.post(B + '/new-year/prepare'); ok(r.status() === 409, 'prepare twice refused', r.status());
  const ov = await j(await own.get(B + '/new-year'));
  for (const c of ov.classes.filter((c) => c.students > 0)) { const p = await j(await own.get(`${B}/new-year/classes/${c.id}`)); await own.put(`${B}/new-year/classes/${c.id}`, { data: { rows: p.rows.map((x) => ({ studentId: x.id, to: x.to })) } }); }
  r = await own.post(B + '/new-year/start'); ok(r.status() === 400 && /on or after/.test((await j(r)).message), 'start too early refused (year ends 31 Mar)', r.status());
  // Bad plan input
  const p4 = await j(await own.get(`${B}/new-year/classes/${c4b}`));
  r = await own.put(`${B}/new-year/classes/${c4b}`, { data: { rows: p4.rows.map((x) => ({ studentId: x.id, to: c4b })) } }); ok(r.status() === 400, 'plan to an OLD-year class refused', r.status());
  r = await own.put(`${B}/new-year/classes/${c4b}`, { data: { rows: p4.rows.slice(1).map((x) => ({ studentId: x.id, to: x.to })) } }); ok(r.status() === 409, 'plan missing a student refused', r.status());
  const otherKid = q(`select e.student_id from enrollments e join class_sections c on c.id=e.class_section_id join academic_sessions s on s.id=e.session_id where s.is_current and c.id<>'${c4b}' limit 1`);
  r = await own.put(`${B}/new-year/classes/${c4b}`, { data: { rows: [...p4.rows.map((x) => ({ studentId: x.id, to: x.to })), { studentId: otherKid, to: p4.rows[0].to }] } }); ok(r.status() >= 400, 'plan with a student of another class refused', r.status());
  // New student joins 4B AFTER its plan was saved
  r = await adm.post(B + '/students', { data: { name: 'Late Joiner', classSectionId: c4b, guardianPhone: '9810000099' } }); ok(r.ok(), 'new student added after planning', r.status());
  const ov2 = await j(await own.get(B + '/new-year'));
  const row4 = ov2.classes.find((c) => c.id === c4b);
  ok(!row4.saved || row4.placed < row4.students, '4B shows as needing a look again after a new student joined', JSON.stringify(row4));
  // A planned student leaves before start
  const leaver = p4.rows[1].id;
  r = await adm.post(`${B}/students/${leaver}/leave`, { data: { leftOn: today(), reason: 'Family moved away', conduct: 'Good', issueTc: false } }); ok(r.ok(), 'planned student leaves before start', r.status());
  // move end date so start is allowed
  q("update academic_sessions set ends_on=current_date - 1 where is_current");
  q("update academic_sessions set starts_on=current_date + 1, ends_on=current_date + 365 where name='2027-28'");
  r = await own.post(B + '/new-year/start'); ok(r.status() === 400, 'start the day before the new session refused', r.status());
  q("update academic_sessions set starts_on=current_date + 1 where name='2027-28'");
  q("update academic_sessions set starts_on=current_date where name='2027-28'");
  r = await own.post(B + '/new-year/start'); const rb = await j(r);
  ok(r.status() === 400 && /4B/.test(rb.message ?? ''), 'start refused until 4B is planned again (late joiner)', r.status() + ' ' + rb.message);
  const p4b = await j(await own.get(`${B}/new-year/classes/${c4b}`));
  const lj = p4b.rows.find((x) => x.name === 'Late Joiner');
  ok(lj && !p4b.rows.some((x) => x.id === leaver), 'plan page: late joiner in, leaver out');
  ok(lj && lj.to === p4b.suggestedId, 'late joiner defaults to the next class, not "not coming back"', lj?.to);
  ok(p4b.saved === false, 'plan page says 4B is not fully planned');
  await own.put(`${B}/new-year/classes/${c4b}`, { data: { rows: p4b.rows.map((x) => ({ studentId: x.id, to: x.to })) } });
  q("update academic_sessions set starts_on=current_date + 1 where name='2027-28'");
  r = await own.post(B + '/new-year/start'); ok(r.status() === 400 && /on or after/.test((await j(r)).message ?? ''), 'all planned, but a day early: refused', r.status());
  q("update academic_sessions set starts_on=current_date where name='2027-28'");
  // teacher / accountant cannot start
  ok((await pri.post(B + '/new-year/start')).status() === 403, 'teacher cannot start');
  const [s1, s2] = await Promise.all([own.post(B + '/new-year/start'), adm.post(B + '/new-year/start')]);
  ok([s1.status(), s2.status()].filter((x) => x === 200).length === 1, 'two people press Start at once: only one works', `${s1.status()} ${s2.status()}`);
  ok(q('select count(*) from academic_sessions where is_current') === '1', 'exactly one current session');
  ok(q(`select count(*) from enrollments e join academic_sessions s on s.id=e.session_id where s.is_current and e.student_id='${leaver}'`) === '0', 'leaver not in the new year');
  ok(q("select count(*) from enrollments e join academic_sessions s on s.id=e.session_id join students st on st.id=e.student_id where s.is_current and st.name='Late Joiner'") === '1', 'late joiner is in the new year');
  // old year is read-only
  const oldDay = '2026-12-01';
  const old4b = c4b;
  r = await adm.put(`${B}/attendance/classes/${old4b}`, { data: { date: oldDay, version: null, marks: [] } }); ok(r.status() >= 400, 'old-year class attendance cannot be changed', r.status());
  r = await adm.post(B + '/students', { data: { name: 'Into Old Class', classSectionId: old4b } }); ok(r.status() >= 400, 'cannot add a student to an old-year class', r.status());
  // new year works
  ok((await pri.get(`${B}/attendance/classes/${q("select c.id from class_sections c join academic_sessions s on s.id=c.session_id where s.is_current and grade='4' and section='B'")}?date=${today()}`)).ok(), 'Priya can still open 4B in the new year');
  const n4b = q("select c.id from class_sections c join academic_sessions s on s.id=c.session_id where s.is_current and grade='5' and section='B'");
  const pri5 = adm;
  const rosR = await pri5.get(`${B}/attendance/classes/${n4b}?date=${today()}`); const ros = await j(rosR); if (!rosR.ok()) console.log('  roster', rosR.status(), JSON.stringify(ros));
  ok(ros.rows?.length > 0, '5B (old 4B students) has its students in the new year', ros.rows?.length);
  r = await pri5.put(`${B}/attendance/classes/${n4b}`, { data: { date: today(), version: ros.day?.version ?? null, marks: ros.rows.map((x) => ({ enrollmentId: x.enrollmentId, status: 'PRESENT' })) } }); ok(r.ok(), 'attendance in the new year', r.status());
  r = await adm.post(B + '/fees/bills/generate', { data: {} }); ok(r.ok(), 'make bills in the new year', r.status());
  ok(q("select count(*) from (select student_id, period from invoices where period not like 'fine-%' group by 1,2 having count(*)>1) x") === '0', 'no month billed twice across years');
  r = await own.post(B + '/new-year/start'); ok(r.status() === 400, 'start again with nothing prepared refused', r.status());
  console.log(`\nPASS ${passes}  FAIL ${fails}`);
})().catch((e) => { console.error(e); process.exit(1); });
