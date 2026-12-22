import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { escapeWorkflowData, getSyncStatus, reportSyncOutcome } from '../lib/sync/sync-status';
import type { SyncFailure, SyncRunReport } from '@/types';

function report(updated: string[], failed: SyncFailure[] = []): SyncRunReport {
    return { results: {}, updated, failed };
}

describe('getSyncStatus', () => {
    it('is ok when nothing failed', () => {
        expect(getSyncStatus(report(['emae', 'bma']))).toBe('ok');
    });

    it('is ok when nothing was updated and nothing failed', () => {
        expect(getSyncStatus(report([]))).toBe('ok');
    });

    it('is completed_with_errors when some datasets updated and some failed', () => {
        expect(getSyncStatus(report(['emae'], [{ key: 'inflacion', error: 'HTTP 403' }]))).toBe('completed_with_errors');
    });

    it('is failed when every dataset failed', () => {
        expect(getSyncStatus(report([], [{ key: 'emae', error: 'timeout' }]))).toBe('failed');
    });
});

describe('escapeWorkflowData', () => {
    it('escapes percent signs and line breaks so error text cannot inject workflow commands', () => {
        expect(escapeWorkflowData('50%\r\n::error::pwned\nnext')).toBe('50%25%0D%0A::error::pwned%0Anext');
    });

    it('escapes percent signs before the ones it introduces', () => {
        expect(escapeWorkflowData('%0A')).toBe('%250A');
    });
});

describe('reportSyncOutcome', () => {
    let dir: string;
    let summaryPath: string;

    beforeEach(() => {
        dir = mkdtempSync(join(tmpdir(), 'sync-status-'));
        summaryPath = join(dir, 'summary.md');
        writeFileSync(summaryPath, '');
        vi.spyOn(console, 'log').mockImplementation(() => {});
        vi.spyOn(console, 'error').mockImplementation(() => {});
    });

    afterEach(() => {
        vi.restoreAllMocks();
        rmSync(dir, { recursive: true, force: true });
    });

    function printedJson() {
        return JSON.parse(vi.mocked(console.log).mock.calls[0][0] as string);
    }

    function stderrLines() {
        return vi.mocked(console.error).mock.calls.map(call => String(call[0]));
    }

    it('prints status ok with success true and exits 0', () => {
        const partial = report(['emae']);
        expect(reportSyncOutcome(partial, { GITHUB_ACTIONS: 'true', GITHUB_STEP_SUMMARY: summaryPath })).toBe(0);
        expect(printedJson()).toEqual({ status: 'ok', success: true, ...partial });
        expect(stderrLines()).toEqual([]);
        expect(readFileSync(summaryPath, 'utf8')).toBe('');
    });

    it('exits 0 on completed_with_errors, emits escaped warnings and writes the yellow summary in GitHub Actions', () => {
        const partial = report(['emae', 'bma'], [
            { key: 'inflacion', error: 'HTTP 403\n::error::injected' },
            { key: 'pobreza', error: 'websocket 100% down' },
        ]);

        expect(reportSyncOutcome(partial, { GITHUB_ACTIONS: 'true', GITHUB_STEP_SUMMARY: summaryPath })).toBe(0);

        expect(printedJson()).toEqual({ status: 'completed_with_errors', success: true, ...partial });
        expect(stderrLines()).toEqual([
            '::warning title=Sync dataset failed::inflacion: HTTP 403%0A::error::injected',
            '::warning title=Sync dataset failed::pobreza: websocket 100%25 down',
        ]);
        const summary = readFileSync(summaryPath, 'utf8');
        expect(summary).toContain('🟡');
        expect(summary).toContain('emae, bma');
        expect(summary).toContain('inflacion');
        expect(summary).toContain('pobreza');
    });

    it('does not emit workflow commands or a summary outside GitHub Actions', () => {
        const partial = report(['emae'], [{ key: 'inflacion', error: 'HTTP 403' }]);
        expect(reportSyncOutcome(partial, {})).toBe(0);
        expect(stderrLines().some(line => line.startsWith('::'))).toBe(false);
        expect(readFileSync(summaryPath, 'utf8')).toBe('');
    });

    it('does not fail the sync when the step summary cannot be written', () => {
        const partial = report(['emae'], [{ key: 'inflacion', error: 'HTTP 403' }]);
        expect(reportSyncOutcome(partial, { GITHUB_ACTIONS: 'true', GITHUB_STEP_SUMMARY: join(dir, 'missing', 'summary.md') })).toBe(0);
        expect(printedJson().status).toBe('completed_with_errors');
    });

    it('prints status failed with success false and exits 1 when every dataset failed', () => {
        const allFailed = report([], [{ key: 'emae', error: 'timeout' }]);
        expect(reportSyncOutcome(allFailed, { GITHUB_ACTIONS: 'true', GITHUB_STEP_SUMMARY: summaryPath })).toBe(1);
        expect(printedJson()).toEqual({ status: 'failed', success: false, ...allFailed });
        expect(stderrLines()).toContain('Failed: emae (timeout)');
    });
});
