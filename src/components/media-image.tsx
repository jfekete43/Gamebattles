import type { ImgHTMLAttributes } from "react";

/**
 * An uploaded image served from /media. A plain <img>: the route checks who
 * may see each file (proof is private to the two sides and staff), and the
 * image optimizer would fetch it without the viewer's cookies.
 */
export function MediaImage({ alt, ...props }: ImgHTMLAttributes<HTMLImageElement> & { src: string; alt: string }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img alt={alt} loading="lazy" decoding="async" {...props} />;
}
