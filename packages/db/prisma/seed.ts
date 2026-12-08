// Demo data so the app is usable on first run.
// Run: pnpm db:seed   (safe to run twice: it stops if the demo school already exists)
import { PrismaClient, Role, FeeFrequency } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();
const DEMO_PASSWORD = 'vidya@123';

async function main() {
  const existing = await prisma.school.findFirst({ where: { name: 'Demo Public School' } });
  if (existing) {
    console.log('Demo school already exists. Nothing to do.');
    return;
  }

  const school = await prisma.school.create({
    data: {
      name: 'Demo Public School',
      board: 'CBSE',
      phone: '9999999999',
      city: 'Lucknow',
      state: 'Uttar Pradesh',
      setupDone: true,
    },
  });
  const s = school.id;

  const session = await prisma.academicSession.create({
    data: {
      schoolId: s,
      name: '2026-27',
      startsOn: new Date('2026-04-01'),
      endsOn: new Date('2027-03-31'),
      isCurrent: true,
    },
  });
  const lastYear = await prisma.academicSession.create({
    data: {
      schoolId: s,
      name: '2025-26',
      startsOn: new Date('2025-04-01'),
      endsOn: new Date('2026-03-31'),
      status: 'CLOSED',
    },
  });

  const hash = await bcrypt.hash(DEMO_PASSWORD, 10);
  const people: [string, string, Role][] = [
    ['Rajesh Agarwal', '9999999999', Role.OWNER],
    ['Sunita Rao', '9888888888', Role.ADMIN],
    ['Vikas Jain', '9777777777', Role.ACCOUNTANT],
    ['Priya Verma', '9666666666', Role.TEACHER],
    ['Meena Gupta', '9555555555', Role.TEACHER],
  ];
  const users: Record<string, string> = {};
  for (const [name, phone, role] of people) {
    const u = await prisma.user.create({ data: { schoolId: s, name, phone, role, passwordHash: hash } });
    users[name] = u.id;
  }

  const grades = ['Nursery', 'LKG', 'UKG', '1', '2', '3', '4', '5', '6', '7', '8', '9', '10'];
  const classIds: Record<string, string> = {};
  let order = 0;
  for (const g of grades) {
    for (const sec of ['A', 'B']) {
      const c = await prisma.classSection.create({
        data: {
          schoolId: s,
          sessionId: session.id,
          grade: g,
          section: sec,
          sortOrder: order++,
          classTeacherId: g === '4' && sec === 'B' ? users['Priya Verma'] : g === '8' && sec === 'B' ? users['Meena Gupta'] : null,
        },
      });
      classIds[g + sec] = c.id;
    }
  }

  // Last year's classes (closed session), so student history has more than one year.
  const lastClassIds: Record<string, string> = {};
  order = 0;
  for (const g of grades) {
    for (const sec of ['A', 'B']) {
      const c = await prisma.classSection.create({ data: { schoolId: s, sessionId: lastYear.id, grade: g, section: sec, sortOrder: order++ } });
      lastClassIds[g + sec] = c.id;
    }
  }

  // Fee structure (sample amounts, like the design): per band of classes.
  const band = (g: string) => (['Nursery', 'LKG', 'UKG'].includes(g) ? 0 : Number(g) <= 5 ? 1 : Number(g) <= 10 ? 2 : 3);
  const headDefs: { name: string; frequency: FeeFrequency; isTuition?: boolean; transportOnly?: boolean; rupees: number[] }[] = [
    { name: 'Tuition', frequency: FeeFrequency.MONTHLY, isTuition: true, rupees: [3500, 4000, 4500, 5200] },
    { name: 'Admission', frequency: FeeFrequency.ONE_TIME, rupees: [10000, 10000, 10000, 10000] },
    { name: 'Annual charges', frequency: FeeFrequency.ANNUAL, rupees: [6000, 7500, 8500, 9500] },
    { name: 'Exam fee', frequency: FeeFrequency.QUARTERLY, rupees: [0, 800, 1000, 1200] },
    { name: 'Transport', frequency: FeeFrequency.MONTHLY, transportOnly: true, rupees: [1200, 1200, 1200, 1200] },
  ];
  for (const [i, h] of headDefs.entries()) {
    const head = await prisma.feeHead.create({
      data: { schoolId: s, name: h.name, frequency: h.frequency, isTuition: !!h.isTuition, transportOnly: !!h.transportOnly, sortOrder: i + 1 },
    });
    for (const g of grades) {
      await prisma.feeRule.create({
        data: { schoolId: s, sessionId: session.id, feeHeadId: head.id, grade: g, amountPaise: h.rupees[band(g)] * 100, dueDay: 10 },
      });
    }
  }
  await prisma.school.update({
    where: { id: s },
    data: { lateFinePerWeekPaise: 15000, lateFineMaxPaise: 60000, siblingDiscountPct: 10 },
  });

  await prisma.receiptSeries.create({ data: { schoolId: s, sessionId: session.id } });

  const students: [string, string, string, string, string, boolean][] = [
    ['Aarav Sharma', '8B', 'Ramesh Sharma', '9810000001', 'MALE', false],
    ['Aadhya Verma', '4B', 'Rakesh Verma', '9810000002', 'FEMALE', false],
    ['Advik Gupta', '4B', 'Alok Gupta', '9810000003', 'MALE', false],
    ['Ananya Singh', '6A', 'Manoj Singh', '9810000004', 'FEMALE', false],
    ['Arjun Yadav', '9A', 'Ramesh Yadav', '9810000005', 'MALE', false],
    ['Avni Mishra', '2A', 'Pankaj Mishra', '9810000006', 'FEMALE', false],
    ['Kabir Khan', '4B', 'Salim Khan', '9810000007', 'MALE', false],
    ['Diya Patel', 'UKGA', 'Kiran Patel', '9810000008', 'FEMALE', true],
    ['Anaya Sharma', 'NurseryB', 'Ramesh Sharma', '9810000001', 'FEMALE', false],
  ];
  let adm = 1001;
  const enrolled: { name: string; studentId: string; enrollmentId: string; cls: string }[] = [];
  for (const [name, cls, guardianName, guardianPhone, gender, rte] of students) {
    const st = await prisma.student.create({
      data: {
        schoolId: s,
        admissionNo: String(adm++),
        name,
        guardianName,
        guardianPhone,
        gender: gender as 'MALE' | 'FEMALE',
        // Sample birthdays: age fits the class (Class 8 → born 2012).
        dob: new Date(Date.UTC(2026 - (grades.indexOf(cls.slice(0, -1)) + 3), (adm * 5) % 12, 1 + ((adm * 7) % 27))),
        rte,
        transport: ['Aarav Sharma', 'Kabir Khan', 'Diya Patel'].includes(name),
        admittedOn: new Date(cls.startsWith('Nursery') ? '2026-04-01' : cls.startsWith('UKG') ? '2025-04-01' : '2019-04-01'),
      },
    });
    const en = await prisma.enrollment.create({
      data: { schoolId: s, studentId: st.id, sessionId: session.id, classSectionId: classIds[cls] },
    });
    enrolled.push({ name, studentId: st.id, enrollmentId: en.id, cls });
    // Same section, one grade lower, last year (Nursery joined this year).
    const grade = cls.slice(0, -1), sec = cls.slice(-1);
    const gi = grades.indexOf(grade);
    if (gi > 0) {
      await prisma.enrollment.create({
        data: { schoolId: s, studentId: st.id, sessionId: lastYear.id, classSectionId: lastClassIds[grades[gi - 1] + sec] },
      });
    }
  }

  // Admissions in progress: one of each step, and one enquiry nobody has called for 3 days.
  const ownerId = Object.values(users)[0];
  const daysAgo = (n: number) => new Date(Date.now() - n * 86400000);
  const today = new Date(new Date(Date.now() + 330 * 60000).toISOString().slice(0, 10) + 'T00:00:00Z');
  const admissions: { childName: string; grade: string; phone: string; guardianName: string; status: 'ENQUIRY' | 'VISIT' | 'FORM'; touched: number; dob?: string; visitOn?: Date; rte?: boolean; source: string; documents?: object }[] = [
    { childName: 'Zara Qureshi', grade: 'Nursery', phone: '9810000011', guardianName: 'Imran Qureshi', status: 'FORM', touched: 0, dob: '2023-02-14', source: 'Walk-in', documents: { birth: true, photo: true } },
    { childName: 'Vihaan Joshi', grade: '1', phone: '9810000012', guardianName: 'Amit Joshi', status: 'VISIT', touched: 1, visitOn: today, source: 'Referral' },
    { childName: 'Ishita Bansal', grade: '6', phone: '9810000013', guardianName: 'Sanjay Bansal', status: 'ENQUIRY', touched: 0, source: 'Phone call' },
    { childName: 'Reyansh Malik', grade: 'LKG', phone: '9810000014', guardianName: 'Farhan Malik', status: 'ENQUIRY', touched: 3, source: 'Website' },
    { childName: 'Myra Sharma', grade: 'Nursery', phone: '9810000001', guardianName: 'Ramesh Sharma', status: 'ENQUIRY', touched: 1, source: 'Walk-in' },
  ];
  for (const a of admissions) {
    await prisma.admission.create({
      data: {
        schoolId: s, sessionId: session.id, createdById: ownerId, childName: a.childName, grade: a.grade, phone: a.phone, guardianName: a.guardianName,
        status: a.status, source: a.source, dob: a.dob ? new Date(a.dob) : null, visitOn: a.visitOn ?? null, rte: a.rte ?? false,
        documents: a.documents ?? {}, createdAt: daysAgo(a.touched), touchedAt: daysAgo(a.touched),
      },
    });
  }

  // Holidays this session, and attendance for the last 8 school days (today is left for the teacher).
  const holidays: [string, string][] = [['2026-08-15', 'Independence Day'], ['2026-10-02', 'Gandhi Jayanti'], ['2026-11-24', 'Guru Nanak Jayanti'], ['2026-12-25', 'Christmas'], ['2027-01-26', 'Republic Day']];
  for (const [date, name] of holidays) {
    await prisma.holiday.create({ data: { schoolId: s, sessionId: session.id, date: new Date(date + 'T00:00:00Z'), name, createdById: users['Sunita Rao'] } });
  }
  const schoolDays: Date[] = [];
  for (let d = new Date(today.getTime() - 86400000); schoolDays.length < 8 && d >= session.startsOn; d = new Date(d.getTime() - 86400000)) {
    if (d.getUTCDay() !== 0 && !holidays.some(([h]) => h === d.toISOString().slice(0, 10))) schoolDays.push(d);
  }
  type St = 'PRESENT' | 'ABSENT' | 'LATE' | 'LEAVE';
  const statusOn = (name: string, i: number): St => {
    // i = 0 is the latest school day.
    if (name === 'Kabir Khan' && i < 3) return 'ABSENT'; // 3 days, no note → "Call parent"
    if (name === 'Arjun Yadav' && i < 3) return 'LEAVE'; // fever, parent informed
    if (name === 'Advik Gupta' && i === 1) return 'LATE';
    if (name === 'Avni Mishra' && i === 5) return 'ABSENT';
    return 'PRESENT';
  };
  const byClass = new Map<string, typeof enrolled>();
  for (const e of enrolled) byClass.set(e.cls, [...(byClass.get(e.cls) ?? []), e]);
  for (const [i, date] of schoolDays.entries()) {
    for (const [cls, kids] of byClass) {
      const marks = kids.map((k) => ({ ...k, status: statusOn(k.name, i) }));
      const present = marks.filter((m) => m.status === 'PRESENT' || m.status === 'LATE').length;
      await prisma.attendanceDay.create({
        data: {
          schoolId: s, sessionId: session.id, classSectionId: classIds[cls], date,
          presentCount: present, absentCount: marks.length - present,
          lateCount: marks.filter((m) => m.status === 'LATE').length, leaveCount: marks.filter((m) => m.status === 'LEAVE').length,
          markedById: cls === '4B' ? users['Priya Verma'] : cls === '8B' ? users['Meena Gupta'] : users['Sunita Rao'],
          markedAt: new Date(date.getTime() + (3 * 60 + 40) * 60000), // 9:10 AM India time
          marks: { create: marks.map((m) => ({ schoolId: s, enrollmentId: m.enrollmentId, studentId: m.studentId, date, status: m.status })) },
        },
      });
    }
  }

  await prisma.auditLog.create({
    data: { schoolId: s, action: 'school.seed', entity: 'School', entityId: s, summary: 'Demo data created' },
  });

  console.log('Seeded "Demo Public School".');
  console.log('Log in with phone 9999999999 (Owner) and password ' + DEMO_PASSWORD);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
