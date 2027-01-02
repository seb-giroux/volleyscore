/** True in the public static build (`vite build --mode static`): read-only, no server, no admin. */
export const IS_STATIC_SITE = import.meta.env.MODE === 'static';

/** Path the app is served from, without trailing slash ('' when served at the domain root). */
export const BASE_PATH = import.meta.env.BASE_URL.replace(/\/+$/, '');

/** Public contact address for user feedback and error reports. */
export const CONTACT_EMAIL = 'contact@monvolley.ca';

/** Cloudflare Worker endpoint that forwards feedback modal submissions to CONTACT_EMAIL. */
export const FEEDBACK_ENDPOINT = (
  import.meta.env.VITE_FEEDBACK_URL || 'https://feedback.monvolley.ca'
).replace(/\/+$/, '');
