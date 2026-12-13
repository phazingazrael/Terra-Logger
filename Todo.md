# Todo List

## Version 1.0 (Release)

- [x] Importing .map file from Azgaar's Fantasy Map Generator.
- [x] Automatically include relevant Emblems or Coat of Arms as an SVG file.
- [x] Use the included SVG from the .map file to render the actual map as the program's background.
- [x] Exporting of simple markdown and SVG files where relevant.

## Version 1.1.0

- [x] Additional Exports (Cultures, Notes, Cities, Countries, Religions).
- [x] Ability to choose between multiple Markdown Templates.
  - Currently only basic Markdown and the Bag of Tips Inspired Vault.
- [x] Implement Shuggaloaf's System Agnostic RPG NPC Generator.
  - [x] Further customize Shuggaloaf's System Agnostic RPG NPC Generator to allow specific npc type generation for map data use.
  - [ ] Expand NPC generation for Atlas entities.
- [x] Replace the legacy JSONUI editor with the Atlas Document Editor.
- [x] Support editing Cities.
- [x] Support editing Countries.
- [x] Support editing Cultures.
- [x] Support editing Religions.
- [ ] Improve Religion and Culture associations within Cities and Countries using existing AFMG `.map` data.
- [ ] Improve links between related entities, including Religions, governments and geographic regions, using available map data.
- [ ] Derive suggested themes for Countries, Cultures and other entities from their existing map data.
- [x] Support editing Notes.
- [x] Support editing NPCs, Historical Eras, Historical Events and Developmental Eras.
- [x] Promote Points of Interest and Military to first-class Atlas entities.
  - [x] Audit source records and define reliable matching and migration rules.
  - [x] Add map-scoped entities, stores, editors, lists, relationships and exports.
  - [x] Migrate existing Notes and Country military data without losing authored content; preserve ambiguous or unmatched records.
  - [x] Support fresh imports and existing databases, including safe reimport and duplicate prevention.
- [x] Replace the legacy Markdown exporter with the Markdown Builder.
- [x] Support reusable Markdown export blocks.
- [x] Support Atlas custom section exports.
- [ ] Continue export customization.
  - [ ] Customize exported frontmatter.
  - [ ] Select exported sections.
- [ ] Continue Atlas editor improvements.
  - [x] Improve rich text editing.
  - [x] Add structured Economy, Geography and Era blocks and Era notable-event presets.
  - [ ] Expand reusable block types.
  - [ ] Expand reusable section presets.
  - [ ] Add setting to allow removing / adding 'default Atlas Blocks' for each 'entity type'
- [x] Improve the import and NPC-generation flow.
  - [x] Add a fullscreen guided import that offers NPC options after base map data is available, followed by era coverage and eventually history.
  - [x] Add an optional oldest-NPC age cap based on the imported era year, forced for demo-map NPC generation.
- [x] Improve NPC and Era naming using imported namebases.
  - [x] Recheck and repair map-owned namebase import and preservation before using it for generation.
  - [x] Design culture-localized NPC surname generation and Era naming options.
- [ ] Rework/Update 'Generation Catalogs' and the user's ability to edit and modify them.
  - [ ] Including npc registries for relationships etc.
- [ ] Replace Watabou city map render/generation using Barralus's Settlemaker.
- [ ] Rewrite background map rendering using a Terra-Logger-owned canvas scene.
  - [ ] Preserve the existing SVG viewer until the rewrite.
  - [ ] Focus the camera on viewed features and provide layer visibility and viewing settings.
  - [ ] Preserve map presentation and plan World Map SVG export from retained scene data if the original SVG is discarded.
  - [ ] Keep map redraw independent of page scrolling.

 **AFMG Update Support**
- [x] AFMG v1.124.0 (Economy) Update support.
- [x] AFMG v1.140.0 (Labels) Update Support.
- [x] AFMG v1.149.1 SVG compatibility within the agreed scope.
- [x] AFMG v1.150.0 (Journeys) Update Support.
- [x] AFMG v1.152.1 (Options) Update Support.
- [x] AFMG v1.153.0 (Omnibar) Update Support.
- [x] AFMG v1.154.0 (Icon Library) Update Support.
- [x] AFMG v1.155.0 (Translations) Update Support.
- [x] AFMG v1.156.0 Update Support.
- [x] AFMG v1.157.0 (Economy Rework) Update Support.
- [x] AFMG v1.158.0 Update Support.
- [x] AFMG v1.159.0 [Battle Simulation] Update Support.
- [x] AFMG v1.160.0 [Semantic Names] Update Support.
- [ ] AFMG v1.161.0 Update Support.
- [ ] AFMG v1.162.0 [State Editor] Update Support.


## Version 1.2.0

- [ ] Implement [Chris Whong's](https://github.com/chriswhong) [Mapbox Gl Version](https://github.com/chriswhong/mapbox-fantasy-map-generator) of AFMG?
- [ ] Ability to generate random world history, applying additional details for World Building based off [This](https://www.reddit.com/r/worldbuilding/comments/9ugp4r/hey_squad_so_ive_got_an_idea_for_easy_world/) by [u/Oselic](https://www.reddit.com/user/Osellic/) and [This](https://docs.google.com/spreadsheets/d/1QbuVTfTYSczRJIRbffGPDhv6jEMxoa-RyIgi1ityV8U/edit#gid=560919452) by Lythande.
- [ ] Expand procedural lore generation.
