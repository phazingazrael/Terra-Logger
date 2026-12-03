const SETTINGS_ERROR = "Invalid AFMG settings section (1)";

function readSettingsRecord(
  value: unknown,
  path: string,
): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error(`${SETTINGS_ERROR}: ${path} must be an object.`);
  }

  return value as Record<string, unknown>;
}

function parseSettingsJSON(
  value: string,
  path: string,
): Record<string, unknown> {
  try {
    return readSettingsRecord(JSON.parse(value), path);
  } catch (error) {
    if (error instanceof SyntaxError) {
      throw new Error(`${SETTINGS_ERROR}: malformed ${path} JSON.`);
    }

    throw error;
  }
}

function readSetting(source: Record<string, unknown>, path: string): unknown {
  return path
    .split(".")
    .reduce<unknown>(
      (value, key) => readSettingsRecord(value, path)[key],
      source,
    );
}

function readSettingText(
  source: Record<string, unknown>,
  path: string,
): string {
  const value = readSetting(source, path);
  if (typeof value !== "string") {
    throw new Error(`${SETTINGS_ERROR}: ${path} must be text.`);
  }

  return value;
}

function readSettingNumber(
  source: Record<string, unknown>,
  path: string,
  minimum = Number.NEGATIVE_INFINITY,
): number {
  const value = readSetting(source, path);
  if (typeof value !== "number" || !Number.isFinite(value) || value < minimum) {
    throw new Error(
      `${SETTINGS_ERROR}: ${path} must be a finite number >= ${minimum}.`,
    );
  }

  return value;
}

function readPositiveSetting(
  source: Record<string, unknown>,
  path: string,
): number {
  const value = readSettingNumber(source, path, 0);
  if (value === 0) {
    throw new Error(`${SETTINGS_ERROR}: ${path} must be positive.`);
  }

  return value;
}

function parseLegacyMapSettings(raw: string): MapInfo["settings"] {
  const columns = raw.split("|");
  const options = parseSettingsJSON(
    columns[19],
    "legacy options",
  ) as AFMGLegacySettingsOptions;

  return {
    mapName: columns[20],
    distanceUnit: columns[0],
    distanceScale: columns[1],
    areaUnit: columns[2],
    heightUnit: columns[3],
    heightExponent: columns[4],
    temperatureScale: columns[5],
    barSize: columns[6],
    barLabel: columns[7],
    barBackOpacity: columns[8],
    barPosX: columns[10],
    barPosY: columns[11],
    populationRate: Number.parseInt(columns[12], 10),
    urbanization: columns[13],
    mapSize: columns[14] || String(options.mapSize ?? 100),
    latitude0: columns[15] || String(options.latitude ?? 50),
    prec: columns[18] || String(options.prec ?? 100),
    options: { ...options, militaryTypes: options.military },
    hideLabels: +columns[21],
    stylePreset: columns[22],
    rescaleLabels: +columns[23],
    urbanDensity: +columns[24],
  };
}

function validateGraphSettings(source: Record<string, unknown>): void {
  if (source.viewOnly !== undefined && typeof source.viewOnly !== "boolean") {
    throw new Error(`${SETTINGS_ERROR}: viewOnly must be boolean.`);
  }
  if (source.graph === undefined) return;

  const graph = readSettingsRecord(source.graph, "graph");
  if (
    graph.sampling !== undefined &&
    (typeof graph.sampling !== "string" ||
      !["square", "hexPointy", "hexFlat", "diamond", "triangle"].includes(
        graph.sampling,
      ))
  ) {
    throw new Error(`${SETTINGS_ERROR}: unsupported graph sampling.`);
  }
  if (
    graph.jitter !== undefined &&
    (typeof graph.jitter !== "number" ||
      !Number.isFinite(graph.jitter) ||
      graph.jitter < 0 ||
      graph.jitter > 0.9)
  ) {
    throw new Error(
      `${SETTINGS_ERROR}: graph jitter must be between 0 and 0.9.`,
    );
  }
}

function readDevelopmentalEras(
  source: Record<string, unknown>,
): AFMGDevelopmentalEra[] | undefined {
  if (source.eras === undefined) return undefined;
  if (!Array.isArray(source.eras)) {
    throw new Error(`${SETTINGS_ERROR}: eras must be a list.`);
  }

  const levels = new Set<number>();
  return source.eras.map((value) => {
    const era = readSettingsRecord(value, "eras entry");
    if (
      typeof era.level !== "number" ||
      !Number.isInteger(era.level) ||
      era.level < 1 ||
      era.level > 100 ||
      levels.has(era.level) ||
      typeof era.name !== "string" ||
      !era.name.trim()
    ) {
      throw new Error(
        `${SETTINGS_ERROR}: eras need unique levels from 1 to 100 and nonempty names.`,
      );
    }

    levels.add(era.level);
    return { level: era.level, name: era.name };
  });
}

function readNameMode(
  source: Record<string, unknown>,
): "semantic" | "chain" | "pick" | undefined {
  if (source.names === undefined) return undefined;

  const names = readSettingsRecord(source.names, "names");
  if (
    names.mode !== "semantic" &&
    names.mode !== "chain" &&
    names.mode !== "pick"
  ) {
    throw new Error(
      `${SETTINGS_ERROR}: names.mode must be semantic, chain, or pick.`,
    );
  }

  return names.mode;
}

function readMilitaryTypes(source: Record<string, unknown>): MilitaryType[] {
  const military = readSetting(source, "military.units");
  // https://github.com/Azgaar/Fantasy-Map-Generator/blob/27f484f36a7570ca3698c0758f9a751acc0db92d/src/model/options/options-schema.ts
  // Retain legacy power or complete modern traits without deriving replacement values.
  if (
    !Array.isArray(military) ||
    !military.every((value) => {
      const unit = readSettingsRecord(value, "military.units entry");
      const nonNegative = (key: string) =>
        typeof unit[key] === "number" &&
        Number.isFinite(unit[key]) &&
        unit[key] >= 0;
      const traits = ["attack", "defense", "speed", "range", "morale"];
      const hasTraits = traits.some((key) => key in unit);
      return (
        ["icon", "name", "type"].every(
          (key) => typeof unit[key] === "string",
        ) &&
        ["rural", "urban", "crew", "separate"].every(nonNegative) &&
        (unit.power === undefined || nonNegative("power")) &&
        (hasTraits ? traits.every(nonNegative) : nonNegative("power")) &&
        Number(unit.crew) > 0 &&
        Number.isInteger(unit.separate) &&
        ["goods", "biomes", "states", "cultures", "religions"].every(
          (key) =>
            unit[key] === undefined ||
            (Array.isArray(unit[key]) &&
              unit[key].every((id) => Number.isInteger(id) && id >= 0)),
        )
      );
    })
  ) {
    throw new Error(
      `${SETTINGS_ERROR}: military.units contains invalid units.`,
    );
  }

  return military as MilitaryType[];
}

function parseModernMapSettings(
  source: Record<string, unknown>,
): MapInfo["settings"] {
  // These fields are retained below in the complete source settings object.
  // https://github.com/Azgaar/Fantasy-Map-Generator/blob/4536054599811565ee63fff365f28644ddcd29b7/src/generators/lattice.ts
  validateGraphSettings(source);
  // https://github.com/Azgaar/Fantasy-Map-Generator/blob/8cc7f8e4a00fa4b2fab5a29d619b310cfcd60272/src/data/development.ts
  const eras = readDevelopmentalEras(source);
  const customIcons =
    source.customIcons === undefined
      ? undefined
      : readCustomIcons(source.customIcons);
  const nameMode = readNameMode(source);
  const winds = readSetting(source, "climate.winds");
  if (
    !Array.isArray(winds) ||
    winds.length !== 6 ||
    !winds.every(
      (wind) =>
        typeof wind === "number" &&
        Number.isFinite(wind) &&
        wind >= 0 &&
        wind <= 360,
    )
  )
    throw new Error(
      `${SETTINGS_ERROR}: climate.winds must contain six directions.`,
    );
  const militaryTypes = readMilitaryTypes(source);
  const year = readSettingNumber(source, "lore.calendar.year");
  if (!Number.isSafeInteger(year))
    throw new Error(`${SETTINGS_ERROR}: calendar year must be an integer.`);
  // Since 1.154, AFMG always resizes labels and omits this flag from map settings.
  // https://github.com/Azgaar/Fantasy-Map-Generator/blob/354eeaa7a6aa6e0e57abb8e2f5af5e62cef8aab4/src/services/io/auto-update.ts
  const storedResize = readSetting(source, "labels.resizeOnZoom");
  const resize = storedResize === undefined ? true : storedResize;
  if (typeof resize !== "boolean")
    throw new Error(`${SETTINGS_ERROR}: labels.resizeOnZoom must be boolean.`);
  const mapSize = readSettingNumber(source, "geography.mapSize", 0);
  const latitude = readSettingNumber(source, "geography.latitude", 0);
  if (mapSize > 100 || latitude > 100)
    throw new Error(`${SETTINGS_ERROR}: geography percentages exceed 100.`);

  return {
    mapName: readSettingText(source, "lore.name"),
    distanceUnit: readSettingText(source, "units.distance.unit"),
    distanceScale: String(readPositiveSetting(source, "units.distance.scale")),
    areaUnit: readSettingText(source, "units.area.unit"),
    heightUnit: readSettingText(source, "units.height.unit"),
    heightExponent: String(
      readPositiveSetting(source, "units.height.exponent"),
    ),
    temperatureScale: readSettingText(source, "units.temperature.unit"),
    // Scale-bar appearance stays in styles/SVG; app-only preferences are not in map settings.
    barSize: "",
    barLabel: "",
    barBackOpacity: "",
    barPosX: "",
    barPosY: "",
    hideLabels: 0,
    populationRate: readPositiveSetting(source, "units.population.scale"),
    urbanization: String(
      readSettingNumber(source, "units.population.urbanization.rate", 0),
    ),
    urbanDensity: readPositiveSetting(
      source,
      "units.population.urbanization.density",
    ),
    mapSize: String(mapSize),
    latitude0: String(latitude),
    prec: String(readSettingNumber(source, "climate.precipitation", 0)),
    stylePreset: readSettingText(source, "style.preset"),
    rescaleLabels: Number(resize),
    options: {
      ...source,
      afmgMapSettings: source,
      pinNotes: false,
      winds: winds as number[],
      ...(customIcons === undefined ? {} : { customIcons }),
      ...(nameMode === undefined ? {} : { nameMode }),
      ...(eras === undefined ? {} : { eras }),
      temperatureEquator: readSettingNumber(
        source,
        "climate.temperature.equator",
      ),
      temperatureNorthPole: readSettingNumber(
        source,
        "climate.temperature.northPole",
      ),
      temperatureSouthPole: readSettingNumber(
        source,
        "climate.temperature.southPole",
      ),
      year,
      era: readSettingText(source, "lore.calendar.era"),
      eraShort: readSettingText(source, "lore.calendar.eraShort"),
      militaryTypes,
    },
  };
}

// Source settings and explicit compatibility mapping; no browser or SVG dependencies.
// https://github.com/Azgaar/Fantasy-Map-Generator/blob/4dd8da5464d9b5879eb06bdfce84afc38fcbebf0/src/components/options-schema.ts
export function parseMapSettings(
  section: string | undefined,
): MapInfo["settings"] {
  const raw = section?.trim();
  if (!raw) throw new Error(`${SETTINGS_ERROR}: settings are missing.`);

  if (!raw.startsWith("{") && !raw.startsWith("[")) {
    return parseLegacyMapSettings(raw);
  }

  return parseModernMapSettings(parseSettingsJSON(raw, "map settings"));
}

// Validate the stored records here; SVG sanitization belongs to their rendering step.
// https://github.com/Azgaar/Fantasy-Map-Generator/blob/354eeaa7a6aa6e0e57abb8e2f5af5e62cef8aab4/src/components/options-schema.ts
function readCustomIcons(value: unknown): AFMGCustomIcon[] {
  if (!Array.isArray(value)) {
    throw new Error(
      "Invalid AFMG settings section (1): customIcons must be a list.",
    );
  }
  const ids = new Set<string>();
  return value.map((raw, index) => {
    const invalid = () =>
      new Error(
        `Invalid AFMG custom icon at settings section 1, index ${index}.`,
      );
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw invalid();
    const icon = raw as Record<string, unknown>;
    if (
      typeof icon.id !== "string" ||
      !/^custom-[\w-]+$/.test(icon.id) ||
      ids.has(icon.id) ||
      (icon.kind !== "svg" && icon.kind !== "image") ||
      typeof icon.content !== "string" ||
      typeof icon.viewBox !== "string"
    )
      throw invalid();
    const frame = icon.viewBox
      .trim()
      .split(/[\s,]+/)
      .map(Number);
    if (
      frame.length !== 4 ||
      !frame.every(Number.isFinite) ||
      frame[2] <= 0 ||
      frame[3] <= 0
    )
      throw invalid();
    ids.add(icon.id);
    return {
      id: icon.id,
      kind: icon.kind,
      content: icon.content,
      viewBox: icon.viewBox,
    };
  });
}
