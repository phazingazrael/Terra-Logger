import { createMustacheMarkdownBlock } from "../../../../builder/mustacheBlock";

export const defaultCityMilitaryDefenseBlock = createMustacheMarkdownBlock({
  id: "default.city.militaryDefense",
  template:
    "## Military & Defense\n- **City Guard & Enforcers:** [Knights, robotic enforcers, spectral guardians, etc.]\n- **Standing Army/Navy:** [Size and structure of land, sea, air, or space forces.]\n- **Walls & Defenses:** [Titanium barriers, magical shields, psychic wards.]\n- **Notable Weapons & Technology:** [Arcane cannons, plasma rifles, necromantic constructs.]\n- **Mercenaries & Private Forces:** [Who offers protection outside of government control?]",
});
