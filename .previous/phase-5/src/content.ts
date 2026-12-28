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

export const waggleSays = {
  'Look around': 'Waggle is looking around',
  Think: 'Waggle has a thought',
  Sketch: 'Waggle is sketching it',
  Laptop: 'Waggle is building it',
  Turn: 'Waggle is pleased with it',
} as const;

export type Preview = {
  /** A file in the `public/work` folder, for example '/work/iga.png'. */
  src: string;
  /** What the screenshot shows, for people who cannot see it. */
  alt: string;
  /** 'cover' fills the frame and crops. 'contain' shows all of it: use this for phone screens. */
  fit?: 'cover' | 'contain';
  /** Which part survives the crop. Product screens usually start top left. */
  focus?: string;
};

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
      preview: null,
    },
    {
      title: 'UEM',
      name: 'Unified Endpoint Management',
      category: 'Cybersecurity and endpoint management',
      description: 'A product for managing and securing devices and endpoints.',
      preview: null,
    },
    {
      title: 'Trading',
      name: 'Trading application',
      category: 'Financial product',
      description: 'A product built around financial data, information hierarchy and interaction design.',
      preview: null,
    },
  ],
};

export const closing = { title: 'Get in touch' };
