import { listActiveGovernmentDefinitions } from "../../../NPC/generator/governments";
import type {
  AtlasComputedFieldMap,
  AtlasEntityFieldCatalog,
  AtlasEntityFieldSchema,
} from "./entityFieldTypes";

import {
  CITY_FEATURE_OPTIONS,
  CITY_SIZE_OPTIONS,
  CITY_TYPE_OPTIONS,
} from "../../../Util/cityUtils";

function toOptions(values: readonly string[]) {
  return values.map((value) => ({
    label: value,
    value,
  }));
}

const diplomacyStatusOptions = toOptions([
  "Ally",
  "Friendly",
  "Neutral",
  "Suspicion",
  "Rival",
  "Enemy",
]);

export const entityFieldCatalog: AtlasEntityFieldCatalog = {
  historicalEvent: [
    { path: "name", label: "Event Name", editor: "text" },
    {
      path: "type",
      label: "Event Type",
      editor: "select",
      options: toOptions(["custom", "war", "battle", "alliance", "vassalage"]),
    },
    { path: "description", label: "Description", editor: "textarea" },
    { path: "dateText", label: "Date Text", editor: "text" },
    { path: "act", label: "Action", editor: "textarea" },
    { path: "tags", label: "Tags", editor: "tagList" },
  ],
  poi: [
    { path: "name", label: "Name", editor: "text" },
    {
      path: "aliases",
      label: "Aliases",
      editor: "stringList",
      itemLabel: "Alias",
    },
    { path: "description", label: "Description", editor: "textarea" },
    { path: "tags", label: "Tags", editor: "tagList" },
    { path: "icon", label: "Icon", editor: "text" },
    { path: "marker.type", label: "Category", editor: "text" },
    { path: "location.cell", label: "Cell", editor: "number" },
    { path: "location.x", label: "X", editor: "number" },
    { path: "location.y", label: "Y", editor: "number" },
    { path: "marker.pin", label: "Pin", editor: "text" },
    { path: "marker.size", label: "Size", editor: "number" },
    { path: "marker.dx", label: "Horizontal offset", editor: "number" },
    { path: "marker.dy", label: "Vertical offset", editor: "number" },
    { path: "marker.px", label: "Icon size", editor: "number" },
    { path: "marker.fill", label: "Fill", editor: "text" },
    { path: "marker.stroke", label: "Stroke", editor: "text" },
    { path: "marker.lock", label: "Locked", editor: "boolean" },
    { path: "marker.pinned", label: "Pinned", editor: "boolean" },
  ],
  military: [
    { path: "name", label: "Name", editor: "text" },
    {
      path: "aliases",
      label: "Aliases",
      editor: "stringList",
      itemLabel: "Alias",
    },
    { path: "description", label: "Description", editor: "textarea" },
    { path: "tags", label: "Tags", editor: "tagList" },
    {
      path: "countryId",
      label: "Country",
      editor: "reference",
      referenceCollection: "countries",
      referenceSerializer: "_id",
    },
    {
      path: "kind",
      label: "Kind",
      editor: "select",
      options: [
        { label: "Land", value: "land" },
        { label: "Naval", value: "naval" },
      ],
    },
    { path: "icon", label: "Icon", editor: "text" },
    { path: "a", label: "Strength", editor: "number" },
    {
      path: "u",
      label: "Composition",
      editor: "numberRecord",
      description: "Strength recalculates when composition changes are saved.",
    },
    { path: "cell", label: "Cell", editor: "number" },
    { path: "x", label: "X", editor: "number" },
    { path: "y", label: "Y", editor: "number" },
    { path: "bx", label: "Base X", editor: "number" },
    { path: "by", label: "Base Y", editor: "number" },
  ],

  developmentalEra: [
    { path: "name", label: "Era Name", editor: "text" },
    { path: "description", label: "Description", editor: "textarea" },
  ],
  era: [
    { path: "name", label: "Era Name", editor: "text" },
    { path: "shortName", label: "Abbreviation", editor: "text" },
    { path: "description", label: "Description", editor: "textarea" },
  ],
  country: [
    {
      path: "aliases",
      label: "Aliases",
      editor: "stringList",
      itemLabel: "Alias",
    },
    { path: "color", label: "Color", editor: "text" },
    {
      path: "culture",
      label: "Culture",
      editor: "reference",
      referenceCollection: "cultures",
      referenceSerializer: "countryCultureRef",
    },
    { path: "description", label: "Description", editor: "textarea" },
    {
      path: "economy.description",
      label: "Economic Description",
      editor: "textarea",
    },
    {
      path: "economy.exports",
      label: "Exports",
      editor: "tradeList",
      itemLabel: "Export",
    },
    {
      path: "economy.imports",
      label: "Imports",
      editor: "tradeList",
      itemLabel: "Import",
    },
    {
      path: "history.details",
      label: "Historical Overview",
      editor: "textarea",
    },
    {
      path: "languages",
      label: "Languages",
      editor: "stringList",
      itemLabel: "Language",
    },
    { path: "location", label: "Location", editor: "text" },
    { path: "name", label: "Short Name", editor: "text" },
    { path: "nameFull", label: "Full Name", editor: "text" },
    { path: "planetPlane", label: "Planet / Plane", editor: "text" },
    {
      path: "political.diplomacy",
      label: "Diplomacy",
      editor: "objectList",
      itemLabel: "Relation",
      itemFields: [
        { path: "name", label: "Country Name", editor: "text" },
        { path: "id", label: "Country ID", editor: "number" },
        {
          path: "status",
          label: "Status",
          editor: "select",
          options: diplomacyStatusOptions,
        },
      ],
    },
    { path: "political.form", label: "Government Form", editor: "text" },
    { path: "political.formName", label: "Government Name", editor: "text" },
    {
      path: "political.leaders",
      label: "Leaders",
      editor: "stringList",
      itemLabel: "Leader",
    },
    {
      path: "political.neighbors",
      label: "Neighbors",
      editor: "objectList",
      itemLabel: "Neighbor",
      itemFields: [
        { path: "name", label: "Name", editor: "text" },
        { path: "id", label: "ID", editor: "number" },
        { path: "_id", label: "Database ID", editor: "text" },
      ],
    },
    {
      path: "political.ruler",
      label: "Rulers",
      editor: "stringList",
      itemLabel: "Ruler",
    },
    { path: "population.rural", label: "Rural Population", editor: "readonly" },
    { path: "population.total", label: "Total Population", editor: "readonly" },
    { path: "population.urban", label: "Urban Population", editor: "readonly" },
    { path: "pronounced", label: "Pronounced", editor: "text" },
    {
      path: "religions",
      label: "Religions",
      editor: "stringList",
      itemLabel: "Religion",
    },
    { path: "tags", label: "Tags", editor: "tagList" },
    { path: "terrain", label: "Terrain", editor: "text" },
    { path: "theme", label: "Theme", editor: "text" },
    { path: "type", label: "Country Type", editor: "select" },
    {
      path: "warCampaigns",
      label: "War Campaigns",
      editor: "objectList",
      itemLabel: "Campaign",
      itemFields: [
        { path: "title", label: "Title", editor: "text" },
        { path: "start", label: "Start Year", editor: "number" },
        { path: "end", label: "End Year", editor: "number" },
      ],
    },
  ],

  city: [
    {
      path: "aliases",
      label: "Aliases",
      editor: "stringList",
      itemLabel: "Alias",
    },
    { path: "capital", label: "Capital", editor: "boolean" },
    {
      path: "country",
      label: "Country",
      editor: "reference",
      referenceCollection: "countries",
      referenceSerializer: "cityCountryRef",
    },
    {
      path: "culture",
      label: "Culture",
      editor: "reference",
      referenceCollection: "cultures",
      referenceSerializer: "cityCultureRef",
    },
    { path: "defenses", label: "Defenses", editor: "textarea" },
    { path: "description", label: "Description", editor: "textarea" },
    {
      path: "economy.description",
      label: "Economic Description",
      editor: "textarea",
    },
    {
      path: "economy.exports",
      label: "Exports",
      editor: "tradeList",
      itemLabel: "Export",
    },
    {
      path: "economy.imports",
      label: "Imports",
      editor: "tradeList",
      itemLabel: "Import",
    },
    {
      path: "government.formName",
      label: "Self-governing form (neutral Cities)",
      editor: "select",
      get options() {
        return toOptions(
          listActiveGovernmentDefinitions()
            .filter((definition) => definition.category === "Anarchy")
            .map((definition) => definition.name),
        );
      },
    },
    {
      path: "features",
      label: "Features",
      editor: "stringList",
      itemLabel: "Feature",
      options: toOptions(CITY_FEATURE_OPTIONS),
    },
    {
      path: "leaders",
      label: "Leaders",
      editor: "stringList",
      itemLabel: "Leader",
    },
    { path: "mapLink", label: "Map Link", editor: "text" },
    { path: "mapSeed", label: "Map Seed", editor: "text" },
    { path: "name", label: "Name", editor: "text" },
    { path: "population", label: "Population", editor: "text" },
    { path: "pronounced", label: "Pronounced", editor: "text" },
    {
      path: "religions",
      label: "Religions",
      editor: "stringList",
      itemLabel: "Religion",
    },
    {
      path: "rulers",
      label: "Rulers",
      editor: "stringList",
      itemLabel: "Ruler",
    },
    {
      path: "size",
      label: "Size",
      editor: "select",
      options: toOptions(CITY_SIZE_OPTIONS),
    },
    { path: "tags", label: "Tags", editor: "tagList" },
    { path: "terrain", label: "Terrain", editor: "text" },
    { path: "theme", label: "Theme", editor: "text" },
    {
      path: "type",
      label: "Type",
      editor: "select",
      options: toOptions(CITY_TYPE_OPTIONS),
    },
  ],

  culture: [
    {
      path: "aliases",
      label: "Aliases",
      editor: "stringList",
      itemLabel: "Alias",
    },
    { path: "architecture", label: "Architecture", editor: "textarea" },
    { path: "arts", label: "Arts", editor: "textarea" },
    { path: "color", label: "Color", editor: "text" },
    { path: "cuisine", label: "Cuisine", editor: "textarea" },
    { path: "description", label: "Description", editor: "textarea" },
    { path: "dress", label: "Dress", editor: "textarea" },
    {
      path: "ethnicGroups",
      label: "Ethnic Groups",
      editor: "stringList",
      itemLabel: "Ethnic Group",
    },
    { path: "expansionism", label: "Expansionism", editor: "number" },
    { path: "government", label: "Government", editor: "text" },
    { path: "language", label: "Language", editor: "text" },
    { path: "name", label: "Name", editor: "text" },
    {
      path: "notableFigures",
      label: "Notable Figures",
      editor: "stringList",
      itemLabel: "Notable Figure",
    },
    {
      path: "origins",
      label: "Origins",
      editor: "referenceList",
      referenceCollection: "cultures",
      referenceSerializer: "numericId",
    },
    { path: "pronounced", label: "Pronounced", editor: "text" },
    { path: "region", label: "Region", editor: "text" },
    {
      path: "religions",
      label: "Religions",
      editor: "stringList",
      itemLabel: "Religion",
    },
    { path: "ruralPop", label: "Rural Population", editor: "text" },
    { path: "tags", label: "Tags", editor: "tagList" },
    { path: "technologyLevel", label: "Technology Level", editor: "text" },
    { path: "theme", label: "Theme", editor: "text" },
    {
      path: "traditions",
      label: "Traditions",
      editor: "stringList",
      itemLabel: "Tradition",
    },
    { path: "type", label: "Type", editor: "text" },
    { path: "urbanPop", label: "Urban Population", editor: "text" },
    {
      path: "values",
      label: "Values",
      editor: "stringList",
      itemLabel: "Value",
    },
  ],

  religion: [
    {
      path: "aliases",
      label: "Aliases",
      editor: "stringList",
      itemLabel: "Alias",
    },
    { path: "center.name", label: "Center / Holy City", editor: "text" },
    {
      path: "center",
      label: "Center",
      editor: "reference",
      referenceCollection: "cities",
      referenceSerializer: "religionCenterRef",
    },
    {
      path: "culture",
      label: "Culture",
      editor: "reference",
      referenceCollection: "cultures",
      referenceSerializer: "religionCultureRef",
    },
    {
      path: "deities",
      label: "Deities",
      editor: "stringList",
      itemLabel: "Deity",
    },
    { path: "deity", label: "Primary Deity", editor: "text" },
    { path: "description", label: "Description", editor: "textarea" },
    {
      path: "domains",
      label: "Domains",
      editor: "stringList",
      itemLabel: "Domain",
    },
    { path: "form", label: "Form", editor: "text" },
    { path: "headquarters", label: "Headquarters", editor: "text" },
    { path: "name", label: "Name", editor: "text" },
    {
      path: "origins",
      label: "Origins",
      editor: "stringList",
      itemLabel: "Origin",
    },
    { path: "pronounced", label: "Pronounced", editor: "text" },
    {
      path: "symbols",
      label: "Symbols",
      editor: "stringList",
      itemLabel: "Symbol",
    },
    { path: "tags", label: "Tags", editor: "tagList" },
    { path: "theme", label: "Theme", editor: "text" },
    { path: "type", label: "Type", editor: "text" },
  ],

  npc: [
    {
      path: "name",
      label: "Name",
      editor: "catalogSelect",
      catalog: "npcName",
    },
    {
      path: "fullName",
      label: "Full Name",
      editor: "catalogSelect",
      catalog: "npcName",
    },
    {
      path: "nickName",
      label: "Nickname",
      editor: "catalogSelect",
      catalog: "npcNickname",
    },
    {
      path: "aliases",
      label: "Aliases",
      editor: "stringList",
      itemLabel: "Alias",
    },
    {
      path: "ancestry",
      label: "Ancestry",
      editor: "catalogSelect",
      catalog: "npcAncestry",
    },
    {
      path: "gender",
      label: "Gender",
      editor: "catalogSelect",
      catalog: "npcGender",
    },
    {
      path: "profession",
      label: "Profession",
      editor: "catalogSelect",
      catalog: "npcProfession",
    },
    {
      path: "pronouns",
      label: "Pronouns",
      editor: "catalogSelect",
      catalog: "npcPronouns",
    },
    {
      path: "pronounced",
      label: "Pronunciation",
      editor: "catalogSelect",
      catalog: "npcPronunciation",
    },
    {
      path: "heritage",
      label: "Heritage",
      editor: "catalogSelect",
      catalog: "npcProfile",
      catalogField: "heritage",
    },
    { path: "age", label: "Age", editor: "catalogSelect", catalog: "npcAge" },
    {
      path: "sexuality",
      label: "Sexuality",
      editor: "catalogSelect",
      catalog: "npcProfile",
      catalogField: "sexuality",
    },
    {
      path: "alignment",
      label: "Alignment",
      editor: "catalogSelect",
      catalog: "npcProfile",
      catalogField: "alignment",
    },
    {
      path: "condition",
      label: "Condition",
      editor: "catalogSelect",
      catalog: "npcProfile",
      catalogField: "condition",
    },
    {
      path: "background",
      label: "Background",
      editor: "catalogSelect",
      catalog: "npcProfile",
      catalogField: "background",
    },
    {
      path: "aspirationsMotivations",
      label: "Aspirations & Motivations",
      editor: "catalogSelect",
      catalog: "npcProfile",
      catalogField: "aspirationsMotivations",
    },
    {
      path: "publicPerception",
      label: "Public Perception",
      editor: "catalogSelect",
      catalog: "npcProfile",
      catalogField: "publicPerception",
    },
    {
      path: "hiddenDetails",
      label: "Hidden Details",
      editor: "catalogSelect",
      catalog: "npcProfile",
      catalogField: "hiddenDetails",
    },
    {
      path: "appearance.build",
      label: "Build",
      editor: "catalogSelect",
      catalog: "npcAppearance",
      catalogField: "npc.appearance.builds",
    },
    {
      path: "appearance.skinTone",
      label: "Skin Tone",
      editor: "catalogSelect",
      catalog: "npcAppearance",
      catalogField: "npc.appearance.skin-tones",
    },
    {
      path: "appearance.complexion",
      label: "Complexion",
      editor: "catalogSelect",
      catalog: "npcAppearance",
      catalogField: "npc.appearance.complexions",
    },
    {
      path: "appearance.eyeShape",
      label: "Eye Shape",
      editor: "catalogSelect",
      catalog: "npcAppearance",
      catalogField: "npc.appearance.eye-shapes",
    },
    {
      path: "appearance.eyeColor",
      label: "Eye Color",
      editor: "catalogSelect",
      catalog: "npcAppearance",
      catalogField: "npc.appearance.eye-colors",
    },
    {
      path: "appearance.hairStyle",
      label: "Hair Style",
      editor: "catalogSelect",
      catalog: "npcAppearance",
      catalogField: "npc.appearance.hair-styles",
    },
    {
      path: "appearance.hairColor",
      label: "Hair Color",
      editor: "catalogSelect",
      catalog: "npcAppearance",
      catalogField: "npc.appearance.hair-colors",
    },
    {
      path: "appearance.facialHair",
      label: "Facial Hair",
      editor: "catalogSelect",
      catalog: "npcAppearance",
      catalogField: "npc.appearance.facial-hair",
    },
    {
      path: "appearance.descriptors",
      label: "Appearance Descriptors",
      editor: "catalogSelect",
      catalog: "npcAppearance",
      catalogField: "npc.appearance.descriptors",
    },
    {
      path: "personality.demeanor",
      label: "Demeanor",
      editor: "catalogSelect",
      catalog: "npcAppearance",
      catalogField: "npc.appearance.demeanors",
    },
    {
      path: "personality.activities",
      label: "Activities",
      editor: "catalogSelect",
      catalog: "npcAppearance",
      catalogField: "npc.appearance.activities",
    },
    {
      path: "religions",
      label: "Religion",
      editor: "catalogSelect",
      catalog: "npcReligion",
    },
    {
      path: "currentLocation",
      label: "Current Residence",
      editor: "catalogSelect",
      catalog: "npcResidence",
    },
    { path: "tags", label: "Tags", editor: "tagList" },
  ],

  note: [
    { path: "legend", label: "Body", editor: "textarea" },
    { path: "name", label: "Name", editor: "text" },
    { path: "tags", label: "Tags", editor: "tagList" },
    { path: "type", label: "Type", editor: "readonly" },
  ],
};

export const computedBlockEditableFields: AtlasComputedFieldMap = {
  historicalEvent: {
    historicalEventHeader: ["name", "type", "dateText"],
    historicalEventChronology: ["dateText", "act"],
  },
  poi: { poiHeader: ["name", "aliases", "marker.type", "icon"] },
  military: {
    militaryHeader: ["name", "aliases", "countryId", "kind", "icon"],
  },
  developmentalEra: { developmentalEraHeader: ["name"] },
  era: { eraHeader: ["name", "shortName"] },
  country: {
    countryHeader: [
      "name",
      "nameFull",
      "type",
      "location",
      "culture",
      "population.total",
      "population.rural",
      "population.urban",
    ],
    countryDiplomacy: ["political.diplomacy"],
    countryPopulation: [
      "population.total",
      "population.rural",
      "population.urban",
    ],
  },

  city: {
    cityHeader: [
      "name",
      "country",
      "capital",
      "culture",
      "type",
      "size",
      "population",
      "government.formName",
    ],
  },

  culture: {
    cultureHeader: [
      "name",
      "type",
      "description",
      "color",
      "expansionism",
      "ruralPop",
      "urbanPop",
    ],
    populationBlock: ["ruralPop", "urbanPop"],
  },

  religion: {
    religionHeader: [
      "name",
      "type",
      "form",
      "deity",
      "description",
      "culture",
      "center",
    ],
    populationBlock: ["members.rural", "members.urban"],
  },

  npc: {
    npcHeader: [
      "name",
      "fullName",
      "nickName",
      "aliases",
      "pronouns",
      "pronounced",
      "heritage",
      "age",
      "sexuality",
      "alignment",
      "condition",
    ],
  },

  note: {
    noteHeader: ["name", "type"],
    noteBody: ["legend"],
  },
};

export function getEntityFieldSchema(
  sourceType: keyof typeof entityFieldCatalog,
  path: string,
): AtlasEntityFieldSchema | undefined {
  return entityFieldCatalog[sourceType].find(
    (field) => field.path === path || path.startsWith(`${field.path}.`),
  );
}

export function getEntityFieldSchemas(
  sourceType: keyof typeof entityFieldCatalog,
  paths: string[],
): AtlasEntityFieldSchema[] {
  return paths.flatMap((path) => {
    const schema = getEntityFieldSchema(sourceType, path);
    return schema ? [schema] : [];
  });
}
