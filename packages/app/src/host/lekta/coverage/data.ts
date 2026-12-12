// The two Lekta files the page joins. Both are public bundle data of the package (the light registry index, the catalogue);
// no heavy rules and no student work are read here.
import catalogJson from "../../../../../lekta/data/catalog/zagreb-catalog.json";
import registryJson from "../../../../../lekta/data/profiles/verified-profiles-index.json";

import { buildCoverage, type CatalogUniversity, type RegistryProfile } from "./model";

export const COVERAGE_ROWS = buildCoverage(catalogJson as unknown as readonly CatalogUniversity[], registryJson as unknown as readonly RegistryProfile[]);
