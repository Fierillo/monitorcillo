import type { MethodologySectionProps } from '@/types/chart';
import { ChevronDown, ChevronUp } from 'lucide-react';

export default function MethodologySection({ methodology, forceOpen }: MethodologySectionProps) {
    const items = (
        <div className={`px-2 ${forceOpen ? 'pb-1' : 'pb-2'}`}>
            {forceOpen ? <h3 className="mb-0.5 text-sm font-bold uppercase tracking-wider text-imperial-gold">Fuentes y metodología</h3> : null}
            <div className="grid gap-y-0.5">
            {methodology.map((item, idx) => (
                <div key={idx} className={`${forceOpen ? 'text-sm leading-snug' : 'text-[6px] leading-[1.1] sm:text-sm sm:leading-snug'}${item.title === 'Detalle' ? ' mt-1' : ''}`}>
                    <span className="text-imperial-cyan font-bold uppercase">{item.title}:</span>{' '}
                    <span className="text-foreground/50">{item.description}</span>
                </div>
            ))}
            </div>
        </div>
    );

    // Export capture: always open, without the toggle.
    if (forceOpen) {
        return <div className="mt-1 border-t border-imperial-gold/20 pt-1">{items}</div>;
    }

    // Native <details>: collapsed by default, but the text is in the server HTML for search engines.
    return (
        <details className="group mt-4 border-t border-imperial-gold/20 pt-1">
            <summary className="no-capture flex w-full cursor-pointer list-none items-center justify-between py-2 px-2 text-imperial-gold hover:opacity-80 transition-opacity [&::-webkit-details-marker]:hidden">
                <span className="text-[10px] sm:text-sm font-bold uppercase tracking-wider">Fuentes y metodología</span>
                <ChevronDown size={12} className="group-open:hidden" />
                <ChevronUp size={12} className="hidden group-open:block" />
            </summary>
            {items}
        </details>
    );
}
