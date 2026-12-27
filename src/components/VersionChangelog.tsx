'use client';

import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { APP_VERSION, CHANGELOG_NOTES, markChangelogSeen, shouldShowChangelog } from '@/lib/version';

/** localStorage itself throws when the browser blocks storage; then the changelog never auto-opens. */
function changelogStore(): Storage | null {
    try {
        return window.localStorage;
    } catch {
        return null;
    }
}

const noopSubscribe = () => () => {};

export default function VersionChangelog() {
    const closeRef = useRef<HTMLButtonElement>(null);
    // Unseen on the client only: the server and hydration render it closed, so there is no mismatch.
    const unseen = useSyncExternalStore(noopSubscribe, () => shouldShowChangelog(changelogStore()), () => false);
    const [manualOpen, setManualOpen] = useState(false);
    const [dismissed, setDismissed] = useState(false);
    const isOpen = manualOpen || (unseen && !dismissed);

    function close() {
        markChangelogSeen(changelogStore());
        setManualOpen(false);
        setDismissed(true);
    }

    useEffect(() => {
        if (!isOpen) return;
        closeRef.current?.focus();
        const onKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') close();
        };
        document.addEventListener('keydown', onKeyDown);
        return () => document.removeEventListener('keydown', onKeyDown);
    }, [isOpen]);

    return (
        <>
            <button
                type="button"
                onClick={() => setManualOpen(true)}
                aria-haspopup="dialog"
                aria-expanded={isOpen}
                aria-label={`Novedades · v${APP_VERSION}`}
                title={`Novedades · v${APP_VERSION}`}
                className="no-capture mr-auto inline-flex shrink-0 items-center px-2 py-2 font-mono text-xs tracking-wide text-imperial-cyan transition-colors hover:text-imperial-gold-light sm:mr-0"
            >
                v{APP_VERSION}
            </button>
            {isOpen ? (
                <div
                    className="changelog-backdrop fixed inset-0 z-[100] flex items-center justify-center bg-black/70 p-4"
                    role="presentation"
                    onMouseDown={event => {
                        if (event.target === event.currentTarget) close();
                    }}
                >
                    <section
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="changelog-title"
                        className="changelog-dialog max-h-[85vh] w-full max-w-lg overflow-y-auto border border-imperial-gold/60 bg-imperial-blue p-5 text-left text-imperial-ivory"
                    >
                        <div className="mb-3 flex items-start justify-between gap-4">
                            <h2 id="changelog-title" className="text-lg font-bold text-imperial-ivory">Novedades · v{APP_VERSION}</h2>
                            <button ref={closeRef} type="button" onClick={close} aria-label="Cerrar novedades" className="border border-white/40 px-2 py-1 text-sm font-bold text-imperial-ivory hover:bg-white/10">X</button>
                        </div>
                        <ul className="list-disc space-y-2 pl-5 text-sm">
                            {CHANGELOG_NOTES.map(note => <li key={note}>{note}</li>)}
                        </ul>
                    </section>
                </div>
            ) : null}
        </>
    );
}
