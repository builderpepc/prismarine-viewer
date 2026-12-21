/**
 * Every block no other scene shows, in its default state, in rows (but those that need something beside them to
 * stay, which the next update to their neighbours would break: what hangs on a wall or from a block, doors, beds,
 * crops and stems, corals and plants of the water, vines): a sweep for what draws wrongly.
 * Generated from minecraft-data 26.1, and kept as it is so that the scenes keep their places.
 */
import type { Exhibit, Scene } from "../scene.js";
import { blocks, rowScene } from "./blocks.js";

const SWEPT: string[][] = [
  [
    "birch_planks", "jungle_planks", "acacia_planks", "cherry_planks", "dark_oak_planks", "pale_oak_wood",
    "pale_oak_planks", "mangrove_planks", "jungle_sapling", "acacia_sapling", "dark_oak_sapling", "pale_oak_sapling",
    "acacia_log", "cherry_log", "dark_oak_log", "pale_oak_log", "mangrove_log", "muddy_mangrove_roots",
    "stripped_birch_log", "stripped_jungle_log", "stripped_acacia_log", "stripped_cherry_log", "stripped_dark_oak_log", "stripped_pale_oak_log",
    "stripped_mangrove_log", "stripped_bamboo_block", "spruce_wood", "jungle_wood", "acacia_wood", "cherry_wood",
    "dark_oak_wood", "mangrove_wood", "stripped_oak_wood", "stripped_spruce_wood", "stripped_jungle_wood", "stripped_acacia_wood",
    "stripped_cherry_wood", "stripped_dark_oak_wood", "stripped_pale_oak_wood", "stripped_mangrove_wood", "acacia_leaves", "cherry_leaves",
    "dark_oak_leaves", "pale_oak_leaves", "mangrove_leaves", "orange_wool", "magenta_wool", "light_blue_wool",
    "yellow_wool", "lime_wool", "pink_wool", "gray_wool", "light_gray_wool", "cyan_wool",
    "purple_wool", "blue_wool", "brown_wool", "green_wool", "red_wool", "black_wool",
    "wither_rose", "acacia_shelf", "bamboo_shelf", "birch_shelf", "cherry_shelf", "crimson_shelf",
    "dark_oak_shelf", "jungle_shelf", "mangrove_shelf", "spruce_shelf", "warped_shelf", "soul_fire",
    "birch_sign", "jungle_sign", "pale_oak_sign", "mangrove_sign", "bamboo_sign", "spruce_hanging_sign",
    "birch_hanging_sign", "acacia_hanging_sign",
  ],
  [
    "cherry_hanging_sign", "jungle_hanging_sign", "dark_oak_hanging_sign", "pale_oak_hanging_sign", "crimson_hanging_sign", "warped_hanging_sign",
    "mangrove_hanging_sign", "bamboo_hanging_sign", "spruce_pressure_plate", "birch_pressure_plate", "jungle_pressure_plate", "acacia_pressure_plate",
    "cherry_pressure_plate", "dark_oak_pressure_plate", "pale_oak_pressure_plate", "mangrove_pressure_plate", "bamboo_pressure_plate", "polished_basalt",
    "light_blue_stained_glass", "pink_stained_glass", "gray_stained_glass", "light_gray_stained_glass", "brown_stained_glass", "green_stained_glass",
    "cherry_trapdoor", "pale_oak_trapdoor", "mangrove_trapdoor", "bamboo_trapdoor", "infested_stone", "infested_cobblestone",
    "infested_stone_bricks", "infested_mossy_stone_bricks", "infested_cracked_stone_bricks", "infested_chiseled_stone_bricks", "brown_mushroom_block", "red_mushroom_block",
    "exposed_copper_bars", "weathered_copper_bars", "oxidized_copper_bars", "waxed_copper_bars", "waxed_exposed_copper_bars", "waxed_weathered_copper_bars",
    "waxed_oxidized_copper_bars", "exposed_copper_chain", "weathered_copper_chain", "oxidized_copper_chain", "waxed_copper_chain", "waxed_exposed_copper_chain",
    "waxed_weathered_copper_chain", "waxed_oxidized_copper_chain", "mud_brick_stairs", "resin_block", "resin_brick_stairs", "resin_brick_slab",
    "resin_brick_wall", "chiseled_resin_bricks", "nether_brick_stairs", "powder_snow_cauldron", "spruce_stairs", "birch_stairs",
    "jungle_stairs", "potted_torchflower", "potted_oak_sapling", "potted_spruce_sapling", "potted_birch_sapling", "potted_jungle_sapling",
    "potted_acacia_sapling", "potted_cherry_sapling", "potted_dark_oak_sapling", "potted_pale_oak_sapling", "potted_fern", "potted_dandelion",
    "potted_golden_dandelion", "potted_blue_orchid", "potted_allium", "potted_azure_bluet", "potted_red_tulip", "potted_orange_tulip",
    "potted_white_tulip", "potted_pink_tulip",
  ],
  [
    "potted_oxeye_daisy", "potted_cornflower", "potted_lily_of_the_valley", "potted_wither_rose", "potted_red_mushroom", "potted_brown_mushroom",
    "potted_dead_bush", "spruce_button", "birch_button", "jungle_button", "acacia_button", "cherry_button",
    "dark_oak_button", "pale_oak_button", "mangrove_button", "bamboo_button", "wither_skeleton_skull", "chipped_anvil",
    "heavy_weighted_pressure_plate", "quartz_stairs", "white_terracotta", "orange_terracotta", "magenta_terracotta", "light_blue_terracotta",
    "yellow_terracotta", "lime_terracotta", "pink_terracotta", "gray_terracotta", "light_gray_terracotta", "cyan_terracotta",
    "purple_terracotta", "blue_terracotta", "brown_terracotta", "green_terracotta", "red_terracotta", "black_terracotta",
    "orange_stained_glass_pane", "magenta_stained_glass_pane", "light_blue_stained_glass_pane", "yellow_stained_glass_pane", "lime_stained_glass_pane", "pink_stained_glass_pane",
    "gray_stained_glass_pane", "light_gray_stained_glass_pane", "cyan_stained_glass_pane", "purple_stained_glass_pane", "brown_stained_glass_pane", "green_stained_glass_pane",
    "black_stained_glass_pane", "acacia_stairs", "cherry_stairs", "dark_oak_stairs", "pale_oak_stairs", "mangrove_stairs",
    "bamboo_stairs", "bamboo_mosaic_stairs", "prismarine_stairs", "prismarine_brick_stairs", "dark_prismarine_stairs", "prismarine_slab",
    "prismarine_brick_slab", "dark_prismarine_slab", "orange_carpet", "magenta_carpet", "light_blue_carpet", "yellow_carpet",
    "lime_carpet", "pink_carpet", "gray_carpet", "light_gray_carpet", "cyan_carpet", "purple_carpet",
    "blue_carpet", "brown_carpet", "green_carpet", "black_carpet", "orange_banner", "magenta_banner",
    "light_blue_banner", "yellow_banner",
  ],
  [
    "pink_banner", "gray_banner", "light_gray_banner", "cyan_banner", "purple_banner", "blue_banner",
    "brown_banner", "green_banner", "chiseled_red_sandstone", "cut_red_sandstone", "red_sandstone_stairs", "birch_slab",
    "jungle_slab", "acacia_slab", "cherry_slab", "dark_oak_slab", "pale_oak_slab", "mangrove_slab",
    "bamboo_slab", "bamboo_mosaic_slab", "sandstone_slab", "cut_sandstone_slab", "petrified_oak_slab", "cobblestone_slab",
    "brick_slab", "stone_brick_slab", "mud_brick_slab", "nether_brick_slab", "quartz_slab", "red_sandstone_slab",
    "cut_red_sandstone_slab", "purpur_slab", "smooth_red_sandstone", "birch_fence_gate", "jungle_fence_gate", "acacia_fence_gate",
    "cherry_fence_gate", "dark_oak_fence_gate", "pale_oak_fence_gate", "mangrove_fence_gate", "bamboo_fence_gate", "jungle_fence",
    "acacia_fence", "cherry_fence", "dark_oak_fence", "pale_oak_fence", "mangrove_fence", "bamboo_fence",
    "repeating_command_block", "chain_command_block", "white_shulker_box", "orange_shulker_box", "magenta_shulker_box", "light_blue_shulker_box",
    "yellow_shulker_box", "lime_shulker_box", "pink_shulker_box", "gray_shulker_box", "light_gray_shulker_box", "cyan_shulker_box",
    "brown_shulker_box", "green_shulker_box", "black_shulker_box", "white_glazed_terracotta", "orange_glazed_terracotta", "magenta_glazed_terracotta",
    "light_blue_glazed_terracotta", "yellow_glazed_terracotta", "lime_glazed_terracotta", "pink_glazed_terracotta", "gray_glazed_terracotta", "light_gray_glazed_terracotta",
    "cyan_glazed_terracotta", "purple_glazed_terracotta", "blue_glazed_terracotta", "brown_glazed_terracotta", "green_glazed_terracotta", "red_glazed_terracotta",
    "black_glazed_terracotta", "orange_concrete",
  ],
  [
    "magenta_concrete", "light_blue_concrete", "yellow_concrete", "lime_concrete", "pink_concrete", "gray_concrete",
    "light_gray_concrete", "cyan_concrete", "purple_concrete", "blue_concrete", "brown_concrete", "green_concrete",
    "red_concrete", "black_concrete", "white_concrete_powder", "orange_concrete_powder", "magenta_concrete_powder", "light_blue_concrete_powder",
    "yellow_concrete_powder", "lime_concrete_powder", "pink_concrete_powder", "gray_concrete_powder", "light_gray_concrete_powder", "cyan_concrete_powder",
    "purple_concrete_powder", "blue_concrete_powder", "brown_concrete_powder", "green_concrete_powder", "red_concrete_powder", "black_concrete_powder",
    "dead_tube_coral_block", "dead_brain_coral_block", "dead_bubble_coral_block", "dead_fire_coral_block", "dead_horn_coral_block", "brain_coral_block",
    "bubble_coral_block", "horn_coral_block", "potted_bamboo", "polished_granite_stairs", "smooth_red_sandstone_stairs", "mossy_stone_brick_stairs",
    "polished_diorite_stairs", "mossy_cobblestone_stairs", "end_stone_brick_stairs", "smooth_sandstone_stairs", "smooth_quartz_stairs", "granite_stairs",
    "andesite_stairs", "red_nether_brick_stairs", "polished_andesite_stairs", "diorite_stairs", "polished_granite_slab", "smooth_red_sandstone_slab",
    "mossy_stone_brick_slab", "polished_diorite_slab", "mossy_cobblestone_slab", "end_stone_brick_slab", "smooth_sandstone_slab", "smooth_quartz_slab",
    "granite_slab", "andesite_slab", "red_nether_brick_slab", "polished_andesite_slab", "diorite_slab", "prismarine_wall",
    "red_sandstone_wall", "mossy_stone_brick_wall", "granite_wall", "mud_brick_wall", "nether_brick_wall", "andesite_wall",
    "red_nether_brick_wall", "sandstone_wall", "end_stone_brick_wall", "diorite_wall", "smoker", "blast_furnace",
    "exposed_copper_lantern", "weathered_copper_lantern",
  ],
  [
    "oxidized_copper_lantern", "waxed_copper_lantern", "waxed_exposed_copper_lantern", "waxed_weathered_copper_lantern", "waxed_oxidized_copper_lantern", "warped_hyphae",
    "stripped_warped_hyphae", "warped_nylium", "warped_fungus", "warped_wart_block", "warped_roots", "nether_sprouts",
    "crimson_hyphae", "stripped_crimson_hyphae", "crimson_roots", "crimson_slab", "warped_slab", "crimson_pressure_plate",
    "warped_pressure_plate", "crimson_fence", "warped_fence", "crimson_trapdoor", "warped_trapdoor", "crimson_fence_gate",
    "warped_fence_gate", "crimson_stairs", "warped_stairs", "crimson_button", "warped_button", "crimson_sign",
    "warped_sign", "beehive", "respawn_anchor", "potted_crimson_fungus", "potted_warped_fungus", "potted_crimson_roots",
    "potted_warped_roots", "lodestone", "blackstone_stairs", "blackstone_wall", "blackstone_slab", "cracked_polished_blackstone_bricks",
    "chiseled_polished_blackstone", "polished_blackstone_brick_slab", "polished_blackstone_brick_stairs", "polished_blackstone_brick_wall", "gilded_blackstone", "polished_blackstone_stairs",
    "polished_blackstone_slab", "polished_blackstone_pressure_plate", "polished_blackstone_button", "polished_blackstone_wall", "chiseled_nether_bricks", "cracked_nether_bricks",
    "white_candle", "orange_candle", "magenta_candle", "light_blue_candle", "yellow_candle", "lime_candle",
    "pink_candle", "gray_candle", "light_gray_candle", "cyan_candle", "purple_candle", "blue_candle",
    "brown_candle", "green_candle", "black_candle", "candle_cake", "white_candle_cake", "orange_candle_cake",
    "magenta_candle_cake", "light_blue_candle_cake", "yellow_candle_cake", "lime_candle_cake", "pink_candle_cake", "gray_candle_cake",
    "light_gray_candle_cake", "cyan_candle_cake",
  ],
  [
    "purple_candle_cake", "blue_candle_cake", "brown_candle_cake", "green_candle_cake", "red_candle_cake", "black_candle_cake",
    "budding_amethyst", "large_amethyst_bud", "medium_amethyst_bud", "tuff_slab", "tuff_stairs", "tuff_wall",
    "polished_tuff", "polished_tuff_slab", "polished_tuff_stairs", "polished_tuff_wall", "chiseled_tuff", "tuff_brick_slab",
    "tuff_brick_stairs", "tuff_brick_wall", "chiseled_tuff_bricks", "oxidized_cut_copper", "weathered_cut_copper", "exposed_cut_copper",
    "oxidized_chiseled_copper", "weathered_chiseled_copper", "exposed_chiseled_copper", "waxed_oxidized_chiseled_copper", "waxed_weathered_chiseled_copper", "waxed_exposed_chiseled_copper",
    "waxed_chiseled_copper", "oxidized_cut_copper_stairs", "weathered_cut_copper_stairs", "exposed_cut_copper_stairs", "cut_copper_stairs", "oxidized_cut_copper_slab",
    "weathered_cut_copper_slab", "exposed_cut_copper_slab", "cut_copper_slab", "waxed_copper_block", "waxed_weathered_copper", "waxed_exposed_copper",
    "waxed_oxidized_copper", "waxed_oxidized_cut_copper", "waxed_weathered_cut_copper", "waxed_exposed_cut_copper", "waxed_cut_copper", "waxed_oxidized_cut_copper_stairs",
    "waxed_weathered_cut_copper_stairs", "waxed_exposed_cut_copper_stairs", "waxed_cut_copper_stairs", "waxed_oxidized_cut_copper_slab", "waxed_weathered_cut_copper_slab", "waxed_exposed_cut_copper_slab",
    "waxed_cut_copper_slab", "exposed_copper_trapdoor", "oxidized_copper_trapdoor", "weathered_copper_trapdoor", "waxed_copper_trapdoor", "waxed_exposed_copper_trapdoor",
    "waxed_oxidized_copper_trapdoor", "waxed_weathered_copper_trapdoor", "exposed_copper_grate", "weathered_copper_grate", "oxidized_copper_grate", "waxed_copper_grate",
    "waxed_exposed_copper_grate", "waxed_weathered_copper_grate", "waxed_oxidized_copper_grate", "exposed_copper_bulb", "weathered_copper_bulb", "oxidized_copper_bulb",
    "waxed_copper_bulb", "waxed_exposed_copper_bulb", "waxed_weathered_copper_bulb", "waxed_oxidized_copper_bulb", "exposed_copper_chest", "oxidized_copper_chest",
    "waxed_copper_chest", "waxed_exposed_copper_chest",
  ],
  [
    "waxed_weathered_copper_chest", "waxed_oxidized_copper_chest", "exposed_copper_golem_statue", "weathered_copper_golem_statue", "waxed_copper_golem_statue", "waxed_exposed_copper_golem_statue",
    "waxed_weathered_copper_golem_statue", "waxed_oxidized_copper_golem_statue", "weathered_lightning_rod", "oxidized_lightning_rod", "waxed_lightning_rod", "waxed_exposed_lightning_rod",
    "waxed_weathered_lightning_rod", "waxed_oxidized_lightning_rod", "cobbled_deepslate", "cobbled_deepslate_stairs", "cobbled_deepslate_slab", "cobbled_deepslate_wall",
    "polished_deepslate", "polished_deepslate_stairs", "polished_deepslate_slab", "polished_deepslate_wall", "deepslate_tile_stairs", "deepslate_tile_slab",
    "deepslate_tile_wall", "deepslate_brick_stairs", "deepslate_brick_slab", "deepslate_brick_wall", "chiseled_deepslate", "cracked_deepslate_bricks",
    "cracked_deepslate_tiles", "infested_deepslate", "smooth_basalt", "potted_azalea_bush", "potted_flowering_azalea_bush", "verdant_froglight",
    "pearlescent_froglight", "reinforced_deepslate", "potted_open_eyeblossom", "potted_closed_eyeblossom",
  ],
];


/** What needs something beside it to stay, each with what holds it: */
const BEHIND: [number, number, number] = [0, 0, 1];
// (on a wall, facing north from the block to its south)
const onWall = (block: string): Exhibit => ({ block, extra: [[BEHIND, "stone_bricks"]] });
// (hanging from the block above it)
const hanging = (block: string): Exhibit => ({ extra: [[[0, 2, 0], "stone"], [[0, 1, 0], block]] });
const WOODS = ["oak", "spruce", "birch", "jungle", "acacia", "cherry", "dark_oak", "pale_oak", "mangrove", "bamboo", "crimson", "warped"];
const COLOURS = ["white", "orange", "magenta", "light_blue", "yellow", "lime", "pink", "gray", "light_gray", "cyan", "purple", "blue", "brown", "green", "red", "black"];

const HELD: Exhibit[][] = [
  [
    ...["mushroom_stem", "stripped_warped_stem", "stripped_crimson_stem", "potted_mangrove_propagule", "mangrove_propagule", "bamboo_sapling", "sculk_vein[down=true]", "twisting_vines", "twisting_vines_plant"].map((block) => ({ block })),
    ...["tube", "brain", "bubble", "fire", "horn"].flatMap((coral) => [{ block: `dead_${coral}_coral[waterlogged=false]` }, { block: `dead_${coral}_coral_fan[waterlogged=false]` }, onWall(`dead_${coral}_coral_wall_fan[waterlogged=false]`)]),
    ...["weeping_vines", "weeping_vines_plant", "cave_vines", "cave_vines_plant[berries=true]", "hanging_roots"].map(hanging),
    { block: "big_dripleaf_stem", extra: [[[0, 1, 0], "big_dripleaf"]] },
    { block: "pitcher_crop", below: "farmland" },
    { block: "attached_pumpkin_stem", below: "farmland", extra: [[[0, 0, -1], "pumpkin"]] },
    ...["soul_wall_torch", "copper_wall_torch", "zombie_wall_head", "creeper_wall_head", "dragon_wall_head", "piglin_wall_head"].map(onWall),
  ],
  [
    ...WOODS.filter((wood) => wood !== "birch").map((wood) => onWall(`${wood}_wall_sign`)),
    ...WOODS.map((wood): Exhibit => ({ block: `${wood}_wall_hanging_sign`, extra: [[[-1, 0, 0], "stone_bricks"]] })),
    ...COLOURS.map((colour) => onWall(`${colour}_wall_banner`)),
  ],
  [
    ...[...WOODS.filter((wood) => wood !== "oak"), "iron", "copper", "exposed_copper", "weathered_copper", "oxidized_copper", "waxed_copper", "waxed_exposed_copper", "waxed_weathered_copper", "waxed_oxidized_copper"].map(
      (kind): Exhibit => ({ block: `${kind}_door`, extra: [[[0, 1, 0], `${kind}_door[half=upper]`]] }),
    ),
    ...COLOURS.map((colour): Exhibit => ({ block: `${colour}_bed`, extra: [[[0, 0, -1], `${colour}_bed[part=head]`]] })),
  ],
  [
    // (what lives in water, which stays where it is put: the world is frozen, and its fluids with it)
    { block: "tall_seagrass", extra: [[[0, 1, 0], "tall_seagrass[half=upper]"]] },
    ...["horn_coral", "brain_coral_fan", "bubble_coral_fan", "horn_coral_fan"].map((block) => ({ block })),
    ...["tube", "brain", "bubble", "fire", "horn"].map((coral) => onWall(`${coral}_coral_wall_fan`)),
    { block: "water", extra: [[[0, 1, 0], "frogspawn"]] },
    { block: "bubble_column[drag=false]", below: "soul_sand" },
    { block: "bubble_column[drag=true]", below: "magma_block" },
  ],
];

export const SWEEP_SCENES: Scene[] = [
  ...SWEPT.map((names, index) => rowScene(`sweep-${index + 1}`, ["sweep"], blocks(names), 10)),
  ...HELD.map((exhibits, index) => rowScene(`sweep-held-${index + 1}`, ["sweep"], exhibits, 10)),
];
