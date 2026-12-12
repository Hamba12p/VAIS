import { MetadataRoute } from 'next';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: '*', allow: '/', disallow: ['/superior', '/api/superior'] },
    sitemap: 'https://vais.co/sitemap.xml',
  };
}
