import { createMustacheMarkdownBlock } from "../../../../builder/mustacheBlock";

export const defaultCountryPoliticalRelationsBlock =
  createMustacheMarkdownBlock({
    id: "default.country.politicalRelations",
    template:
      "## Political Relations\n- **Diplomatic Relations:**\n{{#political.diplomacy}}\n  - {{name}}: {{status}}\n{{/political.diplomacy}}\n- **Neighbors:**\n{{#political.neighbors}}\n  - {{name}} (ID: {{id}})\n{{/political.neighbors}}",
  });
