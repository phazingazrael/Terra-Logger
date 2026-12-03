import { createMustacheMarkdownBlock } from "../../../../builder/mustacheBlock";

export const defaultCountryEducationKnowledgeBlock =
  createMustacheMarkdownBlock({
    id: "default.country.educationKnowledge",
    template:
      "## Education & Knowledge\n- **Academies & Universities:** [Magical academies, science research institutes, AI learning centers.]\n- **Forbidden Knowledge & Secret Societies:** [Cults, hidden libraries, esoteric scholars.]\n- **Notable Thinkers & Researchers:** [Famous wizards, AI philosophers, other intellectuals.]\n- **Libraries & Archives:** [World’s largest collection of spell tomes, AI-encrypted data vaults.]",
  });
