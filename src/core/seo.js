// What search engines read: full addresses, sitemap, robots.txt and structured data (schema.org).

/** "https://example.com". SITE_URL wins, so that a second address of the same site does not count as a copy. */
export const siteOrigin = (config, req) => config.siteUrl || `${req.protocol}://${req.get('host')}`;

const escapeXml = (text) => text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export const sitemap = (origin, pages) =>
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${pages
    .map((page) => `  <url><loc>${escapeXml(`${origin}/${page.slug}`)}</loc></url>\n`).join('')}</urlset>\n`;

export const robots = (origin) => `User-agent: *\nDisallow: /admin\n\nSitemap: ${origin}/sitemap.xml\n`;

/** The same text without the small markup of rich text fields. */
const plain = (text) => text.replace(/\*\*|^(## |- )/gm, '').trim();

/** The business on the homepage, and the questions on any page that shows some. `body` comes from resolveBody(). */
export function structuredData({ page, body, settings, origin, logo, photo }) {
  const data = [];
  if (!page.slug) {
    const links = settings.social_links.map((link) => link.url).filter((url) => /^https?:/i.test(url));
    const business = {
      '@type': settings.schema_type,
      name: settings.business_name,
      url: `${origin}/`,
      description: settings.seo_description || settings.tagline,
      telephone: settings.phone,
      email: settings.email,
      address: settings.address,
      hasMap: settings.map_url,
      logo: logo && origin + logo,
      image: photo && origin + photo,
      sameAs: links.length ? links : '',
    };
    data.push(Object.fromEntries(Object.entries(business).filter(([, value]) => value)));
  }
  const questions = body.filter((block) => block.type === 'faq').flatMap((block) => block.value.faqs);
  if (questions.length) {
    data.push({
      '@type': 'FAQPage',
      mainEntity: questions.map(({ question, answer }) => ({
        '@type': 'Question', name: question, acceptedAnswer: { '@type': 'Answer', text: plain(answer) },
      })),
    });
  }
  return data.length ? { '@context': 'https://schema.org', '@graph': data } : null;
}
