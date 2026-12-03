import type { AtlasAdapter, AtlasContent } from "../../../definitions/Atlas";
import type {
  TLDevelopmentalEra,
  TLMapEra,
} from "../../../definitions/History";
import {
  clear,
  computedBlock,
  createContentShell,
  descriptionBlock,
  entitySection,
  richTextBlock,
  sectionPreset,
} from "../core/presets";
import { commonBlockPresets, commonSectionPresets } from "./shared";

function createEraContent(era: TLMapEra): AtlasContent {
  return createContentShell({
    sourceType: "era",
    entityId: era._id,
    mapId: era.mapId,
    title: era.name,
    sections: [
      entitySection(
        "Header",
        "section header",
        [computedBlock("eraHeader", "Era", "era.header")],
        { ...clear, wrapper: { ...clear.wrapper, gridSpan: "full" } },
      ),
      entitySection(
        "Overview",
        "section description",
        [descriptionBlock("Era description")],
        { wrapper: { gridSpan: "full" } },
      ),
      entitySection("Chronology", "section era-chronology", [
        computedBlock("eraChronology", "Chronology", "era.chronology"),
      ]),
      entitySection("Historical Context", "section era-context", [
        computedBlock("eraContext", "Historical Context", "era.context"),
      ]),
      sectionPreset("Notable Events", "section notable-events", [
        computedBlock("eraTimeline", "Notable Events", "era.events"),
      ]),
      sectionPreset("Notes", "section editor-notes", [richTextBlock("")]),
    ],
  });
}

// Add the timeline to existing event sections without discarding authored rich text.
export function ensureEraTimeline(content: AtlasContent): AtlasContent {
  const hasTimeline = content.sections.some((section) =>
    section.blocks.some((block) => block.type === "eraTimeline"),
  );
  const hasContext = content.sections.some((section) =>
    section.blocks.some((block) => block.type === "eraContext"),
  );
  let sections = content.sections;
  if (!hasTimeline) {
    const target = sections.find(
      (section) =>
        section.title.trim().toLowerCase() === "notable events" ||
        (section.wrapper.className ?? "")
          .split(/\s+/)
          .includes("notable-events"),
    );
    if (target)
      sections = sections.map((section) =>
        section === target
          ? {
              ...section,
              blocks: [
                computedBlock("eraTimeline", "Notable Events", "era.events"),
                ...section.blocks,
              ],
            }
          : section,
      );
  }
  if (!hasContext) {
    const index = sections.findIndex((section) =>
      section.blocks.some((block) => block.type === "eraChronology"),
    );
    const context = entitySection("Historical Context", "section era-context", [
      computedBlock("eraContext", "Historical Context", "era.context"),
    ]);
    sections =
      index < 0
        ? [...sections, context]
        : [
            ...sections.slice(0, index + 1),
            context,
            ...sections.slice(index + 1),
          ];
  }
  return sections === content.sections ? content : { ...content, sections };
}

export const eraAdapter: AtlasAdapter<"era"> = {
  sourceType: "era",
  label: "Era",
  defaultLayout: "content-grid",
  resizableSectionClasses: [
    "era-chronology",
    "era-context",
    "notable-events",
    "editor-notes",
    "freeform",
    "details",
  ],
  getEntityId: (era) => era._id,
  getEntityTitle: (era) => era.name,
  createDefaultContent: createEraContent,
  sectionPresets: [
    ...commonSectionPresets<"era">(),
    {
      id: "era-context",
      label: "Historical Context",
      description: "Show adjacent Eras and shared Historical Event coverage.",
      create: () =>
        entitySection("Historical Context", "section era-context", [
          computedBlock("eraContext", "Historical Context", "era.context"),
        ]),
    },
    {
      id: "era-notable-events",
      label: "Notable Events",
      description:
        "Manually ordered Era events and optional NPC history links.",
      create: () =>
        sectionPreset("Notable Events", "section notable-events", [
          computedBlock("eraTimeline", "Notable Events", "era.events"),
        ]),
    },
  ],
  blockPresets: [
    ...commonBlockPresets<"era">(),
    {
      id: "era-timeline",
      label: "Era Timeline",
      description: "Editable, manually ordered notable events.",
      create: () =>
        computedBlock("eraTimeline", "Notable Events", "era.events"),
    },
  ],
};

function createDevelopmentalEraContent(era: TLDevelopmentalEra): AtlasContent {
  return createContentShell({
    sourceType: "developmentalEra",
    entityId: era._id,
    mapId: era.mapId,
    title: era.name,
    sections: [
      entitySection(
        "Header",
        "section header",
        [
          computedBlock(
            "developmentalEraHeader",
            "Developmental Era",
            "developmentalEra.header",
          ),
        ],
        { ...clear, wrapper: { ...clear.wrapper, gridSpan: "full" } },
      ),
      entitySection(
        "Overview",
        "section description",
        [descriptionBlock("Era description")],
        { wrapper: { gridSpan: "full" } },
      ),
      entitySection(
        "Development & Dates",
        "section era-chronology",
        [
          computedBlock(
            "developmentalEraPlacements",
            "Development & Dates",
            "developmentalEra.placements",
          ),
        ],
        { wrapper: { gridSpan: "full" } },
      ),
      sectionPreset("Notes", "section editor-notes", [richTextBlock("")]),
    ],
  });
}

export const developmentalEraAdapter: AtlasAdapter<"developmentalEra"> = {
  sourceType: "developmentalEra",
  label: "Developmental Era",
  defaultLayout: "content-grid",
  resizableSectionClasses: [
    "era-chronology",
    "editor-notes",
    "freeform",
    "details",
  ],
  getEntityId: (era) => era._id,
  getEntityTitle: (era) => era.name,
  createDefaultContent: createDevelopmentalEraContent,
  sectionPresets: commonSectionPresets<"developmentalEra">(),
  blockPresets: commonBlockPresets<"developmentalEra">(),
};
