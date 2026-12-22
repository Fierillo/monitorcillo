import { appendFileSync } from 'node:fs';
import type { SyncFailure, SyncRunReport } from '@/types';

export type SyncStatus = 'ok' | 'completed_with_errors' | 'failed';

export function getSyncStatus(report: Pick<SyncRunReport, 'updated' | 'failed'>): SyncStatus {
    if (report.failed.length === 0) return 'ok';
    return report.updated.length > 0 ? 'completed_with_errors' : 'failed';
}

export function escapeWorkflowData(value: string): string {
    return value.replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A');
}

function formatFailures(failed: SyncFailure[]): string {
    return failed.map(item => `${item.key} (${item.error})`).join('; ');
}

function partialFailureSummary(report: SyncRunReport): string {
    const failures = report.failed.map(item => `- ${item.key}: ${item.error}`).join('\n');
    return `### 🟡 Sync completed with errors\n\nUpdated: ${report.updated.join(', ')}\n\nFailed:\n${failures}\n`;
}

function writeStepSummary(path: string, content: string): void {
    try {
        appendFileSync(path, content);
    } catch (error) {
        console.error('[sync] Could not write the step summary:', error);
    }
}

export function reportSyncOutcome(report: SyncRunReport, env: Record<string, string | undefined> = process.env): 0 | 1 {
    const status = getSyncStatus(report);

    console.log(JSON.stringify({
        status,
        success: status !== 'failed',
        updated: report.updated,
        failed: report.failed,
        results: report.results,
    }, null, 2));

    if (status === 'completed_with_errors') {
        if (env.GITHUB_ACTIONS === 'true') {
            for (const item of report.failed) {
                console.error(`::warning title=Sync dataset failed::${escapeWorkflowData(`${item.key}: ${item.error}`)}`);
            }
        }
        if (env.GITHUB_STEP_SUMMARY) {
            writeStepSummary(env.GITHUB_STEP_SUMMARY, partialFailureSummary(report));
        }
    }

    if (status === 'failed') {
        console.error(`Updated: ${report.updated.join(', ') || 'none'}`);
        console.error(`Failed: ${formatFailures(report.failed)}`);
        return 1;
    }

    return 0;
}
