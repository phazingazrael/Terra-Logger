import { createMustacheMarkdownBlock } from "../../../../builder/mustacheBlock";

export const defaultCityGeneralInformationBlock = createMustacheMarkdownBlock({
  id: "default.city.generalInformation",
  template:
    "## General Information\n- **Type:** {{type}}\n{{#nameMeaning}}- **Name meaning:** {{nameMeaning}}\n{{/nameMeaning}}- **Country Name:** {{country.nameFull}} ({{country.name}})\n- **Government Form:** {{government.form}} ({{government.formName}})\n- **Population:** {{population}}\n- **Capital:** {{#capital}}Yes{{/capital}}{{^capital}}No{{/capital}}\n- **Map Link:** [City Map]({{mapLink}})",
});
