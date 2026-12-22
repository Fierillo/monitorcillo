async function main(): Promise<void> {
    if (!process.env.NEON_URL) {
        throw new Error('NEON_URL is required to run sync. Configure it as a GitHub Actions secret.');
    }

    const { runSync } = await import('../lib/sync/tasks');
    const { runSyncAndRefreshSite } = await import('../lib/sync/revalidate-site');
    const { reportSyncOutcome } = await import('../lib/sync/sync-status');
    const report = await runSyncAndRefreshSite({ runSync });

    process.exitCode = reportSyncOutcome(report);
}

main().catch((error) => {
    console.error('Sync failed:', error);
    process.exit(1);
});
