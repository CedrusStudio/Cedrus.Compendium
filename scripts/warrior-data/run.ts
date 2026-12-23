import { parseArgs } from "node:util";
import { rehearseWarriorData } from "./rehearse";

try
{
  const { values } = parseArgs({ options: {
    input: { type: "string" }, out: { type: "string" }, history: { type: "string", multiple: true },
  } });
  if (!values.input || !values.out) throw new Error("Specify --input and --out.");
  const { changedCollections, changedCharacters, reversalChecked, databaseWrites } =
    rehearseWarriorData(values.input, values.out, values.history);
  console.log(JSON.stringify({ changedCollections, changedCharacters, reversalChecked, databaseWrites }));
}
catch (error)
{
  console.error(error instanceof Error ? error.message : "The offline rehearsal failed.");
  process.exitCode = 1;
}
