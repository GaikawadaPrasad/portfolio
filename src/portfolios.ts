export interface PortfolioEdition {
  id: '1' | '2' | '3';
  number: string;
  label: string;
  title: string;
  description: string;
  shortPath: string;
  directUrl: string;
  previewSrc: string;
  underlaySrc: string;
  accentHex: number;
}

const asset = (p: string) => `${import.meta.env.BASE_URL}${p.replace(/^\/+/, '')}`;

export const PORTFOLIOS: PortfolioEdition[] = [
  {
    id: '1',
    number: '01',
    label: 'MAIN',
    title: 'Prasad Portfolio',
    description: 'Primary monospace developer site at /prasad-portfolio/.',
    shortPath: './1/',
    directUrl: 'https://gaikawadaprasad.github.io/prasad-portfolio/',
    previewSrc: asset('previews/p1.png'),
    underlaySrc: asset('previews/p2.png'),
    accentHex: 0xffffff,
  },
  {
    id: '2',
    number: '02',
    label: 'CLI',
    title: 'Terminal Portfolio',
    description: 'Interactive command-line edition at /terminal-portfolio/.',
    shortPath: './2/',
    directUrl: 'https://gaikawadaprasad.github.io/terminal-portfolio/',
    previewSrc: asset('previews/p2.png'),
    underlaySrc: asset('previews/p3.png'),
    accentHex: 0x34d399,
  },
  {
    id: '3',
    number: '03',
    label: '3D WEBGL',
    title: 'Updated 3D Showcase',
    description: 'Interactive Three.js & curated systems at /updated-porfolio/.',
    shortPath: './3/',
    directUrl: 'https://gaikawadaprasad.github.io/updated-porfolio/',
    previewSrc: asset('previews/p3.png'),
    underlaySrc: asset('previews/p1.png'),
    accentHex: 0xf0ad54,
  },
];
