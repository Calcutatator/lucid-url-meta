import { describe, expect, it } from 'bun:test';
import {
  extractFromHtml,
  resolveUrl,
  detectTechStack,
  detectFreshness,
} from '../src/extract';

// ---- Mock HTML fixtures ----

const FULL_HTML = `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>Test Page Title</title>
  <meta name="description" content="A test page description for metadata extraction.">
  <link rel="canonical" href="https://example.com/canonical-page">

  <!-- Open Graph -->
  <meta property="og:title" content="OG Title Here">
  <meta property="og:description" content="OG description for sharing.">
  <meta property="og:image" content="https://example.com/og-image.png">
  <meta property="og:type" content="article">
  <meta property="og:site_name" content="Example Site">

  <!-- Twitter Card -->
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:site" content="@examplesite">

  <!-- Favicon -->
  <link rel="icon" href="/favicon.ico">
</head>
<body>
  <h1>Hello World</h1>
</body>
</html>
`;

const MINIMAL_HTML = `
<!DOCTYPE html>
<html>
<head>
  <title>Minimal Page</title>
</head>
<body>
  <p>No meta tags here.</p>
</body>
</html>
`;

const NO_TITLE_HTML = `
<!DOCTYPE html>
<html>
<head>
  <meta name="description" content="Page without a title tag.">
</head>
<body></body>
</html>
`;

const RELATIVE_FAVICON_HTML = `
<!DOCTYPE html>
<html lang="fr">
<head>
  <meta charset="UTF-8">
  <title>Relative Favicon Test</title>
  <link rel="icon" href="assets/img/favicon.png">
</head>
<body></body>
</html>
`;

const SHORTCUT_ICON_HTML = `
<!DOCTYPE html>
<html>
<head>
  <title>Shortcut Icon</title>
  <link rel="shortcut icon" href="/icons/shortcut.ico">
</head>
<body></body>
</html>
`;

const APPLE_TOUCH_ICON_HTML = `
<!DOCTYPE html>
<html>
<head>
  <title>Apple Touch Icon</title>
  <link rel="apple-touch-icon" href="/apple-touch-icon.png">
</head>
<body></body>
</html>
`;

const CHARSET_CONTENT_TYPE_HTML = `
<!DOCTYPE html>
<html>
<head>
  <meta http-equiv="Content-Type" content="text/html; charset=iso-8859-1">
  <title>Legacy Charset</title>
</head>
<body></body>
</html>
`;

const RELATIVE_OG_IMAGE_HTML = `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>Relative OG Image</title>
  <meta property="og:title" content="Relative OG">
  <meta property="og:image" content="/images/og-banner.jpg">
</head>
<body></body>
</html>
`;

const TWITTER_PROPERTY_HTML = `
<!DOCTYPE html>
<html>
<head>
  <title>Twitter via Property</title>
  <meta property="twitter:card" content="summary">
  <meta property="twitter:site" content="@propsite">
</head>
<body></body>
</html>
`;

const RELATIVE_CANONICAL_HTML = `
<!DOCTYPE html>
<html>
<head>
  <title>Relative Canonical</title>
  <link rel="canonical" href="/blog/my-post">
</head>
<body></body>
</html>
`;

const XML_LANG_HTML = `
<!DOCTYPE html>
<html xml:lang="de">
<head>
  <title>German Page</title>
</head>
<body></body>
</html>
`;

const NO_CHARSET_HTML = `
<!DOCTYPE html>
<html>
<head>
  <title>No Charset</title>
</head>
<body></body>
</html>
`;

// ---- Tests ----

describe('extractFromHtml', () => {
  it('should extract all metadata from a fully tagged page', () => {
    const result = extractFromHtml(FULL_HTML, 'https://example.com/page');

    expect(result.url).toBe('https://example.com/page');
    expect(result.title).toBe('Test Page Title');
    expect(result.description).toBe(
      'A test page description for metadata extraction.'
    );
    expect(result.canonical).toBe('https://example.com/canonical-page');
    expect(result.charset).toBe('utf-8');
    expect(result.language).toBe('en');
    expect(result.statusCode).toBe(200);
  });

  it('should extract Open Graph metadata', () => {
    const result = extractFromHtml(FULL_HTML, 'https://example.com/page');

    expect(result.og.title).toBe('OG Title Here');
    expect(result.og.description).toBe('OG description for sharing.');
    expect(result.og.image).toBe('https://example.com/og-image.png');
    expect(result.og.type).toBe('article');
    expect(result.og.siteName).toBe('Example Site');
  });

  it('should extract Twitter Card metadata', () => {
    const result = extractFromHtml(FULL_HTML, 'https://example.com/page');

    expect(result.twitter.card).toBe('summary_large_image');
    expect(result.twitter.site).toBe('@examplesite');
  });

  it('should resolve favicon relative URL to absolute', () => {
    const result = extractFromHtml(FULL_HTML, 'https://example.com/page');

    expect(result.favicon).toBe('https://example.com/favicon.ico');
  });

  it('should handle minimal HTML with no meta tags', () => {
    const result = extractFromHtml(MINIMAL_HTML, 'https://example.com/minimal');

    expect(result.title).toBe('Minimal Page');
    expect(result.description).toBeNull();
    expect(result.canonical).toBeNull();
    expect(result.og.title).toBeNull();
    expect(result.og.description).toBeNull();
    expect(result.og.image).toBeNull();
    expect(result.og.type).toBeNull();
    expect(result.og.siteName).toBeNull();
    expect(result.twitter.card).toBeNull();
    expect(result.twitter.site).toBeNull();
    expect(result.favicon).toBeNull();
    expect(result.language).toBeNull();
    expect(result.charset).toBeNull();
  });

  it('should handle page without title tag', () => {
    const result = extractFromHtml(NO_TITLE_HTML, 'https://example.com/notitle');

    expect(result.title).toBeNull();
    expect(result.description).toBe('Page without a title tag.');
  });

  it('should resolve relative favicon path to absolute URL', () => {
    const result = extractFromHtml(
      RELATIVE_FAVICON_HTML,
      'https://mysite.com/blog/post'
    );

    expect(result.favicon).toBe('https://mysite.com/blog/assets/img/favicon.png');
    expect(result.language).toBe('fr');
    expect(result.charset).toBe('UTF-8');
  });

  it('should detect shortcut icon as favicon', () => {
    const result = extractFromHtml(
      SHORTCUT_ICON_HTML,
      'https://example.com/'
    );

    expect(result.favicon).toBe('https://example.com/icons/shortcut.ico');
  });

  it('should fall back to apple-touch-icon when no other favicon', () => {
    const result = extractFromHtml(
      APPLE_TOUCH_ICON_HTML,
      'https://example.com/'
    );

    expect(result.favicon).toBe('https://example.com/apple-touch-icon.png');
  });

  it('should detect charset from Content-Type http-equiv', () => {
    const result = extractFromHtml(
      CHARSET_CONTENT_TYPE_HTML,
      'https://example.com/'
    );

    expect(result.charset).toBe('iso-8859-1');
  });

  it('should resolve relative OG image to absolute URL', () => {
    const result = extractFromHtml(
      RELATIVE_OG_IMAGE_HTML,
      'https://cdn.example.com/page'
    );

    expect(result.og.image).toBe('https://cdn.example.com/images/og-banner.jpg');
    expect(result.og.title).toBe('Relative OG');
  });

  it('should extract Twitter Card from property attributes', () => {
    const result = extractFromHtml(
      TWITTER_PROPERTY_HTML,
      'https://example.com/'
    );

    expect(result.twitter.card).toBe('summary');
    expect(result.twitter.site).toBe('@propsite');
  });

  it('should resolve relative canonical URL to absolute', () => {
    const result = extractFromHtml(
      RELATIVE_CANONICAL_HTML,
      'https://blog.example.com/'
    );

    expect(result.canonical).toBe('https://blog.example.com/blog/my-post');
  });

  it('should detect language from xml:lang attribute', () => {
    const result = extractFromHtml(
      XML_LANG_HTML,
      'https://example.de/'
    );

    expect(result.language).toBe('de');
  });

  it('should return null charset when none is specified', () => {
    const result = extractFromHtml(
      NO_CHARSET_HTML,
      'https://example.com/'
    );

    expect(result.charset).toBeNull();
  });

  it('should pass through responseTime and statusCode from options', () => {
    const result = extractFromHtml(FULL_HTML, 'https://example.com/', {
      responseTime: 342,
      statusCode: 200,
    });

    expect(result.responseTime).toBe(342);
    expect(result.statusCode).toBe(200);
  });
});

describe('resolveUrl', () => {
  it('should resolve relative path against base', () => {
    expect(resolveUrl('/img/logo.png', 'https://example.com/page')).toBe(
      'https://example.com/img/logo.png'
    );
  });

  it('should keep absolute URLs unchanged', () => {
    expect(
      resolveUrl('https://cdn.example.com/img.png', 'https://example.com/')
    ).toBe('https://cdn.example.com/img.png');
  });

  it('should resolve protocol-relative URLs', () => {
    expect(
      resolveUrl('//cdn.example.com/img.png', 'https://example.com/')
    ).toBe('https://cdn.example.com/img.png');
  });
});

describe('detectTechStack', () => {
  it('should detect X-Powered-By header', () => {
    const stack = detectTechStack({ 'X-Powered-By': 'Express' });
    expect(stack).toContain('Express');
  });

  it('should detect Server header', () => {
    const stack = detectTechStack({ Server: 'nginx/1.24.0' });
    expect(stack).toContain('nginx/1.24.0');
  });

  it('should detect multiple tech signals', () => {
    const stack = detectTechStack({
      'X-Powered-By': 'PHP/8.2',
      Server: 'Apache/2.4',
      'X-Varnish': '12345',
    });
    expect(stack).toContain('PHP/8.2');
    expect(stack).toContain('Apache/2.4');
    expect(stack).toContain('Varnish');
  });

  it('should return empty array when no tech headers', () => {
    const stack = detectTechStack({ 'Content-Type': 'text/html' });
    expect(stack).toEqual([]);
  });
});

describe('detectFreshness', () => {
  it('should return "live" for very recent Last-Modified', () => {
    const now = new Date();
    const freshness = detectFreshness({
      'Last-Modified': now.toUTCString(),
    });
    expect(freshness).toBe('live');
  });

  it('should return "stale" for old Last-Modified', () => {
    const old = new Date('2020-01-01T00:00:00Z');
    const freshness = detectFreshness({
      'Last-Modified': old.toUTCString(),
    });
    expect(freshness).toBe('stale');
  });

  it('should return "live" for no-cache Cache-Control', () => {
    const freshness = detectFreshness({
      'Cache-Control': 'no-cache, no-store',
    });
    expect(freshness).toBe('live');
  });

  it('should return "unknown" when no freshness headers present', () => {
    const freshness = detectFreshness({});
    expect(freshness).toBe('unknown');
  });
});
