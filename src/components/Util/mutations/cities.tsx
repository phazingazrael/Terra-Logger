import { createEmptyCity } from "../mkEmpty/tlCity";
import { minmax } from "../minmax";

import { v7 as uuidv7 } from "uuid";

import getCOA from "../generators/coa/render";

import type { TLMapInfo, TLCity } from "../../../definitions/TerraLogger";

import { cityAdapter } from "../../atlas/adapters/cityAdapter";
import { generate } from "../generators/coa/generate";

export const mutateCities = async (
  data: MapInfo,
  tempMap: TLMapInfo,
  populationRate: number,
  urbanization: string,
  urbanDensity: number,
  mapSVG: string,
) => {
  let customEmblems: Element | null = null;

  // mutate cities
  for (const city of data.cities) {
    if (city.removed !== true && city.name !== undefined) {
      // if city is not removed
      // add city data to new city object
      const newCity: TLCity = createEmptyCity();

      // define "newCity" properties
      newCity._id = uuidv7(); // unique id,
      newCity.aliases = [newCity.name];
      newCity.capital = !!city.capital; // if city is capital
      newCity.coa = city.coa
        ? {
            ...city.coa,
            charges: city.coa.charges?.map((charge) => ({
              ...charge,
              sinister:
                charge.sinister === undefined
                  ? undefined
                  : Boolean(charge.sinister),
              reversed:
                charge.reversed === undefined
                  ? undefined
                  : Boolean(charge.reversed),
              layered:
                charge.layered === undefined
                  ? undefined
                  : Boolean(charge.layered),
            })),
          }
        : undefined; // set CoA data
      newCity.country.id = city.state; // set country id,
      newCity.defenses = "";
      newCity.description = ""; // no description
      newCity.economy = { description: "", imports: [], exports: [] };
      newCity.id = city.i; // set city id
      newCity.leaders = [];
      // TODO(Phaze): replace mapLink with barrulus' settlemaker
      newCity.mapLink = city.link; // set map link
      newCity.mapSeed = city.MFCG as unknown as string; // set map seed
      newCity.name = city.name; // set city name
      newCity.nameMeaning = city.meaning
        ? {
            pattern: city.meaning.pattern,
            tokens: [...city.meaning.tokens],
            origin: city.meaning.origin,
            ...(city.meaning.after
              ? {
                  after: {
                    type: city.meaning.after.type,
                    id: city.meaning.after.id,
                  },
                }
              : {}),
          }
        : undefined;
      newCity.population = Math.round(
        city.population * Number(populationRate) * Number(urbanization),
      ).toLocaleString("en-US");
      newCity.pronounced = newCity.name;
      newCity.religions = [];
      newCity.rulers = [];
      newCity.terrain = "";
      newCity.theme = newCity.type;
      newCity.type = city.type; // set city type
      // set default city tags
      newCity.tags = [
        {
          _id: "0192be16-c07d-74dd-946d-07ba53af9bf0",
          Default: true,
          Description:
            "A large and permanent human settlement within the world.",
          Name: "City",
          Type: "Locations",
        },
      ];

      if (city.coa) {
        if ((city.coa as unknown as { custom: boolean }).custom !== true) {
          const coa = newCity.coa;

          try {
            const genCoa = generate();
            const svg =
              typeof coa === "object" &&
              coa !== null &&
              Object.keys(coa).length > 0
                ? await getCOA(
                    String(city.i),
                    coa ?? {},
                    data.settings.options.customIcons,
                  )
                : await getCOA(
                    String(city.i),
                    genCoa,
                    data.settings.options.customIcons,
                  );

            newCity.coaSVG = svg;
          } catch (error) {
            console.error(
              `Error fetching the coat of arms for ${city.name}:`,
              error,
            );
          }
        } else {
          if (!customEmblems) {
            const svgDocument = new DOMParser().parseFromString(
              mapSVG,
              "image/svg+xml",
            );
            if (svgDocument.querySelector("parsererror")) {
              throw new Error(
                "Error: could not parse map SVG for custom city coats of arms.",
              );
            }
            customEmblems = svgDocument.querySelector('g[id="defs-emblems"]');
            if (!customEmblems) {
              throw new Error('Error: could not find <g id="defs-emblems">');
            }
          }
          // Select the complete emblem, including any nested groups or SVG elements.
          const cityCOA = customEmblems.querySelector(
            `svg[id="burgCOA${city.i}"]`,
          );
          if (!cityCOA) {
            throw new Error(
              `Error: could not find <svg id="burgCOA${city.i}" in mapSVG`,
            );
          }
          newCity.coaSVG = new XMLSerializer().serializeToString(cityCOA);
        }
      } else if (!city.coa) {
        try {
          // Keep requests sequential to avoid flooding the coat-of-arms service.
          // react-doctor-disable-next-line react-doctor/async-await-in-loop
          const genCoa = generate();
          const svg = await getCOA(
            String(city.i),
            genCoa,
            data.settings.options.customIcons,
          );

          newCity.coaSVG = svg;
        } catch (error) {
          console.error(
            `Error fetching the coat of arms for ${city.name}:`,
            error,
          );
        }
      }

      // size & sizeRaw from editors.js from Azgaar.
      // https://github.com/Azgaar/Fantasy-Map-Generator/tree/0e84a0d72e4e1275f62d66b509ef74e1d2be2d40/modules/ui/editors.js#L306C1-L307C51
      const sizeRaw =
        2.13 * ((city.population * populationRate) / urbanDensity) ** 0.385;
      const size = minmax(Math.ceil(sizeRaw), 6, 100);

      // city features switch
      switch (true) {
        case city.citadel === 1:
          newCity.features.push("Citadel");
          newCity.tags.push({
            _id: "0192be16-c07d-75c8-a7cb-e902f9288150",
            Default: true,
            Description:
              "A fortress, typically on high ground, protecting or dominating a city.",
            Name: "Citadel",
            Type: "Maps",
          });
          break;
        case city.plaza === 1:
          newCity.features.push("Plaza");
          newCity.tags.push({
            _id: "0192be16-c07d-75ce-b400-fb4205c032cb",
            Default: true,
            Description: "An open public square, especially in a city or town.",
            Name: "Plaza",
            Type: "Maps",
          });
          break;
        case city.port === 1:
          newCity.features.push("Port");
          newCity.tags.push({
            _id: "0192be16-c07d-775a-88b6-a04be82a4ef8",
            Default: true,
            Description:
              "Locations designated for harboring and facilitating the arrival, departure, and storage of ships and vessels. Ports are key points of trade, transportation, and naval activities within the world, often situated along coastlines or major waterways.",
            Name: "Port",
            Type: "Maps",
          });
          break;
        case city.shanty === 1:
          newCity.features.push("Shanty Town(s)");
          newCity.tags.push({
            _id: "0192be16-c07d-7dcb-8bc4-59b414181713",
            Default: true,
            Description:
              "A deprived area on the outskirts of a town consisting of makeshift dwellings.",
            Name: "Shanty Town",
            Type: "Maps",
          });
          break;
        case city.temple === 1:
          newCity.features.push("Temple");
          newCity.tags.push({
            _id: "0192be16-c07d-77cb-a8a9-5f2e7cca4ff5",
            Default: true,
            Description:
              "A building dedicated to the worship of deities or a place of religious practices.",
            Name: "Temple",
            Type: "Maps",
          });
          break;
        case city.walls === 1:
          newCity.features.push("Walls");
          newCity.tags.push({
            _id: "0192be16-c07d-7d9d-94e7-5c20fb29cdf4",
            Default: true,
            Description:
              "Defensive barriers or fortifications enclosing a city or settlement.",
            Name: "Walls",
            Type: "Maps",
          });
      }

      const Culture = tempMap.cultures.find((c) => c.id === city.culture);

      if (Culture) {
        newCity.culture = {
          _id: "",
          id: Culture.id as unknown as string,
          name: Culture.name,
        };
      }

      const populationValue = Number.parseInt(
        newCity.population.replace(/,/g, ""),
        10,
      );

      // city size switch
      // city size data loosely interpreted from "Medieval Demographics Made Easy" by S. John Ross (last known email sjohn@cumberlandgames.com)
      // plans to implement further data from the demographics based on https://www.rpglibrary.org/utils/meddemog/ by Brandon Blackmoor
      switch (true) {
        case populationValue < 21:
          newCity.size = "Thorp";
          newCity.tags.push({
            _id: "0192be16-c07d-74f5-99b0-a740feb48fa8",
            Default: true,
            Description: "A small village or hamlet within the world.",
            Name: "Thorp",
            Type: "Locations",
          });
          break;
        case populationValue > 21 && populationValue < 60:
          newCity.size = "Hamlet";
          newCity.tags.push({
            _id: "0192be16-c07d-75f5-8a3a-71493c6551c4",
            Default: true,
            Description:
              "A small settlement, often smaller than a village, within the world.",
            Name: "Hamlet",
            Type: "Locations",
          });
          break;
        case populationValue > 61 && populationValue < 200:
          newCity.size = "Village";
          newCity.tags.push({
            _id: "0192be16-c07d-744f-8488-5243c3811a7e",
            Default: true,
            Description:
              "A clustered human settlement larger than a hamlet but smaller than a town.",
            Name: "Village",
            Type: "Locations",
          });
          break;
        case populationValue > 201 && populationValue < 2000:
          newCity.size = "Small Town";
          newCity.tags.push({
            _id: "0192be16-c07d-75f3-aef5-43d0a0d27233",
            Default: true,
            Description:
              "A compact and organized human settlement, larger than a village but smaller than a large town.",
            Name: "Small Town",
            Type: "Locations",
          });
          break;
        case populationValue > 2001 && populationValue < 5000:
          newCity.size = "Large Town";
          newCity.tags.push({
            _id: "0192be16-c07d-7a1e-94fc-485f70488182",
            Default: true,
            Description:
              "A sizable and populated human settlement, larger than a small town but smaller than a city.",
            Name: "Large Town",
            Type: "Locations",
          });
          break;
        case populationValue > 5001 && populationValue < 10000:
          newCity.size = "Small City";
          newCity.tags.push({
            _id: "0192be16-c07d-7e2c-88a4-f1c2fde568bc",
            Default: true,
            Description:
              "A compact and urbanized human settlement, larger than a large town but smaller than a metropolis.",
            Name: "Small City",
            Type: "Locations",
          });
          break;
        case populationValue > 10001 && populationValue < 25000:
          newCity.size = "Large City";
          newCity.tags.push({
            _id: "0192be16-c07d-7b5e-abf6-d13114d5327b",
            Default: true,
            Description:
              "A densely populated and highly developed urban center within the world.",
            Name: "Large City",
            Type: "Locations",
          });
          break;
        case populationValue > 25000:
          newCity.size = "Metropolis";
          newCity.tags.push({
            _id: "0192be16-c07d-7739-8b58-d67e3913403a",
            Default: true,
            Description:
              "An extremely large and highly populated urban center, often a major hub of commerce and culture.",
            Name: "Metropolis",
            Type: "Locations",
          });
          break;
        default:
          newCity.size = "unknown";
          break;
      }

      // Function to determine the map type based on city size
      // This function returns "Village" for sizes "Thorp", "Hamlet", or "Village", and "City" for all other sizes
      // This is used to categorize the city for map generation purposes
      // future use to fix map links to be city or village accordingly.

      // function getCityMapType(size: string) {
      // 	if (size === "Thorp" || size === "Hamlet" || size === "Village") {
      // 		return "Village";
      // 	}
      // 	return "City";
      // }

      if (city.i !== undefined) {
        // Check if city index is defined
        // Convert city index to a string and pad it with leading zeros to ensure it's 4 digits
        const paddedId = city.i.toString().padStart(4, "0");
        // Check if the city link is not already set
        if (city.link === undefined) {
          // Set the map seed for the city as the padded city index
          newCity.mapSeed = paddedId;
          // Create a unique seed for the map by concatenating the global seed with the padded city index
          const seed = data.info.seed + paddedId;
          // Construct a map link using various city properties and the created seed
          newCity.mapLink = `https://watabou.github.io/city-generator/?size=${size}&seed=${seed}&name=${newCity.name}&population=${newCity.population.replace(/,/g, "")}&greens=0&citadel=${city.citadel}&urban_castle=${city.citadel}&plaza=${city.plaza}&temple=${city.temple}&walls=${city.walls}&shantytown=${city.shanty}&coast=${city.port}&river=${city.port}&hub=${city.capital}&sea=${city.port}`;
        }
      } else {
        // If city index is not defined, generate a random number to use as the map seed
        const randomNumber = Math.floor(Math.random() * (9999 - 0 + 1)) + 0;
        // Pad the random number with leading zeros to ensure it's 4 digits
        const paddedRandomNumber = randomNumber.toString().padStart(4, "0");
        // Set the map seed for the city as the padded random number
        newCity.mapSeed = paddedRandomNumber;
        // Create a unique seed for the map by concatenating the global seed with the padded random number
        const seed = data.info.seed + paddedRandomNumber;
        // Set the city ID to a default value of 0
        newCity.id = 0;
        // Construct a map link using various city properties and the created seed
        newCity.mapLink = `https://watabou.github.io/city-generator/?size=${size}&seed=${seed}&name=${newCity.name}&&population=${newCity.population.replace(/,/g, "")}&greens=0&citadel=${city.citadel}&urban_castle=${city.citadel}&plaza=${city.plaza}&temple=${city.temple}&walls=${city.walls}&shantytown=${city.shanty}&coast=${city.port}&river=${city.port}&hub=${city.capital}&sea=${city.port}`;
      }

      newCity.type = `City - ${newCity.size}`;

      newCity.content = cityAdapter.createDefaultContent(newCity);

      tempMap.cities.push(newCity);
    }
  }

  return tempMap.cities;
};
