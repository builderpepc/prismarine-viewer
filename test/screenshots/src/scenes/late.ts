/** Scenes added after the sweeps: each list in index.ts is closed, so new scenes go here, at the end. */
import type { Scene } from "../scene.js";
import { blocks, rowScene } from "./blocks.js";
import { STATED } from "./states.js";
import { mobScene } from "./world.js";

/**
 * Invisible armour stands holding things, as the camera, a spectator, sees them: their bodies see-through ghosts that
 * hide what translucent thing they hold where it is behind them, but not what is cut out or solid
 * (RenderPipelines.ENTITY_TRANSLUCENT_CULL writes depth; cut-out items are drawn before it).
 */
const ghostHolders: Scene = {
  name: "ghost-holders",
  tags: ["entities", "objects", "invisible"],
  build(builder) {
    builder.fill([-8, -1, -5], [7, -1, 4], "smooth_stone");
    const items = ["red_stained_glass", "gray_stained_glass", "glass", "ice", "slime_block", "honey_block", "red_stained_glass_pane", "carrot_on_a_stick", "iron_sword", "minecart"];
    items.forEach((item, index) => {
      builder.summonRaw("armor_stand", [-6.75 + index * 1.5, 0, 1.5], `{ShowArms:1b,NoBasePlate:1b,Invisible:1b,Rotation:[180f,0f],equipment:{mainhand:{id:"minecraft:${item}",count:1}}}`);
    });
    builder.view("front", [0, 2.2, -3.5], [0, 0.8, 1.5]);
    builder.view("near", [-4.5, 1.4, -0.5], [-4.5, 0.8, 1.5]);
  },
};

/**
 * Items behind and under what is blended: dropped and framed behind stained glass and ice, and under water. What is
 * cut out or solid is drawn before the glass and the water, which lie over it; a blended item after them.
 */
const behindGlass: Scene = {
  name: "items-behind-glass",
  tags: ["entities", "objects", "translucent"],
  build(builder) {
    builder.fill([-7, -1, -5], [6, -1, 5], "smooth_stone");
    builder.fill([-6, 0, 3], [5, 2, 3], "oak_planks");
    builder.fill([-6, 0, 0], [-1, 2, 0], "light_blue_stained_glass");
    builder.fill([0, 0, 0], [1, 2, 0], "ice");
    builder.fill([2, 0, 0], [5, 2, 0], "water");
    builder.fill([2, -1, -1], [5, 2, -1], "glass");
    const items = ["diamond_sword", "apple", "red_stained_glass", "honey_block", "oak_sapling", "iron_block", "slime_ball", "torch", "compass", "cod", "lantern", "bow"];
    items.forEach((item, index) => {
      builder.summonRaw("item", [-5.5 + index, 0, 1.5], `{Item:{id:"minecraft:${item}",count:1},Age:-32768,PickupDelay:32767,NoGravity:1b,Motion:[0d,0d,0d]}`);
      builder.summonRaw("item_frame", [-6 + index, 1, 2], `{Facing:2b,Fixed:1b,Invulnerable:1b,Item:{id:"minecraft:${item}",count:1}}`);
    });
    builder.view("front", [-0.5, 1.6, -4], [-0.5, 0.8, 2]);
    builder.view("water", [3.5, 1.2, -3.2], [3.5, 0.6, 2]);
  },
};

// The young of every mob that has them: a zombie's kind, a piglin and a zoglin by IsBaby, the rest by their age (kept)
const BABIES = ["armadillo", "axolotl", "bee", "camel", "cat", "chicken", "cow", "dolphin", "donkey", "drowned", "fox", "glow_squid", "goat", "happy_ghast", "hoglin", "horse", "husk", "llama", "mooshroom", "mule", "nautilus", "ocelot", "panda", "pig", "piglin", "polar_bear", "rabbit", "sheep", "skeleton_horse", "sniffer", "squid", "strider", "trader_llama", "turtle", "villager", "wolf", "zoglin", "zombie", "zombie_horse", "zombie_villager", "zombified_piglin"];
const IS_BABY = new Set(["drowned", "husk", "piglin", "zoglin", "zombie", "zombie_villager", "zombified_piglin"]);
const young = (type: string): [string, string] => [type, IS_BABY.has(type) ? "IsBaby:1b,PersistenceRequired:1b" : "Age:-24000,AgeLocked:1b"];
const babyScenes = [0, 1, 2, 3, 4].map((part) => mobScene(`babies-${part + 1}`, BABIES.slice(part * 9, part * 9 + 9).map(young)));

// (and the young of some variants, in their variants' pictures for the young)
const youngVariants = mobScene("babies-variants", [
  ["cat", 'variant:"minecraft:black",Age:-24000,AgeLocked:1b'],
  ["wolf", 'variant:"minecraft:rusty",Age:-24000,AgeLocked:1b'],
  ["cow", 'variant:"minecraft:cold",Age:-24000,AgeLocked:1b'],
  ["rabbit", "RabbitType:3,Age:-24000,AgeLocked:1b"],
  ["horse", "Variant:4,Age:-24000,AgeLocked:1b"],
  ["llama", "Variant:2,Age:-24000,AgeLocked:1b"],
  ["panda", 'MainGene:"brown",HiddenGene:"brown",Age:-24000,AgeLocked:1b'],
  ["fox", 'Type:"snow",Age:-24000,AgeLocked:1b'],
  ["villager", 'VillagerData:{type:"minecraft:desert",profession:"minecraft:farmer",level:1},Age:-24000,AgeLocked:1b'],
  ["zombie_villager", 'VillagerData:{type:"minecraft:snow",profession:"minecraft:none",level:1},IsBaby:1b,PersistenceRequired:1b'],
]);

// (every block with a state of its own in another state than its default: states.ts)
const stateScenes = STATED.map((names, index) => rowScene(`states-${index + 1}`, ["sweep"], blocks(names), 10));

export const LATE_SCENES: Scene[] = [ghostHolders, behindGlass, ...babyScenes, youngVariants, ...stateScenes];
