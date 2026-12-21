/**
 * Backup MongoDB Atlas (M0) data via Prisma.
 *
 * Exports every Prisma model to its own JSON file, mirroring the approach
 * described in features-to-implement/Backup_MongoDB_Atlas_M0.md. Works on
 * the M0 (free/shared) tier because it reads through the app's own Prisma
 * connection instead of requiring `mongodump` / admin privileges.
 *
 * The list of collections to back up is read from the Prisma DMMF at
 * runtime, so newly added models are picked up automatically without
 * touching this script.
 *
 * Usage:
 *   node --env-file-if-exists=.env --import tsx scripts/backup-mongodb.ts
 *   node --env-file-if-exists=.env --import tsx scripts/backup-mongodb.ts --out=my-backups
 *
 * Output:
 *   backup/<timestamp>/
 *   ├── Character.json
 *   ├── Race.json
 *   ├── ...
 *   └── _manifest.json
 *
 * Note (same caveat as the source doc): this preserves values, not raw BSON
 * types (e.g. Dates come out as ISO strings). Restoring requires a matching
 * import script or `mongoimport`.
 */

import fs from 'fs';
import path from 'path';
import { Prisma } from '@prisma/client';
import type { PrismaClient } from '@prisma/client';

type PrismaDelegate = {
  findMany: (args?: unknown) => Promise<unknown[]>;
};

type CollectionResult = {
  model: string;
  count: number;
  file: string;
};

function toDelegateName(modelName: string): string
{
  return modelName.charAt(0).toLowerCase() + modelName.slice(1);
}

function parseOutputParent(args: string[]): string | undefined
{
  if (args.length === 0) return 'backup';
  const [option, value] = args;
  let parent: string | undefined;
  if (args.length === 1 && option.startsWith('--out='))
  {
    parent = option.slice('--out='.length);
  }
  else if (args.length === 2 && option === '--out' && !value.startsWith('-'))
  {
    parent = value;
  }
  return parent?.trim() ? parent : undefined;
}

function createOutputRoot(baseDir: string): string
{
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  const parent = path.resolve(baseDir);
  fs.mkdirSync(parent, { recursive: true });
  const directory = path.join(parent, timestamp);
  fs.mkdirSync(directory);
  return directory;
}

async function backupModel(prisma: PrismaClient, modelName: string, outputRoot: string): Promise<CollectionResult>
{
  const delegateName = toDelegateName(modelName);
  const delegate = (prisma as unknown as Record<string, PrismaDelegate>)[delegateName];

  if (!delegate || typeof delegate.findMany !== 'function')
  {
    throw new Error(`No Prisma delegate found for model "${modelName}" (expected prisma.${delegateName}).`);
  }

  const records = await delegate.findMany();
  const file = path.join(outputRoot, `${modelName}.json`);

  fs.writeFileSync(file, JSON.stringify(records, null, 2), { flag: 'wx' });

  return { model: modelName, count: records.length, file };
}

async function main(): Promise<void>
{
  const outputParent = parseOutputParent(process.argv.slice(2));
  if (outputParent === undefined)
  {
    console.error('Usage: npm run backup-mongodb [-- --out=<directory>]');
    process.exitCode = 1;
    return;
  }

  if (!process.env.DATABASE_CONNECTION_STRING)
  {
    console.error('Backup requires DATABASE_CONNECTION_STRING in the process environment or .env.');
    process.exitCode = 1;
    return;
  }

  let step = 'creating a new export directory';
  try
  {
    const outputRoot = createOutputRoot(outputParent);
    step = 'initializing Prisma';
    const { default: prisma } = await import('../src/lib/prisma');
    try
    {
      const modelNames = Prisma.dmmf.datamodel.models.map((model) => model.name);
      console.log(`Backing up ${modelNames.length} collection(s) to ${outputRoot}`);

      const results: CollectionResult[] = [];
      for (const modelName of modelNames)
      {
        step = `exporting ${modelName}`;
        const result = await backupModel(prisma, modelName, outputRoot);
        console.log(`  - ${result.model}: ${result.count} document(s) -> ${path.relative(process.cwd(), result.file)}`);
        results.push(result);
      }

      step = 'writing the manifest';
      const manifest = {
        createdAt: new Date().toISOString(),
        totalDocuments: results.reduce((sum, result) => sum + result.count, 0),
        collections: results.map(({ model, count }) => ({ model, count })),
      };
      fs.writeFileSync(path.join(outputRoot, '_manifest.json'), JSON.stringify(manifest, null, 2), { flag: 'wx' });

      console.log(`Done. ${manifest.totalDocuments} document(s) across ${results.length} collection(s).`);
    }
    finally
    {
      await prisma.$disconnect().catch(() => {
        console.error('Backup could not close the Prisma connection.');
        process.exitCode = 1;
      });
    }
  }
  catch
  {
    console.error(`Backup failed while ${step}.`);
    process.exitCode = 1;
  }
}

void main();
