import './display.css';

/**
 * Display lettering after the DUNE (2021) title, which turns one shape to make
 * every letter. Here one letter gets that treatment: an A is a V turned over.
 * The text underneath stays a real "A", so it copies, indexes and falls back
 * correctly. Give the parent an aria-label: some screen readers would otherwise
 * read a word split across elements in pieces.
 */
export function Display({ children }: { children: string }) {
  // One wrapper, so the spaces survive inside a flex parent.
  return <span>{children.split(' ').map((word, w) => (
    <span key={w}>
      {w > 0 && ' '}
      <span className="word">{word.split(/(a)/i).map((part, i) => (/^a$/i.test(part) ? <span key={i} className="turned">{part}</span> : part))}</span>
    </span>
  ))}</span>;
}
