import type { TLPointOfInterest } from "../../../definitions/TerraLogger";
import type { AtlasAdapter, AtlasContent } from "../../../definitions/Atlas";
import { commonBlockPresets, commonSectionPresets } from "./shared";
import {
  clear,
  computedBlock,
  createContentShell,
  descriptionBlock,
  detailsListBlock,
  entityChipListBlock,
  entitySection,
  richTextBlock,
  sectionPreset,
} from "../core/presets";

function createPOIContent(pointOfInterest: TLPointOfInterest): AtlasContent {
  return createContentShell({
    sourceType: "poi",
    entityId: pointOfInterest._id,
    mapId: pointOfInterest.mapId,
    title: pointOfInterest.name,
    layout: "content-grid",
    className: "content-grid",
    sections: [
      entitySection(
        "Header",
        "section header",
        [computedBlock("poiHeader", "header", "poi")],
        clear,
      ),
      entitySection("Description", "section description", [descriptionBlock()]),
      entitySection("Aliases", "section aliases", [
        entityChipListBlock("Aliases", "aliases"),
      ]),
      entitySection("Location & Appearance", "section location-appearance", [
        detailsListBlock([
          {
            label: "Category",
            value: "marker.type",
            valueMode: "entity",
            hideWhenEmpty: true,
          },
          {
            label: "Icon",
            value: "icon",
            valueMode: "entity",
            hideWhenEmpty: true,
          },
          {
            label: "Cell",
            value: "location.cell",
            valueMode: "entity",
            hideWhenEmpty: true,
          },
          {
            label: "X",
            value: "location.x",
            valueMode: "entity",
            hideWhenEmpty: true,
          },
          {
            label: "Y",
            value: "location.y",
            valueMode: "entity",
            hideWhenEmpty: true,
          },
          {
            label: "Pin",
            value: "marker.pin",
            valueMode: "entity",
            hideWhenEmpty: true,
          },
          {
            label: "Size",
            value: "marker.size",
            valueMode: "entity",
            hideWhenEmpty: true,
          },
          {
            label: "Horizontal Offset",
            value: "marker.dx",
            valueMode: "entity",
            hideWhenEmpty: true,
          },
          {
            label: "Vertical Offset",
            value: "marker.dy",
            valueMode: "entity",
            hideWhenEmpty: true,
          },
          {
            label: "Icon Size",
            value: "marker.px",
            valueMode: "entity",
            hideWhenEmpty: true,
          },
          {
            label: "Fill",
            value: "marker.fill",
            valueMode: "entity",
            hideWhenEmpty: true,
          },
          {
            label: "Stroke",
            value: "marker.stroke",
            valueMode: "entity",
            hideWhenEmpty: true,
          },
          { label: "Locked", value: "marker.lock", valueMode: "entity" },
          { label: "Pinned", value: "marker.pinned", valueMode: "entity" },
        ]),
        richTextBlock(
          "Add location, access, appearance, and surroundings here.",
        ),
      ]),
      sectionPreset("History & Origins", "section history-origins", [
        richTextBlock("Add origins, discoveries, and historical events here."),
      ]),
      sectionPreset(
        "Features & Significance",
        "section features-significance",
        [
          richTextBlock(
            "Add notable features, landmarks, resources, and significance here.",
          ),
        ],
      ),
      sectionPreset("Inhabitants & Visitors", "section inhabitants-visitors", [
        richTextBlock(
          "Add residents, visitors, factions, and other associations here.",
        ),
      ]),
      sectionPreset("Rumors & Lore", "section rumors-lore", [
        richTextBlock("Add local stories, rumors, and traditions here."),
      ]),
      sectionPreset("Plot Hooks", "section plot-hooks", [
        richTextBlock("Add plot hooks here."),
      ]),
      sectionPreset("Hidden Details", "section hidden-details", [
        richTextBlock("Add hidden details here."),
      ]),
      sectionPreset("General Notes", "section general-notes", [
        richTextBlock("Add general notes here."),
      ]),
      sectionPreset(
        "Tags",
        "section tags",
        [computedBlock("largeTags", "Tags", "tags")],
        clear,
      ),
    ],
  });
}

export const poiAdapter: AtlasAdapter<"poi"> = {
  sourceType: "poi",
  label: "Point of Interest",
  defaultLayout: "content-grid",
  resizableSectionClasses: [
    "aliases",
    "location-appearance",
    "history-origins",
    "features-significance",
    "inhabitants-visitors",
    "rumors-lore",
    "plot-hooks",
    "hidden-details",
    "general-notes",
    "freeform",
    "details",
  ],
  getEntityId: (pointOfInterest) => pointOfInterest._id,
  getEntityTitle: (pointOfInterest) => pointOfInterest.name,
  createDefaultContent: createPOIContent,
  sectionPresets: commonSectionPresets<"poi">(),
  blockPresets: commonBlockPresets<"poi">(),
};
