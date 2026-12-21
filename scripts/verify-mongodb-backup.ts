import { BackupSnapshotError, readBackupSnapshot } from "../src/infrastructure/data-quality/backupSnapshot";

const [directory, ...extra] = process.argv.slice(2);
if (!directory || directory.startsWith("-") || extra.length > 0)
{
  console.error("Usage: node --import tsx scripts/verify-mongodb-backup.ts <export-directory>");
  process.exitCode = 1;
}
else
{
  try
  {
    const manifest = readBackupSnapshot(directory, { exact: true });
    console.log(`Verified ${manifest.totalDocuments} document(s) across ${manifest.collections.length} collection(s).`);
  }
  catch (error)
  {
    console.error(error instanceof BackupSnapshotError ? error.message : "Could not verify the backup directory.");
    process.exitCode = 1;
  }
}
