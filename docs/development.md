# Compendium development

Use [AGENTS.md](../AGENTS.md) as the developer task router. [README](../README.md) owns
setup and [ROADMAP.md](../ROADMAP.md) owns product status. Maintain new developer guidance
in English; existing Polish product instructions, UI and domain assets keep their language.

## Architecture and local conventions

Use the project's existing strict TypeScript configuration and `@/` aliases (including
the existing `@/ui` alias). Follow nearby React/TypeScript code and the owning feature's
tests; Fronted's formatting conventions and C# rules are not imported here.

TanStack Table v8's `useReactTable()` returns functions that React Compiler cannot safely
memoize. `BestiaryTable` opts out locally with the supported `"use no memo"` directive;
do not manually memoize its table object or disable compiler diagnostics globally.

Next runs React Compiler in annotation mode. The character summary card opts in with
`"use memo"`. In a local React Profiler comparison, twenty stable summaries received
forty parent updates after five warm-ups. The instrumented favorite button rendered
800 times with compilation disabled and zero times with compilation enabled. Median
list render time in jsdom was 2.93 ms and 0.82 ms respectively. This measures React
render work for unchanged summaries. Search latency and database time need separate
measurements.

Next's Cache Components and Partial Prefetching provide reusable shells for navigation.
Character, bestiary and compendium pages render their fallback before awaiting route
parameters and prefetching from Prisma. Bestiary pages without request parameters
wait for `connection()` inside that boundary. Tag facet administration and drift reports
also wait for a request before reading Prisma. Character links enable automatic prefetch on pointer hover or
keyboard focus. The character detail route has its own loading boundary. The list and
detail headings share a View Transition name derived from the character ID. A shared
animation requires both headings to change in one transition. A cold client query can
show the loading state before the detail heading arrives. Reduced-motion users get the
same navigation with the heading animation disabled.

- `src/domain/` owns pure character/combat/rules logic and domain AI contracts.
- `src/application/` owns feature UI and application interactions.
- `src/persistence/` owns repositories, domain/Prisma mapping and persistence schemas.
- `src/infrastructure/` owns external clients and character-generation providers.
- `src/app/` owns Next.js pages/API routes; `src/common/` owns shared UI/hooks.

Keep schema/mapping/API changes coordinated with their existing tests. Generate the Prisma
client after an actual schema change. Follow the [database schema procedure](../scripts/README.md#database-schema-changes)
before applying it to a database. For data migrations and backfills, follow the
[backup, dry-run and explicit apply rules](../scripts/README.md#zasady).

See [catalog name search and maneuver coverage](catalog-search.md) for deep links, browser history and the maneuver filters.

## Character relationships

The compendium adds existing equipment by ID. The five lists use the same
[limits](../src/domain/characters/characterMembership.ts) as the equipment editor.
Each PUT carries the desired `present` state and original `expectedIds` for one
category. A full equipment PUT requires `expectedMembership` with all five original
arrays, including explicit empty arrays. An omitted snapshot is a 400. Reload
older tabs after deploying the server and client together. A 409 leaves the draft
open for comparison in a separate tab. Never resubmit the entire old form blindly.

The server checks visibility and the target inside the transaction. Only the
character relationship and its inverse change. The client applies the confirmed
category to the initiating character and re-reads on an uncertain response.
The editor keeps its original snapshot across background refreshes. Imports
remain local drafts. Before rollback, stop new actions and verify that the
previous server still protects every active editor. No migration is needed.

After a full editor save, the client refreshes open owner lists affected by
that section. Closed lists fetch on next open. A name or access change can
affect every list, including empty results. Character batches refresh only
when they contain the edited character. Each refresh uses the active
account's key. If the account changes, a late save preserves the open view
while a fresh read checks what the current account can see. A lost write response triggers
a fresh read without resubmitting the draft.

Run `node scripts/run-e2e.mjs relationships.spec.ts --project=phone-320 --project=desktop`
for the mocked flow and follow the [isolated database checks](../features-to-implement/compendium-character-scope-plan.md)
separately. Never point them at a shared database.

### Race changes

A race is a single nullable reference. Confirm the transition in the catalog.
Both the dedicated race command (`expectedRaceId`) and the details editor
(`expectedMembership.raceId`) require the original ID or explicit null.
An old editor without that field must reload. Re-read the card after a change.
No statistics are recalculated. A concurrent change is a conflict, and a
missing race cannot be assigned.

### Power instances

Open a specification to create a power or bond. The form uses the editor
factory and validation. Its client-generated ID survives a retry. Removing an
instance requires its ID and confirmation. A non-empty instance links to the
editor instead. Other instances, their spells and the catalog are retained.
The last use of a specification removes the character link. Do not infer the
meaning of independent legacy links or repair them automatically.

The command and full combat form compare the original stored powers, including
type, description and spell IDs for every instance. Reload older editor tabs
when deploying the server and client. A stale form gets a conflict even when
the global spell list did not change. Resolve conflicts against a fresh read.

### Spell assignments

Target one pair of power and spell IDs. Choose the numbered instance even
when names and specifications repeat. Before assigning the first spell, create
a power or bond. The command carries original powers, global spell IDs and
specification IDs. A transaction changes the embedded assignment. The first
use connects the character to the spell and the last use disconnects it.
An unchanged union still requires a per-instance check in the combat editor.

A missing or inconsistent historical projection needs separate review. Preserve
independent global links and reject unsafe edits rather than reconstructing
unseen data. Do not retry an uncertain command automatically. Deploy the power
guard first and keep it through any rollback. Run the relationship browser tests
and isolated integration tests before enabling the action.

## Verification

Local installs and external build runners need a GitHub personal access token (classic)
with package read access. Supply it as the `NODE_AUTH_TOKEN` environment variable
before running `npm ci`. GitHub Actions uses its repository token. Grant this
repository the Read role under Manage Actions access in each of the three
`@cedrusstudio` package settings.

Use Node.js 26 LTS for local development. Application CI and the component stories read
[`.nvmrc`](../.nvmrc). Vercel uses `engines.node` in [`package.json`](../package.json),
which selects the Node.js 26 line for builds and Node.js functions. Keep the root
engine in `package-lock.json` in sync when changing the major version.

The MongoDB connector uses Prisma ORM 6. Its [published requirements](https://www.prisma.io/docs/orm/v6/reference/system-requirements)
do not explicitly list Node.js 26. Check client generation during `npm ci`, run
`npm run build` and verify database operations with `npm run test:data-change-integration`
and `npm run test:mcp:integration` on a machine with Docker before deploying a new
runtime or Prisma version. These checks use a disposable replica set.

```sh
node node_modules/vitest/vitest.mjs run src/domain/ai-character-generation/__tests__ src/infrastructure/ai-character-generation/__tests__/LocalFileCharacterGenerationProvider.test.ts src/infrastructure/ai-character-generation/__tests__/openAiCharacterProposalResponseFormat.test.ts
npm run typecheck:scoped
```

Select relevant existing Vitest tests for a changed application boundary; the AI command above exercises
local prompt/proposal/provider contracts without a paid provider or live database.
`npm test` is the existing interactive Vitest entry; use explicit `run` for a bounded check.
Scoped typecheck covers only its declared configuration. Full `npm run typecheck`, build,
coverage and [E2E](../e2e/README.md) retain their separate scope/prerequisites. The existing
`lint` script runs ESLint directly (`npm run lint`); Next 16 does not provide `next lint`
or run lint during a build. The lint scope includes maintained source, tests, scripts and
configuration; generated builds, backups, coverage and browser reports are ignored.
The Next 16 ESLint presets are native flat configurations; import their arrays directly
rather than passing them through FlatCompat. The existing application rules remain
enabled. A preset update can introduce new diagnostics; review them before accepting
the updated dependency graph.

Framework/security update boundaries and required acceptance are recorded in the
[Next 16.4 update decision](history/next-security-update-20261116.md).

### Component stories

Run `npm run storybook` to open the character health editor in isolation. Its stories
use the application form, validation schema and Tailwind stylesheet. The browser checks
cover the two-, four- and seven-column panel layouts, disabled inputs, label focus, the Polish
validation message, and WCAG 2.0/2.1 A/AA rules in axe. The dark and light error states
also have visual references.

```sh
npx playwright install chromium
npm run build:storybook
npm run test:storybook
```

The reference images use Chromium on Windows. To run the same checks on the hosted
Windows runner, open Actions, choose the Mobile UI workflow and select Run workflow.
On a different platform run `npm run test:storybook -- --ignore-snapshots` for the
layout, accessibility and interaction checks. After reviewing an intentional design
change on Windows, run `npm run test:storybook -- --update-snapshots` and review the
image diff. Story checks read the static build directly and can run without a database.

## Runtime AI boundary

[characterGenerationInstructions.ts](../src/domain/ai-character-generation/characterGenerationInstructions.ts)
owns the recipient prompt; [aiCharacterProposalSchema.ts](../src/domain/ai-character-generation/aiCharacterProposalSchema.ts)
owns the proposal validation contract. Provider/context/export/draft acceptance code
remains under its existing domain, infrastructure, persistence and scripts owners.
[ai-workspace/README.md](../ai-workspace/README.md) owns the local draft procedure.
The local workspace path is runtime data and is intentionally excluded from Turbopack
filesystem tracing; production local-provider use therefore requires a configured,
writable workspace available to the server at runtime.
Generated contexts, requests, drafts, backups and secrets remain ignored local state.
Refreshing/exporting them is a selected product operation, not a developer-guidance check.

## Guidance provenance and updates

Follow the [shared profile activation](../AGENTS.md#cedrus-shared-profile) and run
the Cedrus.Meta workspace tool with `ai check --repo <checkout>`. The
[shared guidance workflow](../.github/workflows/shared-guidance.yaml) runs that
check separately from the application jobs. TypeScript and Node conventions are
maintained in this repository.

The [M5b receipt](history/m5b-guidance-20261103.md) records the guidance-adoption baseline.
See the [quality follow-up plan](../features-to-implement/developer-quality-followup-plan.md)
for later application checks and the [roadmap](../ROADMAP.md) for open work.
