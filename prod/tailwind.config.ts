import type { Config } from 'tailwindcss';

const c = (v: string) => `rgb(var(--${v}) / <alpha-value>)`;

/*
 * DESIGN_SYSTEM.md §3.10 verbatim. The only additions live in `extend.spacing`:
 * on-grid (multiple of 4px) sizes that the spec itself references by class
 * (`h-9` 36px rows/buttons §5.1/§7.2, `w-60` 240px legend §7.4, 280px select §9.1,
 * 56px mobile row §9.4, 72px sheet peek §7.6, 120px plate thumb §6.2, 240px index §10,
 * 360px hint §7.7, 480px tablet sheet §7.6).
 */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    // replace (not extend) so off-scale values are impossible
    spacing: {
      0: '0px', 0.5: '2px', 1: '4px', 2: '8px', 3: '12px', 4: '16px', 5: '20px',
      6: '24px', 8: '32px', 10: '40px', 11: '44px', 12: '48px', 16: '64px', 20: '80px',
      24: '96px', 32: '128px', px: '1px',
      nav: 'var(--nav-h)', sidebar: 'var(--sidebar-w)', drawer: 'var(--drawer-w)',
    },
    screens: { sm: '640px', md: '768px', lg: '1024px', xl: '1280px', '2xl': '1536px' },
    borderRadius: { none: '0', tag: '4px', control: '8px', card: '12px', panel: '16px', full: '9999px' },
    colors: {
      transparent: 'transparent', current: 'currentColor',
      canvas: c('canvas'), surface: c('surface'), raised: c('raised'), sunken: c('sunken'),
      ink: { 1: c('ink-1'), 2: c('ink-2'), 3: c('ink-3') },
      control: c('control-border'),
      accent: { DEFAULT: c('accent'), hover: c('accent-hover'), tint: c('accent-tint') },
      ochre: { DEFAULT: c('ochre'), ink: c('ochre-ink') },
      positive: c('positive'), negative: c('negative'),
      zone: { barat: c('zone-barat'), timur: c('zone-timur'), selatan: c('zone-selatan'), tengah: c('zone-tengah'), utara: c('zone-utara') },
      seq: { 1: c('seq-1'), 2: c('seq-2'), 3: c('seq-3'), 4: c('seq-4'), 5: c('seq-5') },
      chart: { neutral: c('chart-neutral'), grid: c('chart-grid') },
    },
    borderColor: ({ theme }) => ({
      DEFAULT: 'var(--hairline)', hairline: 'var(--hairline)', strong: 'var(--hairline-strong)',
      ...theme('colors'),
    }),
    fontFamily: {
      sans: ['"IBM Plex Sans"', 'system-ui', '-apple-system', '"Segoe UI"', 'Roboto', 'sans-serif'],
      display: ['Newsreader Variable', 'Newsreader', 'Georgia', '"Times New Roman"', 'serif'],
    },
    fontSize: {
      meta: ['12px', { lineHeight: '16px', letterSpacing: '0.01em' }],
      caption: ['13px', { lineHeight: '20px' }],
      body: ['14px', { lineHeight: '20px' }],
      'body-lg': ['16px', { lineHeight: '24px' }],
      subhead: ['18px', { lineHeight: '28px' }],
      'title-sm': ['20px', { lineHeight: '28px', fontWeight: '500' }],
      figure: ['32px', { lineHeight: '32px', letterSpacing: '-0.01em', fontWeight: '500' }],
      title: ['32px', { lineHeight: '36px', letterSpacing: '-0.02em' }],
      'title-mobile': ['28px', { lineHeight: '32px', letterSpacing: '-0.02em' }],
      hero: ['64px', { lineHeight: '66px', letterSpacing: '-0.03em' }],
      'hero-md': ['44px', { lineHeight: '46px', letterSpacing: '-0.02em' }],
      'hero-sm': ['38px', { lineHeight: '42px', letterSpacing: '-0.02em' }],
    },
    fontWeight: { normal: '400', medium: '500', semibold: '600' },
    boxShadow: {
      none: 'none', float: 'var(--elev-float)', map: 'var(--elev-map)',
      'row-active': 'inset 0 0 0 1px var(--hairline-strong)',
    },
    transitionTimingFunction: { DEFAULT: 'var(--ease)', ease: 'var(--ease)' },
    transitionDuration: { DEFAULT: '150ms', fast: '150ms', pop: '200ms', sheet: '320ms' },
    zIndex: { 0: '0', map: '0', controls: '400', panel: '500', legend: '510', inspector: '520', sheet: '530', nav: '800', dropdown: '900', scrim: '940', drawer: '950', toast: '980', skip: '1000' },
    extend: {
      maxWidth: { page: '1440px', prose: '65ch', subhead: '36rem', plate: 'var(--plate-max)' },
      height: { nav: 'var(--nav-h)' },
      // About page: numerals in a fixed 32px column (§10), tech list label column
      gridTemplateColumns: { guide: '32px minmax(0, 1fr)', tech: '160px minmax(0, 1fr)' },
      spacing: {
        9: '36px', 14: '56px', 18: '72px', 30: '120px', 60: '240px', 70: '280px', 90: '360px', 120: '480px',
      },
    },
  },
  plugins: [],
} satisfies Config;
