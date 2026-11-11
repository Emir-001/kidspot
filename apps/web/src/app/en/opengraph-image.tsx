import { getDictionary } from '@/i18n';
import { ogImageSize, renderOgImage } from '@/views/og-image';

export const alt = getDictionary('en').meta.defaultTitle;
export const size = ogImageSize;
export const contentType = 'image/png';

/** Default social share image for English pages. */
export default function OpengraphImage() {
  return renderOgImage('en');
}
