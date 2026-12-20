import { z } from "zod";
import { equipmentLimits } from "@/domain/characters/characterMembership";
import { weaponSchema } from "@/persistence/schemas/characters/equipment/weaponSchema";
import { armorSchema } from "@/persistence/schemas/characters/equipment/armorSchema";
import { shieldSchema } from "@/persistence/schemas/characters/equipment/shieldSchema";
import { itemSchema } from "@/persistence/schemas/characters/equipment/itemSchema";
import { mountSchema } from "@/persistence/schemas/characters/equipment/mountSchema";

export const equipmentSchema = z.object
({
  weapons: z.array(weaponSchema).max(equipmentLimits.weapons, { message: `Możesz mieć najwyżej ${equipmentLimits.weapons} broni.` }),
  armors: z.array(armorSchema).max(equipmentLimits.armors, { message: `Możesz mieć najwyżej ${equipmentLimits.armors} zbroi.` }),
  shields: z.array(shieldSchema).max(equipmentLimits.shields, { message: `Możesz mieć najwyżej ${equipmentLimits.shields} tarcz.` }),
  inventory: z.array(itemSchema).max(equipmentLimits.inventory, { message: `Możesz mieć najwyżej ${equipmentLimits.inventory} przedmiotów w ekwipunku.` }),
  mounts: z.array(mountSchema).max(equipmentLimits.mounts, { message: `Możesz mieć najwyżej ${equipmentLimits.mounts} wierzchowców.` }),
});

export type EquipmentDto = z.infer<typeof equipmentSchema>;