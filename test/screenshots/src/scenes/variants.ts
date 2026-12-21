/** Every variant of the mobs that come in variants, in rows (mobScene): coats, colours, climates, genes, trades. */
import type { Scene } from "../scene.js";
import { mobScene } from "./world.js";

const reg = (name: string): string => `variant:"minecraft:${name}"`;
const CATS = ["tabby", "black", "red", "siamese", "british_shorthair", "calico", "persian", "ragdoll", "white", "jellie", "all_black"];
const WOLVES = ["pale", "spotted", "snowy", "black", "ashen", "rusty", "woods", "chestnut", "striped"];
const CLIMATES = ["temperate", "warm", "cold"];
const COLOURS = ["white", "orange", "magenta", "light_blue", "yellow", "lime", "pink", "gray", "light_gray", "cyan", "purple", "blue", "brown", "green", "red", "black"];
const GENES = ["normal", "lazy", "worried", "playful", "brown", "weak", "aggressive"];
const PROFESSIONS = ["none", "armorer", "butcher", "cartographer", "cleric", "farmer", "fisherman", "fletcher", "leatherworker", "librarian", "mason", "nitwit", "shepherd", "toolsmith", "weaponsmith"];
const TYPES = ["desert", "jungle", "plains", "savanna", "snow", "swamp", "taiga"];
const villager = (type: string, profession: string): string => `VillagerData:{type:"minecraft:${type}",profession:"minecraft:${profession}",level:2}`;
// (TropicalFish.packVariant: its size and pattern, then its two colours)
const fish = (size: number, pattern: number, base: number, patterned: number): string => `Variant:${size | (pattern << 8) | (base << 16) | (patterned << 24)}`;

export const VARIANT_SCENES: Scene[] = [
  mobScene("variants-cats", CATS.map((name) => ["cat", reg(name)])),
  mobScene("variants-wolves-frogs", [...WOLVES.map((name): [string, string] => ["wolf", reg(name)]), ...CLIMATES.map((name): [string, string] => ["frog", reg(name)])]),
  mobScene("variants-farm", [
    ...["cow", "pig", "chicken"].flatMap((type) => CLIMATES.map((name): [string, string] => [type, reg(name)])),
    ["mooshroom", 'Type:"red"'],
    ["mooshroom", 'Type:"brown"'],
  ]),
  mobScene("variants-axolotls-parrots", [...[0, 1, 2, 3, 4].map((n): [string, string] => ["axolotl", `Variant:${n}`]), ...[0, 1, 2, 3, 4].map((n): [string, string] => ["parrot", `Variant:${n}`])]),
  mobScene("variants-rabbits-foxes", [...[0, 1, 2, 3, 4, 5, 99].map((n): [string, string] => ["rabbit", `RabbitType:${n}`]), ["fox", 'Type:"red"'], ["fox", 'Type:"snow"']]),
  // (a horse's coat and its markings: Variant is the coat and 256 times the markings)
  mobScene("variants-horses", [0, 1, 2, 3, 4, 5, 6].map((coat) => ["horse", `Variant:${coat + (coat % 5) * 256}`])),
  mobScene("variants-llamas", [...[0, 1, 2, 3].map((n): [string, string] => ["llama", `Variant:${n}`]), ...[0, 1, 2, 3].map((n): [string, string] => ["trader_llama", `Variant:${n}`])]),
  mobScene("variants-sheep-1", COLOURS.slice(0, 8).map((_, n) => ["sheep", `Color:${n}b`])),
  mobScene("variants-sheep-2", COLOURS.slice(8).map((_, n) => ["sheep", `Color:${n + 8}b`])),
  mobScene("variants-pandas", GENES.map((gene) => ["panda", `MainGene:"${gene}",HiddenGene:"${gene}"`])),
  mobScene("variants-villagers-1", PROFESSIONS.slice(0, 8).map((profession) => ["villager", villager("plains", profession)])),
  mobScene("variants-villagers-2", PROFESSIONS.slice(8).map((profession) => ["villager", villager("plains", profession)])),
  mobScene("variants-villager-types", TYPES.map((type) => ["villager", villager(type, "farmer")])),
  mobScene("variants-zombie-villagers", TYPES.map((type, n) => ["zombie_villager", `${villager(type, PROFESSIONS[n * 2] ?? "none")},PersistenceRequired:1b`])),
  mobScene("variants-tropical-fish", [0, 1, 2, 3, 4, 5].flatMap((pattern) => [["tropical_fish", fish(0, pattern, pattern, 15 - pattern)] as [string, string], ["tropical_fish", fish(1, pattern, 14 - pattern, pattern + 1)] as [string, string]])),
];
