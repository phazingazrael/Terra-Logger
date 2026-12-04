import { errorDetails, type ErrorDetails } from "../../Util/errorDetails";
import type {
  TLNPC,
  NPCEntityType,
  NPCRelationship,
  NPCDisplayReference,
  TLMapInfo,
  TLCity,
  TLCountry,
  TLCulture,
  TLNameBaseDefinition,
  TLReligion,
  TLMilitaryEntity,
} from "../../../definitions/TerraLogger";
import {
  getCityNameBase,
  getCountryNameBase,
  getCultureNameBase,
  getReligionNameBase,
} from "../../Util/nameBases";
import { generateNPCDraft } from "../generator/engine/generate";
import {
  assignNeutralCityGovernments,
  buildGovernmentRoleAssignments,
} from "../generator/engine/government";
import { getGovernmentDefinition } from "../generator/governments";
import { listActiveNPCProfessions } from "../generator/professions/catalog";
import type { NPCGenerationConstraints } from "../types";
import { createPersistentNPCFromDraft } from "../persistence/fromDraft";
import { startNPCPerformanceMonitor, yieldToBrowser } from "../performance";
import type { NPCPerformanceDiagnostics } from "../performance";
import {
  getSupportingNPCCategory,
  type SupportingNPCCategoryId,
} from "./supportingCategories";

export type NPCPopulationPhase =
  | "countries"
  | "cities"
  | "religions"
  | "cultures"
  | "supporting";
export type NPCPopulationProgress = {
  phase: NPCPopulationPhase;
  completed: number;
  total: number;
  message: string;
};

export type NPCPopulationIssue = {
  severity: "warning" | "error";
  phase: NPCPopulationPhase;
  message: string;
  entityType?: string;
  entityId?: string;
  entityName?: string;
  continued: boolean;
  error?: ErrorDetails;
};
export type NPCPopulationOptions = {
  maximumAge?: number;
  useImportedNameBases?: boolean;
  random?: () => number;
  onProgress?: (progress: NPCPopulationProgress) => void;
  supportingCategoryIds?: SupportingNPCCategoryId[];
  minimumSupportingNPCsPerCategory?: number;
  maximumSupportingNPCsPerCategory?: number;
  religionLeadersPerReligion?: number;
  cultureEldersPerCulture?: number;
  onIssue?: (issue: NPCPopulationIssue) => void;
  onCount?: (name: string, amount: number) => void;
  onPerformanceDiagnostics?: (diagnostics: NPCPerformanceDiagnostics) => void;
  yieldEvery?: number;
};

function createGeneratedRelationship(
  entityType: NPCEntityType,
  entityId: string,
  relationshipType: string,
  roleTitle: string,
  primary: boolean,
  now: string,
): NPCRelationship {
  return {
    id: `relationship:${globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random()}`}`,
    relatedEntityType: entityType,
    relatedEntityId: entityId,
    relationshipType,
    roleTitle,
    primary,
    source: "map-generation",
    createdAt: now,
    updatedAt: now,
  };
}

type ContextualRelationship = {
  entityType: NPCEntityType;
  entityId: string;
  relationshipType: string;
  roleTitle: string;
  primary?: boolean;
};

type ContextualNPCOptions = {
  mapId: string;
  entityType: NPCEntityType;
  entityId: string;
  relationshipType: string;
  roleTitle: string;
  primary?: boolean;
  additionalRelationships?: ContextualRelationship[];
  currentLocation?: NPCDisplayReference;
  religions?: readonly NPCDisplayReference[];
  constraints?: NPCGenerationConstraints;
  nameBase?: TLNameBaseDefinition;
  nameBases?: readonly TLNameBaseDefinition[];
  random?: () => number;
};

type MilitaryCommandAssignment = {
  entityType: "country" | "city" | "military";
  entityId: string;
  role: string;
};

function withMaximumAge(
  constraints: NPCGenerationConstraints | undefined,
  maximumAge: number | undefined,
): NPCGenerationConstraints | undefined {
  if (maximumAge === undefined) return constraints;
  return { ...constraints, maximumAge };
}

function importedNameBaseOptions(
  map: Pick<TLMapInfo, "nameBases">,
  nameBase: TLNameBaseDefinition | undefined,
  useImportedNameBases: boolean | undefined,
): Pick<ContextualNPCOptions, "nameBase" | "nameBases"> {
  if (!useImportedNameBases || !nameBase) return {};

  return {
    nameBase,
    nameBases: map.nameBases.map((entry) => entry.definition),
  };
}

async function createContextualNPC(
  options: ContextualNPCOptions,
): Promise<TLNPC> {
  const now = new Date().toISOString();
  const constraints = options.nameBase
    ? { ...options.constraints, nameBaseId: options.nameBase.id }
    : options.constraints;
  const draft = await generateNPCDraft({
    constraints,
    nameBase: options.nameBase,
    nameBases: options.nameBases,
    random: options.random,
  });
  const npc = createPersistentNPCFromDraft(draft, {
    mapId: options.mapId,
    mode: "map-population",
    constraints,
    now,
  });
  npc.relationships = [
    createGeneratedRelationship(
      options.entityType,
      options.entityId,
      options.relationshipType,
      options.roleTitle,
      options.primary ?? false,
      now,
    ),
    ...(options.additionalRelationships ?? []).map((relationship) =>
      createGeneratedRelationship(
        relationship.entityType,
        relationship.entityId,
        relationship.relationshipType,
        relationship.roleTitle,
        relationship.primary ?? false,
        now,
      ),
    ),
  ];
  npc.currentLocation = options.currentLocation;
  const religion = chooseWeightedReligion(
    options.religions ?? [],
    options.random,
  );
  if (religion) npc.religions = [{ ...religion }];
  return npc;
}

function resolveReligionReference(
  map: TLMapInfo,
  value: unknown,
): NPCDisplayReference | undefined {
  const normalized = String(value ?? "")
    .trim()
    .toLocaleLowerCase();
  if (!normalized) return undefined;
  const religion = map.religions.find(
    (entry) =>
      entry._id.toLocaleLowerCase() === normalized ||
      String(entry.i).toLocaleLowerCase() === normalized ||
      entry.name.toLocaleLowerCase() === normalized,
  );
  return religion ? { id: religion._id, name: religion.name } : undefined;
}

function associatedReligions(
  map: TLMapInfo,
  values: readonly unknown[],
): NPCDisplayReference[] {
  const seen = new Set<string>();
  return values.flatMap((value) => {
    const religion = resolveReligionReference(map, value);
    if (!religion || seen.has(religion.id)) return [];
    seen.add(religion.id);
    return [religion];
  });
}

function religionsForCountry(
  map: TLMapInfo,
  country?: TLCountry,
): NPCDisplayReference[] {
  return country ? associatedReligions(map, country.religions ?? []) : [];
}

function religionsForCity(map: TLMapInfo, city: TLCity): NPCDisplayReference[] {
  const cityReligions = associatedReligions(map, city.religions ?? []);
  if (cityReligions.length) return cityReligions;
  return religionsForCountry(
    map,
    map.countries.find((entry) => cityBelongsToCountry(city, entry)),
  );
}

function chooseWeightedReligion(
  religions: readonly NPCDisplayReference[],
  random = Math.random,
): NPCDisplayReference | undefined {
  if (!religions.length) return undefined;
  const total = religions.reduce(
    (sum, _religion, index) => sum + 1 + 3 * (religions.length - index - 1),
    0,
  );
  let threshold = random() * total;
  for (let index = 0; index < religions.length; index += 1) {
    threshold -= 1 + 3 * (religions.length - index - 1);
    if (threshold < 0) return religions[index];
  }
  return religions[religions.length - 1];
}

function normalizeGovernmentType(value: unknown): string | undefined {
  const normalized = String(value ?? "").trim();
  if (
    !normalized ||
    normalized.toLocaleLowerCase() === "undefined" ||
    normalized.toLocaleLowerCase() === "null"
  )
    return undefined;
  return normalized;
}
function countryGovernmentType(country: TLCountry): string | undefined {
  if (country.id === 0) return undefined;
  return (
    normalizeGovernmentType(country.political?.formName) ??
    normalizeGovernmentType(country.political?.form)
  );
}

function readPopulation(value: string | number | undefined): number {
  return Number(String(value ?? "0").replace(/,/g, "")) || 0;
}

function pickRandomItem<T>(
  items: readonly T[],
  random = Math.random,
): T | undefined {
  return items.length ? items[Math.floor(random() * items.length)] : undefined;
}

function supportingNPCCountRange(
  options: NPCPopulationOptions,
): [number, number] {
  const minimum = Math.max(
    0,
    Math.floor(options.minimumSupportingNPCsPerCategory ?? 0),
  );
  const maximum = Math.max(
    minimum,
    Math.floor(options.maximumSupportingNPCsPerCategory ?? minimum),
  );

  return [minimum, maximum];
}

function pickSupportingNPCCount(
  minimum: number,
  maximum: number,
  random = Math.random,
): number {
  return minimum + Math.floor(random() * (maximum - minimum + 1));
}

function cityBelongsToCountry(city: TLCity, country: TLCountry): boolean {
  return (
    String(city.country?.id ?? "") === String(country.id) ||
    city.country?._id === country._id
  );
}

function countryHeadquartersCity(
  map: TLMapInfo,
  country: TLCountry,
): TLCity | undefined {
  const cities = map.cities.filter((city) =>
    cityBelongsToCountry(city, country),
  );
  return (
    cities.find((city) => city.capital) ??
    [...cities].sort(
      (left, right) =>
        readPopulation(right.population) - readPopulation(left.population),
    )[0]
  );
}

function religionCenterCity(
  map: TLMapInfo,
  religion: TLReligion,
): TLCity | undefined {
  const center = religion.center;
  return map.cities.find(
    (city) =>
      city._id === center?._id ||
      String(city.id) === String(center?.i ?? "") ||
      (!!center?.name &&
        city.name.toLocaleLowerCase() === center.name.toLocaleLowerCase()),
  );
}

function religionCountry(
  map: TLMapInfo,
  religion: TLReligion,
  centerCity?: TLCity,
): TLCountry | undefined {
  if (centerCity) {
    const country = map.countries.find((entry) =>
      cityBelongsToCountry(centerCity, entry),
    );
    if (country) return country;
  }

  const identifiers = new Set(
    [religion._id, String(religion.i), religion.name]
      .filter(Boolean)
      .map((value) => String(value).toLocaleLowerCase()),
  );
  return map.countries.find((country) =>
    (country.religions ?? []).some((value) =>
      identifiers.has(String(value).toLocaleLowerCase()),
    ),
  );
}

function leadershipHeadquartersRelationships(
  headquarters?: TLCity,
): ContextualRelationship[] {
  return headquarters
    ? [
        {
          entityType: "city",
          entityId: headquarters._id,
          relationshipType: "headquartered-in",
          roleTitle: "National Headquarters",
        },
      ]
    : [];
}

async function generateCountryPopulation(
  map: TLMapInfo,
  mapId: string,
  country: TLCountry,
  random?: () => number,
  maximumAge?: number,
  useImportedNameBases?: boolean,
): Promise<TLNPC[]> {
  const governmentType = countryGovernmentType(country);
  if (!governmentType) return [];
  const assignments = buildGovernmentRoleAssignments(governmentType, {
    countryCount: map.countries.length,
    cityCount: country.cities.length,
    random,
  });
  const result: TLNPC[] = [];
  const headquarters = countryHeadquartersCity(map, country);
  const nameBase = getCountryNameBase(map, country);
  for (const assignment of assignments) {
    for (let index = 0; index < assignment.count; index += 1) {
      // NPC creation is sequential to preserve seeded random order.
      // react-doctor-disable-next-line react-doctor/async-await-in-loop
      const npc = await createContextualNPC({
        mapId,
        entityType: "country",
        entityId: country._id,
        relationshipType:
          assignment.classification === "leader" ? "rules" : "serves",
        roleTitle: assignment.title,
        primary: assignment.classification === "leader" || assignment.primary,
        additionalRelationships:
          assignment.classification === "leader"
            ? leadershipHeadquartersRelationships(headquarters)
            : [],
        currentLocation: headquarters
          ? { id: headquarters._id, name: headquarters.name }
          : undefined,
        religions: religionsForCountry(map, country),
        ...importedNameBaseOptions(map, nameBase, useImportedNameBases),
        constraints: withMaximumAge(
          {
            governmentDefinitionId: assignment.governmentDefinitionId,
            governmentRoleId: assignment.governmentRoleId,
            professionId: assignment.professionId,
          },
          maximumAge,
        ),
        random,
      });
      result.push(npc);
    }
  }
  return result;
}

async function generateCityLeadership(
  map: TLMapInfo,
  mapId: string,
  city: TLCity,
  random?: () => number,
  maximumAge?: number,
  useImportedNameBases?: boolean,
): Promise<TLNPC[]> {
  const nameBase = getCityNameBase(map, city);
  if (city.country.id === 0) {
    assignNeutralCityGovernments([city], random);
    const definition = getGovernmentDefinition(city.government?.formName);
    if (!definition || definition.category !== "Anarchy") {
      throw new Error(
        `Neutral City "${city.name}" has no available Anarchy government.`,
      );
    }
    const assignments = buildGovernmentRoleAssignments(definition.name, {
      countryCount: 1,
      cityCount: 1,
      random,
    });
    const result: TLNPC[] = [];
    for (const assignment of assignments) {
      for (let index = 0; index < assignment.count; index += 1) {
        // City government roles are generated sequentially to preserve seeded output.
        // react-doctor-disable-next-line react-doctor/async-await-in-loop
        const npc = await createContextualNPC({
          mapId,
          entityType: "city",
          entityId: city._id,
          relationshipType:
            assignment.classification === "leader" ? "leads" : "serves",
          roleTitle: assignment.title,
          primary: assignment.primary,
          currentLocation: { id: city._id, name: city.name },
          religions: religionsForCity(map, city),
          ...importedNameBaseOptions(map, nameBase, useImportedNameBases),
          constraints: withMaximumAge(
            {
              governmentDefinitionId: assignment.governmentDefinitionId,
              governmentRoleId: assignment.governmentRoleId,
              professionId: assignment.professionId,
            },
            maximumAge,
          ),
          random,
        });
        result.push(npc);
      }
    }
    return result;
  }
  const country = map.countries.find(
    (entry) =>
      String(entry.id) === String(city.country?.id) ||
      entry._id === city.country?._id,
  );
  const governmentType = country
    ? countryGovernmentType(country)
    : (normalizeGovernmentType(city.country?.govName) ??
      normalizeGovernmentType(city.country?.govForm));
  const definition = governmentType
    ? getGovernmentDefinition(governmentType)
    : undefined;
  const roles = definition?.municipalLeadership?.roles ?? [];
  const effectiveRoles = roles.length
    ? roles
    : [
        {
          id: "fallback-city-leader",
          title: "City Leader",
          description: "",
          classification: "leader" as const,
          primary: true,
          count: { mode: "fixed" as const, value: 1 },
        },
      ];
  const result: TLNPC[] = [];
  for (const role of effectiveRoles) {
    // npc creation is sequential to preserve seeded random order.
    // react-doctor-disable-next-line react-doctor/async-await-in-loop
    const npc = await createContextualNPC({
      mapId,
      entityType: "city",
      entityId: city._id,
      relationshipType: "leads",
      roleTitle: role.title,
      primary: role.primary ?? true,
      currentLocation: { id: city._id, name: city.name },
      religions: religionsForCity(map, city),
      ...importedNameBaseOptions(map, nameBase, useImportedNameBases),
      constraints: withMaximumAge(
        {
          governmentDefinitionId: definition?.id,
          professionId: role.professionId,
        },
        maximumAge,
      ),
      random,
    });
    result.push(npc);
  }
  return result;
}

async function generateSimpleContextPopulation(
  map: TLMapInfo,
  mapId: string,
  entityType: Extract<NPCEntityType, "city" | "religion" | "culture">,
  entity: TLCity | TLReligion | TLCulture,
  count: number,
  relationshipType: string,
  roleTitle: string,
  random?: () => number,
  constraints?: NPCGenerationConstraints,
  religions?: readonly NPCDisplayReference[],
  useImportedNameBases?: boolean,
): Promise<TLNPC[]> {
  const nameBase =
    entityType === "culture"
      ? getCultureNameBase(map, entity as TLCulture)
      : entityType === "religion"
        ? getReligionNameBase(map, entity as TLReligion)
        : getCityNameBase(map, entity as TLCity);
  const result: TLNPC[] = [];
  for (let index = 0; index < count; index += 1) {
    // npc creation is sequential to preserve seeded random order and primary assignment.
    // react-doctor-disable-next-line react-doctor/async-await-in-loop
    const npc = await createContextualNPC({
      mapId,
      entityType,
      entityId: entity._id,
      relationshipType,
      roleTitle,
      primary: index === 0,
      currentLocation:
        entityType === "city"
          ? { id: entity._id, name: entity.name }
          : undefined,
      religions,
      ...importedNameBaseOptions(map, nameBase, useImportedNameBases),
      random,
      constraints,
    });
    result.push(npc);
  }
  return result;
}

async function generateReligiousAttendants(
  map: TLMapInfo,
  mapId: string,
  city: TLCity,
  count: number,
  relationshipType: string,
  roleTitle: string,
  random?: () => number,
  constraints?: NPCGenerationConstraints,
  useImportedNameBases?: boolean,
): Promise<TLNPC[]> {
  const result: TLNPC[] = [];
  const religions = religionsForCity(map, city);
  const nameBase = getCityNameBase(map, city);
  for (let index = 0; index < count; index += 1) {
    // npc creation is sequential to preserve seeded random order and primary assignment.
    // react-doctor-disable-next-line react-doctor/async-await-in-loop
    result.push(
      await createContextualNPC({
        mapId,
        entityType: "city",
        entityId: city._id,
        relationshipType,
        roleTitle,
        primary: index === 0,
        currentLocation: { id: city._id, name: city.name },
        religions,
        ...importedNameBaseOptions(map, nameBase, useImportedNameBases),
        random,
        constraints,
      }),
    );
  }
  return result;
}

export async function generateNPCPopulation(
  map: TLMapInfo,
  options: NPCPopulationOptions = {},
): Promise<TLNPC[]> {
  const mapId = `${map.info.name}-${map.info.ID}`;
  const npcs: TLNPC[] = [];
  const diagnostics: NPCPerformanceDiagnostics = {
    startedAt: new Date().toISOString(),
    phases: [],
    longTasks: [],
    watchdogDelays: [],
  };
  const stopMonitor = startNPCPerformanceMonitor(diagnostics);
  const overallStartedAt = performance.now();
  const generationStartedAt = performance.now();
  const yieldEvery = Math.max(1, options.yieldEvery ?? 25);
  const report = (
    phase: NPCPopulationPhase,
    completed: number,
    total: number,
    message: string,
  ) => {
    options.onProgress?.({ phase, completed, total, message });
  };
  const reportIssue = (issue: NPCPopulationIssue) => options.onIssue?.(issue);
  const addCount = (name: string, amount: number) =>
    options.onCount?.(name, amount);

  try {
    for (let index = 0; index < map.countries.length; index += 1) {
      const country = map.countries[index];
      report(
        "countries",
        index,
        map.countries.length,
        `Generating government population for ${country.name}...`,
      );
      const governmentType = countryGovernmentType(country);
      if (country.id === 0) {
        // Independent neutral communities have no collective government.
        addCount("Neutral classifications skipped for country leadership", 1);
      } else if (!governmentType) {
        reportIssue({
          severity: "warning",
          phase: "countries",
          message:
            "Skipped country leadership because no usable government type was provided.",
          entityType: "country",
          entityId: country._id,
          entityName: country.name,
          continued: true,
        });
      } else {
        try {
          // Country generation is sequential for deterministic progress and seeded random output.
          // react-doctor-disable-next-line react-doctor/async-await-in-loop
          const created = await generateCountryPopulation(
            map,
            mapId,
            country,
            options.random,
            options.maximumAge,
            options.useImportedNameBases,
          );
          npcs.push(...created);
          addCount("Country leadership NPCs", created.length);
        } catch (error) {
          reportIssue({
            severity: "error",
            phase: "countries",
            message: error instanceof Error ? error.message : String(error),
            error: errorDetails(error),
            entityType: "country",
            entityId: country._id,
            entityName: country.name,
            continued: true,
          });
        }
      }
      if ((index + 1) % yieldEvery === 0) {
        // Yield points intentionally serialize long-running generation.
        // react-doctor-disable-next-line react-doctor/async-await-in-loop
        await yieldToBrowser();
      }
    }
    report(
      "countries",
      map.countries.length,
      map.countries.length,
      "Government populations generated.",
    );

    for (let index = 0; index < map.cities.length; index += 1) {
      const city = map.cities[index];
      report(
        "cities",
        index,
        map.cities.length,
        `Generating city leadership for ${city.name}...`,
      );
      try {
        // City generation is sequential for deterministic progress and seeded random output.
        // react-doctor-disable-next-line react-doctor/async-await-in-loop
        const created = await generateCityLeadership(
          map,
          mapId,
          city,
          options.random,
          options.maximumAge,
          options.useImportedNameBases,
        );
        npcs.push(...created);
        addCount("City leadership NPCs", created.length);
      } catch (error) {
        reportIssue({
          severity: "error",
          phase: "cities",
          message: error instanceof Error ? error.message : String(error),
          error: errorDetails(error),
          entityType: "city",
          entityId: city._id,
          entityName: city.name,
          continued: true,
        });
      }
      if ((index + 1) % yieldEvery === 0) {
        // Yield points intentionally serialize long-running generation.
        // react-doctor-disable-next-line react-doctor/async-await-in-loop
        await yieldToBrowser();
      }
    }
    report(
      "cities",
      map.cities.length,
      map.cities.length,
      "City leadership generated.",
    );

    const religionCount = Math.max(1, options.religionLeadersPerReligion ?? 1);
    for (let index = 0; index < map.religions.length; index += 1) {
      const religion = map.religions[index];
      const population =
        readPopulation(religion.members?.rural) +
        readPopulation(religion.members?.urban);
      report(
        "religions",
        index,
        map.religions.length,
        `Processing religion ${religion.name}...`,
      );
      if (population <= 0) {
        reportIssue({
          severity: "warning",
          phase: "religions",
          message:
            "Skipped religion leadership because total membership was 0.",
          entityType: "religion",
          entityId: religion._id,
          entityName: religion.name,
          continued: true,
        });
        continue;
      }
      try {
        const centerCity = religionCenterCity(map, religion);
        const associatedCountry = religionCountry(map, religion, centerCity);
        const headquarters = associatedCountry
          ? countryHeadquartersCity(map, associatedCountry)
          : centerCity;
        const created: TLNPC[] = [];
        for (
          let leaderIndex = 0;
          leaderIndex < religionCount;
          leaderIndex += 1
        ) {
          const additionalRelationships: ContextualRelationship[] = [];
          if (associatedCountry) {
            additionalRelationships.push({
              entityType: "country",
              entityId: associatedCountry._id,
              relationshipType: "serves",
              roleTitle: "National Religious Leader",
              primary: true,
            });
          }
          if (headquarters) {
            additionalRelationships.push({
              entityType: "city",
              entityId: headquarters._id,
              relationshipType: "headquartered-in",
              roleTitle: "Religious Headquarters",
            });
          }
          // Religious leaders are sequential to preserve seeded random order.
          // react-doctor-disable-next-line react-doctor/async-await-in-loop
          created.push(
            await createContextualNPC({
              mapId,
              entityType: "religion",
              entityId: religion._id,
              relationshipType: "leads",
              roleTitle: "Religious Leader",
              primary: !associatedCountry && leaderIndex === 0,
              additionalRelationships,
              currentLocation: headquarters
                ? { id: headquarters._id, name: headquarters.name }
                : undefined,
              religions: [{ id: religion._id, name: religion.name }],
              ...importedNameBaseOptions(
                map,
                getReligionNameBase(map, religion),
                options.useImportedNameBases,
              ),
              random: options.random,
              constraints: withMaximumAge(
                { professionName: "Acolyte" },
                options.maximumAge,
              ),
            }),
          );
        }
        npcs.push(...created);
        addCount("Religion leadership NPCs", created.length);
      } catch (error) {
        reportIssue({
          severity: "error",
          phase: "religions",
          message: error instanceof Error ? error.message : String(error),
          error: errorDetails(error),
          entityType: "religion",
          entityId: religion._id,
          entityName: religion.name,
          continued: true,
        });
      }
    }
    report(
      "religions",
      map.religions.length,
      map.religions.length,
      "Religion leadership processed.",
    );

    const cultureCount = Math.max(1, options.cultureEldersPerCulture ?? 1);
    for (let index = 0; index < map.cultures.length; index += 1) {
      const culture = map.cultures[index];
      const population =
        readPopulation(culture.ruralPop) + readPopulation(culture.urbanPop);
      report(
        "cultures",
        index,
        map.cultures.length,
        `Processing culture ${culture.name}...`,
      );
      if (population <= 0) {
        reportIssue({
          severity: "warning",
          phase: "cultures",
          message: "Skipped culture elders because total population was 0.",
          entityType: "culture",
          entityId: culture._id,
          entityName: culture.name,
          continued: true,
        });
        continue;
      }
      try {
        // Context generation is sequential for deterministic progress and seeded random output.
        // react-doctor-disable-next-line react-doctor/async-await-in-loop
        const created = await generateSimpleContextPopulation(
          map,
          mapId,
          "culture",
          culture,
          cultureCount,
          "represents",
          "Cultural Elder",
          options.random,
          withMaximumAge(undefined, options.maximumAge),
          undefined,
          options.useImportedNameBases,
        );
        npcs.push(...created);
        addCount("Culture elder NPCs", created.length);
      } catch (error) {
        reportIssue({
          severity: "error",
          phase: "cultures",
          message: error instanceof Error ? error.message : String(error),
          error: errorDetails(error),
          entityType: "culture",
          entityId: culture._id,
          entityName: culture.name,
          continued: true,
        });
      }
    }
    report(
      "cultures",
      map.cultures.length,
      map.cultures.length,
      "Culture elders processed.",
    );

    const categories = (options.supportingCategoryIds ?? []).flatMap((id) => {
      const category = getSupportingNPCCategory(id);
      return category && category.id !== "military" ? [category] : [];
    });
    const availableProfessionNames = new Set(
      listActiveNPCProfessions().map((profession) =>
        profession.name.toLocaleLowerCase(),
      ),
    );
    const [minimumSupportingCount, maximumSupportingCount] =
      supportingNPCCountRange(options);
    const totalSupportingSteps = map.cities.length * categories.length;
    let supportingCompleted = 0;
    for (const city of map.cities)
      for (const category of categories) {
        report(
          "supporting",
          supportingCompleted,
          totalSupportingSteps,
          `Generating ${category.label} for ${city.name}...`,
        );
        try {
          const count = pickSupportingNPCCount(
            minimumSupportingCount,
            maximumSupportingCount,
            options.random,
          );
          const professionName = pickRandomItem(
            category.professionNames.filter((name) =>
              availableProfessionNames.has(name.toLocaleLowerCase()),
            ),
            options.random,
          );
          // Supporting generation is sequential for deterministic progress and seeded random output.
          // react-doctor-disable-next-line react-doctor/async-await-in-loop
          const religions = religionsForCity(map, city);
          const created =
            category.id === "religious-attendants"
              ? await generateReligiousAttendants(
                  map,
                  mapId,
                  city,
                  count,
                  category.relationshipType,
                  category.roleTitle,
                  options.random,
                  withMaximumAge(
                    professionName ? { professionName } : undefined,
                    options.maximumAge,
                  ),
                  options.useImportedNameBases,
                )
              : await generateSimpleContextPopulation(
                  map,
                  mapId,
                  "city",
                  city,
                  count,
                  category.relationshipType,
                  category.roleTitle,
                  options.random,
                  withMaximumAge(
                    professionName ? { professionName } : undefined,
                    options.maximumAge,
                  ),
                  religions,
                  options.useImportedNameBases,
                );
          npcs.push(...created);
          addCount(`${category.label} NPCs`, created.length);
        } catch (error) {
          reportIssue({
            severity: "error",
            phase: "supporting",
            message: error instanceof Error ? error.message : String(error),
            error: errorDetails(error),
            entityType: "city",
            entityId: city._id,
            entityName: city.name,
            continued: true,
          });
        }
        supportingCompleted += 1;
        if (supportingCompleted % yieldEvery === 0) {
          // Yield points intentionally serialize long-running generation.
          // react-doctor-disable-next-line react-doctor/async-await-in-loop
          await yieldToBrowser();
        }
      }
    report(
      "supporting",
      totalSupportingSteps,
      totalSupportingSteps,
      "Supporting NPC generation complete.",
    );

    const generationCompletedAt = performance.now();
    diagnostics.phases.push({
      phase: "generation",
      startedAt: generationStartedAt,
      completedAt: generationCompletedAt,
      durationMs: generationCompletedAt - generationStartedAt,
      records: npcs.length,
    });
    return npcs;
  } finally {
    const completedAt = performance.now();
    diagnostics.completedAt = new Date().toISOString();
    diagnostics.totalDurationMs = completedAt - overallStartedAt;
    diagnostics.slowestPhase = diagnostics.phases.reduce(
      (slowest, phase) =>
        !slowest || phase.durationMs > slowest.durationMs ? phase : slowest,
      undefined as (typeof diagnostics.phases)[number] | undefined,
    )?.phase;
    stopMonitor();
    options.onPerformanceDiagnostics?.(diagnostics);
  }
}

/** Add command assignments after ordinary population deduplication so reporting targets survive. */
export async function generateMilitaryLeadership(
  map: TLMapInfo & { military: TLMilitaryEntity[] },
  population: readonly TLNPC[],
  options: NPCPopulationOptions = {},
): Promise<TLNPC[]> {
  const [minimumSupportingCount, maximumSupportingCount] =
    supportingNPCCountRange(options);
  if (
    !options.supportingCategoryIds?.includes("military") ||
    maximumSupportingCount === 0
  )
    return [...population];
  const mapId = `${map.info.name}-${map.info.ID}`;
  const result = structuredClone([...population]);
  const professions = listActiveNPCProfessions();
  const now = new Date().toISOString();
  const national = new Map<string, TLNPC[]>();
  const branches = new Map<string, TLNPC[]>();
  const garrisons = new Map<string, TLNPC[]>();
  const units = map.military.filter(
    (unit) => unit.mapId === mapId && unit.source?.present !== false,
  );
  let completed = 0;
  const total =
    map.countries.filter((country) => country.id !== 0).length +
    map.cities.length +
    units.length;
  const roles = {
    national: [
      "High Commander",
      "Field Marshal",
      "Marshal",
      "Marshal/Master-at-Arms",
    ],
    land: ["Military Commander", "Strategos", "Military Tribune"],
    naval: ["Royal Admiral", "Naval Admiral", "Admiral"],
    garrison: ["Military Governor", "Garrison Commander", "Watch Officer"],
    formation: ["Officer", "Soldier"],
  };
  const assign = async (
    command: MilitaryCommandAssignment,
    preferred: string[],
    parents: TLNPC[] = [],
    city?: TLCity,
    religions?: readonly NPCDisplayReference[],
  ) => {
    const leaders: TLNPC[] = [];
    const count = pickSupportingNPCCount(
      minimumSupportingCount,
      maximumSupportingCount,
      options.random,
    );
    for (let slot = 0; slot < count; slot += 1) {
      // Assignment identities survive renamed entities and repeated imports.
      const existing = result.find((npc) => {
        const saved = npc.generation?.militaryCommand;
        return (
          saved?.entityType === command.entityType &&
          saved.entityId === command.entityId &&
          saved.role === command.role &&
          saved.slot === slot
        );
      });
      if (existing) {
        leaders.push(existing);
        continue;
      }
      const reusable = result.find(
        (npc) =>
          npc.generation &&
          !npc.generation.militaryCommand &&
          preferred.some(
            (title) =>
              title.toLocaleLowerCase() ===
              npc.profession?.name.toLocaleLowerCase(),
          ) &&
          (npc.relationships ?? []).some(
            (rel) =>
              rel.relatedEntityType === command.entityType &&
              rel.relatedEntityId === command.entityId &&
              ["serves", "leads", "rules", "commands"].includes(
                rel.relationshipType,
              ),
          ),
      );
      const profession = [...preferred, "Officer", "Soldier"].flatMap((name) =>
        professions.filter(
          (entry) =>
            entry.name.toLocaleLowerCase() === name.toLocaleLowerCase(),
        ),
      )[0];
      if (!reusable && !profession)
        throw new Error(
          "Military leadership requires an enabled military profession, such as Soldier or Officer.",
        );
      // Role slots are sequential: child relationships require committed-in-batch parent identities.
      // react-doctor-disable-next-line react-doctor/async-await-in-loop
      const npc =
        reusable ??
        (await createContextualNPC({
          mapId,
          entityType: command.entityType,
          entityId: command.entityId,
          relationshipType:
            command.entityType === "military" ? "commands" : "serves",
          roleTitle: command.role,
          primary: slot === 0,
          currentLocation: city ? { id: city._id, name: city.name } : undefined,
          religions,
          ...importedNameBaseOptions(
            map,
            city
              ? getCityNameBase(map, city)
              : getCountryNameBase(
                  map,
                  map.countries.find(
                    (country) => country._id === command.entityId,
                  ),
                ),
            options.useImportedNameBases,
          ),
          constraints: withMaximumAge(
            { professionId: profession?.id },
            options.maximumAge,
          ),
          random: options.random,
        }));
      if (!npc.generation)
        throw new Error(
          "Military leadership candidate has no generation record.",
        );
      npc.generation.militaryCommand = { ...command, slot };
      npc.relationships ??= [];
      if (reusable) {
        npc.relationships.push(
          createGeneratedRelationship(
            command.entityType,
            command.entityId,
            command.entityType === "military" ? "commands" : "serves",
            command.role,
            slot === 0,
            now,
          ),
        );
      }
      const parent = parents[slot % Math.max(1, parents.length)];
      if (parent && parent._id !== npc._id) {
        npc.relationships.push(
          createGeneratedRelationship(
            "npc",
            parent._id,
            "reports-to",
            command.role,
            false,
            now,
          ),
        );
        parent.relationships ??= [];
        parent.relationships.push(
          createGeneratedRelationship(
            "npc",
            npc._id,
            "supervises",
            command.role,
            false,
            now,
          ),
        );
        parent.updatedAt = now;
      }
      npc.updatedAt = now;
      if (!reusable) result.push(npc);
      leaders.push(npc);
      options.onCount?.(
        reusable ? "Military leaders reused" : "Military leadership NPCs",
        1,
      );
    }
    return leaders;
  };
  const progress = async (message: string) => {
    completed += 1;
    options.onProgress?.({ phase: "supporting", completed, total, message });
    if (completed % Math.max(1, options.yieldEvery ?? 25) === 0)
      await yieldToBrowser();
  };
  for (const country of map.countries.filter((entry) => entry.id !== 0)) {
    const city = countryHeadquartersCity(map, country);
    const religions = religionsForCountry(map, country);
    // Leadership is sequential to preserve hierarchy and seeded output.
    // react-doctor-disable-next-line react-doctor/async-await-in-loop
    const leaders = await assign(
      {
        entityType: "country",
        entityId: country._id,
        role: "Military Commander",
      },
      roles.national,
      [],
      city,
      religions,
    );
    national.set(country._id, leaders);
    for (const kind of ["land", "naval"] as const) {
      if (
        kind === "naval" &&
        !units.some(
          (unit) => unit.countryId === country._id && unit.kind === "naval",
        )
      )
        continue;
      // react-doctor-disable-next-line react-doctor/async-await-in-loop
      branches.set(
        `${country._id}:${kind}`,
        await assign(
          {
            entityType: "country",
            entityId: country._id,
            role: kind === "naval" ? "Naval Commander" : "Land Commander",
          },
          roles[kind],
          leaders,
          city,
          religions,
        ),
      );
    }
    // react-doctor-disable-next-line react-doctor/async-await-in-loop
    await progress(`Military command assigned for ${country.name}.`);
  }
  for (const city of map.cities) {
    const country =
      city.country.id === 0
        ? undefined
        : map.countries.find(
            (entry) => cityBelongsToCountry(city, entry) && entry.id !== 0,
          );
    const religions = religionsForCity(map, city);
    // Neutral Cities have independent commands, never a shared Country-0 command.
    const parents = country
      ? (branches.get(`${country._id}:land`) ?? national.get(country._id) ?? [])
      : [];
    // react-doctor-disable-next-line react-doctor/async-await-in-loop
    const garrisonLeaders = await assign(
      { entityType: "city", entityId: city._id, role: "Garrison Commander" },
      roles.garrison,
      parents,
      city,
      religions,
    );
    garrisons.set(city._id, garrisonLeaders);
    if (
      units.some(
        (unit) =>
          unit.kind === "naval" &&
          unit.cell !== undefined &&
          unit.cell === city.cellId &&
          (country
            ? unit.countryId === country._id
            : !unit.countryId ||
              map.countries.some(
                (entry) => entry._id === unit.countryId && entry.id === 0,
              )),
      )
    ) {
      const navalParents = country
        ? (branches.get(`${country._id}:naval`) ?? [])
        : [];
      // react-doctor-disable-next-line react-doctor/async-await-in-loop
      garrisons.set(
        `${city._id}:naval`,
        await assign(
          {
            entityType: "city",
            entityId: city._id,
            role: "Naval Garrison Commander",
          },
          roles.naval,
          navalParents,
          city,
          religions,
        ),
      );
    }
    // react-doctor-disable-next-line react-doctor/async-await-in-loop
    await progress(`Garrison command assigned for ${city.name}.`);
  }
  for (const unit of units) {
    const country = map.countries.find(
      (entry) => entry._id === unit.countryId && entry.id !== 0,
    );
    // A source cell is only an association when exactly one City matches its current ownership.
    const cities =
      unit.cell === undefined
        ? []
        : map.cities.filter(
            (city) =>
              city.cellId === unit.cell &&
              (country
                ? cityBelongsToCountry(city, country)
                : (!unit.countryId ||
                    map.countries.some(
                      (entry) => entry._id === unit.countryId && entry.id === 0,
                    )) &&
                  city.country.id === 0),
          );
    const city = cities.length === 1 ? cities[0] : undefined;
    const religions = city
      ? religionsForCity(map, city)
      : religionsForCountry(map, country);
    const parents = city
      ? (garrisons.get(
          unit.kind === "naval" ? `${city._id}:naval` : city._id,
        ) ?? [])
      : country
        ? (branches.get(`${country._id}:${unit.kind ?? ""}`) ??
          national.get(country._id) ??
          [])
        : [];
    // react-doctor-disable-next-line react-doctor/async-await-in-loop
    await assign(
      {
        entityType: "military",
        entityId: unit._id,
        role: "Formation Commander",
      },
      roles.formation,
      parents,
      city,
      religions,
    );
    // react-doctor-disable-next-line react-doctor/async-await-in-loop
    await progress(`Formation command assigned for ${unit.name}.`);
  }
  return result;
}
