# Engine guide

## Frame pipeline

The host schedules paints with requestAnimationFrame. Game state advances at 60 ticks per simulated second. The host caps elapsed time at 200 ms per animation frame to bound catch-up work. When the machine is overloaded simulation time may run behind wall time. The editor uses a separate preview for user code.

The CPU renderer transforms world vertices into camera space, clips faces at the near plane, projects convex polygons, triangulates them and fills horizontal spans. Each pixel stores color, reciprocal depth and the visible object's ID. Larger reciprocal depth wins. The ID buffer makes clicks select the closest visible tagged surface. Haze, shaded faces, contact darkening, highlights and a final vignette give the two games a common rendering style. Eco omits the contact shading pass.

## Scene script contract

The scene editor supplies a function once per tick with the following signature.

```js
function update(world, keys, dt) {
  world.speed = keys.ShiftLeft ? 7 : 4.5;
  world.jump = 8.6;
  for (const prop of world.objects) {
    if (prop.kind === "Crystal") prop.yaw += dt * 85;
  }
  world.message = "Crystals " + world.score + " / " + world.target;
}
```

The callback runs before movement and collision resolution. The key map uses KeyboardEvent.code names. Time is in seconds. The first visible Player is controlled by the platformer. The camera follows it. The world holds a mutable object array, player reference, tick, velocity, contact state, score, target count and message. Pickups become invisible. Falling below Y = −12 resets the player to its starting point.

Object coordinates are at the base center. X is right, Y is up, and Z is forward for the default camera. Scene yaw is in degrees. Width, height and depth scale the prefab. A solid surface tests the rotated footprint at y + h. Only landing from above is supported. Prefab shapes are visual and use a simple footprint. There is no general rigid body solver.

Projects are versioned JSON documents containing name, objects and script. The loader accepts at most 256 objects, 60,000 script characters and a 4 MB project file. The editor keeps up to 60 scene edits for undo. Mesh vertices and triangle indices are shared by history snapshots and copied into the isolated play world. The editor uses object IDs to outline selections. Projected contact shadows use the receiver ID and depth to remain inside visible block tops. The silhouette is an approximation. Rotation is around the vertical axis only.

## Script lab

The lab exposes RoloEngine, Rolo3D and World. Start with the editable 3D example. To use the lower-level renderer, make a canvas with a 960×540 backing store. Pass radians for camera yaw, pitch and box rotation.

```js
const ctx = document.querySelector("canvas").getContext("2d");
const view = Rolo3D.frame(ctx, {x: 0, y: 3, z: -6, yaw: 0, pitch: 0.3});
view.tag(1);
view.box(0, 0, 0, 2, 2, 2, 0x7ceba0, 0.4);
const triangles = view.finish();
console.log(triangles, view.pick(0.5, 0.5));
```

Use view.point for world-to-camera coordinates and view.face for a convex polygon of camera-space vertices. Call finish once after submitting geometry. Picking takes normalized viewport coordinates. Each new frame clears depth and IDs.

## Game timeline

Implement id, init(seed), update(state, heldMask, pressedMask, tick) and draw(ctx, state, tick, debug). Updates should be synchronous and independent of real time. Keep state JSON-compatible. Avoid external randomness. Use RoloEngine.noise with integer coordinates and the world seed.

Construct a RoloEngine.Timeline with the game and seed. step(mask) records input and truncates future inputs after a seek. step(0, true) consumes the recorded input instead. seek(n) loads the nearest prior checkpoint and simulates to the target. pack() returns the recording. Timeline.restore(game, data) reconstructs state and compares an FNV-style checksum over serialized fields. A changed simulation or floating-point math implementation can invalidate a recording. Replay compatibility across engine releases and different processors is not guaranteed.

The acceptance check for bundled scenes is exact state agreement after replay, including seeks on both sides of tick 300. The tests drive regular movement and steering inputs. They do not set completion flags or teleport actors. The Sky Steps editor example has its own independent completion test.

## Module map

| File | Responsibility |
| --- | --- |
| ui/mesh.js | Software rasterization, projection, picking and postprocessing |
| ui/runtime.js | Fixed-step timeline, input masks, seeded noise and checkpoints |
| ui/world.js | Prefabs, document validation, character movement and collisions |
| ui/editor.js | Viewport controls, scene history, isolated preview and HTML export |
| ui/studio.js | Project library, replay inspector, script lab and game host |
| ui/race.js and ui/vale.js | Game-specific state, rules and drawing |
| ui/traces.js | Input drivers for reproducible completed runs |
| offline.js and main.js | Loopback web host and optional desktop wrapper |

## Editable game projects

Sky Steps uses the prefab and platform document above. Slipstream and Lantern Vale use version 2 game documents. These contain a selected seed, typed actor records, terrain or route data and the JavaScript factory source. The height overrides use integer keys in a 49 × 49 grid. Runtime block changes take precedence over editor heights. Circuit centerlines sample a periodic cubic spline at a normalized lap coordinate. A control point stores world X, Y, Z, width multiplier, terrain color and two bank heights. The nominal lap length stays constant under reshaping. Large or overlapping edits can cause abrupt turns and visual clipping.

The level editor serializes the current document before play and hands it to an isolated preview. Camera orbit and selection are editor state. The runtime owns simulation state. Source changes can intentionally replace gameplay or rendering, but project source never runs in the main editor context. The viewport and the map use the bundled rules to visualize actor locations. Saving over an existing slot replaces it. Local browser storage is finite. Keep external JSON copies for larger projects.

Tidewright version 3 documents contain a board seed, four home indices, 37 terrain indices, scoring limits, nine transparent pixel arrays and a JavaScript rules factory. The game validates an action before changing inventory, route ownership or turn state. Player and automatic captain actions use this same path. An unresolved offer locks other moves. Match state is stored separately from source. Changing a sprite or rule creates a different local match identity.

| Module | Responsibility |
| --- | --- |
| ui/levels.js | Editable game generation, validation, terrain strokes, source packaging |
| ui/atelier.js | 3D game hierarchy, map and viewport tools, draft management and isolated play |
| ui/tide.js | Hex layout, deterministic game rules, original pixel artwork and match UI |
| ui/tide-studio.js | Board and sprite editing, chart saves, import, export and play |

## Coastal scenes

The version 1 scene format optionally contains a 33 × 33 terrain grid, with 0.56 units between samples. Each cell splits along the diagonal between its upper right and lower left corners. Both the renderer and the height sampler use this split. The editor ray marches from the camera toward the sea plane and refines the first intersection. Terrain operations are grouped by stroke for undo. Mesh geometry stays shared across history snapshots. The small height and paint arrays are copied.

The generator uses a deterministic integer sequence and writes the actual terrain and object data into the exported project. A game can load without replaying the generation step. The first visible Player is controlled by the keyboard. Crystals count toward the goal if visible at initialization. The generated update function sets speed, jump, objective and victory conditions. The engine exposes world.settings, world.player, world.objects, world.score, world.target, world.message and world.won.

Collision uses the terrain surface, one-way platforms, simple circular footprints for selected landmarks and a rectangular pier. Geometry and collisions are approximate. There is no general rigid-body solver. The editor does not validate reachability. Animated water, sky, horizon and birds use a procedural backdrop. The island, buildings, characters and props use depth-tested 3D geometry. The standalone player uses a sandboxed iframe with bundled script and assets. The game and editor have separate state.

The generated island, Breakwater and Sky Steps share one scene format. Slipstream, Lantern Vale and Tidewright retain specialized data models and tools. Use the matching editor when importing these projects.
