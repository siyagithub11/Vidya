// The school's public website: what the owner can change, and sensible starting text.
// Stored as JSON on School.website. Images are ids of SiteImage rows (or null = no photo yet).

export const SITE_THEMES = {
  teal: { label: 'Teal', brand: '#0F5E63', hover: '#0B4A4E', soft: '#E2EFEE', deep: '#0A3D40' },
  navy: { label: 'Navy blue', brand: '#1F3F78', hover: '#18325F', soft: '#E4EAF5', deep: '#13274A' },
  maroon: { label: 'Maroon', brand: '#7C1F2E', hover: '#631825', soft: '#F5E4E7', deep: '#4A121B' },
  green: { label: 'Green', brand: '#1E5E3B', hover: '#174A2E', soft: '#E3F0E8', deep: '#11371F' },
  purple: { label: 'Purple', brand: '#5A2D7A', hover: '#472361', soft: '#EEE6F4', deep: '#331947' },
  brown: { label: 'Brown', brand: '#7A4A12', hover: '#613A0E', soft: '#F4EADD', deep: '#45290A' },
} as const;
export type SiteTheme = keyof typeof SITE_THEMES;

export const SITE_ICONS = ['book', 'lab', 'computer', 'sports', 'bus', 'music', 'art', 'library', 'shield', 'star', 'heart', 'globe'] as const;
export type SiteIcon = (typeof SITE_ICONS)[number];

export interface SiteContent {
  theme: SiteTheme;
  logo: string | null;
  tagline: string;
  intro: string;
  heroImage: string | null;
  established: string;
  stats: { value: string; label: string }[];
  highlights: { icon: SiteIcon; title: string; text: string }[];
  principal: { name: string; role: string; message: string; photo: string | null };
  about: { story: string; vision: string; mission: string; image: string | null };
  facilities: { title: string; text: string; image: string | null }[];
  achievements: { year: string; title: string; text: string }[];
  admissions: { open: boolean; session: string; classes: string; note: string; steps: string[]; documents: string[]; showFees: boolean };
  notices: { id: string; date: string; title: string; body: string; important: boolean }[];
  gallery: { image: string; caption: string }[];
  contact: { phone: string; phone2: string; email: string; whatsapp: string; address: string; mapLink: string; timings: string };
  social: { facebook: string; instagram: string; youtube: string };
}

export interface SiteSchool {
  name: string;
  city: string | null;
  state: string | null;
  board: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
  pincode: string | null;
  udise: string | null;
}

/** Starting text for a school that has not written its own yet. Uses what the school already gave Vidya. */
export function defaultSite(s: SiteSchool, sessionName?: string): SiteContent {
  const place = [s.city, s.state].filter(Boolean).join(', ');
  const board = s.board ? `${s.board}-affiliated` : 'English-medium';
  return {
    theme: 'teal',
    logo: null,
    tagline: 'Strong basics. Good values. Every child known by name.',
    intro: `${s.name} is a ${board} school${place ? ` in ${place}` : ''}. Small classes, caring teachers and regular contact with parents help every child grow with confidence.`,
    heroImage: null,
    established: '',
    stats: [], // empty: the site shows classes and board from Vidya's own data
    highlights: [
      { icon: 'book', title: 'Concept-first teaching', text: 'Children understand before they memorise. Regular class tests and remedial help for anyone who falls behind.' },
      { icon: 'shield', title: 'Safe campus', text: 'Staff at the gate during school hours and a careful check at pick-up time.' },
      { icon: 'computer', title: 'Computer lessons', text: 'Hands-on computer practice as part of the weekly timetable.' },
      { icon: 'sports', title: 'Sports and activities', text: 'Games, yoga, music and art, so every child finds something they love.' },
      { icon: 'heart', title: 'Parents stay informed', text: 'Attendance, fees and notices reach parents on time. Teachers are easy to meet.' },
      { icon: 'bus', title: 'School transport', text: 'Buses on fixed routes covering the main areas of the city.' },
    ],
    principal: {
      name: 'Principal',
      role: 'Principal',
      message: 'Every child can learn and every child deserves to be noticed. Our teachers know each student by name, work closely with parents, and celebrate effort as much as marks. We welcome you to visit the school and meet us.',
      photo: null,
    },
    about: {
      story: `${s.name} started with a simple idea: good schooling should be within reach of every family. Today we teach children from Nursery onwards with the same care.`,
      vision: 'Confident, kind and curious children who are ready for the world.',
      mission: 'Strong basics in every subject, good values, and a school where every child feels safe and known.',
      image: null,
    },
    facilities: [
      { title: 'Classrooms', text: 'Airy rooms with space for group work.', image: null },
      { title: 'Science and computer labs', text: 'Experiments and computer practice are part of the weekly timetable.', image: null },
      { title: 'Library', text: 'Story books in Hindi and English, magazines and a quiet reading corner.', image: null },
      { title: 'Playground', text: 'Open ground for games, assembly, yoga and sports day.', image: null },
    ],
    achievements: [],
    admissions: {
      open: true,
      session: sessionName ?? '',
      classes: 'Nursery to Class 10',
      note: 'Seats are limited in every class. Fill the enquiry form and the office will call you within one working day.',
      steps: ['Fill the enquiry form or visit the office', 'Visit the school and meet the teachers', 'Submit the admission form with documents', 'Pay the admission fees and get the admission number'],
      documents: ['Birth certificate', 'Aadhaar card of the child and a parent', 'Previous school TC and report card (Class 1 and above)', '4 passport-size photos'],
      showFees: false,
    },
    notices: [],
    gallery: [],
    contact: {
      phone: s.phone ?? '',
      phone2: '',
      email: s.email ?? '',
      whatsapp: s.phone ?? '',
      address: [s.address, s.city, s.state, s.pincode].filter(Boolean).join(', '),
      mapLink: '',
      timings: 'Mon–Sat, 8:00 am to 2:00 pm. Office till 3:00 pm.',
    },
    social: { facebook: '', instagram: '', youtube: '' },
  };
}

/** Saved JSON merged over the defaults, so a field added later never breaks an older school's site. */
export function siteContent(saved: unknown, s: SiteSchool, sessionName?: string): SiteContent {
  const d = defaultSite(s, sessionName);
  if (!saved || typeof saved !== 'object') return d;
  const o = saved as Partial<SiteContent>;
  return {
    ...d,
    ...o,
    theme: o.theme && o.theme in SITE_THEMES ? o.theme : d.theme,
    principal: { ...d.principal, ...(o.principal ?? {}) },
    about: { ...d.about, ...(o.about ?? {}) },
    admissions: { ...d.admissions, ...(o.admissions ?? {}), session: o.admissions?.session || d.admissions.session },
    contact: { ...d.contact, ...(o.contact ?? {}) },
    social: { ...d.social, ...(o.social ?? {}) },
  };
}

/** Every image id the content uses (to clean up photos nobody uses any more). */
export function siteImageIds(c: SiteContent): string[] {
  return [c.logo, c.heroImage, c.principal.photo, c.about.image, ...c.facilities.map((f) => f.image), ...c.gallery.map((g) => g.image)].filter(
    (x): x is string => !!x,
  );
}
