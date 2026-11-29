import { loadEnv } from 'vite';
import { defineConfig } from 'vitest/config';

// Optional Action Network opt-out sync: the only extra origin the page may contact.
const optOutApiOrigin = (() => {
  const url = loadEnv('production', process.cwd(), 'VITE_').VITE_OPTOUT_API_URL;
  return url ? new URL(url).origin : '';
})();

// Strict CSP only on the published build; Vite's dev server injects inline styles.
const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self'",
  "font-src 'self'",
  "img-src 'self' data:",
  `connect-src 'self'${optOutApiOrigin ? ` ${optOutApiOrigin}` : ''}`,
  "worker-src 'self'",
  "form-action 'none'",
  "base-uri 'none'",
].join('; ');

// GitHub Pages serves the site under /list-check/.
export default defineConfig({
  base: '/list-check/',
  plugins: [
    {
      name: 'content-security-policy',
      apply: 'build',
      transformIndexHtml(html) {
        return html.replace(
          '<!-- CSP -->',
          `<meta http-equiv="Content-Security-Policy" content="${CONTENT_SECURITY_POLICY}" />`,
        );
      },
    },
  ],
  test: {
    include: ['tests/**/*.test.ts'],
  },
});
