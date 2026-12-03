import { createMustacheMarkdownBlock } from "../../../../builder/mustacheBlock";

export const defaultCityNotableLocationsLandmarksBlock =
  createMustacheMarkdownBlock({
    id: "default.city.notableLocationsLandmarks",
    template:
      "## Notable Locations & Landmarks\n- **The Great Palace/Throne Room:** [Seat of power, filled with ancient relics.]\n- **The Arcane University/Tech Lab:** [Center of magical/scientific advancement.]\n- **The Underbelly/Sewers/Shadow City:** [Underground city full of secrets.]\n- **The Astral Tower/Observatory:** [Study of other planes, stars, and cosmic entities.]",
  });
