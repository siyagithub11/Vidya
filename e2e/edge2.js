const { request } = require('playwright');
const { execSync } = require('child_process');
const DB = process.argv[2], B = 'http://localhost:3000/api';
let fails = 0, passes = 0;
const ok = (c, m, e = '') => { if (c) passes++; else { fails++; console.log('FAIL ' + m + (e !== '' ? '  → ' + e : '')); } };
const q = (s) => execSync(`su postgres -c "psql -At -d ${DB} -c \\"${s}\\""`).toString().trim();
const login = async (phone) => { const r = await request.newContext({ baseURL: 'http://localhost:3000' }); await r.post('/api/auth/login', { data: { phone, password: 'vidya@123' } }); return r; };
const j = async (r) => { try { return await r.json(); } catch { return {}; } };
(async () => {
  const adm = await login('9888888888'), acc = await login('9777777777');
  await adm.post(B + '/fees/bills/generate', { data: {} });
  const ids = q("select distinct student_id from invoices where status in ('DUE','PARTLY_PAID')").split('\n').filter(Boolean);
  const res = await Promise.all(ids.map((id, i) => (i % 2 ? acc : adm).post(B + '/fees/payments', { data: { studentId: id, amountPaise: 10000, mode: 'CASH', idempotencyKey: 'par' + i + Date.now(), waiveFine: false } })));
  const bodies = await Promise.all(res.map(j));
  ok(res.every((r) => r.ok()), `${ids.length} receipts at the same moment all saved`, res.map((r) => r.status()).join(','));
  const nos = bodies.map((b) => b.receiptNo).sort();
  ok(new Set(nos).size === nos.length, 'receipt numbers all different', nos.join(' '));
  const nums = q("select receipt_no from payments order by receipt_no").split('\n').map((x) => Number(x.match(/(\d+)$/)?.[1]));
  ok(nums.every((n, i) => i === 0 || n === nums[i - 1] + 1), 'receipt numbers have no gaps', nums.join(','));
  // admissions: admit twice at once
  const cls = q("select c.id from class_sections c join academic_sessions s on s.id=c.session_id where s.is_current and grade='3' limit 1") || q("select c.id from class_sections c join academic_sessions s on s.id=c.session_id where s.is_current limit 1");
  const grade = q(`select grade from class_sections where id='${cls}'`);
  const a = await j(await adm.post(B + '/admissions', { data: { childName: 'Twice Admit', dob: '2018-05-05', gender: 'MALE', address: 'Some street', grade, guardianName: 'Parent X', phone: '9810000111', status: 'FORM' } }));
  const aid = a.id ?? a.admission?.id;
  ok(!!aid, 'enquiry made', JSON.stringify(a).slice(0, 80));
  const [x1, x2] = await Promise.all([adm.post(`${B}/admissions/${aid}/admit`, { data: { classSectionId: cls } }), adm.post(`${B}/admissions/${aid}/admit`, { data: { classSectionId: cls } })]);
  console.log('  admit', await x1.text(), await x2.text()); ok([x1.status(), x2.status()].filter((s) => s < 300).length === 1, 'admit pressed twice at once makes ONE student', `${x1.status()} ${x2.status()}`);
  ok(q("select count(*) from students where name='Twice Admit'") === '1', 'only one student row');
  // import undo
  const imp = await adm.post(B + '/students/import', { data: { rows: [{ name: 'Imp One', class: grade, section: q(`select section from class_sections where id='${cls}'`), dob: '05/07/2017', guardianPhone: '9810000222', guardianName: 'Imp Parent' }] } });
  const ib = await j(imp); ok(imp.ok(), 'import one row', imp.status() + JSON.stringify(ib).slice(0, 80));
  const batch = q("select id from import_batches order by created_at desc limit 1");
  const u1 = await adm.post(`${B}/students/imports/${batch}/undo`, { data: {} }); ok(u1.ok(), 'undo import', u1.status());
  const u2 = await adm.post(`${B}/students/imports/${batch}/undo`, { data: {} }); ok(u2.status() >= 400, 'undo twice refused', u2.status());
  ok(q("select count(*) from students where name='Imp One'") === '0', 'imported student removed');
  console.log(`\nPASS ${passes}  FAIL ${fails}`);
})().catch((e) => { console.error(e); process.exit(1); });
