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

export const closing = {
  title: 'Get in touch',
  /** Extra footer links, for example { label: 'LinkedIn', href: 'https://...' }. Placeholders have no href and are not clickable. */
  links: [
    { label: 'LinkedIn (add link)' },
    { label: 'Resume (add link)' },
  ] as { label: string; href?: string }[],
};
