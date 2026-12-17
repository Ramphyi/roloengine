# Rolo Engine

Rolo is an offline, CPU-rendered game engine with a 3D scene editor, JavaScript playground and four original game projects, a platforming tutorial and an island generator. All scene geometry, animation and lighting are generated locally. No account, external assets, GPU, audio, database or package installation is required for the local web version.

## Run on a disconnected machine

Open **dist/Rolo.html** directly in Chrome for the standalone editor. It contains the renderer, tools, projects and sandbox bootstrap. Keep the file in one location and export your JSON regularly. Browser storage for local files can change when a file moves. The local server and standalone file have separate storage.

The engine rasterizes on the CPU using JavaScript, typed arrays and Canvas 2D. Chrome controls final compositing. Launch Chrome with `--disable-gpu` to explicitly disable hardware acceleration. Electron disables it on startup.

For a stable local origin, use the included server. From the repository root with Node 22 and Chrome installed, run

```sh
node offline.js
```

Open [the local editor](http://127.0.0.1:4173) in Chrome. Leave the terminal running. The server binds to loopback and serves only an explicit list of UI files. Stop with Ctrl+C. Use the same port when returning to locally saved projects. The engine is served by Chrome on Linux and does not depend on Electron there.

The optional desktop wrapper uses Electron. Run `npm start` where dependencies are installed. For a fresh desktop installation, `npm ci` requires access to npm and the matching Electron binary or a populated local cache. The desktop wrapper disables hardware acceleration. Software rendering runs in JavaScript for both versions.

## Create and ship a game

1. Open **dist/Rolo.html** in desktop Chrome. Select **+ New**, enter a unique title and keep **Island Run** selected. Choose the landscape, seed and number of crystals. The preview updates as you make changes. Choose **Create game**.
2. Select **Terrain** or press T. Raise and Lower change height, Level sets the ground to zero and Paint changes the surface. The radius controls the area of each stroke. Carry props moves nearby ground-level objects with the terrain. Right-drag to orbit and middle-drag to pan. Finish with **Done**.
3. Filter the shelf by category or search by name. Drag an asset to the ground to place it. Add a Crystal to increase the objective count. Select a node in the outliner, press F to focus it, then edit its transform or drag a handle. Shift-click selects a group. Select **Save as prefab** to reuse it.
4. Open **Game settings** to adjust the generated game's movement, jump, objective, victory text and launch screen. Use **Script → Expand** for a larger code editor. Ctrl/Cmd F finds text. The game loop reads the settings in JavaScript. Changes to the script can override these settings. In the generated script, try changing the sprint multiplier from 1.6 to 2.
5. Press **Play**, click the preview and move with WASD. Hold Shift to run and press Space to jump. Collect the crystals, then press Enter to restart. Use **Pause** and **Step** to inspect a single tick. **Stop** returns to the editor. Script errors appear under Output. **Go to error** selects the line if Chrome supplies its location.
6. **Save** writes a named local copy. Select it in **Open project…** to reopen. The editor also stores recovery drafts under **Draft ·** entries for changed projects. The previous version's draft appears as **Previous editor draft** if available in this browser profile. Browser storage is limited and can be cleared. Use **Export JSON** to keep an independent copy.
7. Choose **Build HTML**. The report checks for a recent play of this version, a player, collectibles and dry ground on island maps. It cannot prove the game can be completed. Custom games may intentionally omit standard objects. Choose **Download project** for editable JSON and **Download HTML** for a standalone playable game. Open the HTML in a fresh desktop browser to test it. Use **Import** in the scene workspace to resume editing the JSON.

**Breakwater** is the opening example. Collect four sun shards, then approach the lighthouse. Enter restarts after winning. To open another copy, choose **Open project… → New · Breakwater**. The coastal quest, platformer and blank scene use their own scripts. The Island Run settings panel is specific to generated games.

## Edit the included games

Rolo opens directly in the custom scene workspace. Switch scenes using the top tabs, or choose **Projects** and use **Open in editor** on a project card. In a running 3D game you can also open the current seed or circuit from the title bar. The Scene editor switcher changes projects. **Play** inside the editor uses the current draft. **Stop** discards gameplay changes. The library's regular 3D Play buttons launch the original reference games, so a change to an editable copy never breaks the reference recording.

### Slipstream

Open **Map**, then drag a numbered bend. The curve closes at the finish. Its 32 control points define position, elevation, road width and left and right bank heights. Select a point to edit precise values. Set the verge color independently at each point. Return to **Scene** to inspect the road in 3D.

Objects use a lap distance and a lane offset, so a change to the road carries them along. Add a Boost, place it on the racing line and hit Play. Add a solid Block for a slowdown. Move the player across the starting line, change lap count, edit rival positions and pace or reshape buildings, palms, lamps and gantries. The circuit selector keeps separate drafts for all three circuits.

### Lantern Vale

Use **Map** for the whole island or **Scene** to work in perspective. Select Raise, Lower, Flatten, Smooth, Water, Paint or Restore from the tool selector. Drag to apply a stroke. Brush radius zero affects one tile. Heights are discrete, and one unit equals 0.45 world units. Terrain edits affect traversal and water resets. Restore removes both height and color overrides on the selected tiles.

Select a beacon to move it, recolor its roof or disable its roaming wisp. Add crystals, trees, platforms, arches and towers. Set solid props to block movement. The compass and objectives use the active beacons and crystals. Play rejects submerged spawn and objective tiles and a shortage of crystals. It does not prove that every custom map is traversable.

### Shared controls

| Gesture | Result |
| --- | --- |
| Click an object or hierarchy entry | Select it and view details |
| Right drag, Shift drag, mouse wheel | Orbit, pan, zoom in Scene |
| Select Place and click | Add the type selected above the hierarchy |
| F, Delete, Ctrl/Cmd+D | Frame, delete, duplicate the selected actor |
| Ctrl/Cmd+Z, Ctrl/Cmd+Shift+Z | Undo or redo a scene change |
| Ctrl/Cmd+F in Code | Find text in the editable game source |

Use **Code** to change the complete JavaScript game factory. Keep its entry point and arguments. The trusted design viewport uses the bundled renderer. Custom source runs only in the Play frame or a built game. Pause freezes the simulation and Step advances one tick. Click the preview for keyboard focus.

The editor keeps local drafts by game and seed. Named saves also appear on the Projects page. Use distinct names for different versions. **Export JSON** saves editable data and source. **Build HTML** packages the current scene and game logic as a standalone offline file. Import into the matching editor family. The 3D game editor, Sky Steps editor and Tidewright editor use different project formats.

### Tidewright

Choose **Play** to begin or resume a local match. Set two to four crews and choose how many players share the device. Remaining crews follow deterministic rules. Each turn allows one free sail and three actions. Select a neighboring island and sail, then gather resources or build a wharf. Lanterns extend travel range. Routes link owned ports. Exchange cargo with another captain or use a market. Deliver orders at an owned port or exchange to gain prestige. Victory is decided at the end of the round when a crew reaches the target or the final round ends. The Rules button explains scoring and tiebreakers.

In **Board**, paint islands, relocate the four home ports and choose the map seed, round limit and target. Keep at least one exchange. In **Pixel art**, draw on a 24 × 24 grid with pencil, eraser, fill, color picker and mirror. Each of the nine sprite slots can import a local PNG, JPEG or WebP under 8 MB. The image is fitted to the grid with nearest-neighbor sampling. Alpha below 50% is cleared. Export PNG for transparent artwork. Editable chart JSON and HTML builds include the art. Use only artwork you own or may redistribute.

In **Code**, change the game rules or presentation. Editor Play starts a fresh test match. Local match autosave is separate and tied to the exact chart and source in the main game launcher. It records completed human actions and complete rounds of opponent moves. The standalone HTML game is session-only. Multiplayer uses one shared screen, without accounts or a network server.

## Custom scene workspace

| Control | Action |
| --- | --- |
| W, E, R, Q | Move, yaw rotation, scale, orbit |
| Drag a colored handle | Translate or resize one axis. Drag the green ring for yaw. |
| Shift-click | Add or remove a node from the selection. The inspector edits the active node. |
| Right drag, middle drag, wheel | Orbit, pan, zoom |
| F, Tab | Frame selection, maximize or restore the viewport |
| Ctrl/Cmd D, Delete | Duplicate or delete selected nodes |
| Ctrl/Cmd S, Ctrl/Cmd Z, Ctrl/Cmd Shift Z | Save, undo, redo |
| F5, Esc | Play from the workspace, stop the preview |

Drag a tile onto a platform to place it. Clicking a tile places it at the orbit center. **Save as prefab** stores an independent copy of the selection in this browser profile. Placed objects are part of the project JSON. Unplaced library entries stay local. Drag the horizontal divider to resize the bottom dock.

**Import OBJ** reads local geometry up to 1 MB, 4,096 vertices and 6,000 triangles per mesh. Export triangulated, Y-up geometry from Blender for predictable results. The importer supports negative indices and convex polygons. It normalizes the longest dimension to one unit and preserves proportions. Choose the surface color in the inspector. Texture maps, materials, rigging and animation tracks are outside this importer. Total imported geometry is capped at 24,000 triangles per project.

**Motion** sets spin in degrees per second, vertical travel amplitude in scene units and period in seconds. To make a lift, select a solid block, set Bob to 1 and Period to 3, then play. The preview advances at 60 simulation ticks per second. Pause and Step let you inspect a single tick. Use **Script** to edit the update function and **Output** for messages.

## Make a game from scratch

1. Open **Open project… → New · Sky Steps**. The built-in Sky Steps project includes four crystals and staggered platforms. Choose **New · Empty scene** to start with a clean hierarchy.
2. Select a piece in the hierarchy or click its surface. Drag to move across the XZ plane, switch to Rotate or Scale, or enter numerical transforms and a material color in the inspector. Use Y for elevation. Drag empty space to orbit and scroll to zoom. Frame centers on the selected object.
3. Add a Player and at least one Block. Blocks have one-way top-surface colliders by default. Put the player's base at the top of a block. Add crystals, arches, trees, towers or clouds. Undo and redo cover scene edits. Use the text editor's own undo for code.
4. Edit the JavaScript update function below the viewport. Change the jump velocity or make a crystal spin faster. **Play** creates an independent simulation. Click the preview, use WASD, Space and Shift, then choose **Stop** to return to the original scene. Read the output panel for script errors.
5. Give the project a unique name. **Save** replaces the local slot with that name. **Export JSON** produces an editable source project. **Build HTML → Download HTML** creates a single playable file with its own local runtime. A standalone player needs a click for keyboard focus.

Only run code you trust. Imported scripts execute when you play or open their builds. The sandboxed preview has no Node bridge. It does not impose a CPU or memory quota. Large scenes and infinite loops can stall a tab. Do not enter credentials or sensitive data.

## Explore the games

**Slipstream** has three circuits, six opponents, two timed laps and a live course map. Hold W to accelerate, S to brake and A/D to steer. Hold Shift while steering to drift. Follow a rival closely to recharge, then hold Space to boost past it. Touching a rival or running wide slows the car. Select a circuit to restart.

**Lantern Vale** is a seeded voxel expedition. Gather gold crystals, restore five beacons and avoid the moving purple wisps. The compass points toward a crystal or an unlit beacon. WASD moves relative to the camera. Q and R rotate it. Space jumps, Shift sprints and E places a step in front of you. Lighting the first beacon unlocks gliding by holding Space during descent. Each beacon becomes your camp. Collecting crystals supplies building materials. Water returns you to camp.

In either 3D game, P pauses, Focus expands the view and Escape leaves focus mode. Eco reduces the internal resolution to 720×405. Native uses 960×540 and Fine uses 1440×810. The graphics settings are independent of the 60 Hz simulation. In standalone game builds use Enter to restart.

## Inspect or change a game

- Open **Inspector → Sample run** for a completed synthetic input recording. In Lantern Vale the sample uses world seed 1. In Slipstream it uses the selected circuit. Replay starts at tick zero. Set a pause tick, drag the timeline, or use Step. Compare from here shows changed fields relative to the selected snapshot.
- Play after seeking creates a new branch and discards the old future. Replay follows the recording. A checkpoint is retained every 300 ticks, with a 30-minute input limit per run. Local saves and exported recordings include inputs through the current tick. Loading recomputes the state and checks its digest. The digest is for regression detection, not authentication.
- **Edit code** opens a source copy in **Script lab**. Change the seed or modify control, rendering and game rules. Choose Run, then click the preview. Save a named script or build it as HTML. Edits do not replace the bundled game. The script lab also accepts standalone HTML, CSS and JavaScript. Use Ctrl/Cmd+Enter to run and Stop to discard the preview.
- Named projects, recordings and scripts are local to the current storage profile. Export source before moving machines. Use the scene editor for changes that combine level data and code. Script lab provides a separate source-only copy.

## Verify and build

| Command | Coverage |
| --- | --- |
| `node --test test/*.test.js` | Dependency-free tests for complete runs, sculpting, gameplay effects, replay, scene validation, platforming and 600 simulated matches |
| `node build.js` | Dependency-free build of the editor and five playable HTML files and matching editable JSON examples in dist |
| `npm run test-create` | Generates an island in the offline editor, sculpts and paints it, drags in an asset, edits and debugs code, recovers a draft, saves, plays, exports, reimports and wins in a fresh browser context |
| `npm run test-workspace` | Opens the standalone HTML offline and verifies handle movement, prefab placement, model import, persistence and play controls |
| `npm run test-exports` | Opens all five exports in disconnected Chrome with GPU disabled and verifies play |
| `npm run test-levels` | 3D scene changes, pause and single stepping, source edits, saved drafts, import and executable export |
| `npm run test-tide` | Pixel editing, local image import, board painting, trade acceptance, turn handoff and HTML export |
| `npm run smoke` | Chrome and Electron integration checks for rendering order, replay controls, editable game forks, scene editing, isolated play, local save/load, HTML export, script output and DOM inspection |

The browser automation checks require installed Playwright and Google Chrome. The full smoke suite also requires Electron and a graphical session. Use [the engine guide](ENGINE.md) for APIs, constraints and reproducibility details.
