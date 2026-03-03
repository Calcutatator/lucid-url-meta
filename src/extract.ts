import * as cheerio from 'cheerio';

export interface OgMeta {
  title: string | null;
  description: string | null;
  image: string | null;
  type: string | null;
  siteName: string | null;
}

export interface TwitterMeta {
  card: string | null;
  site: string | null;
}

export interface UrlMetadata {
  url: string;
  canonical: string | null;
  title: string | null;
  description: string | null;
  og: OgMeta;
  twitter: TwitterMeta;
  favicon: string | null;
  language: string | null;
  charset: string | null;
  techStack: string[];
  responseTime: number;
  statusCode: number;
  freshness: string;
}

/**
 * Extract metadata from raw HTML string and a base URL.
 * This is the core parsing function, testable without HTTP calls.
 */
export function extractFromHtml(
  html: string,
  baseUrl: string,
  options?: {
    headers?: Record<string, string>;
    responseTime?: number;
    statusCode?: number;
  }
): UrlMetadata {
  const $ = cheerio.load(html);
  const headers = options?.headers ?? {};
  const responseTime = options?.responseTime ?? 0;
  const statusCode = options?.statusCode ?? 200;

  // Title: prefer <title>, fallback to og:title
  const title = $('title').first().text().trim() || null;

  // Meta description
  const description =
    getMetaContent($, 'description') ||
    getMetaContent($, 'Description') ||
    null;

  // Canonical URL
  const canonicalRaw = $('link[rel="canonical"]').attr('href') || null;
  const canonical = canonicalRaw ? resolveUrl(canonicalRaw, baseUrl) : null;

  // Open Graph
  const og: OgMeta = {
    title: getMetaProperty($, 'og:title'),
    description: getMetaProperty($, 'og:description'),
    image: resolveMetaUrl(getMetaProperty($, 'og:image'), baseUrl),
    type: getMetaProperty($, 'og:type'),
    siteName: getMetaProperty($, 'og:site_name'),
  };

  // Twitter Card
  const twitter: TwitterMeta = {
    card: getMetaName($, 'twitter:card') || getMetaProperty($, 'twitter:card'),
    site: getMetaName($, 'twitter:site') || getMetaProperty($, 'twitter:site'),
  };

  // Favicon
  const faviconRaw =
    $('link[rel="icon"]').attr('href') ||
    $('link[rel="shortcut icon"]').attr('href') ||
    $('link[rel="apple-touch-icon"]').attr('href') ||
    null;
  const favicon = faviconRaw ? resolveUrl(faviconRaw, baseUrl) : null;

  // Language
  const language =
    $('html').attr('lang') ||
    $('html').attr('xml:lang') ||
    getMetaHttpEquiv($, 'content-language') ||
    null;

  // Charset
  const charset = extractCharset($);

  // Tech stack from headers
  const techStack = detectTechStack(headers);

  // Freshness from headers
  const freshness = detectFreshness(headers);

  return {
    url: baseUrl,
    canonical,
    title,
    description,
    og,
    twitter,
    favicon,
    language,
    charset,
    techStack,
    responseTime,
    statusCode,
    freshness,
  };
}

/**
 * Fetch a URL and extract its metadata.
 */
export async function extractMetaFromUrl(url: string): Promise<UrlMetadata> {
  const start = Date.now();
  const response = await fetch(url, {
    headers: {
      'User-Agent':
        'LucidUrlMetaBot/1.0 (+https://github.com/lucid-url-meta)',
      Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
    },
    redirect: 'follow',
  });
  const elapsed = Date.now() - start;
  const html = await response.text();

  // Collect headers into a plain object
  const headers: Record<string, string> = {};
  response.headers.forEach((value, key) => {
    headers[key.toLowerCase()] = value;
  });

  return extractFromHtml(html, url, {
    headers,
    responseTime: elapsed,
    statusCode: response.status,
  });
}

/**
 * Batch extraction for multiple URLs.
 */
export async function extractMetaBatch(
  urls: string[]
): Promise<UrlMetadata[]> {
  return Promise.all(urls.map((u) => extractMetaFromUrl(u)));
}

// ---- Helper functions ----

function getMetaContent(
  $: cheerio.CheerioAPI,
  name: string
): string | null {
  const val =
    $(`meta[name="${name}"]`).attr('content') ||
    $(`meta[name="${name.toLowerCase()}"]`).attr('content');
  return val?.trim() || null;
}

function getMetaProperty(
  $: cheerio.CheerioAPI,
  property: string
): string | null {
  const val = $(`meta[property="${property}"]`).attr('content');
  return val?.trim() || null;
}

function getMetaName(
  $: cheerio.CheerioAPI,
  name: string
): string | null {
  const val = $(`meta[name="${name}"]`).attr('content');
  return val?.trim() || null;
}

function getMetaHttpEquiv(
  $: cheerio.CheerioAPI,
  equiv: string
): string | null {
  const val = $(`meta[http-equiv="${equiv}" i]`).attr('content');
  return val?.trim() || null;
}

function extractCharset($: cheerio.CheerioAPI): string | null {
  // <meta charset="utf-8">
  const charsetMeta = $('meta[charset]').attr('charset');
  if (charsetMeta) return charsetMeta.trim();

  // <meta http-equiv="Content-Type" content="text/html; charset=utf-8">
  const contentType =
    $('meta[http-equiv="Content-Type" i]').attr('content') ||
    $('meta[http-equiv="content-type"]').attr('content');
  if (contentType) {
    const match = contentType.match(/charset=([^\s;]+)/i);
    if (match) return match[1].trim();
  }

  return null;
}

export function resolveUrl(href: string, base: string): string {
  try {
    return new URL(href, base).href;
  } catch {
    return href;
  }
}

function resolveMetaUrl(
  value: string | null,
  base: string
): string | null {
  if (!value) return null;
  return resolveUrl(value, base);
}

export function detectTechStack(
  headers: Record<string, string>
): string[] {
  const stack: string[] = [];
  const lowerHeaders: Record<string, string> = {};
  for (const [k, v] of Object.entries(headers)) {
    lowerHeaders[k.toLowerCase()] = v;
  }

  if (lowerHeaders['x-powered-by']) {
    stack.push(lowerHeaders['x-powered-by']);
  }
  if (lowerHeaders['server']) {
    stack.push(lowerHeaders['server']);
  }
  if (lowerHeaders['x-aspnet-version']) {
    stack.push(`ASP.NET ${lowerHeaders['x-aspnet-version']}`);
  }
  if (lowerHeaders['x-generator']) {
    stack.push(lowerHeaders['x-generator']);
  }
  if (lowerHeaders['x-drupal-cache']) {
    stack.push('Drupal');
  }
  if (lowerHeaders['x-varnish']) {
    stack.push('Varnish');
  }
  if (lowerHeaders['x-cache']) {
    stack.push(`Cache: ${lowerHeaders['x-cache']}`);
  }
  if (lowerHeaders['via']) {
    stack.push(`Via: ${lowerHeaders['via']}`);
  }

  return stack;
}

export function detectFreshness(
  headers: Record<string, string>
): string {
  const lowerHeaders: Record<string, string> = {};
  for (const [k, v] of Object.entries(headers)) {
    lowerHeaders[k.toLowerCase()] = v;
  }

  const lastModified = lowerHeaders['last-modified'];
  if (lastModified) {
    try {
      const modified = new Date(lastModified);
      const now = new Date();
      const diffMs = now.getTime() - modified.getTime();
      const diffHours = diffMs / (1000 * 60 * 60);

      if (diffHours < 1) return 'live';
      if (diffHours < 24) return 'fresh';
      if (diffHours < 24 * 7) return 'recent';
      if (diffHours < 24 * 30) return 'aging';
      return 'stale';
    } catch {
      return 'unknown';
    }
  }

  const cacheControl = lowerHeaders['cache-control'];
  if (cacheControl) {
    if (cacheControl.includes('no-cache') || cacheControl.includes('no-store')) {
      return 'live';
    }
    const maxAgeMatch = cacheControl.match(/max-age=(\d+)/);
    if (maxAgeMatch) {
      const maxAge = parseInt(maxAgeMatch[1], 10);
      if (maxAge < 60) return 'live';
      if (maxAge < 3600) return 'fresh';
      if (maxAge < 86400) return 'recent';
      return 'cached';
    }
  }

  return 'unknown';
}
