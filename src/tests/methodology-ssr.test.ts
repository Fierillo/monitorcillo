import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import MethodologySection from '@/components/chart/MethodologySection';

const methodology = [{ title: 'Fuente', description: 'INDEC publica el IPC mensual.' }];

describe('MethodologySection server rendering', () => {
    it('includes the methodology text in the initial HTML, collapsed by default', () => {
        const html = renderToStaticMarkup(createElement(MethodologySection, { methodology }));
        expect(html).toContain('INDEC publica el IPC mensual.');
        expect(html).toMatch(/<details(?![^>]*\sopen)/);
        expect(html).toContain('<summary');
    });

    it('renders the methodology open, without the toggle, when forced open for export', () => {
        const html = renderToStaticMarkup(createElement(MethodologySection, { methodology, forceOpen: true }));
        expect(html).toContain('INDEC publica el IPC mensual.');
        expect(html).not.toContain('<summary');
    });
});
