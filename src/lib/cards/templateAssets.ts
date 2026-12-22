// Auto-generated from Atrium QRCards design reference boards (Series 0, 1, 2, 3, 4)
// Pure SVG ornament markup + per-template <defs> dependencies (no sample QR, no sample names).
import type { CardSeries } from './types';

export interface CardTemplateAsset {
  key: string;
  cssClass: string;
  series: CardSeries;
  ornInner: string;
  defIds: string[];
  defsXml: string;
}

export const ATRIUM_MARK_SYMBOL_SVG =
  '<symbol id="atrium-mk" viewBox="0 0 44 44"><rect x="0" y="0" width="10" height="10" rx="1.5" /><rect x="34" y="0" width="10" height="10" rx="1.5" /><rect x="0" y="34" width="10" height="10" rx="1.5" /><rect x="34" y="34" width="10" height="10" rx="1.5" /><path d="M10 12.5a2.5 2.5 0 012.5-2.5h19a2.5 2.5 0 012.5 2.5v19a2.5 2.5 0 01-2.5 2.5h-19A2.5 2.5 0 0110 31.5zM14 14v16h16V14z" fill-rule="evenodd" /></symbol>';

export const CARD_TEMPLATE_ASSETS: Record<string, CardTemplateAsset> = {
  "base-cla-cla": { "key": "base-cla-cla", "cssClass": "k-b-cla k-s-cla", "series": 0, "ornInner": "", "defIds": [], "defsXml": "" },
  "base-cla-som": { "key": "base-cla-som", "cssClass": "k-b-cla k-s-som", "series": 0, "ornInner": "", "defIds": [], "defsXml": "" },
  "base-cla-cou": { "key": "base-cla-cou", "cssClass": "k-b-cla k-s-cou", "series": 0, "ornInner": "", "defIds": [], "defsXml": "" },
  "base-cla-duo": { "key": "base-cla-duo", "cssClass": "k-b-cla k-s-duo", "series": 0, "ornInner": "", "defIds": [], "defsXml": "" },
  "base-ban-cla": { "key": "base-ban-cla", "cssClass": "k-b-ban k-s-cla", "series": 0, "ornInner": "", "defIds": [], "defsXml": "" },
  "base-ban-som": { "key": "base-ban-som", "cssClass": "k-b-ban k-s-som", "series": 0, "ornInner": "", "defIds": [], "defsXml": "" },
  "base-ban-cou": { "key": "base-ban-cou", "cssClass": "k-b-ban k-s-cou", "series": 0, "ornInner": "", "defIds": [], "defsXml": "" },
  "base-ban-duo": { "key": "base-ban-duo", "cssClass": "k-b-ban k-s-duo", "series": 0, "ornInner": "", "defIds": [], "defsXml": "" },
  "base-tra-cla": { "key": "base-tra-cla", "cssClass": "k-b-tra k-s-cla", "series": 0, "ornInner": "", "defIds": [], "defsXml": "" },
  "base-tra-som": { "key": "base-tra-som", "cssClass": "k-b-tra k-s-som", "series": 0, "ornInner": "", "defIds": [], "defsXml": "" },
  "base-tra-cou": { "key": "base-tra-cou", "cssClass": "k-b-tra k-s-cou", "series": 0, "ornInner": "", "defIds": [], "defsXml": "" },
  "base-tra-duo": { "key": "base-tra-duo", "cssClass": "k-b-tra k-s-duo", "series": 0, "ornInner": "", "defIds": [], "defsXml": "" },
  "base-her-cla": { "key": "base-her-cla", "cssClass": "k-b-her k-s-cla", "series": 0, "ornInner": "", "defIds": [], "defsXml": "" },
  "base-her-som": { "key": "base-her-som", "cssClass": "k-b-her k-s-som", "series": 0, "ornInner": "", "defIds": [], "defsXml": "" },
  "base-her-cou": { "key": "base-her-cou", "cssClass": "k-b-her k-s-cou", "series": 0, "ornInner": "", "defIds": [], "defsXml": "" },
  "base-her-duo": { "key": "base-her-duo", "cssClass": "k-b-her k-s-duo", "series": 0, "ornInner": "", "defIds": [], "defsXml": "" },
  "s1-roman": {
    "key": "s1-roman",
    "cssClass": "k-roman",
    "series": 1,
    "ornInner": "<rect x=\"0\" y=\"0\" width=\"296\" height=\"9\" fill=\"url(#mea)\"></rect><rect x=\"0\" y=\"178\" width=\"296\" height=\"9\" fill=\"url(#mea)\"></rect><g fill=\"none\" stroke=\"var(--bd)\" stroke-width=\"1.2\" opacity=\".22\"><path d=\"M16 150v-22a11 11 0 0 1 22 0v22M38 150v-22a11 11 0 0 1 22 0v22M60 150v-22a11 11 0 0 1 22 0v22\"></path><path d=\"M12 150h74\"></path></g><text x=\"148\" y=\"171\" text-anchor=\"middle\" font-family=\"Cinzel\" font-size=\"7\" letter-spacing=\"2\" fill=\"var(--bd)\" opacity=\".7\">MMXXVI</text>",
    "defIds": [
      "mea"
    ],
    "defsXml": "<pattern id=\"mea\" width=\"12\" height=\"9\" patternUnits=\"userSpaceOnUse\"><path d=\"M1 8V1H10V7H4V4H7\" fill=\"none\" stroke=\"var(--bd)\" stroke-width=\"1.2\"></path></pattern>"
  },
  "s1-byz": {
    "key": "s1-byz",
    "cssClass": "k-byz",
    "series": 1,
    "ornInner": "<g fill=\"none\" stroke=\"#D4AF37\"><circle cx=\"234\" cy=\"78\" r=\"64\" stroke-width=\"1.6\"></circle><circle cx=\"234\" cy=\"78\" r=\"58\" stroke-width=\"3\" stroke-dasharray=\"2.2 3\"></circle><circle cx=\"234\" cy=\"78\" r=\"68\" stroke-width=\".8\" opacity=\".6\"></circle></g><rect x=\"7\" y=\"7\" width=\"282\" height=\"173\" rx=\"6\" fill=\"none\" stroke=\"#D4AF37\" stroke-width=\"1\" opacity=\".8\"></rect><rect x=\"11\" y=\"11\" width=\"274\" height=\"165\" rx=\"4\" fill=\"none\" stroke=\"#D4AF37\" stroke-width=\".6\" stroke-dasharray=\"1.5 2.5\" opacity=\".7\"></rect>",
    "defIds": [],
    "defsXml": ""
  },
  "s1-goth": {
    "key": "s1-goth",
    "cssClass": "k-goth",
    "series": 1,
    "ornInner": "<g fill=\"none\" stroke=\"#C9A24B\" stroke-width=\".9\" opacity=\".3\"><path d=\"M10 187V96a40 40 0 0 1 80 0v91\"></path><path d=\"M20 187V98a30 30 0 0 1 60 0v89\"></path><path d=\"M50 56v131\"></path></g><g fill=\"none\" stroke=\"#C9A24B\" stroke-width=\".9\" opacity=\".7\"><circle cx=\"234\" cy=\"78\" r=\"66\"></circle><circle cx=\"234\" cy=\"78\" r=\"60\"></circle><circle cx=\"234\" cy=\"78\" r=\"22\"></circle><circle cx=\"278.0\" cy=\"78.0\" r=\"9\"></circle><circle cx=\"272.1\" cy=\"100.0\" r=\"9\"></circle><circle cx=\"256.0\" cy=\"116.1\" r=\"9\"></circle><circle cx=\"234.0\" cy=\"122.0\" r=\"9\"></circle><circle cx=\"212.0\" cy=\"116.1\" r=\"9\"></circle><circle cx=\"195.9\" cy=\"100.0\" r=\"9\"></circle><circle cx=\"190.0\" cy=\"78.0\" r=\"9\"></circle><circle cx=\"195.9\" cy=\"56.0\" r=\"9\"></circle><circle cx=\"212.0\" cy=\"39.9\" r=\"9\"></circle><circle cx=\"234.0\" cy=\"34.0\" r=\"9\"></circle><circle cx=\"256.0\" cy=\"39.9\" r=\"9\"></circle><circle cx=\"272.1\" cy=\"56.0\" r=\"9\"></circle><path d=\"M258.0 78.0L269.0 78.0\"></path><path d=\"M254.8 90.0L264.3 95.5\"></path><path d=\"M246.0 98.8L251.5 108.3\"></path><path d=\"M234.0 102.0L234.0 113.0\"></path><path d=\"M222.0 98.8L216.5 108.3\"></path><path d=\"M213.2 90.0L203.7 95.5\"></path><path d=\"M210.0 78.0L199.0 78.0\"></path><path d=\"M213.2 66.0L203.7 60.5\"></path><path d=\"M222.0 57.2L216.5 47.7\"></path><path d=\"M234.0 54.0L234.0 43.0\"></path><path d=\"M246.0 57.2L251.5 47.7\"></path><path d=\"M254.8 66.0L264.3 60.5\"></path></g><g fill=\"var(--brand)\" opacity=\".32\"><circle cx=\"278.0\" cy=\"78.0\" r=\"8\"></circle><circle cx=\"256.0\" cy=\"116.1\" r=\"8\"></circle><circle cx=\"212.0\" cy=\"116.1\" r=\"8\"></circle><circle cx=\"190.0\" cy=\"78.0\" r=\"8\"></circle><circle cx=\"212.0\" cy=\"39.9\" r=\"8\"></circle><circle cx=\"256.0\" cy=\"39.9\" r=\"8\"></circle></g>",
    "defIds": [],
    "defsXml": ""
  },
  "s1-ren": {
    "key": "s1-ren",
    "cssClass": "k-ren",
    "series": 1,
    "ornInner": "<rect x=\"8\" y=\"8\" width=\"280\" height=\"171\" rx=\"5\" fill=\"none\" stroke=\"#6E5530\" stroke-width=\"1.1\" opacity=\".7\"></rect><rect x=\"12\" y=\"12\" width=\"272\" height=\"163\" rx=\"3\" fill=\"none\" stroke=\"#6E5530\" stroke-width=\".6\" opacity=\".6\"></rect><circle cx=\"8\" cy=\"8\" r=\"3.2\" fill=\"#6E5530\" opacity=\".75\"></circle><circle cx=\"288\" cy=\"8\" r=\"3.2\" fill=\"#6E5530\" opacity=\".75\"></circle><circle cx=\"8\" cy=\"179\" r=\"3.2\" fill=\"#6E5530\" opacity=\".75\"></circle><circle cx=\"288\" cy=\"179\" r=\"3.2\" fill=\"#6E5530\" opacity=\".75\"></circle><g fill=\"none\" stroke=\"#6E5530\" stroke-width=\".7\" opacity=\".22\"><rect x=\"14\" y=\"100\" width=\"122\" height=\"75\"></rect><path d=\"M76 100v75M76 146h60M105 146v29\"></path><path d=\"M76 100A75 75 0 0 1 14 175\"></path><path d=\"M136 175A46 46 0 0 1 90 146\"></path></g><g><circle cx=\"168\" cy=\"156\" r=\"12\" fill=\"var(--brand)\"></circle><circle cx=\"168\" cy=\"156\" r=\"12\" fill=\"none\" stroke=\"#000\" stroke-opacity=\".25\" stroke-width=\"1\"></circle><circle cx=\"168\" cy=\"156\" r=\"7.5\" fill=\"none\" stroke=\"var(--bi)\" stroke-opacity=\".5\" stroke-width=\".8\"></circle></g>",
    "defIds": [],
    "defsXml": ""
  },
  "s1-bar": {
    "key": "s1-bar",
    "cssClass": "k-bar",
    "series": 1,
    "ornInner": "<g fill=\"none\" stroke=\"#E2C275\" stroke-width=\"1.3\"><g><path d=\"M6 6C6 26 26 28 28 14C29 7 20 6 19 12C18 17 24 18 25 14\"></path><path d=\"M30 6H80M6 30V70\"></path><path d=\"M12 12C20 12 30 8 44 8\" opacity=\".6\"></path></g><g transform=\"translate(296 0) scale(-1 1)\"><path d=\"M6 6C6 26 26 28 28 14C29 7 20 6 19 12C18 17 24 18 25 14\"></path><path d=\"M30 6H80M6 30V70\"></path><path d=\"M12 12C20 12 30 8 44 8\" opacity=\".6\"></path></g><g transform=\"translate(0 187) scale(1 -1)\"><path d=\"M6 6C6 26 26 28 28 14C29 7 20 6 19 12C18 17 24 18 25 14\"></path><path d=\"M30 6H80M6 30V70\"></path><path d=\"M12 12C20 12 30 8 44 8\" opacity=\".6\"></path></g><g transform=\"translate(296 187) scale(-1 -1)\"><path d=\"M6 6C6 26 26 28 28 14C29 7 20 6 19 12C18 17 24 18 25 14\"></path><path d=\"M30 6H80M6 30V70\"></path><path d=\"M12 12C20 12 30 8 44 8\" opacity=\".6\"></path></g><rect x=\"9\" y=\"9\" width=\"278\" height=\"169\" rx=\"9\" stroke-width=\".7\" opacity=\".6\"></rect></g>",
    "defIds": [],
    "defsXml": ""
  },
  "s1-neo": {
    "key": "s1-neo",
    "cssClass": "k-neo",
    "series": 1,
    "ornInner": "<g fill=\"none\" stroke=\"var(--bd)\" stroke-width=\".9\" opacity=\".7\"><rect x=\"7\" y=\"7\" width=\"282\" height=\"173\" rx=\"7\"></rect><rect x=\"11\" y=\"11\" width=\"274\" height=\"165\" rx=\"4\" stroke-width=\".5\"></rect></g><g fill=\"none\" stroke=\"var(--bd)\" stroke-width=\"1\" opacity=\".75\"><path d=\"M174 168l22-12 22 12z\"></path><path d=\"M178 168v11M186 168v11M194 168v11M202 168v11M210 168v11M172 180h48\"></path></g>",
    "defIds": [],
    "defsXml": ""
  },
  "s1-ind": {
    "key": "s1-ind",
    "cssClass": "k-ind",
    "series": 1,
    "ornInner": "<rect x=\"0\" y=\"0\" width=\"296\" height=\"10\" fill=\"url(#haz)\"></rect><circle cx=\"10\" cy=\"22\" r=\"3\" fill=\"url(#rv)\"></circle><circle cx=\"286\" cy=\"22\" r=\"3\" fill=\"url(#rv)\"></circle><circle cx=\"10\" cy=\"177\" r=\"3\" fill=\"url(#rv)\"></circle><circle cx=\"286\" cy=\"177\" r=\"3\" fill=\"url(#rv)\"></circle><circle cx=\"148\" cy=\"22\" r=\"3\" fill=\"url(#rv)\"></circle><g fill=\"none\" stroke=\"#9AA0A6\" stroke-width=\"1.2\" opacity=\".35\"><circle cx=\"200\" cy=\"156\" r=\"14\"></circle><circle cx=\"200\" cy=\"156\" r=\"6\"></circle><path d=\"M214.0 156.0L219.0 156.0\" stroke-width=\"4\"></path><path d=\"M209.9 165.9L213.4 169.4\" stroke-width=\"4\"></path><path d=\"M200.0 170.0L200.0 175.0\" stroke-width=\"4\"></path><path d=\"M190.1 165.9L186.6 169.4\" stroke-width=\"4\"></path><path d=\"M186.0 156.0L181.0 156.0\" stroke-width=\"4\"></path><path d=\"M190.1 146.1L186.6 142.6\" stroke-width=\"4\"></path><path d=\"M200.0 142.0L200.0 137.0\" stroke-width=\"4\"></path><path d=\"M209.9 146.1L213.4 142.6\" stroke-width=\"4\"></path></g>",
    "defIds": [
      "haz",
      "rv"
    ],
    "defsXml": "<pattern id=\"haz\" width=\"16\" height=\"10\" patternUnits=\"userSpaceOnUse\" patternTransform=\"rotate(-45)\"><rect width=\"8\" height=\"10\" fill=\"var(--brand)\"></rect><rect x=\"8\" width=\"8\" height=\"10\" fill=\"#111\"></rect></pattern><radialGradient id=\"rv\" cx=\".35\" cy=\".35\" r=\".7\"><stop offset=\"0\" stop-color=\"#E6E8EA\"></stop><stop offset=\"1\" stop-color=\"#5B6167\"></stop></radialGradient>"
  },
  "s1-bp": {
    "key": "s1-bp",
    "cssClass": "k-bp",
    "series": 1,
    "ornInner": "<g fill=\"none\" stroke=\"#EAF2FF\" stroke-width=\".8\"><path d=\"M186 22h96M186 18v8M282 18v8\"></path><path d=\"M190 22l5-2.5v5zM278 22l-5-2.5v5z\" fill=\"#EAF2FF\"></path><path d=\"M296 34v0\"></path></g><text x=\"234\" y=\"17\" text-anchor=\"middle\" font-family=\"JetBrains Mono\" font-size=\"6\" fill=\"#EAF2FF\">96,0</text><g stroke=\"#EAF2FF\" stroke-width=\".6\" stroke-dasharray=\"8 2 1.5 2\" opacity=\".6\"><path d=\"M166 78h136M234 24v110\"></path></g><g fill=\"none\" stroke=\"#EAF2FF\" stroke-width=\".9\"><rect x=\"14\" y=\"146\" width=\"150\" height=\"28\"></rect><path d=\"M14 160h150M64 146v28M120 146v28\"></path></g><rect x=\"14\" y=\"146\" width=\"50\" height=\"14\" fill=\"var(--brand)\"></rect><text x=\"39\" y=\"156\" text-anchor=\"middle\" font-family=\"JetBrains Mono\" font-size=\"6\" fill=\"var(--bi)\">PL. 01</text><text x=\"92\" y=\"170\" text-anchor=\"middle\" font-family=\"JetBrains Mono\" font-size=\"5.5\" fill=\"#EAF2FF\">ÉCH 1:1</text><text x=\"142\" y=\"170\" text-anchor=\"middle\" font-family=\"JetBrains Mono\" font-size=\"5.5\" fill=\"#EAF2FF\">REV A</text>",
    "defIds": [],
    "defsXml": ""
  },
  "s1-nou": {
    "key": "s1-nou",
    "cssClass": "k-nou",
    "series": 1,
    "ornInner": "<g fill=\"none\" stroke=\"var(--bd)\" stroke-width=\"1.4\" stroke-linecap=\"round\"><circle cx=\"234\" cy=\"78\" r=\"64\" stroke-width=\"2.4\"></circle><circle cx=\"234\" cy=\"78\" r=\"58\" stroke-width=\"3\" stroke-dasharray=\"0.1 5.2\"></circle><path d=\"M-4 140C30 128 22 98 54 94C86 90 72 128 104 120\"></path><path d=\"M-4 164C40 156 50 138 74 142C94 146 96 160 120 156\"></path><path d=\"M104 120C112 116 118 108 116 100\"></path></g><g fill=\"var(--brand)\" opacity=\".85\"><ellipse cx=\"38\" cy=\"116\" rx=\"9\" ry=\"4.5\" transform=\"rotate(-50 38 116)\"></ellipse><ellipse cx=\"62\" cy=\"130\" rx=\"9\" ry=\"4.5\" transform=\"rotate(20 62 130)\"></ellipse><ellipse cx=\"86\" cy=\"104\" rx=\"9\" ry=\"4.5\" transform=\"rotate(-70 86 104)\"></ellipse><ellipse cx=\"94\" cy=\"150\" rx=\"8\" ry=\"4\" transform=\"rotate(10 94 150)\"></ellipse><ellipse cx=\"116\" cy=\"98\" rx=\"7\" ry=\"3.5\" transform=\"rotate(-60 116 98)\"></ellipse></g>",
    "defIds": [],
    "defsXml": ""
  },
  "s1-bau": {
    "key": "s1-bau",
    "cssClass": "k-bau",
    "series": 1,
    "ornInner": "<circle cx=\"176\" cy=\"150\" r=\"50\" fill=\"var(--brand)\"></circle><rect x=\"0\" y=\"0\" width=\"9\" height=\"187\" fill=\"#111\"></rect><polygon points=\"296,187 296,128 244,187\" fill=\"#111\"></polygon><polygon points=\"116,0 150,0 116,34\" fill=\"var(--bl)\"></polygon><g stroke=\"#111\" stroke-width=\"1.4\"><path d=\"M9 62H118M150 0L9 141\"></path></g>",
    "defIds": [],
    "defsXml": ""
  },
  "s1-dec": {
    "key": "s1-dec",
    "cssClass": "k-dec",
    "series": 1,
    "ornInner": "<g stroke=\"url(#gold)\" stroke-width=\"1\" opacity=\".5\"><path d=\"M148 187L8.0 65.0\"></path><path d=\"M148 187L28.0 65.0\"></path><path d=\"M148 187L48.0 65.0\"></path><path d=\"M148 187L68.0 65.0\"></path><path d=\"M148 187L88.0 65.0\"></path><path d=\"M148 187L108.0 65.0\"></path><path d=\"M148 187L128.0 65.0\"></path><path d=\"M148 187L148.0 65.0\"></path><path d=\"M148 187L168.0 65.0\"></path><path d=\"M148 187L188.0 65.0\"></path><path d=\"M148 187L208.0 65.0\"></path><path d=\"M148 187L228.0 65.0\"></path><path d=\"M148 187L248.0 65.0\"></path><path d=\"M148 187L268.0 65.0\"></path><path d=\"M148 187L288.0 65.0\"></path></g><g fill=\"none\" stroke=\"url(#gold)\" stroke-width=\"1.4\"><path d=\"M8 24V8h16M272 8h16v16M8 163v16h16M272 179h16v-16\"></path><path d=\"M13 29V13h16M267 13h16v16M13 158v16h16M267 174h16v-16\" stroke-width=\".8\"></path></g><rect x=\"0\" y=\"0\" width=\"8\" height=\"187\" fill=\"var(--brand)\" opacity=\".85\"></rect>",
    "defIds": [
      "gold"
    ],
    "defsXml": "<linearGradient id=\"gold\" gradientUnits=\"userSpaceOnUse\" x1=\"0\" y1=\"0\" x2=\"296\" y2=\"187\"><stop offset=\"0\" stop-color=\"#F4E3A1\"></stop><stop offset=\".5\" stop-color=\"#C8A24A\"></stop><stop offset=\"1\" stop-color=\"#8F6E22\"></stop></linearGradient>"
  },
  "s1-sw": {
    "key": "s1-sw",
    "cssClass": "k-sw",
    "series": 1,
    "ornInner": "<rect x=\"0\" y=\"0\" width=\"112\" height=\"187\" fill=\"var(--brand)\"></rect><g fill=\"var(--bi)\" opacity=\".95\"><rect x=\"47.5\" y=\"80\" width=\"9\" height=\"28\" rx=\"1.5\"></rect><rect x=\"38\" y=\"89.5\" width=\"28\" height=\"9\" rx=\"1.5\"></rect></g><g stroke=\"#0A0A0A\" stroke-width=\".6\" opacity=\".3\"><path d=\"M112 0V187M112 30H296M112 160H296\"></path></g>",
    "defIds": [],
    "defsXml": ""
  },
  "s1-bru": {
    "key": "s1-bru",
    "cssClass": "k-bru",
    "series": 1,
    "ornInner": "<g fill=\"#000\" opacity=\".2\"><circle cx=\"24\" cy=\"30\" r=\"2.4\"></circle><circle cx=\"24\" cy=\"76\" r=\"2.4\"></circle><circle cx=\"24\" cy=\"122\" r=\"2.4\"></circle><circle cx=\"24\" cy=\"168\" r=\"2.4\"></circle><circle cx=\"72\" cy=\"30\" r=\"2.4\"></circle><circle cx=\"72\" cy=\"76\" r=\"2.4\"></circle><circle cx=\"72\" cy=\"122\" r=\"2.4\"></circle><circle cx=\"72\" cy=\"168\" r=\"2.4\"></circle><circle cx=\"120\" cy=\"30\" r=\"2.4\"></circle><circle cx=\"120\" cy=\"76\" r=\"2.4\"></circle><circle cx=\"120\" cy=\"122\" r=\"2.4\"></circle><circle cx=\"120\" cy=\"168\" r=\"2.4\"></circle><circle cx=\"168\" cy=\"30\" r=\"2.4\"></circle><circle cx=\"168\" cy=\"76\" r=\"2.4\"></circle><circle cx=\"168\" cy=\"122\" r=\"2.4\"></circle><circle cx=\"168\" cy=\"168\" r=\"2.4\"></circle><circle cx=\"216\" cy=\"30\" r=\"2.4\"></circle><circle cx=\"216\" cy=\"76\" r=\"2.4\"></circle><circle cx=\"216\" cy=\"122\" r=\"2.4\"></circle><circle cx=\"216\" cy=\"168\" r=\"2.4\"></circle><circle cx=\"264\" cy=\"30\" r=\"2.4\"></circle><circle cx=\"264\" cy=\"76\" r=\"2.4\"></circle><circle cx=\"264\" cy=\"122\" r=\"2.4\"></circle><circle cx=\"264\" cy=\"168\" r=\"2.4\"></circle></g><g fill=\"none\" stroke=\"#000\" stroke-width=\"3\"><rect x=\"1.5\" y=\"1.5\" width=\"293\" height=\"184\"></rect></g><rect x=\"136\" y=\"38\" width=\"100\" height=\"100\" fill=\"var(--brand)\" stroke=\"#000\" stroke-width=\"3\"></rect><rect x=\"0\" y=\"0\" width=\"296\" height=\"187\" fill=\"none\"></rect>",
    "defIds": [],
    "defsXml": ""
  },
  "s1-met": {
    "key": "s1-met",
    "cssClass": "k-met",
    "series": 1,
    "ornInner": "<circle cx=\"14\" cy=\"14\" r=\"4.4\" fill=\"url(#scr)\" stroke=\"#5A6168\" stroke-width=\".6\"></circle><path d=\"M11 16L16 11\" stroke=\"#3C4248\" stroke-width=\"1.1\"></path><circle cx=\"282\" cy=\"14\" r=\"4.4\" fill=\"url(#scr)\" stroke=\"#5A6168\" stroke-width=\".6\"></circle><path d=\"M279 16L284 11\" stroke=\"#3C4248\" stroke-width=\"1.1\"></path><circle cx=\"14\" cy=\"173\" r=\"4.4\" fill=\"url(#scr)\" stroke=\"#5A6168\" stroke-width=\".6\"></circle><path d=\"M11 175L16 170\" stroke=\"#3C4248\" stroke-width=\"1.1\"></path><circle cx=\"282\" cy=\"173\" r=\"4.4\" fill=\"url(#scr)\" stroke=\"#5A6168\" stroke-width=\".6\"></circle><path d=\"M279 175L284 170\" stroke=\"#3C4248\" stroke-width=\"1.1\"></path><rect x=\"26\" y=\"0\" width=\"244\" height=\"5\" fill=\"url(#anod)\"></rect>",
    "defIds": [
      "scr",
      "anod"
    ],
    "defsXml": "<radialGradient id=\"scr\" cx=\".35\" cy=\".35\" r=\".8\"><stop offset=\"0\" stop-color=\"#F2F4F5\"></stop><stop offset=\"1\" stop-color=\"#8B9298\"></stop></radialGradient><linearGradient id=\"anod\" gradientUnits=\"userSpaceOnUse\" x1=\"26\" y1=\"0\" x2=\"270\" y2=\"0\"><stop offset=\"0\" stop-color=\"var(--bd)\"></stop><stop offset=\".35\" stop-color=\"var(--bl)\"></stop><stop offset=\".6\" stop-color=\"var(--brand)\"></stop><stop offset=\"1\" stop-color=\"var(--bd)\"></stop></linearGradient>"
  },
  "s1-dc": {
    "key": "s1-dc",
    "cssClass": "k-dc",
    "series": 1,
    "ornInner": "<polygon points=\"0,0 150,0 92,70 0,46\" fill=\"#0A0A0A\"></polygon><polygon points=\"120,0 296,0 296,38 150,24\" fill=\"var(--brand)\"></polygon><polygon points=\"0,187 90,150 118,187\" fill=\"var(--brand)\"></polygon><polygon points=\"296,187 296,150 250,187\" fill=\"#0A0A0A\"></polygon><g fill=\"none\" stroke=\"#0A0A0A\" stroke-width=\"1.2\"><polygon points=\"6,6 126,6 76,68 6,46\" transform=\"translate(5 5)\" opacity=\".5\"></polygon><path d=\"M0 100L296 78M40 187L240 0\" opacity=\".45\"></path></g><polygon points=\"146,50 244,36 252,134 150,148\" fill=\"#0A0A0A\" opacity=\".9\"></polygon>",
    "defIds": [],
    "defsXml": ""
  },
  "s1-fut": {
    "key": "s1-fut",
    "cssClass": "k-fut",
    "series": 1,
    "ornInner": "<g stroke=\"var(--brand)\" stroke-width=\".8\" fill=\"none\" opacity=\".55\"><path d=\"M0 101.7H296\"></path><path d=\"M0 106.8H296\"></path><path d=\"M0 115.3H296\"></path><path d=\"M0 127.2H296\"></path><path d=\"M0 142.5H296\"></path><path d=\"M0 161.2H296\"></path><path d=\"M0 183.3H296\"></path><path d=\"M148 100L-158.0 187\"></path><path d=\"M148 100L-124.0 187\"></path><path d=\"M148 100L-90.0 187\"></path><path d=\"M148 100L-56.0 187\"></path><path d=\"M148 100L-22.0 187\"></path><path d=\"M148 100L12.0 187\"></path><path d=\"M148 100L46.0 187\"></path><path d=\"M148 100L80.0 187\"></path><path d=\"M148 100L114.0 187\"></path><path d=\"M148 100L148.0 187\"></path><path d=\"M148 100L182.0 187\"></path><path d=\"M148 100L216.0 187\"></path><path d=\"M148 100L250.0 187\"></path><path d=\"M148 100L284.0 187\"></path><path d=\"M148 100L318.0 187\"></path><path d=\"M148 100L352.0 187\"></path><path d=\"M148 100L386.0 187\"></path><path d=\"M148 100L420.0 187\"></path><path d=\"M148 100L454.0 187\"></path></g><g fill=\"none\" stroke=\"var(--bl)\" stroke-width=\"1.6\"><path d=\"M8 26V8h18M270 8h18v18M8 161v18h18M270 179h18v-18\"></path></g><path d=\"M30 8H266\" stroke=\"var(--brand)\" stroke-width=\"1\" opacity=\".7\"></path>",
    "defIds": [],
    "defsXml": ""
  },
  "s2-egy": {
    "key": "s2-egy",
    "cssClass": "k-egy",
    "series": 2,
    "ornInner": "<rect x=\"0\" y=\"0\" width=\"296\" height=\"14\" fill=\"var(--bd)\"></rect><rect x=\"0\" y=\"0\" width=\"296\" height=\"14\" fill=\"url(#egy)\"></rect><rect x=\"0\" y=\"173\" width=\"296\" height=\"14\" fill=\"var(--bd)\"></rect><rect x=\"0\" y=\"173\" width=\"296\" height=\"14\" fill=\"url(#egy)\"></rect><g stroke=\"#C79A2E\" stroke-width=\"1\"><path d=\"M0 16.5H296M0 170.5H296\"></path></g><g fill=\"none\" stroke=\"var(--bd)\" stroke-width=\".9\" opacity=\".7\"><circle cx=\"234\" cy=\"78\" r=\"64\"></circle><circle cx=\"234\" cy=\"78\" r=\"58\" stroke-dasharray=\"1 3\"></circle></g><g stroke=\"var(--bd)\" stroke-width=\".9\" opacity=\".6\"><path d=\"M300.0 78.0L308.0 78.0\"></path><path d=\"M297.8 95.1L305.5 97.2\"></path><path d=\"M291.2 111.0L298.1 115.0\"></path><path d=\"M280.7 124.7L286.3 130.3\"></path><path d=\"M267.0 135.2L271.0 142.1\"></path><path d=\"M251.1 141.8L253.2 149.5\"></path><path d=\"M234.0 144.0L234.0 152.0\"></path><path d=\"M216.9 141.8L214.8 149.5\"></path><path d=\"M201.0 135.2L197.0 142.1\"></path><path d=\"M187.3 124.7L181.7 130.3\"></path><path d=\"M176.8 111.0L169.9 115.0\"></path><path d=\"M170.2 95.1L162.5 97.2\"></path><path d=\"M168.0 78.0L160.0 78.0\"></path><path d=\"M170.2 60.9L162.5 58.8\"></path><path d=\"M176.8 45.0L169.9 41.0\"></path><path d=\"M187.3 31.3L181.7 25.7\"></path><path d=\"M201.0 20.8L197.0 13.9\"></path><path d=\"M216.9 14.2L214.8 6.5\"></path><path d=\"M234.0 12.0L234.0 4.0\"></path><path d=\"M251.1 14.2L253.2 6.5\"></path><path d=\"M267.0 20.8L271.0 13.9\"></path><path d=\"M280.7 31.3L286.3 25.7\"></path><path d=\"M291.2 45.0L298.1 41.0\"></path><path d=\"M297.8 60.9L305.5 58.8\"></path></g>",
    "defIds": [
      "egy"
    ],
    "defsXml": "<pattern id=\"egy\" width=\"24\" height=\"14\" patternUnits=\"userSpaceOnUse\"><circle cx=\"5\" cy=\"7\" r=\"2.4\" fill=\"#E2B84A\"></circle><path d=\"M10 10l2-6 2 6 2-6 2 6\" fill=\"none\" stroke=\"#E2B84A\" stroke-width=\"1.2\"></path><rect x=\"21\" y=\"3\" width=\"1.8\" height=\"8\" fill=\"#E2B84A\"></rect></pattern>"
  },
  "s2-isl": {
    "key": "s2-isl",
    "cssClass": "k-isl",
    "series": 2,
    "ornInner": "<rect width=\"296\" height=\"187\" fill=\"url(#isl)\" opacity=\".5\"></rect><polygon points=\"234.0,-2.0 257.0,22.6 290.6,21.4 289.4,55.0 314.0,78.0 289.4,101.0 290.6,134.6 257.0,133.4 234.0,158.0 211.0,133.4 177.4,134.6 178.6,101.0 154.0,78.0 178.6,55.0 177.4,21.4 211.0,22.6\" fill=\"var(--bd)\" stroke=\"#E9C874\" stroke-width=\"1.3\" opacity=\".95\"></polygon><polygon points=\"260.8,13.3 280.7,31.3 298.7,51.2 300.0,78.0 298.7,104.8 280.7,124.7 260.8,142.7 234.0,144.0 207.2,142.7 187.3,124.7 169.3,104.8 168.0,78.0 169.3,51.2 187.3,31.3 207.2,13.3 234.0,12.0\" fill=\"none\" stroke=\"#E9C874\" stroke-width=\".8\" opacity=\".8\"></polygon><rect x=\"6\" y=\"6\" width=\"284\" height=\"175\" rx=\"6\" fill=\"none\" stroke=\"#E9C874\" stroke-width=\"1\" opacity=\".85\"></rect><rect x=\"10\" y=\"10\" width=\"276\" height=\"167\" rx=\"4\" fill=\"none\" stroke=\"#E9C874\" stroke-width=\".5\" opacity=\".7\"></rect>",
    "defIds": [
      "isl"
    ],
    "defsXml": "<pattern id=\"isl\" width=\"28\" height=\"28\" patternUnits=\"userSpaceOnUse\"><path d=\"M14 3l3.2 7.8L25 14l-7.8 3.2L14 25l-3.2-7.8L3 14l7.8-3.2z\" fill=\"none\" stroke=\"#E9C874\" stroke-width=\".8\"></path><path d=\"M0 0l3 3-3 3-3-3zM28 0l3 3-3 3-3-3zM0 28l3 3-3 3-3-3zM28 28l3 3-3 3-3-3z\" fill=\"#E9C874\" opacity=\".6\"></path></pattern>"
  },
  "s2-jp": {
    "key": "s2-jp",
    "cssClass": "k-jp",
    "series": 2,
    "ornInner": "<rect x=\"168\" y=\"134\" width=\"128\" height=\"53\" fill=\"url(#sei)\" opacity=\".5\"></rect><rect x=\"8\" y=\"0\" width=\"2.5\" height=\"187\" fill=\"var(--brand)\"></rect><g><rect x=\"150\" y=\"146\" width=\"22\" height=\"22\" rx=\"3\" fill=\"var(--brand)\"></rect><circle cx=\"161\" cy=\"157\" r=\"6\" fill=\"none\" stroke=\"var(--bi)\" stroke-width=\"1.6\"></circle><circle cx=\"161\" cy=\"157\" r=\"1.8\" fill=\"var(--bi)\"></circle></g>",
    "defIds": [
      "sei"
    ],
    "defsXml": "<pattern id=\"sei\" width=\"20\" height=\"10\" patternUnits=\"userSpaceOnUse\"><g fill=\"none\" stroke=\"var(--bd)\" stroke-width=\".7\"><circle cx=\"0\" cy=\"10\" r=\"10\"></circle><circle cx=\"0\" cy=\"10\" r=\"7\"></circle><circle cx=\"0\" cy=\"10\" r=\"4\"></circle><circle cx=\"20\" cy=\"10\" r=\"10\"></circle><circle cx=\"20\" cy=\"10\" r=\"7\"></circle><circle cx=\"20\" cy=\"10\" r=\"4\"></circle><circle cx=\"10\" cy=\"5\" r=\"10\"></circle><circle cx=\"10\" cy=\"5\" r=\"7\"></circle><circle cx=\"10\" cy=\"5\" r=\"4\"></circle></g></pattern>"
  },
  "s2-roc": {
    "key": "s2-roc",
    "cssClass": "k-roc",
    "series": 2,
    "ornInner": "<g fill=\"none\" stroke=\"#B98368\" stroke-width=\"1.4\" stroke-linecap=\"round\"><path d=\"M8 46C6 22 26 8 50 10C38 14 32 24 36 34C26 28 14 34 8 46Z\"></path><path d=\"M12 14C22 10 34 8 44 10\"></path><path d=\"M288 150C290 168 270 180 248 178C262 172 268 164 264 154C276 160 284 156 288 150Z\"></path><path d=\"M120 187a28 28 0 0 1 56 0Z\"></path><path d=\"M148 187L123.8 173.0\"></path><path d=\"M148 187L134.0 162.8\"></path><path d=\"M148 187L148.0 159.0\"></path><path d=\"M148 187L162.0 162.8\"></path><path d=\"M148 187L172.2 173.0\"></path><path d=\"M148 187L176.0 187.0\"></path></g><g fill=\"var(--bl)\" opacity=\".8\"><ellipse cx=\"60\" cy=\"24\" rx=\"10\" ry=\"4\" transform=\"rotate(-25 60 24)\"></ellipse><ellipse cx=\"270\" cy=\"168\" rx=\"9\" ry=\"4\" transform=\"rotate(30 270 168)\"></ellipse></g>",
    "defIds": [],
    "defsXml": ""
  },
  "s2-acr": {
    "key": "s2-acr",
    "cssClass": "k-acr",
    "series": 2,
    "ornInner": "<rect width=\"296\" height=\"187\" fill=\"url(#acr)\"></rect><rect x=\"3\" y=\"3\" width=\"290\" height=\"181\" rx=\"8\" fill=\"none\" stroke=\"var(--bd)\" stroke-width=\"5\"></rect><rect x=\"9\" y=\"9\" width=\"278\" height=\"169\" rx=\"4\" fill=\"none\" stroke=\"var(--bd)\" stroke-width=\".8\" opacity=\".7\"></rect>",
    "defIds": [
      "acr"
    ],
    "defsXml": "<pattern id=\"acr\" width=\"56\" height=\"56\" patternUnits=\"userSpaceOnUse\"><g fill=\"none\" stroke=\"var(--bd)\" stroke-width=\"1\" opacity=\".5\"><path d=\"M28 56C28 42 16 36 16 22C16 12 22 6 28 0M28 56C28 42 40 36 40 22C40 12 34 6 28 0\"></path></g><g fill=\"var(--bd)\" opacity=\".28\"><ellipse cx=\"18\" cy=\"40\" rx=\"9\" ry=\"4\" transform=\"rotate(-35 18 40)\"></ellipse><ellipse cx=\"38\" cy=\"40\" rx=\"9\" ry=\"4\" transform=\"rotate(35 38 40)\"></ellipse><ellipse cx=\"16\" cy=\"22\" rx=\"8\" ry=\"3.6\" transform=\"rotate(-60 16 22)\"></ellipse><ellipse cx=\"40\" cy=\"22\" rx=\"8\" ry=\"3.6\" transform=\"rotate(60 40 22)\"></ellipse></g><circle cx=\"28\" cy=\"6\" r=\"2.4\" fill=\"var(--brand)\"></circle></pattern>"
  },
  "s2-pt": {
    "key": "s2-pt",
    "cssClass": "k-pt",
    "series": 2,
    "ornInner": "<rect x=\"2.5\" y=\"2.5\" width=\"291\" height=\"182\" rx=\"9\" fill=\"none\" stroke=\"#fff\" stroke-width=\"5\" opacity=\".9\"></rect><circle cx=\"150\" cy=\"150\" r=\"13\" fill=\"var(--brand)\" opacity=\".9\"></circle>",
    "defIds": [],
    "defsXml": ""
  },
  "s2-cub": {
    "key": "s2-cub",
    "cssClass": "k-cub",
    "series": 2,
    "ornInner": "<polygon points=\"0,0 120,0 80,70 0,50\" fill=\"#B59E6B\" stroke=\"#1A1510\" stroke-width=\"1.2\"></polygon><polygon points=\"120,0 296,0 296,60 170,40\" fill=\"#8B7A5A\" stroke=\"#1A1510\" stroke-width=\"1.2\"></polygon><polygon points=\"0,50 80,70 60,187 0,187\" fill=\"#5F5442\" stroke=\"#1A1510\" stroke-width=\"1.2\"></polygon><polygon points=\"80,70 170,40 150,130 100,150\" fill=\"#E6D9B6\" stroke=\"#1A1510\" stroke-width=\"1.2\"></polygon><polygon points=\"170,40 296,60 296,187 230,187 150,130\" fill=\"var(--brand)\" stroke=\"#1A1510\" stroke-width=\"1.2\" opacity=\".88\"></polygon><polygon points=\"60,187 100,150 150,130 230,187\" fill=\"#A38B5A\" stroke=\"#1A1510\" stroke-width=\"1.2\"></polygon><g fill=\"none\" stroke=\"#1A1510\" stroke-width=\"1\"><path d=\"M100 150A64 64 0 0 1 170 40\"></path><path d=\"M20 60L40 100M30 62L50 104M40 64L60 108\" opacity=\".5\"></path><path d=\"M200 150l20-40M210 154l20-40\" opacity=\".5\"></path></g>",
    "defIds": [],
    "defsXml": ""
  },
  "s2-con": {
    "key": "s2-con",
    "cssClass": "k-con",
    "series": 2,
    "ornInner": "<polygon points=\"0,187 0,92 118,187\" fill=\"var(--brand)\"></polygon><rect x=\"-30\" y=\"150\" width=\"360\" height=\"13\" fill=\"#111\" transform=\"rotate(-18 148 93)\"></rect><circle cx=\"258\" cy=\"158\" r=\"18\" fill=\"none\" stroke=\"#111\" stroke-width=\"3\"></circle><path d=\"M0 40L186 0\" stroke=\"#111\" stroke-width=\"1.2\"></path><path d=\"M0 46L186 6\" stroke=\"#111\" stroke-width=\".6\"></path>",
    "defIds": [],
    "defsXml": ""
  },
  "s2-ds": {
    "key": "s2-ds",
    "cssClass": "k-ds",
    "series": 2,
    "ornInner": "<rect x=\"0\" y=\"0\" width=\"182\" height=\"46\" fill=\"var(--brand)\"></rect><rect x=\"0\" y=\"164\" width=\"112\" height=\"23\" fill=\"#1E4DB7\"></rect><rect x=\"112\" y=\"164\" width=\"70\" height=\"23\" fill=\"#F2D200\"></rect><rect x=\"182\" y=\"164\" width=\"114\" height=\"23\" fill=\"#D62718\"></rect><rect x=\"180\" y=\"0\" width=\"5\" height=\"164\" fill=\"#0A0A0A\"></rect><rect x=\"0\" y=\"44\" width=\"182\" height=\"5\" fill=\"#0A0A0A\"></rect><rect x=\"0\" y=\"162\" width=\"296\" height=\"5\" fill=\"#0A0A0A\"></rect><rect x=\"110\" y=\"164\" width=\"4\" height=\"23\" fill=\"#0A0A0A\"></rect>",
    "defIds": [],
    "defsXml": ""
  },
  "s2-mcm": {
    "key": "s2-mcm",
    "cssClass": "k-mcm",
    "series": 2,
    "ornInner": "<circle cx=\"296\" cy=\"0\" r=\"54\" fill=\"var(--brand)\"></circle><g stroke=\"#D9A21B\" stroke-width=\"2.4\" stroke-linecap=\"round\" fill=\"#D9A21B\"><path d=\"M262 158L284.0 158.0\"></path><circle cx=\"284.0\" cy=\"158.0\" r=\"3\" stroke=\"none\"></circle><path d=\"M262 158L277.6 173.6\"></path><circle cx=\"277.6\" cy=\"173.6\" r=\"3\" stroke=\"none\"></circle><path d=\"M262 158L262.0 180.0\"></path><circle cx=\"262.0\" cy=\"180.0\" r=\"3\" stroke=\"none\"></circle><path d=\"M262 158L246.4 173.6\"></path><circle cx=\"246.4\" cy=\"173.6\" r=\"3\" stroke=\"none\"></circle><path d=\"M262 158L240.0 158.0\"></path><circle cx=\"240.0\" cy=\"158.0\" r=\"3\" stroke=\"none\"></circle><path d=\"M262 158L246.4 142.4\"></path><circle cx=\"246.4\" cy=\"142.4\" r=\"3\" stroke=\"none\"></circle><path d=\"M262 158L262.0 136.0\"></path><circle cx=\"262.0\" cy=\"136.0\" r=\"3\" stroke=\"none\"></circle><path d=\"M262 158L277.6 142.4\"></path><circle cx=\"277.6\" cy=\"142.4\" r=\"3\" stroke=\"none\"></circle></g><circle cx=\"262\" cy=\"158\" r=\"5\" fill=\"#D9A21B\"></circle><path d=\"M170 178C178 162 202 160 212 170C196 168 184 172 170 178Z\" fill=\"#2F7F7A\"></path><g stroke=\"#2F7F7A\" stroke-width=\"1.2\" opacity=\".6\"><path d=\"M140 140l30-14M144 148l30-14\"></path></g>",
    "defIds": [],
    "defsXml": ""
  },
  "s2-pop": {
    "key": "s2-pop",
    "cssClass": "k-pop",
    "series": 2,
    "ornInner": "<rect x=\"1.5\" y=\"1.5\" width=\"293\" height=\"184\" rx=\"10\" fill=\"none\" stroke=\"#000\" stroke-width=\"3\"></rect><polygon points=\"262.0,-14.0 266.5,0.5 276.8,-10.6 274.5,4.4 288.6,-1.2 280.0,11.3 295.1,12.4 282.0,20.0 295.1,27.6 280.0,28.7 288.6,41.2 274.5,35.6 276.8,50.6 266.5,39.5 262.0,54.0 257.5,39.5 247.2,50.6 249.5,35.6 235.4,41.2 244.0,28.7 228.9,27.6 242.0,20.0 228.9,12.4 244.0,11.3 235.4,-1.2 249.5,4.4 247.2,-10.6 257.5,0.5\" fill=\"#FFD92E\" stroke=\"#000\" stroke-width=\"2.5\"></polygon>",
    "defIds": [],
    "defsXml": ""
  },
  "s2-op": {
    "key": "s2-op",
    "cssClass": "k-op",
    "series": 2,
    "ornInner": "<circle cx=\"234\" cy=\"78\" r=\"70\" fill=\"none\" stroke=\"var(--brand)\" stroke-width=\"7\"></circle><rect x=\"1.5\" y=\"1.5\" width=\"293\" height=\"184\" rx=\"10\" fill=\"none\" stroke=\"#000\" stroke-width=\"3\"></rect>",
    "defIds": [],
    "defsXml": ""
  },
  "s2-mem": {
    "key": "s2-mem",
    "cssClass": "k-mem",
    "series": 2,
    "ornInner": "<path d=\"M18 112q6 -12 12 0t12 0t12 0t12 0t12 0\" fill=\"none\" stroke=\"#000\" stroke-width=\"2.6\" stroke-linecap=\"round\"></path><polygon points=\"150,176 172,176 161,154\" fill=\"var(--brand)\" stroke=\"#000\" stroke-width=\"2\"></polygon><polygon points=\"198,124 220,124 209,146\" fill=\"#2BB3A3\" stroke=\"#000\" stroke-width=\"2\"></polygon><circle cx=\"206\" cy=\"166\" r=\"9\" fill=\"#FFD23F\" stroke=\"#000\" stroke-width=\"2\"></circle><circle cx=\"140\" cy=\"130\" r=\"6\" fill=\"#F28AB2\" stroke=\"#000\" stroke-width=\"2\"></circle><g fill=\"#000\"><circle cx=\"196\" cy=\"10\" r=\"1.8\"></circle><circle cx=\"206\" cy=\"10\" r=\"1.8\"></circle><circle cx=\"216\" cy=\"10\" r=\"1.8\"></circle><circle cx=\"226\" cy=\"10\" r=\"1.8\"></circle><circle cx=\"236\" cy=\"10\" r=\"1.8\"></circle><circle cx=\"196\" cy=\"20\" r=\"1.8\"></circle><circle cx=\"206\" cy=\"20\" r=\"1.8\"></circle><circle cx=\"216\" cy=\"20\" r=\"1.8\"></circle></g><rect x=\"262\" y=\"132\" width=\"16\" height=\"16\" fill=\"#F28AB2\" stroke=\"#000\" stroke-width=\"2\" transform=\"rotate(18 270 140)\"></rect><path d=\"M150 112l8 -8 8 8 8 -8 8 8\" fill=\"none\" stroke=\"var(--brand)\" stroke-width=\"3\" stroke-linecap=\"round\"></path>",
    "defIds": [],
    "defsXml": ""
  },
  "s2-syn": {
    "key": "s2-syn",
    "cssClass": "k-syn",
    "series": 2,
    "ornInner": "<g fill=\"#fff\" opacity=\".8\"><circle cx=\"30\" cy=\"30\" r=\"1\"></circle><circle cx=\"90\" cy=\"18\" r=\"1.2\"></circle><circle cx=\"140\" cy=\"40\" r=\".8\"></circle><circle cx=\"270\" cy=\"14\" r=\"1\"></circle><circle cx=\"60\" cy=\"70\" r=\".9\"></circle></g><circle cx=\"148\" cy=\"118\" r=\"46\" fill=\"url(#sun)\" mask=\"url(#slit)\"></circle><path d=\"M0 126L28 106L52 122L88 98L118 124L148 112L178 126L214 100L246 124L270 108L296 124V187H0Z\" fill=\"#150826\"></path><g stroke=\"#FF4FD8\" stroke-width=\".8\" opacity=\".75\" fill=\"none\"><path d=\"M0 126H296\"></path><path d=\"M0 128.6H296\"></path><path d=\"M0 136.4H296\"></path><path d=\"M0 149.4H296\"></path><path d=\"M0 167.6H296\"></path><path d=\"M0 191.0H296\"></path><path d=\"M148 126L-192.0 187\"></path><path d=\"M148 126L-158.0 187\"></path><path d=\"M148 126L-124.0 187\"></path><path d=\"M148 126L-90.0 187\"></path><path d=\"M148 126L-56.0 187\"></path><path d=\"M148 126L-22.0 187\"></path><path d=\"M148 126L12.0 187\"></path><path d=\"M148 126L46.0 187\"></path><path d=\"M148 126L80.0 187\"></path><path d=\"M148 126L114.0 187\"></path><path d=\"M148 126L148.0 187\"></path><path d=\"M148 126L182.0 187\"></path><path d=\"M148 126L216.0 187\"></path><path d=\"M148 126L250.0 187\"></path><path d=\"M148 126L284.0 187\"></path><path d=\"M148 126L318.0 187\"></path><path d=\"M148 126L352.0 187\"></path><path d=\"M148 126L386.0 187\"></path><path d=\"M148 126L420.0 187\"></path><path d=\"M148 126L454.0 187\"></path><path d=\"M148 126L488.0 187\"></path></g>",
    "defIds": [
      "sun",
      "slit"
    ],
    "defsXml": "<linearGradient id=\"sun\" x1=\"0\" y1=\"0\" x2=\"0\" y2=\"1\"><stop offset=\"0\" stop-color=\"#FFE45C\"></stop><stop offset=\".55\" stop-color=\"#FF7A59\"></stop><stop offset=\"1\" stop-color=\"#FF3CAC\"></stop></linearGradient><mask id=\"slit\" maskUnits=\"userSpaceOnUse\" x=\"0\" y=\"0\" width=\"296\" height=\"187\"><rect width=\"296\" height=\"187\" fill=\"#fff\"></rect><rect y=\"112\" width=\"296\" height=\"2\" fill=\"#000\"></rect><rect y=\"119\" width=\"296\" height=\"3\" fill=\"#000\"></rect><rect y=\"127\" width=\"296\" height=\"4\" fill=\"#000\"></rect></mask>"
  },
  "s2-car": {
    "key": "s2-car",
    "cssClass": "k-car",
    "series": 2,
    "ornInner": "<rect x=\"0\" y=\"176\" width=\"296\" height=\"3\" fill=\"var(--brand)\"></rect><rect x=\"0\" y=\"181\" width=\"296\" height=\"1.5\" fill=\"var(--bl)\"></rect><g fill=\"none\" stroke=\"var(--bl)\" stroke-width=\"1.4\"><path d=\"M8 24V8h16M272 8h16v16\"></path></g>",
    "defIds": [],
    "defsXml": ""
  },
  "s2-aur": {
    "key": "s2-aur",
    "cssClass": "k-aur",
    "series": 2,
    "ornInner": "<rect x=\"8\" y=\"8\" width=\"170\" height=\"171\" rx=\"10\" fill=\"rgba(255,255,255,.10)\" stroke=\"rgba(255,255,255,.28)\" stroke-width=\"1\"></rect>",
    "defIds": [],
    "defsXml": ""
  },
  // ======================== SERIES 3 (16 TECHNIQUES & MATERIALS) ========================
  "s3-ama": {
    "key": "s3-ama",
    "cssClass": "k-ama",
    "series": 3,
    "ornInner": "<rect x=\"0\" y=\"0\" width=\"296\" height=\"11\" fill=\"url(#amz)\"></rect><rect x=\"0\" y=\"176\" width=\"296\" height=\"11\" fill=\"url(#amz)\"></rect><rect x=\"0\" y=\"11\" width=\"296\" height=\"1.5\" fill=\"var(--brand)\" opacity=\".85\"></rect><rect x=\"0\" y=\"174.5\" width=\"296\" height=\"1.5\" fill=\"var(--brand)\" opacity=\".85\"></rect><rect x=\"14\" y=\"18\" width=\"268\" height=\"151\" fill=\"url(#amzbg)\" opacity=\".22\"></rect><g fill=\"none\" stroke=\"var(--brand)\" stroke-width=\"1.2\" opacity=\".75\"><path d=\"M152 145l8-11 8 11-8 11z\"></path><circle cx=\"160\" cy=\"145\" r=\"2\" fill=\"#2B1B12\" stroke=\"none\"></circle></g>",
    "defIds": ["amz", "amzbg"],
    "defsXml": "<pattern id=\"amz\" width=\"16\" height=\"11\" patternUnits=\"userSpaceOnUse\"><rect width=\"16\" height=\"11\" fill=\"#2B1B12\"></rect><path d=\"M0 9L8 2L16 9\" fill=\"none\" stroke=\"#EFE6D5\" stroke-width=\"1.8\"></path><polygon points=\"8,4.5 10.5,7.5 8,10.5 5.5,7.5\" fill=\"var(--brand)\"></polygon><circle cx=\"0\" cy=\"5.5\" r=\"1\" fill=\"var(--bl)\"></circle><circle cx=\"16\" cy=\"5.5\" r=\"1\" fill=\"var(--bl)\"></circle></pattern><pattern id=\"amzbg\" width=\"18\" height=\"18\" patternUnits=\"userSpaceOnUse\"><path d=\"M9 1L17 9L9 17L1 9Z\" fill=\"none\" stroke=\"#7B5E42\" stroke-width=\".6\"></path><circle cx=\"9\" cy=\"9\" r=\"1\" fill=\"#7B5E42\"></circle></pattern>"
  },
  "s3-enl": {
    "key": "s3-enl",
    "cssClass": "k-enl",
    "series": 3,
    "ornInner": "<rect x=\"8\" y=\"8\" width=\"280\" height=\"171\" rx=\"4\" fill=\"none\" stroke=\"url(#enlg)\" stroke-width=\"1.6\"></rect><rect x=\"12\" y=\"12\" width=\"272\" height=\"163\" rx=\"2\" fill=\"none\" stroke=\"url(#enlg)\" stroke-width=\".8\"></rect><g><circle cx=\"10\" cy=\"10\" r=\"4\" fill=\"#1D4B8F\" stroke=\"#C9A24B\" stroke-width=\"1.1\"></circle><circle cx=\"286\" cy=\"10\" r=\"4\" fill=\"#9E2323\" stroke=\"#C9A24B\" stroke-width=\"1.1\"></circle><circle cx=\"10\" cy=\"177\" r=\"4\" fill=\"#9E2323\" stroke=\"#C9A24B\" stroke-width=\"1.1\"></circle><circle cx=\"286\" cy=\"177\" r=\"4\" fill=\"#1D4B8F\" stroke=\"#C9A24B\" stroke-width=\"1.1\"></circle></g><g fill=\"none\" stroke=\"#C9A24B\" stroke-width=\"1.1\" opacity=\".85\"><path d=\"M24 167c14-12 28-12 42 0c12 10 26 10 38 0c12-10 26-10 38 0\"></path><path d=\"M160 156c8-14 22-14 28 0c-6 8-18 8-28 0z\" fill=\"#1D4B8F\" opacity=\".75\"></path><circle cx=\"148\" cy=\"160\" r=\"5\" fill=\"var(--brand)\" stroke=\"#C9A24B\"></circle><ellipse cx=\"84\" cy=\"166\" rx=\"7\" ry=\"3\" fill=\"#9E2323\" stroke=\"#C9A24B\" transform=\"rotate(-22 84 166)\"></ellipse><ellipse cx=\"124\" cy=\"166\" rx=\"7\" ry=\"3\" fill=\"#1D4B8F\" stroke=\"#C9A24B\" transform=\"rotate(18 124 166)\"></ellipse></g>",
    "defIds": ["enlg"],
    "defsXml": "<linearGradient id=\"enlg\" x1=\"0\" y1=\"0\" x2=\"296\" y2=\"187\" gradientUnits=\"userSpaceOnUse\"><stop offset=\"0\" stop-color=\"#E8CB7D\"></stop><stop offset=\".5\" stop-color=\"#C9A24B\"></stop><stop offset=\"1\" stop-color=\"#8E6A22\"></stop></linearGradient>"
  },
  "s3-xyl": {
    "key": "s3-xyl",
    "cssClass": "k-xyl",
    "series": 3,
    "ornInner": "<g stroke=\"#111111\" stroke-linecap=\"round\"><path d=\"M234 78L12 10M234 78L52 6M234 78L94 6M234 78L136 6M234 78L178 6M234 78L216 6M234 78L254 6M234 78L290 14M234 78L290 48M234 78L290 88M234 78L290 128M234 78L286 178M234 78L238 180M234 78L188 180M234 78L132 180M234 78L64 176M234 78L12 146M234 78L12 102M234 78L12 58\" stroke-width=\"1.2\" opacity=\".45\"></path></g><rect x=\"10\" y=\"10\" width=\"164\" height=\"34\" rx=\"2\" fill=\"#F3ECD9\" stroke=\"#111111\" stroke-width=\"1.2\"></rect><rect x=\"10\" y=\"118\" width=\"164\" height=\"56\" rx=\"2\" fill=\"#F3ECD9\" stroke=\"#111111\" stroke-width=\"1.2\"></rect><rect x=\"3\" y=\"3\" width=\"290\" height=\"181\" fill=\"none\" stroke=\"#111111\" stroke-width=\"4\" stroke-dasharray=\"18 2 9 2\"></rect><rect x=\"8\" y=\"8\" width=\"280\" height=\"171\" fill=\"none\" stroke=\"var(--brand)\" stroke-width=\"1\" opacity=\".7\"></rect>",
    "defIds": [],
    "defsXml": ""
  },
  "s3-typ": {
    "key": "s3-typ",
    "cssClass": "k-typ",
    "series": 3,
    "ornInner": "<rect width=\"296\" height=\"187\" fill=\"url(#laid)\" opacity=\".45\"></rect><rect x=\"10.5\" y=\"10.5\" width=\"275\" height=\"166\" rx=\"3\" fill=\"none\" stroke=\"#FFFFFF\" stroke-width=\"1\" opacity=\".8\"></rect><rect x=\"10\" y=\"10\" width=\"276\" height=\"167\" rx=\"3\" fill=\"none\" stroke=\"var(--bd)\" stroke-width=\".9\" opacity=\".35\"></rect><g transform=\"translate(148 166)\" fill=\"var(--brand)\" opacity=\".9\"><path d=\"M0-8c3 2.5 5 5 0 11c-5-6-3-8.5 0-11z\"></path><path d=\"M-2 0c-5-2-8-1-11 2c4 1 7 1 11-2zM2 0c5-2 8-1 11 2c-4 1-7 1-11-2z\" opacity=\".85\"></path></g>",
    "defIds": ["laid"],
    "defsXml": "<pattern id=\"laid\" width=\"24\" height=\"6\" patternUnits=\"userSpaceOnUse\"><path d=\"M0 3H24\" stroke=\"#B7AF9C\" stroke-width=\".45\" opacity=\".5\"></path><path d=\"M12 0V6\" stroke=\"#B7AF9C\" stroke-width=\".35\" opacity=\".25\"></path></pattern>"
  },
  "s3-izn": {
    "key": "s3-izn",
    "cssClass": "k-izn",
    "series": 3,
    "ornInner": "<rect x=\"0\" y=\"0\" width=\"296\" height=\"13\" fill=\"url(#iznh)\"></rect><rect x=\"0\" y=\"174\" width=\"296\" height=\"13\" fill=\"url(#iznh)\"></rect><path d=\"M0 13.5H296M0 173.5H296\" stroke=\"#22989D\" stroke-width=\"1.2\"></path><g transform=\"translate(152 146)\" opacity=\".85\"><path d=\"M0 24c-2-12 0-22 0-30\" fill=\"none\" stroke=\"#22989D\" stroke-width=\"1.4\"></path><path d=\"M0 12c-8-4-12-10-8-16c4 4 7 9 8 16zM0 12c8-4 12-10 8-16c-4 4-7 9-8 16z\" fill=\"#22989D\"></path><path d=\"M0-18c-5 5-6 12 0 15c6-3 5-10 0-15z\" fill=\"var(--brand)\"></path><path d=\"M-5-8c-4 2-3 8 4 8M5-8c4 2 3 8-4 8\" fill=\"none\" stroke=\"#153E8A\" stroke-width=\"1.3\"></path></g>",
    "defIds": ["iznh"],
    "defsXml": "<pattern id=\"iznh\" width=\"20\" height=\"13\" patternUnits=\"userSpaceOnUse\"><rect width=\"20\" height=\"13\" fill=\"#153E8A\"></rect><path d=\"M0 13a10 10 0 0 1 20 0\" fill=\"#22989D\"></path><circle cx=\"10\" cy=\"10\" r=\"2.4\" fill=\"#F4F5F7\"></circle><circle cx=\"10\" cy=\"10\" r=\"1\" fill=\"var(--brand)\"></circle></pattern>"
  },
  "s3-mar": {
    "key": "s3-mar",
    "cssClass": "k-mar",
    "series": 3,
    "ornInner": "<rect width=\"296\" height=\"187\" fill=\"url(#marq)\" opacity=\".65\"></rect><rect x=\"7\" y=\"7\" width=\"282\" height=\"173\" rx=\"4\" fill=\"none\" stroke=\"#E8D5B0\" stroke-width=\"1.2\" opacity=\".85\"></rect><rect x=\"10\" y=\"10\" width=\"276\" height=\"167\" rx=\"3\" fill=\"none\" stroke=\"#4A2E16\" stroke-width=\".9\"></rect><g transform=\"translate(148 152)\"><polygon points=\"0,-20 5,-5 20,0 5,5 0,20 -5,5 -20,0 -5,-5\" fill=\"#E8D5B0\" stroke=\"#3A2312\" stroke-width=\".8\"></polygon><polygon points=\"12,-12 4,0 12,12 0,4 -12,12 -4,0 -12,-12 0,-4\" fill=\"var(--brand)\" stroke=\"#3A2312\" stroke-width=\".7\"></polygon><circle cx=\"0\" cy=\"0\" r=\"3.2\" fill=\"#3A2312\"></circle></g>",
    "defIds": ["marq"],
    "defsXml": "<pattern id=\"marq\" width=\"24\" height=\"24\" patternUnits=\"userSpaceOnUse\"><polygon points=\"0,0 12,12 0,24\" fill=\"#754C29\"></polygon><polygon points=\"24,0 12,12 24,24\" fill=\"#9C6C42\"></polygon><polygon points=\"0,0 12,12 24,0\" fill=\"#6B4423\"></polygon><polygon points=\"0,24 12,12 24,24\" fill=\"#A6774C\"></polygon></pattern>"
  },
  "s3-pap": {
    "key": "s3-pap",
    "cssClass": "k-pap",
    "series": 3,
    "ornInner": "<rect x=\"6\" y=\"6\" width=\"284\" height=\"175\" rx=\"8\" fill=\"none\" stroke=\"#FFFFFF\" stroke-width=\"2.2\" stroke-dasharray=\"7 3\"></rect><rect x=\"11\" y=\"11\" width=\"274\" height=\"165\" rx=\"5\" fill=\"none\" stroke=\"#FFFFFF\" stroke-width=\".9\" opacity=\".75\"></rect><g fill=\"#FFFFFF\" opacity=\".9\"><circle cx=\"148\" cy=\"156\" r=\"7\"></circle><ellipse cx=\"134\" cy=\"156\" rx=\"7\" ry=\"3.5\"></ellipse><ellipse cx=\"162\" cy=\"156\" rx=\"7\" ry=\"3.5\"></ellipse><ellipse cx=\"148\" cy=\"142\" rx=\"3.5\" ry=\"7\"></ellipse><ellipse cx=\"148\" cy=\"170\" rx=\"3.5\" ry=\"7\"></ellipse><circle cx=\"16\" cy=\"16\" r=\"2.4\"></circle><circle cx=\"280\" cy=\"16\" r=\"2.4\"></circle><circle cx=\"16\" cy=\"171\" r=\"2.4\"></circle><circle cx=\"280\" cy=\"171\" r=\"2.4\"></circle></g>",
    "defIds": [],
    "defsXml": ""
  },
  "s3-aqu": {
    "key": "s3-aqu",
    "cssClass": "k-aqu",
    "series": 3,
    "ornInner": "<circle cx=\"242\" cy=\"68\" r=\"68\" fill=\"url(#aqu1)\" opacity=\".58\"></circle><ellipse cx=\"134\" cy=\"158\" rx=\"74\" ry=\"34\" fill=\"url(#aqu2)\" opacity=\".5\"></ellipse><ellipse cx=\"68\" cy=\"58\" rx=\"56\" ry=\"42\" fill=\"url(#aqu3)\" opacity=\".34\"></ellipse>",
    "defIds": ["aqu1", "aqu2", "aqu3"],
    "defsXml": "<radialGradient id=\"aqu1\" cx=\".5\" cy=\".5\" r=\".5\"><stop offset=\"0\" stop-color=\"var(--brand)\" stop-opacity=\".7\"></stop><stop offset=\".65\" stop-color=\"var(--bl)\" stop-opacity=\".35\"></stop><stop offset=\"1\" stop-color=\"var(--brand)\" stop-opacity=\"0\"></stop></radialGradient><radialGradient id=\"aqu2\" cx=\".5\" cy=\".5\" r=\".5\"><stop offset=\"0\" stop-color=\"#4B7FD1\" stop-opacity=\".65\"></stop><stop offset=\".7\" stop-color=\"#87B3EB\" stop-opacity=\".25\"></stop><stop offset=\"1\" stop-color=\"#4B7FD1\" stop-opacity=\"0\"></stop></radialGradient><radialGradient id=\"aqu3\" cx=\".5\" cy=\".5\" r=\".5\"><stop offset=\"0\" stop-color=\"#E6B84D\" stop-opacity=\".55\"></stop><stop offset=\"1\" stop-color=\"#E6B84D\" stop-opacity=\"0\"></stop></radialGradient>"
  },
  "s3-map": {
    "key": "s3-map",
    "cssClass": "k-map",
    "series": 3,
    "ornInner": "<g fill=\"none\" stroke=\"#8D7552\" stroke-width=\".6\" opacity=\".45\"><path d=\"M0 44Q90 22 180 48T296 36M0 96Q110 74 200 104T296 92M0 148Q95 130 190 156T296 144\"></path><path d=\"M72 0Q84 90 64 187M156 0Q142 95 162 187M234 0Q246 95 228 187\"></path></g><g fill=\"none\" stroke=\"#6B5639\" stroke-width=\".8\" opacity=\".32\"><ellipse cx=\"234\" cy=\"78\" rx=\"62\" ry=\"48\"></ellipse><ellipse cx=\"234\" cy=\"78\" rx=\"48\" ry=\"36\"></ellipse><path d=\"M16 142c24-18 52-14 78 4\"></path></g><g transform=\"translate(152 152)\"><circle r=\"13\" fill=\"none\" stroke=\"#5A462C\" stroke-width=\".9\"></circle><polygon points=\"0,-13 2.5,-2.5 13,0 2.5,2.5 0,13 -2.5,2.5 -13,0 -2.5,-2.5\" fill=\"var(--brand)\" stroke=\"#3A2D1A\" stroke-width=\".6\"></polygon></g><rect x=\"7\" y=\"7\" width=\"282\" height=\"173\" fill=\"none\" stroke=\"#6B5639\" stroke-width=\".9\" opacity=\".7\"></rect><text x=\"14\" y=\"176\" font-family=\"JetBrains Mono\" font-size=\"5.2\" letter-spacing=\".8\" fill=\"#5A462C\" opacity=\".75\">36°28′N 2°49′E</text>",
    "defIds": [],
    "defsXml": ""
  },
  "s3-vit": {
    "key": "s3-vit",
    "cssClass": "k-vit",
    "series": 3,
    "ornInner": "<g stroke=\"#0B0D11\" stroke-width=\"3\" stroke-linejoin=\"round\"><polygon points=\"0,0 130,0 98,54 0,44\" fill=\"#1B435D\"></polygon><polygon points=\"130,0 296,0 296,46 184,36 98,54\" fill=\"#2B5B3F\"></polygon><polygon points=\"0,44 98,54 114,116 0,118\" fill=\"#8E5B1E\"></polygon><polygon points=\"98,54 184,36 176,120 114,116\" fill=\"var(--brand)\" opacity=\".75\"></polygon><polygon points=\"184,36 296,46 296,138 176,120\" fill=\"#245075\"></polygon><polygon points=\"0,118 114,116 122,187 0,187\" fill=\"#6D222B\"></polygon><polygon points=\"114,116 176,120 206,187 122,187\" fill=\"#C48F2D\"></polygon><polygon points=\"176,120 296,138 296,187 206,187\" fill=\"#1E493C\"></polygon></g><rect x=\"10\" y=\"10\" width=\"164\" height=\"36\" rx=\"4\" fill=\"rgba(13,16,22,.82)\" stroke=\"#0B0D11\" stroke-width=\"1.4\"></rect><rect x=\"10\" y=\"116\" width=\"164\" height=\"60\" rx=\"4\" fill=\"rgba(13,16,22,.84)\" stroke=\"#0B0D11\" stroke-width=\"1.4\"></rect><rect x=\"2\" y=\"2\" width=\"292\" height=\"183\" rx=\"8\" fill=\"none\" stroke=\"#0B0D11\" stroke-width=\"4\"></rect>",
    "defIds": [],
    "defsXml": ""
  },
  "s3-cui": {
    "key": "s3-cui",
    "cssClass": "k-cui",
    "series": 3,
    "ornInner": "<rect x=\"8\" y=\"8\" width=\"280\" height=\"171\" rx=\"7\" fill=\"none\" stroke=\"#EDE0C6\" stroke-width=\"1.3\" stroke-dasharray=\"5 3.5\" opacity=\".88\"></rect><rect x=\"13\" y=\"13\" width=\"270\" height=\"161\" rx=\"4\" fill=\"none\" stroke=\"url(#cuig)\" stroke-width=\".9\" opacity=\".85\"></rect><circle cx=\"156\" cy=\"155\" r=\"8\" fill=\"var(--brand)\" stroke=\"#D4AF37\" stroke-width=\"1\"></circle>",
    "defIds": ["cuig"],
    "defsXml": "<linearGradient id=\"cuig\" x1=\"0\" y1=\"0\" x2=\"296\" y2=\"187\" gradientUnits=\"userSpaceOnUse\"><stop offset=\"0\" stop-color=\"#F4DFA2\"></stop><stop offset=\".5\" stop-color=\"#D4AF37\"></stop><stop offset=\"1\" stop-color=\"#8E6D22\"></stop></linearGradient>"
  },
  "s3-pcb": {
    "key": "s3-pcb",
    "cssClass": "k-pcb",
    "series": 3,
    "ornInner": "<g fill=\"none\" stroke=\"#C8A252\" stroke-width=\"1.3\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M0 64H88L108 84H168\"></path><path d=\"M0 72H78L98 92H164\"></path><path d=\"M24 187V168L42 150H94\"></path><path d=\"M168 158H246L264 140H296\"></path><path d=\"M172 168H256L276 148H296\"></path><path d=\"M220 140V187\"></path></g><g fill=\"#183D2B\" stroke=\"#C8A252\" stroke-width=\"1.4\"><circle cx=\"168\" cy=\"84\" r=\"3\"></circle><circle cx=\"164\" cy=\"92\" r=\"3\"></circle><circle cx=\"94\" cy=\"150\" r=\"3\"></circle><circle cx=\"168\" cy=\"158\" r=\"3\"></circle><circle cx=\"172\" cy=\"168\" r=\"3\"></circle></g><g fill=\"var(--brand)\" opacity=\".9\"><rect x=\"118\" y=\"78\" width=\"8\" height=\"4\" rx=\".5\"></rect><rect x=\"134\" y=\"88\" width=\"8\" height=\"4\" rx=\".5\"></rect></g><g font-family=\"JetBrains Mono\" font-size=\"5.2\" fill=\"#E5F3EA\" opacity=\".85\"><text x=\"116\" y=\"74\">R4</text><text x=\"132\" y=\"100\">C7</text><text x=\"176\" y=\"154\">J2</text><text x=\"246\" y=\"166\">NFC·ANT</text></g>",
    "defIds": [],
    "defsXml": ""
  },
  "s3-ris": {
    "key": "s3-ris",
    "cssClass": "k-ris",
    "series": 3,
    "ornInner": "<g style=\"mix-blend-mode:multiply\"><circle cx=\"144\" cy=\"152\" r=\"26\" fill=\"var(--brand)\" opacity=\".82\"></circle><circle cx=\"170\" cy=\"154\" r=\"22\" fill=\"#2352D1\" opacity=\".78\"></circle><polygon points=\"152,187 196,128 228,187\" fill=\"#FFD02F\" opacity=\".82\"></polygon><rect x=\"216\" y=\"144\" width=\"58\" height=\"26\" fill=\"#2352D1\" opacity=\".75\"></rect></g><rect x=\"6\" y=\"6\" width=\"284\" height=\"175\" fill=\"none\" stroke=\"#2352D1\" stroke-width=\"1\" stroke-dasharray=\"6 4\" opacity=\".5\"></rect>",
    "defIds": [],
    "defsXml": ""
  },
  "s3-pix": {
    "key": "s3-pix",
    "cssClass": "k-pix",
    "series": 3,
    "ornInner": "<g fill=\"#FFF4B8\"><rect x=\"118\" y=\"20\" width=\"3\" height=\"3\"></rect><rect x=\"152\" y=\"32\" width=\"3\" height=\"3\"></rect><rect x=\"138\" y=\"52\" width=\"2\" height=\"2\"></rect><rect x=\"92\" y=\"58\" width=\"3\" height=\"3\"></rect></g><g fill=\"#FF4E6A\" shape-rendering=\"crispEdges\"><rect x=\"102\" y=\"84\" width=\"8\" height=\"4\"></rect><rect x=\"118\" y=\"84\" width=\"8\" height=\"4\"></rect><rect x=\"98\" y=\"88\" width=\"32\" height=\"4\"></rect><rect x=\"98\" y=\"92\" width=\"32\" height=\"4\"></rect><rect x=\"102\" y=\"96\" width=\"24\" height=\"4\"></rect><rect x=\"106\" y=\"100\" width=\"16\" height=\"4\"></rect><rect x=\"110\" y=\"104\" width=\"8\" height=\"4\"></rect></g><g shape-rendering=\"crispEdges\"><rect x=\"0\" y=\"166\" width=\"296\" height=\"21\" fill=\"#2B1C58\"></rect><rect x=\"0\" y=\"174\" width=\"296\" height=\"13\" fill=\"var(--brand)\" opacity=\".6\"></rect><path d=\"M0 164h16v4h16v-4h16v4h16v-4h16v4h16v-4h16v4h16v-4h16v4h16v-4h16v4h16v-4h16v4h16v-4h16v4h16v-4h16v4h8\" stroke=\"#8C69FF\" stroke-width=\"4\" fill=\"none\"></path></g>",
    "defIds": [],
    "defsXml": ""
  },
  "s3-hol": {
    "key": "s3-hol",
    "cssClass": "k-hol",
    "series": 3,
    "ornInner": "<polygon points=\"0,187 120,0 168,0 48,187\" fill=\"url(#holb)\" opacity=\".48\"></polygon><polygon points=\"140,187 248,0 284,0 176,187\" fill=\"url(#holb)\" opacity=\".38\"></polygon><rect x=\"8\" y=\"8\" width=\"280\" height=\"171\" rx=\"8\" fill=\"none\" stroke=\"#FFFFFF\" stroke-width=\"1.4\" opacity=\".85\"></rect><g fill=\"#FFFFFF\" opacity=\".9\"><polygon points=\"152,138 154,144 160,146 154,148 152,154 150,148 144,146 150,144\"></polygon><polygon points=\"168,154 169.5,158.5 174,160 169.5,161.5 168,166 166.5,161.5 162,160 166.5,158.5\"></polygon></g>",
    "defIds": ["holb"],
    "defsXml": "<linearGradient id=\"holb\" x1=\"0\" y1=\"0\" x2=\"1\" y2=\"1\"><stop offset=\"0\" stop-color=\"#FFFFFF\" stop-opacity=\".9\"></stop><stop offset=\".45\" stop-color=\"#B5E2FA\" stop-opacity=\".5\"></stop><stop offset=\"1\" stop-color=\"#F7C6EE\" stop-opacity=\".75\"></stop></linearGradient>"
  },
  "s3-iso": {
    "key": "s3-iso",
    "cssClass": "k-iso",
    "series": 3,
    "ornInner": "<rect width=\"296\" height=\"187\" fill=\"url(#isog)\" opacity=\".42\"></rect><g transform=\"translate(154 156)\"><polygon points=\"0,-20 18,-10 0,0 -18,-10\" fill=\"var(--bl)\" stroke=\"#181A20\" stroke-width=\".9\"></polygon><polygon points=\"-18,-10 0,0 0,20 -18,10\" fill=\"var(--brand)\" stroke=\"#181A20\" stroke-width=\".9\"></polygon><polygon points=\"18,-10 0,0 0,20 18,10\" fill=\"var(--bd)\" stroke=\"#181A20\" stroke-width=\".9\"></polygon></g><g transform=\"translate(190 156)\"><polygon points=\"0,-12 11,-6 0,0 -11,-6\" fill=\"#FFFFFF\" stroke=\"#181A20\" stroke-width=\".9\"></polygon><polygon points=\"-11,-6 0,0 0,12 -11,6\" fill=\"#D6D3CB\" stroke=\"#181A20\" stroke-width=\".9\"></polygon><polygon points=\"11,-6 0,0 0,12 11,6\" fill=\"#9E9B93\" stroke=\"#181A20\" stroke-width=\".9\"></polygon></g>",
    "defIds": ["isog"],
    "defsXml": "<pattern id=\"isog\" width=\"24\" height=\"14\" patternUnits=\"userSpaceOnUse\"><path d=\"M0 7L12 0L24 7L12 14Z\" fill=\"none\" stroke=\"#B8B4AA\" stroke-width=\".7\"></path></pattern>"
  },

  // ======================== SERIES 4 (16 HERITAGES & EPHEMERA) ========================
  "s4-cun": {
    "key": "s4-cun",
    "cssClass": "k-cun",
    "series": 4,
    "ornInner": "<rect x=\"5\" y=\"5\" width=\"286\" height=\"177\" rx=\"8\" fill=\"none\" stroke=\"#745735\" stroke-width=\"1.4\"></rect><g stroke=\"#745735\" stroke-width=\".7\" opacity=\".45\"><path d=\"M14 54H168M14 70H168M14 86H168M14 102H168\"></path></g><g fill=\"#5C4326\" opacity=\".62\"><polygon points=\"22,50 28,48 25,54\"></polygon><polygon points=\"32,50 40,50 34,53\"></polygon><polygon points=\"46,48 52,50 46,53\"></polygon><polygon points=\"60,64 68,66 60,69\"></polygon><polygon points=\"74,64 78,70 72,70\"></polygon><polygon points=\"86,80 94,82 86,85\"></polygon></g><rect x=\"176\" y=\"138\" width=\"106\" height=\"26\" rx=\"2\" fill=\"#A68960\" stroke=\"#5C4326\" stroke-width=\".9\" opacity=\".82\"></rect><circle cx=\"202\" cy=\"151\" r=\"7\" fill=\"none\" stroke=\"#5C4326\" stroke-width=\"1\"></circle><path d=\"M224 143v16M236 143v16M248 143l8 16\" stroke=\"#5C4326\" stroke-width=\"1.2\" opacity=\".7\"></path>",
    "defIds": [],
    "defsXml": ""
  },
  "s4-gre": {
    "key": "s4-gre",
    "cssClass": "k-gre",
    "series": 4,
    "ornInner": "<rect x=\"0\" y=\"0\" width=\"296\" height=\"15\" fill=\"url(#grep)\"></rect><rect x=\"0\" y=\"172\" width=\"296\" height=\"15\" fill=\"url(#grem)\"></rect><circle cx=\"234\" cy=\"78\" r=\"62\" fill=\"none\" stroke=\"#141210\" stroke-width=\"4\"></circle><circle cx=\"234\" cy=\"78\" r=\"56\" fill=\"none\" stroke=\"#141210\" stroke-width=\"1.2\"></circle><path d=\"M0 16H296M0 171H296\" stroke=\"#141210\" stroke-width=\"1\"></path>",
    "defIds": ["grep", "grem"],
    "defsXml": "<pattern id=\"grep\" width=\"18\" height=\"15\" patternUnits=\"userSpaceOnUse\"><rect width=\"18\" height=\"15\" fill=\"#141210\"></rect><path d=\"M9 2c3 3 4 7 0 11c-4-4-3-8 0-11z\" fill=\"#C86D44\"></path><path d=\"M3 6c2 2 2 5 0 7M15 6c-2 2-2 5 0 7\" stroke=\"#C86D44\" stroke-width=\"1.2\" fill=\"none\"></path></pattern><pattern id=\"grem\" width=\"14\" height=\"15\" patternUnits=\"userSpaceOnUse\"><rect width=\"14\" height=\"15\" fill=\"#141210\"></rect><path d=\"M1 12V3H11V10H5V6H8\" fill=\"none\" stroke=\"#C86D44\" stroke-width=\"1.4\"></path></pattern>"
  },
  "s4-mza": {
    "key": "s4-mza",
    "cssClass": "k-mza",
    "series": 4,
    "ornInner": "<g><path d=\"M134 187V146H172V187Z\" fill=\"#DFC49C\"></path><path d=\"M168 187V132H214V187Z\" fill=\"#C99A72\"></path><path d=\"M206 187V148H254V187Z\" fill=\"#E4D1B4\"></path><path d=\"M248 187V138H296V187Z\" fill=\"#B9805A\"></path><path d=\"M144 187V162a8 8 0 0 1 16 0v25Z\" fill=\"#261E16\"></path><path d=\"M184 187V154a9 9 0 0 1 18 0v33Z\" fill=\"#3B2D20\"></path><path d=\"M224 187V164a7 7 0 0 1 14 0v23Z\" fill=\"#261E16\"></path><rect x=\"186\" y=\"118\" width=\"10\" height=\"14\" fill=\"var(--brand)\"></rect><path d=\"M14 54H134\" stroke=\"var(--brand)\" stroke-width=\"1.4\" opacity=\".65\"></path></g>",
    "defIds": [],
    "defsXml": ""
  },
  "s4-her": {
    "key": "s4-her",
    "cssClass": "k-her",
    "series": 4,
    "ornInner": "<rect width=\"296\" height=\"187\" fill=\"url(#erm)\"></rect><polygon points=\"0,90 190,187 242,187 0,64\" fill=\"var(--brand)\" opacity=\".88\"></polygon><rect x=\"0\" y=\"0\" width=\"296\" height=\"44\" fill=\"#162642\"></rect><g fill=\"#D4AF37\"><circle cx=\"174\" cy=\"22\" r=\"4.5\"></circle><circle cx=\"196\" cy=\"22\" r=\"4.5\"></circle><circle cx=\"218\" cy=\"22\" r=\"4.5\"></circle><circle cx=\"240\" cy=\"22\" r=\"4.5\"></circle><circle cx=\"262\" cy=\"22\" r=\"4.5\"></circle></g><rect x=\"0\" y=\"44\" width=\"296\" height=\"2\" fill=\"#D4AF37\"></rect><rect x=\"0\" y=\"177\" width=\"296\" height=\"10\" fill=\"#162642\"></rect>",
    "defIds": ["erm"],
    "defsXml": "<pattern id=\"erm\" width=\"22\" height=\"22\" patternUnits=\"userSpaceOnUse\"><g fill=\"#141A26\" opacity=\".45\"><circle cx=\"11\" cy=\"6\" r=\"1\"></circle><circle cx=\"9\" cy=\"8\" r=\".9\"></circle><circle cx=\"13\" cy=\"8\" r=\".9\"></circle><polygon points=\"11,9 13,16 11,14.5 9,16\"></polygon></g></pattern>"
  },
  "s4-por": {
    "key": "s4-por",
    "cssClass": "k-por",
    "series": 4,
    "ornInner": "<rect width=\"296\" height=\"187\" fill=\"url(#crk)\" opacity=\".5\"></rect><rect x=\"8\" y=\"8\" width=\"280\" height=\"171\" rx=\"5\" fill=\"none\" stroke=\"#1F4B8E\" stroke-width=\"1.4\"></rect><rect x=\"12\" y=\"12\" width=\"272\" height=\"163\" rx=\"3\" fill=\"none\" stroke=\"#1F4B8E\" stroke-width=\".6\"></rect><g fill=\"none\" stroke=\"#1F4B8E\"><circle cx=\"234\" cy=\"78\" r=\"62\" stroke-width=\"1.4\"></circle><circle cx=\"234\" cy=\"78\" r=\"57\" stroke-width=\".8\" stroke-dasharray=\"3 3\"></circle><path d=\"M144 166c10-12 24-12 34 0c-10 8-24 8-34 0z\" fill=\"#1F4B8E\" opacity=\".75\"></path><path d=\"M161 154c6-8 14-8 20 0\" stroke-width=\"1.2\"></path></g>",
    "defIds": ["crk"],
    "defsXml": "<pattern id=\"crk\" width=\"42\" height=\"42\" patternUnits=\"userSpaceOnUse\"><path d=\"M0 16L18 20L32 8L42 14M18 20L14 42M32 8L28 0\" fill=\"none\" stroke=\"#C9CED8\" stroke-width=\".6\"></path></pattern>"
  },
  "s4-tap": {
    "key": "s4-tap",
    "cssClass": "k-tap",
    "series": 4,
    "ornInner": "<rect x=\"6\" y=\"6\" width=\"284\" height=\"175\" fill=\"none\" stroke=\"url(#taph)\" stroke-width=\"6\"></rect><rect x=\"10\" y=\"10\" width=\"276\" height=\"167\" fill=\"none\" stroke=\"#E5C16C\" stroke-width=\"1\"></rect><g fill=\"none\" stroke=\"#E5C16C\" stroke-width=\"1\"><polygon points=\"234,14 294,78 234,142 174,78\" fill=\"#1F2A44\" opacity=\".65\"></polygon><polygon points=\"234,20 288,78 234,136 180,78\"></polygon></g><path d=\"M0 4V183M296 4V183\" stroke=\"#F2E6C8\" stroke-width=\"2\" stroke-dasharray=\"2 3\"></path>",
    "defIds": ["taph"],
    "defsXml": "<pattern id=\"taph\" width=\"12\" height=\"12\" patternUnits=\"userSpaceOnUse\"><rect width=\"12\" height=\"12\" fill=\"#1F2A44\"></rect><path d=\"M6 1L11 6L6 11L1 6Z\" fill=\"none\" stroke=\"#E5C16C\" stroke-width=\".9\"></path><circle cx=\"6\" cy=\"6\" r=\"1.4\" fill=\"var(--brand)\"></circle></pattern>"
  },
  "s4-cel": {
    "key": "s4-cel",
    "cssClass": "k-cel",
    "series": 4,
    "ornInner": "<rect x=\"8\" y=\"8\" width=\"280\" height=\"171\" fill=\"none\" stroke=\"#D8B968\" stroke-width=\"1\"></rect><rect x=\"12\" y=\"12\" width=\"272\" height=\"163\" fill=\"none\" stroke=\"#D8B968\" stroke-width=\".5\" stroke-dasharray=\"2 4\"></rect><g fill=\"none\" stroke=\"#D8B968\"><circle cx=\"234\" cy=\"78\" r=\"62\" stroke-width=\"1.2\"></circle><circle cx=\"234\" cy=\"78\" r=\"55\" stroke-width=\".6\" stroke-dasharray=\"1.5 3\"></circle><path d=\"M24 108L56 84L92 98L128 74L154 90\" stroke-width=\".8\" opacity=\".55\"></path></g><g fill=\"#F5E7C1\"><circle cx=\"24\" cy=\"108\" r=\"1.8\"></circle><circle cx=\"56\" cy=\"84\" r=\"2.2\"></circle><circle cx=\"92\" cy=\"98\" r=\"1.5\"></circle><circle cx=\"128\" cy=\"74\" r=\"2\"></circle><circle cx=\"154\" cy=\"90\" r=\"1.6\"></circle><circle cx=\"144\" cy=\"32\" r=\"1.3\"></circle><circle cx=\"170\" cy=\"148\" r=\"1.5\"></circle></g>",
    "defIds": [],
    "defsXml": ""
  },
  "s4-hbr": {
    "key": "s4-hbr",
    "cssClass": "k-hbr",
    "series": 4,
    "ornInner": "<rect x=\"7\" y=\"7\" width=\"282\" height=\"173\" fill=\"none\" stroke=\"#5D5342\" stroke-width=\".9\"></rect><rect x=\"10\" y=\"10\" width=\"276\" height=\"167\" fill=\"none\" stroke=\"#5D5342\" stroke-width=\".45\"></rect><g transform=\"translate(138 98) rotate(-28)\" opacity=\".8\"><path d=\"M-48 0H46\" stroke=\"#4D5E3A\" stroke-width=\"1.4\"></path><g fill=\"#66794F\"><ellipse cx=\"-30\" cy=\"-8\" rx=\"10\" ry=\"3.2\" transform=\"rotate(-24 -30 -8)\"></ellipse><ellipse cx=\"-30\" cy=\"8\" rx=\"10\" ry=\"3.2\" transform=\"rotate(24 -30 8)\"></ellipse><ellipse cx=\"-12\" cy=\"-9\" rx=\"11\" ry=\"3.4\" transform=\"rotate(-22 -12 -9)\"></ellipse><ellipse cx=\"-12\" cy=\"9\" rx=\"11\" ry=\"3.4\" transform=\"rotate(22 -12 9)\"></ellipse><ellipse cx=\"8\" cy=\"-8\" rx=\"10\" ry=\"3\" transform=\"rotate(-20 8 -8)\"></ellipse><ellipse cx=\"8\" cy=\"8\" rx=\"10\" ry=\"3\" transform=\"rotate(20 8 8)\"></ellipse><ellipse cx=\"26\" cy=\"-6\" rx=\"8\" ry=\"2.6\" transform=\"rotate(-18 26 -6)\"></ellipse><ellipse cx=\"26\" cy=\"6\" rx=\"8\" ry=\"2.6\" transform=\"rotate(18 26 6)\"></ellipse></g></g><rect x=\"114\" y=\"106\" width=\"18\" height=\"7\" transform=\"rotate(-38 123 109)\" fill=\"#D8C398\" opacity=\".85\"></rect><rect x=\"148\" y=\"76\" width=\"18\" height=\"7\" transform=\"rotate(24 157 79)\" fill=\"#D8C398\" opacity=\".85\"></rect><rect x=\"12\" y=\"122\" width=\"158\" height=\"48\" fill=\"#FAF6EB\" stroke=\"#5D5342\" stroke-width=\".8\"></rect>",
    "defIds": [],
    "defsXml": ""
  },
  "s4-tim": {
    "key": "s4-tim",
    "cssClass": "k-tim",
    "series": 4,
    "ornInner": "<rect x=\"3\" y=\"3\" width=\"290\" height=\"181\" fill=\"none\" stroke=\"#EFE8D6\" stroke-width=\"5\" stroke-dasharray=\"3 5\"></rect><rect x=\"9\" y=\"9\" width=\"278\" height=\"169\" fill=\"none\" stroke=\"#4A3E31\" stroke-width=\"1.1\"></rect><rect x=\"12\" y=\"12\" width=\"272\" height=\"163\" fill=\"none\" stroke=\"var(--brand)\" stroke-width=\".7\" opacity=\".75\"></rect><g transform=\"translate(158 92) rotate(-12)\" fill=\"none\" stroke=\"#3A3229\" opacity=\".55\"><circle r=\"24\" stroke-width=\"1.2\"></circle><circle r=\"16\" stroke-width=\".7\"></circle><path d=\"M-44 -4q12-6 24 0t24 0t24 0\" stroke-width=\".8\"></path><path d=\"M-44 4q12-6 24 0t24 0t24 0\" stroke-width=\".8\"></path><text x=\"0\" y=\"-17\" text-anchor=\"middle\" font-family=\"JetBrains Mono\" font-size=\"4.5\" fill=\"#3A3229\" stroke=\"none\">BLIDA</text><text x=\"0\" y=\"2\" text-anchor=\"middle\" font-family=\"JetBrains Mono\" font-size=\"4.5\" fill=\"#3A3229\" stroke=\"none\">06 NOV</text></g>",
    "defIds": [],
    "defsXml": ""
  },
  "s4-vic": {
    "key": "s4-vic",
    "cssClass": "k-vic",
    "series": 4,
    "ornInner": "<rect x=\"7\" y=\"7\" width=\"282\" height=\"173\" rx=\"6\" fill=\"none\" stroke=\"#DFBE6F\" stroke-width=\"1.4\"></rect><rect x=\"11\" y=\"11\" width=\"274\" height=\"165\" rx=\"4\" fill=\"none\" stroke=\"#DFBE6F\" stroke-width=\".65\"></rect><g transform=\"translate(152 150)\" fill=\"none\" stroke=\"#DFBE6F\"><circle r=\"15\" stroke-width=\"1.4\" stroke-dasharray=\"2 1.5\"></circle><circle r=\"11\" stroke-width=\".8\"></circle><circle r=\"5\" fill=\"#DFBE6F\" opacity=\".7\"></circle></g><path d=\"M14 48H166\" stroke=\"#DFBE6F\" stroke-width=\".8\" opacity=\".8\"></path>",
    "defIds": [],
    "defsXml": ""
  },
  "s4-fui": {
    "key": "s4-fui",
    "cssClass": "k-fui",
    "series": 4,
    "ornInner": "<polygon points=\"0,187 96,118 164,187\" fill=\"#D6A84E\" opacity=\".85\"></polygon><polygon points=\"116,187 218,98 296,144 296,187\" fill=\"var(--brand)\" opacity=\".85\"></polygon><polygon points=\"232,0 296,0 296,52\" fill=\"#111111\"></polygon><g stroke=\"#111111\" stroke-width=\"1.8\"><path d=\"M0 62L174 14M0 70L174 22M112 187L296 108\"></path></g>",
    "defIds": [],
    "defsXml": ""
  },
  "s4-dad": {
    "key": "s4-dad",
    "cssClass": "k-dad",
    "series": 4,
    "ornInner": "<rect x=\"-4\" y=\"12\" width=\"172\" height=\"32\" transform=\"rotate(-2.5 82 28)\" fill=\"#F5F0E3\" stroke=\"#111\" stroke-width=\".8\"></rect><rect x=\"126\" y=\"122\" width=\"124\" height=\"44\" transform=\"rotate(3 188 144)\" fill=\"#D7CEBA\" stroke=\"#111\" stroke-width=\".8\"></rect><g transform=\"translate(148 92)\"><rect x=\"0\" y=\"0\" width=\"14\" height=\"16\" fill=\"#111\" transform=\"rotate(-8)\"></rect><rect x=\"17\" y=\"2\" width=\"14\" height=\"16\" fill=\"var(--brand)\" transform=\"rotate(6)\"></rect><rect x=\"34\" y=\"-1\" width=\"14\" height=\"16\" fill=\"#111\" transform=\"rotate(-4)\"></rect><text x=\"4\" y=\"12\" font-family=\"Bebas Neue\" font-size=\"12\" fill=\"#F5F0E3\">A</text><text x=\"21\" y=\"14\" font-family=\"Bebas Neue\" font-size=\"12\" fill=\"var(--bi)\">T</text><text x=\"38\" y=\"11\" font-family=\"Bebas Neue\" font-size=\"12\" fill=\"#F5F0E3\">!</text></g><rect x=\"10\" y=\"120\" width=\"158\" height=\"52\" fill=\"#F7F3E9\" stroke=\"#111\" stroke-width=\"1\"></rect>",
    "defIds": [],
    "defsXml": ""
  },
  "s4-neo": {
    "key": "s4-neo",
    "cssClass": "k-s4neo",
    "series": 4,
    "ornInner": "<rect x=\"6\" y=\"6\" width=\"284\" height=\"175\" rx=\"9\" fill=\"none\" stroke=\"#FF4FD8\" stroke-width=\"2\" opacity=\".85\"></rect><rect x=\"6\" y=\"6\" width=\"284\" height=\"175\" rx=\"9\" fill=\"none\" stroke=\"#FF4FD8\" stroke-width=\"5\" opacity=\".22\"></rect><rect x=\"10\" y=\"10\" width=\"276\" height=\"167\" rx=\"6\" fill=\"none\" stroke=\"var(--bl)\" stroke-width=\"1.1\" opacity=\".8\"></rect><g transform=\"translate(28 66)\" fill=\"none\" stroke=\"#FF4FD8\" stroke-width=\"1.4\"><polygon points=\"0,-9 2.4,-2.8 9,-2.8 3.6,1.2 5.6,7.6 0,3.8 -5.6,7.6 -3.6,1.2 -9,-2.8 -2.4,-2.8\"></polygon></g><path d=\"M42 66Q108 48 166 72\" fill=\"none\" stroke=\"var(--bl)\" stroke-width=\"1.4\" opacity=\".75\"></path>",
    "defIds": [],
    "defsXml": ""
  },
  "s4-act": {
    "key": "s4-act",
    "cssClass": "k-act",
    "series": 4,
    "ornInner": "<g fill=\"none\" stroke-linecap=\"round\"><path d=\"M12 52C56 18 118 92 174 36C218 -4 252 64 288 28\" stroke=\"#141414\" stroke-width=\"2.6\"></path><path d=\"M8 94C64 68 116 142 184 96\" stroke=\"var(--brand)\" stroke-width=\"2.4\"></path><path d=\"M142 168C188 128 242 172 288 134\" stroke=\"#C98C2B\" stroke-width=\"2.2\"></path></g><g fill=\"#141414\"><circle cx=\"92\" cy=\"62\" r=\"3.5\"></circle><circle cx=\"156\" cy=\"74\" r=\"2.2\"></circle><circle cx=\"212\" cy=\"158\" r=\"4\"></circle></g><circle cx=\"144\" cy=\"104\" r=\"3\" fill=\"var(--brand)\"></circle><rect x=\"10\" y=\"118\" width=\"158\" height=\"52\" rx=\"2\" fill=\"#EDE6D5\" opacity=\".92\"></rect>",
    "defIds": [],
    "defsXml": ""
  },
  "s4-ter": {
    "key": "s4-ter",
    "cssClass": "k-ter",
    "series": 4,
    "ornInner": "<rect x=\"8\" y=\"8\" width=\"280\" height=\"171\" rx=\"6\" fill=\"#141008\" stroke=\"#2D2518\" stroke-width=\"1.6\"></rect><rect x=\"11\" y=\"11\" width=\"274\" height=\"165\" rx=\"4\" fill=\"url(#crt)\" opacity=\".6\"></rect><rect x=\"11\" y=\"11\" width=\"274\" height=\"165\" rx=\"4\" fill=\"none\" stroke=\"#FFB444\" stroke-width=\".8\" opacity=\".65\"></rect>",
    "defIds": ["crt"],
    "defsXml": "<pattern id=\"crt\" width=\"8\" height=\"4\" patternUnits=\"userSpaceOnUse\"><path d=\"M0 2H8\" stroke=\"#FFB444\" stroke-width=\".4\" opacity=\".32\"></path></pattern>"
  },
  "s4-mar": {
    "key": "s4-mar",
    "cssClass": "k-marb",
    "series": 4,
    "ornInner": "<g fill=\"none\" stroke=\"#D9D5CA\" stroke-width=\"1.6\" opacity=\".7\"><path d=\"M0 32Q72 58 148 24T296 46\"></path><path d=\"M0 112Q84 86 168 132T296 108\"></path></g><g fill=\"none\" stroke=\"#C9A24B\" stroke-width=\"1.1\" opacity=\".88\"><path d=\"M18 0L46 46L34 86L88 124L72 187\"></path><path d=\"M46 46L112 36L156 64\"></path><path d=\"M148 187L174 142L224 128\"></path></g><rect x=\"8\" y=\"8\" width=\"280\" height=\"171\" rx=\"4\" fill=\"none\" stroke=\"#C9A24B\" stroke-width=\"1\" opacity=\".75\"></rect>",
    "defIds": [],
    "defsXml": ""
  }
};
