import { resolveBrandColorForTemplate } from './colorEngine';
import { getCardTemplateByKey } from './registry';
import { CARD_TEMPLATE_ASSETS } from './templateAssets';

/**
 * Resolves `var(--brand)`, `var(--bd)`, `var(--bl)`, `var(--bi)` inside `.orn`
 * and `<defs>` XML so standalone SVG / Foil separation masks render identically
 * in Inkscape, Illustrator, and server-side SVG pipelines.
 */
export function buildNamespacedStandaloneDefs(
  templateKey: string,
  brandHex?: string,
  namespace = 'exp'
): { defsXml: string; ornLayer: string } {
  const tpl = getCardTemplateByKey(templateKey);
  const asset = CARD_TEMPLATE_ASSETS[tpl.key] || CARD_TEMPLATE_ASSETS['s1-roman'];
  const contrast = resolveBrandColorForTemplate(brandHex || '#E8643F', tpl);

  const resolveVars = (xml: string): string =>
    xml
      .replace(/var\(--brand\)/g, contrast.brandEffectiveHex)
      .replace(/var\(--bd\)/g, contrast.darkShadeHex)
      .replace(/var\(--bl\)/g, contrast.lightTintHex)
      .replace(/var\(--bi\)/g, contrast.textOnBrandHex);

  let defsXml = resolveVars(asset.defsXml);
  let ornLayer = resolveVars(asset.ornInner);

  for (const defId of asset.defIds) {
    const namespaced = `${namespace}-${defId}`;
    defsXml = defsXml.replace(new RegExp(`id="${defId}"`, 'g'), `id="${namespaced}"`);
    ornLayer = ornLayer.replace(new RegExp(`url\\(#${defId}\\)`, 'g'), `url(#${namespaced})`);
  }

  return { defsXml, ornLayer };
}
