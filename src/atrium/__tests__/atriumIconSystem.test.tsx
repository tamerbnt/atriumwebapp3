import React from 'react';
import fs from 'node:fs';
import path from 'node:path';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it } from 'vitest';
import { Check, CheckCircle2, Plus, Settings } from 'lucide-react';
import { Icon } from '../components/Icon/Icon';
import { AtriumLogo } from '../components/Logo/AtriumLogo';
import { Button } from '../components/Button/Button';
import { AtriumButton } from '../../components/ui/AtriumButton';
import { FiveCubesLogo } from '../../components/auth/AtriumMonolith';
import { kickScale, kickSpin } from '../motion/liquid';
import { __resetMotionEnvForTests, configureMotion } from '../motion/env';

describe('Atrium Icon Configuration System', () => {
  afterEach(() => {
    __resetMotionEnvForTests();
  });

  it('renders global Icon defaults (20px, strokeWidth 1.8, round caps/joins, currentColor, fill none, aria-hidden)', () => {
    const html = renderToStaticMarkup(<Icon icon={Settings} />);
    expect(html).toContain('width="20"');
    expect(html).toContain('height="20"');
    expect(html).toContain('stroke-width="1.8"');
    expect(html).toContain('stroke-linecap="round"');
    expect(html).toContain('stroke-linejoin="round"');
    expect(html).toContain('stroke="currentColor"');
    expect(html).toContain('fill="none"');
    expect(html).toContain('aria-hidden="true"');
  });

  it('renders button icons at size=16 and strokeWidth=2 inheriting parent text color', () => {
    const coreHtml = renderToStaticMarkup(
      <Button leading={<Icon icon={Plus} variant="button" />}>Add</Button>,
    );
    expect(coreHtml).toContain('width="16"');
    expect(coreHtml).toContain('height="16"');
    expect(coreHtml).toContain('stroke-width="2"');
    expect(coreHtml).toContain('stroke="currentColor"');
    expect(coreHtml).toContain('fill="none"');
    expect(coreHtml).toContain('aria-hidden="true"');

    const atriumBtnHtml = renderToStaticMarkup(
      <AtriumButton icon={<Plus size={16} strokeWidth={2} aria-hidden="true" />}>
        Save
      </AtriumButton>,
    );
    expect(atriumBtnHtml).toContain('width="16"');
    expect(atriumBtnHtml).toContain('height="16"');
    expect(atriumBtnHtml).toContain('stroke-width="2"');
    expect(atriumBtnHtml).toContain('fill="none"');
  });

  it('renders status pill check at strokeWidth=2.2 and checklist check at strokeWidth=2.4', () => {
    const statusHtml = renderToStaticMarkup(<Icon icon={Check} variant="status-check" />);
    expect(statusHtml).toContain('stroke-width="2.2"');
    expect(statusHtml).toContain('data-icon-role="status-check"');
    expect(statusHtml).toContain('fill="none"');
    expect(statusHtml).toContain('aria-hidden="true"');

    const checklistHtml = renderToStaticMarkup(
      <Icon icon={CheckCircle2} variant="checklist-check" />,
    );
    expect(checklistHtml).toContain('stroke-width="2.4"');
    expect(checklistHtml).toContain('data-icon-role="checklist-check"');
    expect(checklistHtml).toContain('fill="none"');
    expect(checklistHtml).toContain('aria-hidden="true"');
  });

  it('renders AtriumLogo and FiveCubesLogo with official Atrium v1.0 transparent vector geometry', () => {
    const markHtml = renderToStaticMarkup(<AtriumLogo variant="mark" tone="on-black" />);
    expect(markHtml).toContain('data-icon-role="logo"');
    expect(markHtml).toContain('data-logo-variant="mark"');
    expect(markHtml).toContain('width="26"');
    expect(markHtml).toContain('height="26"');
    expect(markHtml).toContain('viewBox="0 0 625 625"');
    expect(markHtml).toContain('fill="#FFFFFF"');
    expect(markHtml).toContain('fill="#CF5A2E"');
    expect(markHtml).toContain('background:transparent');

    const fullHtml = renderToStaticMarkup(<AtriumLogo variant="horizontal" tone="on-white" height={34} />);
    expect(fullHtml).toContain('data-icon-role="logo"');
    expect(fullHtml).toContain('data-logo-variant="horizontal"');
    expect(fullHtml).toContain('viewBox="61 69 3212 625"');
    expect(fullHtml).toContain('fill="#141414"');
    expect(fullHtml).toContain('fill="#CF5A2E"');
    expect(fullHtml).toContain('background:transparent');

    const cubesHtml = renderToStaticMarkup(<FiveCubesLogo />);
    expect(cubesHtml).toContain('data-icon-role="logo"');
    expect(cubesHtml).toContain('width="26"');
    expect(cubesHtml).toContain('height="26"');
    expect(cubesHtml).toContain('fill="#CF5A2E"');
    expect(cubesHtml).toContain('bg-transparent');
  });

  it('enforces sidebar token colors, disabled opacity, focus rings, and reduced-motion rules in CSS', () => {
    const sidebarCss = fs.readFileSync(
      path.resolve(process.cwd(), 'src/atrium/components/Shell/Sidebar.module.css'),
      'utf8',
    );
    expect(sidebarCss).toContain('--rail-ic');
    expect(sidebarCss).toContain('--rail-h');
    expect(sidebarCss).toContain('--rail-ict');
    expect(sidebarCss).toContain('--pri');
    expect(sidebarCss).toContain('--on-pri');
    expect(sidebarCss).toContain('outline: 2px solid var(--ink)');
    expect(sidebarCss).toContain('outline-offset: 2px');

    const indexCss = fs.readFileSync(
      path.resolve(process.cwd(), 'src/index.css'),
      'utf8',
    );
    expect(indexCss).toContain('opacity: 0.4;');
    expect(indexCss).toContain('outline: 2px solid var(--ink);');
    expect(indexCss).toContain('outline-offset: 2px;');
    expect(indexCss).toContain("html[data-atr-motion='off'] svg.lucide");
    expect(indexCss).toContain('@media (prefers-reduced-motion: reduce)');
  });

  it('skips kickSpin and kickScale animations when reduced motion is enabled', () => {
    const mockStyle = { transform: '' };
    const mockEl = { style: mockStyle } as unknown as HTMLElement;

    configureMotion({ tier: 'off' });
    kickSpin(mockEl, 90);
    kickScale(mockEl, 1.2);
    expect(mockStyle.transform).toBe('');
  });
});
