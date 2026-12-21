/** Scenes added after the sweeps: each list in index.ts is closed, so new scenes go here, at the end. */
import type { Scene } from "../scene.js";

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

export const LATE_SCENES: Scene[] = [ghostHolders, behindGlass];
