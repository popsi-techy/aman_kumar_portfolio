/** Everything written on the site. Replace the placeholders here; nothing else needs to change. */
export const person = {
  name: 'Your Name', // placeholder
  email: 'you@example.com', // placeholder
};

export const intro = {
  /** Read together as one sentence: "Your Name designs interfaces for access, devices and markets." */
  lead: 'designs interfaces for',
  display: ['Access,', 'devices', '& markets'],
  about: 'The work here covers three products: identity governance, endpoint management and a trading application. In each one, people make decisions from a lot of information.',
  action: 'See the work',
};

export type Preview = {
  /** A file in the `public/work` folder, for example '/work/iga.png'. */
  src: string;
  /** What the screenshot shows, for people who cannot see it. */
  alt: string;
  /** 'cover' fills the frame and crops. 'contain' shows all of it: use this for phone screens. */
  fit?: 'cover' | 'contain';
  /** Shown on the card. Remove it once the image is a real screenshot. */
  note?: string;
  /** Which part survives the crop. Product screens usually start top left. */
  focus?: string;
};

const mockup = 'Illustrative mockup, sample data';

export type Project = {
  title: string;
  name: string;
  category: string;
  description: string;
  /** null shows a labelled placeholder until there is a real screenshot. */
  preview: Preview | null;
};

/** The first project gets the large card. */
export const work: { title: string; projects: [Project, Project, Project] } = {
  title: 'Selected work',
  projects: [
    {
      title: 'IGA',
      name: 'Identity Governance and Administration',
      category: 'Enterprise cybersecurity',
      description: 'A product for governing identities and managing who has access to what, with a focus on enterprise UX.',
      preview: { src: '/work/iga-mockup.webp', alt: 'Mockup of an access review: a list of people and their access, with a panel explaining why one person has it.', note: mockup },
    },
    {
      title: 'UEM',
      name: 'Unified Endpoint Management',
      category: 'Cybersecurity and endpoint management',
      description: 'A product for managing and securing devices and endpoints.',
      preview: { src: '/work/uem-mockup.webp', alt: 'Mockup of a device list with a bar showing how many devices meet policy.', note: mockup },
    },
    {
      title: 'Trading',
      name: 'Trading application',
      category: 'Financial product',
      description: 'A product built around financial data, information hierarchy and interaction design.',
      preview: { src: '/work/trading-mockup.webp', alt: 'Mockup of a dark trading screen with a price chart, an order book and an order form.', note: mockup },
    },
  ],
};

export type Role = {
  title: string;
  /** Two neighbouring roles with the same company hang as joined cells. */
  company: string;
  kind: string;
  from: string;
  to: string;
  points: string[];
  /** Which shelf to show: a sketchbook, a laptop, or a monitor. */
  shelf: 'intern' | 'fulltime' | 'now';
};

/** Newest first. All of it is made up: replace every line, then delete `note`. */
export const experience: { title: string; note?: string; roles: Role[] } = {
  title: 'Experience',
  note: 'Sample details, to be replaced',
  roles: [
    {
      title: 'Product Designer', company: 'Company Two', kind: 'Full time',
      from: 'Jan 2026', to: 'now', shelf: 'now',
      points: [
        'Leads design for one product area, from research to release.',
        'Works with engineers on a shared component library.',
      ],
    },
    {
      title: 'UI/UX Designer', company: 'Company One', kind: 'Full time, after the internship',
      from: 'Jan 2025', to: 'Dec 2025', shelf: 'fulltime',
      points: [
        'Took features from first sketch to developer handoff.',
        'Redesigned forms and tables used every day by administrators.',
      ],
    },
    {
      title: 'UI/UX Design Intern', company: 'Company One', kind: 'Internship',
      from: 'Jan 2024', to: 'Dec 2024', shelf: 'intern',
      points: [
        'Drew wireframes and prototypes for one product team.',
        'Took notes in user interviews and sorted the findings.',
      ],
    },
  ],
};

/** Made up as well: replace it, then delete `note`. */
export const education: { title: string; note?: string; degree: string; school: string; from: string; to: string; about: string } = {
  title: 'Education',
  note: 'Sample details, to be replaced',
  degree: 'Bachelor of Design, Interaction Design',
  school: 'University name, City',
  from: '2019', to: '2023',
  about: 'Final project: a sentence on what it was, who it was for and what you made.',
};

/** The full-screen journey through a robot bee's eyes. It shows the projects, roles and education above. */
export const immersive = {
  title: 'See it through Waggle’s eyes',
  about: 'Put on the helmet and fly. The work hangs in the sky, the jobs are down on the street, and the university is at the end of it.',
  action: 'Enter immersive experience',
  arrival: 'Waggle, suited up',
  hint: 'Scroll to fly.',
  farewell: 'That is the whole flight.',
};

export const closing = {
  title: 'Get in touch',
  /** Extra footer links, for example { label: 'LinkedIn', href: 'https://...' }. Placeholders have no href and are not clickable. */
  links: [
    { label: 'LinkedIn (add link)' },
    { label: 'Resume (add link)' },
  ] as { label: string; href?: string }[],
};
