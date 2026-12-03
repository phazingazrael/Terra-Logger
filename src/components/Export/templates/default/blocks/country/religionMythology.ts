import { createMustacheMarkdownBlock } from "../../../../builder/mustacheBlock";

export const defaultCountryReligionMythologyBlock = createMustacheMarkdownBlock(
  {
    id: "default.country.religionMythology",
    template:
      "## Religion & Mythology\n- **Gods, Demons & Cosmic Entities:** [Who is worshiped or feared in the country?]\n- **Sacred Sites & Temples:** [Massive cathedrals, shrines hidden in floating cities.]\n- **Religious Factions & Cults:** [What groups enforce (or subvert) faith?]\n- **Miracles & Divine Interventions:** [Recent divine events or mythological sightings.]",
  },
);
