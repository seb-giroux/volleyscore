import type { PageMeta } from '../shared/seo.js';

/** Public site address (vite.config.ts): canonical addresses always point to the published site. */
const SITE_URL = __SITE_URL__;

function setHeadTag(
  tag: 'meta' | 'link',
  [keyAttribute, key]: [string, string],
  valueAttribute: 'content' | 'href',
  value: string | undefined
) {
  let element = document.head.querySelector(`${tag}[${keyAttribute}="${key}"]`);
  if (value === undefined) {
    element?.remove();
    return;
  }
  if (!element) {
    element = document.createElement(tag);
    element.setAttribute(keyAttribute, key);
    document.head.append(element);
  }
  element.setAttribute(valueAttribute, value);
}

/** Updates <head> for the page being shown, as the public site export writes it (server/exportPublic.ts). */
export function applyPageMeta(meta: PageMeta, locale: string) {
  const url = meta.path === undefined ? undefined : new URL(meta.path, SITE_URL).href;
  document.title = meta.title;
  setHeadTag('meta', ['name', 'description'], 'content', meta.description);
  setHeadTag('meta', ['name', 'keywords'], 'content', meta.keywords.join(', '));
  setHeadTag('link', ['rel', 'canonical'], 'href', url);
  setHeadTag('meta', ['property', 'og:title'], 'content', meta.title);
  setHeadTag('meta', ['property', 'og:locale'], 'content', locale.replace('-', '_'));
  setHeadTag('meta', ['property', 'og:description'], 'content', meta.description);
  setHeadTag('meta', ['property', 'og:url'], 'content', url);
}
