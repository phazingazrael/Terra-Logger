import { createMustacheMarkdownBlock } from "../../../../builder/mustacheBlock";

export const defaultCityAdventurersMercenaryWorkBlock =
  createMustacheMarkdownBlock({
    id: "default.city.adventurersMercenaryWork",
    template:
      "## Adventurers & Mercenary Work\n- **Common Quests & Jobs:** [Hunting monsters, retrieving artifacts, political assassinations.]\n- **Bounty Board:** [List of wanted criminals, beasts, or rogue AI.]\n- **Guilds & Organizations for Adventurers:** [Who offers work and resources?]",
  });
