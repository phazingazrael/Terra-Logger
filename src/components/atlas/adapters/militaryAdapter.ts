import type { TLMilitaryEntity } from "../../../definitions/TerraLogger";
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

function createMilitaryContent(formation: TLMilitaryEntity): AtlasContent {
  return createContentShell({
    sourceType: "military",
    entityId: formation._id,
    mapId: formation.mapId,
    title: formation.name,
    layout: "content-grid",
    className: "content-grid",
    sections: [
      entitySection(
        "Header",
        "section header",
        [computedBlock("militaryHeader", "header", "military")],
        clear,
      ),
      entitySection("Description", "section description", [descriptionBlock()]),
      entitySection("Aliases", "section aliases", [
        entityChipListBlock("Aliases", "aliases"),
      ]),
      entitySection(
        "Formation & Composition",
        "section formation-composition",
        [
          detailsListBlock([
            {
              label: "Kind",
              value: "kind",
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
              label: "Strength",
              value: "a",
              valueMode: "entity",
              hideWhenEmpty: true,
            },
            {
              label: "Composition",
              value: "u",
              valueMode: "entity",
              hideWhenEmpty: true,
            },
          ]),
          richTextBlock(
            "Add formation structure, specializations, and recruitment details here.",
          ),
        ],
      ),
      entitySection("Location & Deployment", "section location-deployment", [
        detailsListBlock([
          {
            label: "Cell",
            value: "cell",
            valueMode: "entity",
            hideWhenEmpty: true,
          },
          { label: "X", value: "x", valueMode: "entity", hideWhenEmpty: true },
          { label: "Y", value: "y", valueMode: "entity", hideWhenEmpty: true },
          {
            label: "Base X",
            value: "bx",
            valueMode: "entity",
            hideWhenEmpty: true,
          },
          {
            label: "Base Y",
            value: "by",
            valueMode: "entity",
            hideWhenEmpty: true,
          },
        ]),
        richTextBlock("Add bases, deployments, and areas of operation here."),
      ]),
      sectionPreset("Command & Organization", "section command-organization", [
        richTextBlock(
          "Add command structure, leadership, ranks, and affiliations here.",
        ),
      ]),
      sectionPreset("Equipment & Logistics", "section equipment-logistics", [
        richTextBlock(
          "Add equipment, supplies, transport, and logistical needs here.",
        ),
      ]),
      sectionPreset("Doctrine & Training", "section doctrine-training", [
        richTextBlock("Add tactics, doctrine, training, and traditions here."),
      ]),
      sectionPreset("Service History", "section service-history", [
        richTextBlock(
          "Add formation history, campaigns, battles, and distinctions here.",
        ),
      ]),
      sectionPreset(
        "Relationships & Reputation",
        "section relationships-reputation",
        [
          richTextBlock(
            "Add allies, rivals, reputation, and relationships here.",
          ),
        ],
      ),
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

export const militaryAdapter: AtlasAdapter<"military"> = {
  sourceType: "military",
  label: "Military",
  defaultLayout: "content-grid",
  resizableSectionClasses: [
    "aliases",
    "formation-composition",
    "location-deployment",
    "command-organization",
    "equipment-logistics",
    "doctrine-training",
    "service-history",
    "relationships-reputation",
    "plot-hooks",
    "hidden-details",
    "general-notes",
    "freeform",
    "details",
  ],
  getEntityId: (formation) => formation._id,
  getEntityTitle: (formation) => formation.name,
  createDefaultContent: createMilitaryContent,
  sectionPresets: commonSectionPresets<"military">(),
  blockPresets: commonBlockPresets<"military">(),
};
