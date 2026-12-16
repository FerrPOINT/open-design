/** Public mount path embedded by the web build. The daemon still serves local routes. */
export const productBasePath = process.env.NEXT_PUBLIC_OD_WEB_BASE_PATH ?? '';

export function productPath(path: string): string {
  if (!path.startsWith('/') || path.startsWith('//') || path.includes('\\')) {
    throw new Error('Expected an OpenDesign path beginning with a single slash');
  }
  if (productBasePath && (path === productBasePath || path.startsWith(productBasePath + '/') ||
    path.startsWith(productBasePath + '?') || path.startsWith(productBasePath + '#'))) {
    return path;
  }
  return productBasePath + path;
}

export function localProductPath(pathname: string): string {
  if (productBasePath && pathname === productBasePath) return '/';
  return productBasePath && pathname.startsWith(productBasePath + '/')
    ? pathname.slice(productBasePath.length)
    : pathname;
}
