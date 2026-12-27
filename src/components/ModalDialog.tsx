'use client';

import type { ReactNode, Ref } from 'react';

/** Dark overlay, dialog panel and header with title and «X» close button, shared by the app dialogs. */
export default function ModalDialog({ titleId, title, closeLabel, onClose, closeRef, backdropClassName, panelClassName, headerClassName, children }: {
    titleId: string;
    title: ReactNode;
    closeLabel: string;
    onClose: () => void;
    closeRef?: Ref<HTMLButtonElement>;
    backdropClassName?: string;
    panelClassName: string;
    headerClassName: string;
    children: ReactNode;
}) {
    return (
        <div
            className={`${backdropClassName ? `${backdropClassName} ` : ''}fixed inset-0 z-[100] flex items-center justify-center bg-black/70 p-4`}
            role="presentation"
            onMouseDown={event => {
                if (event.target === event.currentTarget) onClose();
            }}
        >
            <section role="dialog" aria-modal="true" aria-labelledby={titleId} className={panelClassName}>
                <div className={`${headerClassName} flex items-start justify-between gap-4`}>
                    {title}
                    <button ref={closeRef} type="button" onClick={onClose} aria-label={closeLabel} className="border border-white/40 px-2 py-1 text-sm font-bold text-imperial-ivory hover:bg-white/10">X</button>
                </div>
                {children}
            </section>
        </div>
    );
}
