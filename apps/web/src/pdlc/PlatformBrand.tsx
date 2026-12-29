import { useEffect, useState } from 'react';
import { BrandingMark, createBrandDocument, type BrandDesignDocument } from '@pdlc/ui/branding';
import { normalizeBranding, useTheme } from '@pdlc/ui/lib';
import { Button } from '@pdlc/ui/ui';
import { navigatePath } from '../router';
import { productPath } from '../product-path';

export function PlatformBrand({ url }: { url?: string | null }) {
  const [brand, setBrand] = useState<BrandDesignDocument | null>(null);
  const { theme, setPlatformDefault } = useTheme();
  useEffect(() => {
    setBrand(null);
    if (!url) return;
    const request = new AbortController();
    void fetch(url, { signal: request.signal, cache: 'no-store', redirect: 'error' })
      .then(async (response) => {
        if (!response.ok) return;
        const { branding } = await response.json() as { branding?: Partial<BrandDesignDocument> };
        const design = branding?.design;
        if (!branding || design?.version !== 1 || !design.marks || !design.radii || request.signal.aborted) return;
        const presentation = createBrandDocument();
        const document = normalizeBranding({ ...presentation,
          product_name: branding.product_name, product_short_name: branding.product_short_name,
          design: { ...presentation.design, marks: design.marks, initial_theme: design.initial_theme,
            radii: { ...presentation.design.radii, mark: design.radii.mark } },
        });
        if (!document) return;
        setBrand(document);
        setPlatformDefault(document.design.initial_theme ?? null);
      }).catch(() => undefined);
    return () => { request.abort(); setPlatformDefault(null); };
  }, [url, setPlatformDefault]);

  const home = productPath('/');
  return <Button asChild size="icon" variant="ghost"><a href={home} aria-label="OpenDesign" onClick={event => {
    if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    navigatePath(home);
  }}>
    <span className="base-shell-mark">{brand && <BrandingMark document={brand} theme={theme} size="shell" />}</span>
  </a></Button>;
}
