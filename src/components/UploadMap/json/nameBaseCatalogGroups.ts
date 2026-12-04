type NameBaseCatalogModule = { default: unknown };
type NameBaseCatalogLoader = () => Promise<NameBaseCatalogModule>;

const nameBaseCatalogLoaders = new Map<string, NameBaseCatalogLoader>([
  ["amazigh", () => import("./nameBases/amazigh.json")],
  ["arabic", () => import("./nameBases/arabic.json")],
  ["arachnid", () => import("./nameBases/arachnid.json")],
  ["armenian", () => import("./nameBases/armenian.json")],
  ["basque", () => import("./nameBases/basque.json")],
  ["cantonese", () => import("./nameBases/cantonese.json")],
  ["castillian", () => import("./nameBases/castillian.json")],
  ["celestial", () => import("./nameBases/celestial.json")],
  ["chinese", () => import("./nameBases/chinese.json")],
  ["dark-elven", () => import("./nameBases/dark-elven.json")],
  ["dothraki", () => import("./nameBases/dothraki.json")],
  ["dovahzul", () => import("./nameBases/dovahzul.json")],
  ["dutch", () => import("./nameBases/dutch.json")],
  ["dwarven", () => import("./nameBases/dwarven.json")],
  ["egyptian", () => import("./nameBases/egyptian.json")],
  ["english", () => import("./nameBases/english.json")],
  ["ethiopic", () => import("./nameBases/ethiopic.json")],
  ["finnic", () => import("./nameBases/finnic.json")],
  ["french", () => import("./nameBases/french.json")],
  ["gaelic", () => import("./nameBases/gaelic.json")],
  ["gaulish", () => import("./nameBases/gaulish.json")],
  ["georgian", () => import("./nameBases/georgian.json")],
  ["german", () => import("./nameBases/german.json")],
  ["giant", () => import("./nameBases/giant.json")],
  ["gnome", () => import("./nameBases/gnome.json")],
  ["goblin", () => import("./nameBases/goblin.json")],
  ["gothic", () => import("./nameBases/gothic.json")],
  ["greek", () => import("./nameBases/greek.json")],
  ["halfling", () => import("./nameBases/halfling.json")],
  ["hawaiian", () => import("./nameBases/hawaiian.json")],
  ["hindustani", () => import("./nameBases/hindustani.json")],
  ["human-generic", () => import("./nameBases/human-generic.json")],
  ["hungarian", () => import("./nameBases/hungarian.json")],
  ["infernal", () => import("./nameBases/infernal.json")],
  ["inuit", () => import("./nameBases/inuit.json")],
  ["iranian", () => import("./nameBases/iranian.json")],
  ["iroquoian", () => import("./nameBases/iroquoian.json")],
  ["italian", () => import("./nameBases/italian.json")],
  ["japanese", () => import("./nameBases/japanese.json")],
  ["karnataka", () => import("./nameBases/karnataka.json")],
  ["khmer", () => import("./nameBases/khmer.json")],
  ["korean", () => import("./nameBases/korean.json")],
  ["levantine", () => import("./nameBases/levantine.json")],
  ["lithuanian", () => import("./nameBases/lithuanian.json")],
  ["malay", () => import("./nameBases/malay.json")],
  ["maori", () => import("./nameBases/maori.json")],
  ["maya", () => import("./nameBases/maya.json")],
  ["mesopotamian", () => import("./nameBases/mesopotamian.json")],
  ["mongolian", () => import("./nameBases/mongolian.json")],
  ["nahuatl", () => import("./nameBases/nahuatl.json")],
  ["navajo", () => import("./nameBases/navajo.json")],
  ["nigerian", () => import("./nameBases/nigerian.json")],
  ["nordic", () => import("./nameBases/nordic.json")],
  ["ojibwe", () => import("./nameBases/ojibwe.json")],
  ["orc", () => import("./nameBases/orc.json")],
  ["phoenician", () => import("./nameBases/phoenician.json")],
  ["polish", () => import("./nameBases/polish.json")],
  ["portuguese", () => import("./nameBases/portuguese.json")],
  ["quechua", () => import("./nameBases/quechua.json")],
  ["quenya", () => import("./nameBases/quenya.json")],
  ["robotic", () => import("./nameBases/robotic.json")],
  ["roman", () => import("./nameBases/roman.json")],
  ["romanian", () => import("./nameBases/romanian.json")],
  ["ruthenian", () => import("./nameBases/ruthenian.json")],
  ["sanskrit", () => import("./nameBases/sanskrit.json")],
  ["serbian", () => import("./nameBases/serbian.json")],
  ["serpents", () => import("./nameBases/serpents.json")],
  ["sindarin", () => import("./nameBases/sindarin.json")],
  ["siouan", () => import("./nameBases/siouan.json")],
  ["songhai", () => import("./nameBases/songhai.json")],
  ["swahili", () => import("./nameBases/swahili.json")],
  ["tagalog", () => import("./nameBases/tagalog.json")],
  ["thai", () => import("./nameBases/thai.json")],
  ["tibetan", () => import("./nameBases/tibetan.json")],
  ["turkic", () => import("./nameBases/turkic.json")],
  ["turkish", () => import("./nameBases/turkish.json")],
  ["valyrian", () => import("./nameBases/valyrian.json")],
  ["vietnamese", () => import("./nameBases/vietnamese.json")],
  ["welsh", () => import("./nameBases/welsh.json")],
  ["zulu", () => import("./nameBases/zulu.json")],
]);

const loadedNameBases = new Map<string, Promise<AFMGNameBase>>();

export async function loadPinnedAFMGNameBase(
  id: string,
): Promise<AFMGNameBase | undefined> {
  const load = nameBaseCatalogLoaders.get(id);
  if (!load) return undefined;

  let base = loadedNameBases.get(id);
  if (!base) {
    base = load().then((module) => module.default as AFMGNameBase);
    loadedNameBases.set(id, base);
  }

  return base;
}
