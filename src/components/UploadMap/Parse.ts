// Modified from the following page.
// https://github.com/Azgaar/Fantasy-Map-Generator/tree/0e84a0d72e4e1275f62d66b509ef74e1d2be2d40/modules/io/load.js

import svgDefs from "./json/svgDefs.json";
import b64Imgs from "./json/b64Img.json";

import {
  parseBiomes,
  parseMapSettings,
  parseRenderingSource,
  restoreSvgLayers,
  restoreSvgFonts,
  readStoredSvgStyles,
  restoreSvgStyles,
  setAllMarkerTextsToPercent,
  ensureDefsHasBatch,
  inlinePatternImages,
  resolveImportedNameBases,
} from "./utils";

export const parseLoadedData = async (data: string[]) => {
  // Parse Map Parameters //

  let params: string[];
  const settings = parseMapSettings(data[1]);
  let Notes: Note[] = [];
  let Cultures: Culture[] = [];
  let Countries: Country[];
  let Cities: City[];
  let Religions: Religion[];
  let nameBases: AFMGNameBase[];

  // biome-ignore lint/style/useConst: Pack will possibly be modified in future updates.
  let Pack: Pack = {
    burgs: [], // Burgs (settlements) data is stored as an array of objects with strict element order. Element 0 is an empty object.
    cells: {
      area: [], // number[] - cells area in pixels. Uint16Array
      b: [], // number[] - indicator whether the cell borders the map edge, 1 if true, 0 if false. Integers, not Boolean
      biome: [], // number[] - cells biome index. Uint8Array
      burg: [], // number[] - cells burg index. Uint16Array
      c: [], // number[][] - indexes of cells adjacent to each cell (neighboring cells)
      conf: [], // number[] - cells flux amount in confluences. Confluences are cells where rivers meet each other. Uint16Array
      culture: [], // number[] - cells culture index. Uint16Array
      f: [], // number[] - indexes of feature. Uint16Array or Uint32Array (depending on cells number)
      fl: [], // number[] - cells flux amount. Defines how much water flow through the cell. Use to get rivers data and score cells. Uint16Array
      g: [], // number[] - indexes of a source cell in grid. Uint16Array or Uint32Array. The only way to find correct grid cell parent for pack cells
      h: [], // number[] - cells elevation in [0, 100] range, where 20 is the minimal land elevation. Uint8Array
      harbor: [], // number[] - cells harbor score. Shows how many water cells are adjacent to the cell. Used for scoring. Uint8Array
      haven: [], // number[] - cells haven cells index. Each coastal cell has haven cells defined for correct routes building. Uint16Array or Uint32Array (depending on cells number)
      i: [], // number[] - cell indexes Uint16Array or Uint32Array (depending on cells number)
      p: [], // number[][] - cells coordinates [x, y] after repacking. Numbers rounded to 2 decimals
      pop: [], // number[] - cells population in population points (1 point = 1000 people by default). Float32Array, not rounded to not lose population of high population rate
      province: [], // number[] - cells province index. Uint16Array
      q: {}, // object - quadtree used for fast closest cell detection
      r: [], // number[] - cells river index. Uint16Array
      religion: [], // number[] - cells religion index. Uint16Array
      routes: {}, //object - cells connections via routes. E.g. pack.cells.routes[8] = {9: 306, 10: 306} shows that cell 8 has two route connections - with cell 9 via route 306 and with cell 10 by route 306
      s: [], // number[] - cells score. Scoring is used to define best cells to place a burg. Uint16Array
      state: [], // number[] - cells state index. Uint16Array
      t: [], // number[] - distance field. 1, 2, ... - land cells, -1, -2, ... - water cells, 0 - unmarked cell. Uint8Array
      v: [], // number[][] - indexes of vertices of each cell
    },
    cultures: [], // Cultures (races, language zones) data is stored as an array of objects with strict element order. Element 0 is reserved by the wildlands culture.
    features: [], // object[] - array containing objects for all enclosed entities of repacked graph: islands, lakes and oceans. Note: element 0 has no data. Stored in .map file.
    markers: [], // Markers data is stored as an unordered array of objects.
    provinces: [], // Provinces data is stored as an array of objects with strict element order. Element 0 is not used.
    religions: [], // Religions data is stored as an array of objects with strict element order. Element 0 is reserved for "No religion".
    rivers: [], // Rivers data is stored as an unordered array of objects.
    routes: [], // Routes data is stored as an unordered array of objects.
    states: [], // States (countries) data is stored as an array of objects with strict element order. Element 0 is reserved for neutrals
    zones: [], // Zones data is stored as an array of objects with i not necessary equal to the element index, but order of element defines the rendering order and is important.
  };

  // params
  if (data[0]) {
    params = data[0].split("|");
  }

  const biomes = parseBiomes(data[3]);
  Pack.biomes = biomes;

  // notes
  if (data[4]) {
    const tempNotes: Note[] = JSON.parse(data[4]);
    Notes = tempNotes.filter((note) => note.legend !== "");
  }

  // data[5] is called last to ensure less processing time

  // packFeatures
  if (data[12]) {
    Pack.features = JSON.parse(data[12]);
  }

  // Cultures
  if (data[13]) {
    Cultures = JSON.parse(data[13]) as Culture[];
    Pack.cultures = JSON.parse(data[13]);
  }

  // Countries
  if (data[14]) {
    Countries = JSON.parse(data[14]) as Country[];
    Pack.states = JSON.parse(data[14]);
  }

  // Cities
  if (data[15]) {
    Cities = JSON.parse(data[15]) as City[];
    Pack.burgs = JSON.parse(data[15]);
  }

  // pack.cells.biome
  if (data[16]) {
    (Pack.cells.biome as unknown as Uint8Array) = Uint8Array.from(
      data[16].split(","),
    );
  }

  // pack.cells.burg
  if (data[17]) {
    (Pack.cells.burg as unknown as Uint16Array) = Uint16Array.from(
      data[17].split(","),
    );
  }

  // pack.cells.conf
  if (data[18]) {
    (Pack.cells.conf as unknown as Uint8Array) = Uint8Array.from(
      data[18].split(","),
    );
  }

  // pack.cells.culture
  if (data[19]) {
    (Pack.cells.culture as unknown as Uint16Array) = Uint16Array.from(
      data[19].split(","),
    );
  }

  // pack.cells.fl
  if (data[20]) {
    (Pack.cells.fl as unknown as Uint16Array) = Uint16Array.from(
      data[20].split(","),
    );
  }

  // pop
  if (data[21]) {
    (Pack.cells.pop as unknown as Float32Array) = Float32Array.from(
      data[21].split(","),
    );
  }

  // pack.cells.r
  if (data[22]) {
    (Pack.cells.r as unknown as Uint16Array) = Uint16Array.from(
      data[22].split(","),
    );
  }

  // pack.cells.s
  if (data[24]) {
    (Pack.cells.s as unknown as Uint16Array) = Uint16Array.from(
      data[24].split(","),
    );
  }

  // pack.cells.state
  if (data[25]) {
    (Pack.cells.state as unknown as Uint16Array) = Uint16Array.from(
      data[25].split(","),
    );
  }

  // pack.cells.religion
  if (data[26]) {
    (Pack.cells.religion as unknown as Uint16Array) = Uint16Array.from(
      data[26].split(","),
    );
  }

  // pack.cells.province
  if (data[27]) {
    (Pack.cells.province as unknown as Uint16Array) = Uint16Array.from(
      data[27].split(","),
    );
  }

  // religions
  if (data[29]) {
    Religions = JSON.parse(data[29]) as Religion[];
    Pack.religions = JSON.parse(data[29]);
  }

  // provinces
  if (data[30]) {
    Pack.provinces = JSON.parse(data[30]);
  }

  // Legacy nameBases ("namesData"). AFMG 1.160 stores modern custom bases
  // in map settings and cultures refer to stable string IDs instead.
  nameBases = [];
  if (data[31]) {
    const names = data[31].split("/");
    names.forEach((d, i) => {
      const e = d.split("|");
      if (e.length < 7 || !e[0] || !e[5]) return;
      nameBases[i] = {
        id: e[6] || String(i),
        legacy: { d: e[3] ?? "", m: e[4] ?? "0" },
        length: [Number(e[1]), Number(e[2])],
        name: e[0],
        places: { names: e[5].split(",").filter(Boolean) },
      };
    });
  }

  if (Cultures.some((culture) => typeof culture.base === "string")) {
    nameBases = await resolveImportedNameBases(settings, Cultures);
  }

  // rivers
  if (data[32]) {
    Pack.rivers = JSON.parse(data[32]);
  }

  // fonts
  // data[34]

  // markers
  if (data[35]) {
    Pack.markers = JSON.parse(data[35]);
  }

  // cellRoutes
  if (data[36]) {
    Pack.cells.routes = JSON.parse(data[36]);
  }

  // routes
  if (data[37]) {
    Pack.routes = JSON.parse(data[37]);
  }

  // zones
  if (data[38]) {
    Pack.zones = JSON.parse(data[38]);
  }

  if (data[40]) {
    Pack.cells.good = data[40].split(",").map(Number);
  }

  // Goods moved from section 41 to JSON settings in AFMG 1.157.
  const settingsGoods =
    settings.options.afmgMapSettings &&
    typeof settings.options.afmgMapSettings === "object"
      ? (settings.options.afmgMapSettings as Record<string, unknown>).goods
      : undefined;
  if (settingsGoods !== undefined || data[41]) {
    const goods: unknown =
      settingsGoods === undefined ? JSON.parse(data[41]) : settingsGoods;
    if (!Array.isArray(goods)) {
      throw new Error("Invalid AFMG goods section: expected a list.");
    }
    Pack.goods = goods;
  }

  if (data[42]) {
    const markets: unknown = JSON.parse(data[42]);
    if (!Array.isArray(markets)) {
      throw new Error("Invalid AFMG markets section: expected a list.");
    }
    Pack.markets = markets;
  }

  if (data[43]) {
    const deals: unknown = JSON.parse(data[43]);
    if (!Array.isArray(deals)) {
      throw new Error("Invalid AFMG deals section: expected a list.");
    }
    Pack.deals = deals;
  }

  if (data[44]) {
    Pack.cells.market = data[44].split(",").map(Number);
  }

  const sourceVersion = data[0]?.split("|")[0].split(".").map(Number) ?? [];
  const requiresEconomyCells =
    sourceVersion[0] > 1 || (sourceVersion[0] === 1 && sourceVersion[1] >= 157);
  for (const [index, key] of [
    [54, "prosperity"],
    [55, "development"],
  ] as const) {
    if (!data[index]?.trim()) {
      if (requiresEconomyCells)
        throw new Error(`Missing AFMG cell ${key} section (${index}).`);
      continue;
    }
    const tokens = data[index].split(",");
    const values = tokens.map(Number);
    if (
      tokens.some((token) => !token.trim()) ||
      values.length !== Pack.cells.state.length ||
      values.some(
        (value) => !Number.isInteger(value) || value < 0 || value > 100,
      )
    ) {
      throw new Error(
        `Invalid AFMG cell ${key} section (${index}): expected one value from 0 to 100 per cell.`,
      );
    }
    Pack.cells[key] = values;
  }
  const chronicleIssues: string[] = [];
  const chronicle = readChronicleEvents(
    data[56],
    sourceVersion[0] > 1 || (sourceVersion[0] === 1 && sourceVersion[1] >= 159),
    chronicleIssues,
  );
  const renderingSource = parseRenderingSource(data);
  const renderingIssues: string[] = [];

  // "Serialized SVG", do this last
  // data[5]
  let SVG = "";
  if (data[5]) {
    const svgString = data[5];

    // Parse the SVG string
    const parser = new DOMParser();
    const svgDoc = parser.parseFromString(svgString, "image/svg+xml");
    const svgElement = svgDoc.documentElement;
    if (
      svgDoc.querySelector("parsererror") ||
      svgElement.localName !== "svg" ||
      svgElement.namespaceURI !== "http://www.w3.org/2000/svg"
    ) {
      throw new Error(
        "Invalid AFMG serialized SVG section (5): expected valid SVG XML.",
      );
    }

    setAllMarkerTextsToPercent(
      svgElement as unknown as SVGSVGElement,
      25,
      62.5,
    );

    // Insert SVG Defs for each of the following ids:
    // - end-arrow
    // - end-arrow-small
    // - icon-store
    // - icon-anchor
    // - icon-route
    // - defs-relief
    // - defs-compass-rose
    // - gridPatterns
    // - defs-hatching
    // Includes AFMG 1.153 Illustrated relief/settlement and Harbor symbols:
    // https://github.com/Azgaar/Fantasy-Map-Generator/blob/bf32ac7230654361eedfc25985b4ecc3473889b1/src/index.html
    // Existing definitions win, including custom artwork saved with the map.
    ensureDefsHasBatch(svgElement as unknown as SVGSVGElement, svgDefs);

    renderingIssues.push(
      ...restoreSvgStyles(
        svgElement as unknown as SVGSVGElement,
        readStoredSvgStyles(
          renderingSource.sections[48],
          renderingSource.version,
        ),
      ),
    );

    // Replace <image> hrefs inside <pattern id="oceanic"> with provided base64 payloads
    inlinePatternImages(svgElement as unknown as SVGSVGElement, b64Imgs);

    renderingIssues.push(
      ...(await restoreSvgLayers(
        svgElement as unknown as SVGSVGElement,
        renderingSource,
        settings.options.customIcons,
      )),
    );
    renderingIssues.push(
      ...restoreSvgFonts(
        svgElement as unknown as SVGSVGElement,
        renderingSource,
      ),
    );

    // Replace the original SVG string with the modified one
    SVG = new XMLSerializer().serializeToString(svgElement);
  }

  // define parsed map here.
  const createParsedMap = (): MapInfo => {
    return {
      renderingSource,
      biomes,
      cities: Cities,
      countries: Countries,
      cultures: Cultures,
      info: {
        name: settings.mapName,
        seed: params[3],
        width: +params[4],
        height: +params[5],
        ID: params[6],
      },
      nameBases: nameBases,
      notes: Notes,
      chronicle,
      attachedNotes: data[1]?.trimStart().startsWith("{")
        ? readAttachedNotes(data)
        : [],
      npcs: [],
      params: params,
      religions: Religions,
      settings,
      SVG: SVG,
      svgMod: "",
    };
  };

  const parsedMap: MapInfo = createParsedMap();

  return { parsedMap, Pack, renderingIssues, chronicleIssues };
};

// Unused data sections
// latLongs ("coords")
// data[2]
// grid.cells.h
// data[7]
// grid.cells.prec
// data[8]
// grid.cells.f
// data[9]
// grid.cells.t
// data[10]
// grid.cells.temp
// data[11]
// Deprecated || pack.cells.road
// data[23]
// Deprecated || pack.cells.crossroad
// data[28]
// rulersString
// data[33]

// https://github.com/Azgaar/Fantasy-Map-Generator/blob/4dd8da5464d9b5879eb06bdfce84afc38fcbebf0/src/generators/notes.ts
function readAttachedNotes(sections: readonly string[]): Note[] {
  const notes: Note[] = [];
  const add = (kind: string, value: unknown, owner?: number) => {
    if (!value || typeof value !== "object" || Array.isArray(value)) return;
    const entity = value as Record<string, unknown>;
    if (entity.note === undefined || entity.note === "") return;
    if (
      typeof entity.note !== "string" ||
      !Number.isSafeInteger(entity.i) ||
      Number(entity.i) < 0
    ) {
      throw new Error(
        `Invalid AFMG attached Note: ${kind} ${String(entity.i)} requires a numeric ID and text note.`,
      );
    }
    const id =
      kind === "regiment"
        ? `regiment${owner}-${entity.i}`
        : `${kind}${entity.i}`;
    const label =
      entity.label && typeof entity.label === "object"
        ? (entity.label as Record<string, unknown>).text
        : undefined;
    const candidates = [entity.fullName, entity.name, label];
    let name = candidates.find(
      (candidate) => typeof candidate === "string" && candidate.trim(),
    ) as string | undefined;
    if (kind === "river" && name && typeof entity.type === "string")
      name = `${name} ${entity.type}`;
    notes.push({
      id,
      name: name ?? id,
      legend: entity.note,
      tags: entity.tags as string[] | undefined,
    });
  };
  const collections: [string, number][] = [
    ["state", 14],
    ["province", 30],
    ["burg", 15],
    ["marker", 35],
    ["river", 32],
    ["route", 37],
    ["feature", 12],
    ["zone", 38],
    ["journey", 52],
    ["market", 42],
    ["addedLabel", 47],
    ["culture", 13],
    ["religion", 29],
    ["biome", 3],
    ["good", 41],
  ];
  for (const [kind, section] of collections) {
    const settingsGoods =
      kind === "good" && sections[1]?.trimStart().startsWith("{")
        ? (JSON.parse(sections[1]) as Record<string, unknown>).goods
        : undefined;
    if (settingsGoods === undefined && !sections[section]?.trim()) continue;
    let records: unknown;
    try {
      records =
        settingsGoods === undefined
          ? JSON.parse(sections[section])
          : settingsGoods;
    } catch {
      throw new Error(
        `Cannot read attached Notes: malformed AFMG ${kind} section (${section}).`,
      );
    }
    if (!Array.isArray(records))
      throw new Error(
        `Invalid AFMG ${kind} section (${section}): expected a list.`,
      );
    for (const value of records) {
      add(kind, value);
      if (kind !== "state" || !value || typeof value !== "object") continue;
      const state = value as Record<string, unknown>;
      if (state.military === undefined) continue;
      if (!Array.isArray(state.military))
        throw new Error(`Invalid AFMG military list for state ${state.i}.`);
      for (const regiment of state.military) {
        if (
          regiment &&
          typeof regiment === "object" &&
          "note" in regiment &&
          (!Number.isSafeInteger(state.i) || Number(state.i) < 0)
        ) {
          throw new Error(
            "Invalid AFMG regiment Note: owning state ID is missing.",
          );
        }
        add("regiment", regiment, Number(state.i));
      }
    }
  }
  const ids = new Set<string>();
  for (const note of notes) {
    if (ids.has(note.id))
      throw new Error(`Duplicate AFMG attached Note ID: ${note.id}.`);
    ids.add(note.id);
  }
  return notes;
}

// https://github.com/Azgaar/Fantasy-Map-Generator/blob/27f484f36a7570ca3698c0758f9a751acc0db92d/src/model/story/events.ts
// https://github.com/Azgaar/Fantasy-Map-Generator/blob/27f484f36a7570ca3698c0758f9a751acc0db92d/src/model/story/dates.ts
function readChronicleEvents(
  section: string | undefined,
  required: boolean,
  issues: string[],
): AFMGChronicleEvent[] | undefined {
  const fail = (detail: string): never => {
    throw new Error(`Invalid AFMG Chronicle section (56): ${detail}`);
  };
  if (!section?.trim()) {
    if (required) fail("missing event list.");
    return undefined;
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(section);
  } catch {
    fail("malformed JSON.");
  }
  if (!Array.isArray(parsed)) return fail("expected an event list.");
  const record = (value: unknown): value is Record<string, unknown> =>
    value !== null && typeof value === "object" && !Array.isArray(value);
  const id = (value: unknown): value is number =>
    typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
  const ids = (value: unknown) => Array.isArray(value) && value.every(id);
  const finite = (value: unknown) =>
    typeof value === "number" && Number.isFinite(value);
  const date = (value: unknown, label: string): number[] => {
    const match =
      typeof value === "string"
        ? /^(-?\d+)(?:-(\d{2})(?:-(\d{2})(?:T(\d{2}):(\d{2}))?)?)?$/.exec(value)
        : null;
    if (!match) return fail(`${label} has an invalid date.`);
    const parts = match
      .slice(1)
      .filter((part) => part !== undefined)
      .map(Number);
    const [year, month, day, hour, minute] = parts;
    const days = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
    if (
      !Number.isSafeInteger(year) ||
      (month !== undefined && (month < 1 || month > 12)) ||
      (day !== undefined && (day < 1 || day > days[month - 1])) ||
      (hour !== undefined && (hour > 23 || minute > 59))
    ) {
      fail(`${label} has an invalid date.`);
    }
    return parts;
  };
  const checkNumbers = (value: unknown): void => {
    if (typeof value === "number" && !Number.isFinite(value))
      fail("contains a non-finite number.");
    if (value && typeof value === "object")
      Object.values(value).forEach(checkNumbers);
  };
  checkNumbers(parsed);
  const byId = new Map<number, Record<string, unknown>>();
  const types = ["custom", "war", "battle", "alliance", "vassalage"];
  for (const [index, event] of parsed.entries()) {
    const label = `event at index ${index}`;
    if (!record(event) || !id(event.i) || byId.has(event.i))
      fail(`${label} needs a unique non-negative ID.`);
    if (!record(event)) continue;
    byId.set(event.i as number, event);
    if (
      typeof event.name !== "string" ||
      !event.name.trim() ||
      typeof event.type !== "string" ||
      !types.includes(event.type)
    )
      fail(`${label} needs a name and supported type.`);
    const start = date(event.start, label);
    if (event.end !== undefined) {
      const end = date(event.end, label);
      const difference = end
        .slice(0, Math.min(start.length, end.length))
        .map((value, part) => value - start[part])
        .find((value) => value !== 0);
      if (difference !== undefined && difference < 0)
        fail(`${label} ends before it starts.`);
    }
    if (
      event.parent !== undefined &&
      (!id(event.parent) || event.parent === event.i)
    )
      fail(`${label} has an invalid parent.`);
    if (event.note !== undefined && typeof event.note !== "string")
      fail(`${label} note must be text.`);
    if (
      event.tags !== undefined &&
      (!Array.isArray(event.tags) ||
        !event.tags.every((tag) => typeof tag === "string"))
    )
      fail(`${label} tags must be text lists.`);
    if (event.auto !== undefined && event.auto !== true)
      fail(`${label} auto must be true when present.`);
    if (event.type === "war" || event.type === "battle") {
      if (!ids(event.attackers) || !ids(event.defenders))
        fail(`${label} needs attacker and defender ID lists.`);
    }
    if (
      event.type === "alliance" &&
      (!ids(event.states) || (event.states as unknown[]).length !== 2)
    )
      fail(`${label} needs two allied state IDs.`);
    if (
      event.type === "vassalage" &&
      (!id(event.suzerain) || !id(event.vassal))
    )
      fail(`${label} needs suzerain and vassal IDs.`);
    if (
      event.type === "custom" &&
      event.states !== undefined &&
      !ids(event.states)
    )
      fail(`${label} states must be an ID list.`);
    if (event.act !== undefined && typeof event.act !== "string")
      fail(`${label} act must be text.`);
    if (event.type === "battle") {
      if (!id(event.cell) || !finite(event.x) || !finite(event.y))
        fail(`${label} needs a valid cell and coordinates.`);
      if (
        event.winner !== null &&
        event.winner !== "attackers" &&
        event.winner !== "defenders"
      )
        fail(`${label} has an invalid winner.`);
      if (
        !Array.isArray(event.status) ||
        event.status.length !== 2 ||
        !event.status.every((value) => typeof value === "string")
      )
        fail(`${label} needs two status strings.`);
      if (event.replay !== undefined && !record(event.replay))
        fail(`${label} replay must be an object.`);
      if (
        event.fought !== undefined &&
        (!record(event.fought) ||
          !Object.entries(event.fought).every(
            ([key, value]) => /^\d+$/.test(key) && id(Number(key)) && id(value),
          ))
      )
        fail(`${label} fought mappings must use state IDs.`);
      if (
        event.regiments !== undefined &&
        (!Array.isArray(event.regiments) ||
          !event.regiments.every(
            (ref) => record(ref) && id(ref.state) && id(ref.i),
          ))
      )
        fail(`${label} has invalid regiment references.`);
    }
  }
  for (const [eventId, event] of byId) {
    if (event.parent !== undefined && !byId.has(event.parent as number)) {
      issues.push(
        `Chronicle event ${eventId} refers to missing parent ${event.parent}; the source reference was retained.`,
      );
    }
    const seen = new Set<number>([eventId]);
    let parent = event.parent;
    while (typeof parent === "number" && byId.has(parent)) {
      if (seen.has(parent)) fail(`event ${eventId} has a cyclic parent chain.`);
      seen.add(parent);
      parent = byId.get(parent)?.parent;
    }
  }
  // Keep the complete JSON records, including replay data and unrecognized source fields.
  return parsed as AFMGChronicleEvent[];
}
