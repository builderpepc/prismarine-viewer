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

export const LATE_SCENES: Scene[] = [ghostHolders];
