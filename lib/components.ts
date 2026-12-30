// What components a surface may have and what belongs to each: A2UI's basic
// ones and bb's five. Without any drawing, so that the server can check too.
// The same is written down as JSON Schema in spec/catalog.json.
import { getKnownSchemaKeys, PayloadValidator, RELAXED_VALIDATION, Catalog, type FunctionImplementation } from "@a2ui/web_core";
import {
  AudioPlayerApi, BASIC_FUNCTIONS, ButtonApi, CardApi, CheckBoxApi, ChoicePickerApi, ColumnApi, DateTimeInputApi, DividerApi, IconApi, ImageApi, ListApi, ModalApi, RowApi, SliderApi, TabsApi, TextApi, TextFieldApi, VideoApi,
} from "@a2ui/web_core/catalogs/basic/v1";
import { CommonSchemas } from "@a2ui/web_core/v1_0";
import { z } from "zod";
import { BB_CATALOG_ID, type ComponentCheck } from "@/lib/surface";

const weight = z.number().optional();

export const TableApi = {
  name: "Table",
  schema: z.object({
    columns: z.array(z.object({ label: z.string(), align: z.enum(["start", "center", "end"]).optional() }).strict()).min(1).max(12),
    rows: CommonSchemas.DynamicValue,
    weight,
  }).strict(),
};

export const ChartApi = {
  name: "Chart",
  schema: z.object({
    kind: z.enum(["bar", "line", "area", "point"]),
    data: CommonSchemas.DynamicValue,
    x: z.string(),
    y: z.string(),
    series: z.string().optional(),
    title: CommonSchemas.DynamicString.optional(),
    unit: z.string().max(12).optional(),
    horizontal: z.boolean().optional(),
    height: z.number().min(120).max(480).optional(),
    weight,
  }).strict(),
};

const picture = z.object({ url: CommonSchemas.DynamicString, label: CommonSchemas.DynamicString }).strict();
export const CompareApi = {
  name: "Compare",
  schema: z.object({ before: picture, after: picture, description: CommonSchemas.DynamicString.optional(), weight }).strict(),
};

export const BadgeApi = {
  name: "Badge",
  schema: z.object({ text: CommonSchemas.DynamicString, tone: z.enum(["neutral", "good", "warning", "bad", "accent"]).optional(), weight }).strict(),
};

export const ModelApi = {
  name: "Model",
  schema: z.object({ url: CommonSchemas.DynamicString, description: CommonSchemas.DynamicString.optional(), weight }).strict(),
};

export const OWN_APIS = [TableApi, ChartApi, CompareApi, BadgeApi, ModelApi];
const BASIC_APIS = [
  AudioPlayerApi, ButtonApi, CardApi, CheckBoxApi, ChoicePickerApi, ColumnApi, DateTimeInputApi, DividerApi, IconApi, ImageApi, ListApi, ModalApi, RowApi, SliderApi, TabsApi, TextApi, TextFieldApi, VideoApi,
];

export const createCatalog = (functions: FunctionImplementation[]) => new Catalog(BB_CATALOG_ID, "1.0", [...BASIC_APIS, ...OWN_APIS], functions);
const catalog = createCatalog(BASIC_FUNCTIONS);
const validator = new PayloadValidator(catalog, RELAXED_VALIDATION);

/**
 * Drops properties a component doesn't have; an agent's slip there costs the
 * reader nothing. What is wrong otherwise is said, and the part left out.
 */
export const checkComponent: ComponentCheck = (component) => {
  const kind = component["component"];
  const api = typeof kind === "string" ? catalog.components.get(kind) : undefined;
  if (api === undefined) return { problem: `There is no component ${JSON.stringify(kind)}.` };
  const known = getKnownSchemaKeys(api.schema);
  const unknown = Object.keys(component).filter((key) => key !== "id" && key !== "component" && !key.startsWith("@") && known !== null && !known.has(key));
  const kept = unknown.length === 0 ? component : Object.fromEntries(Object.entries(component).filter(([key]) => !unknown.includes(key)));
  try {
    validator.validateComponent({ ...kept });
  } catch (error) {
    return { problem: (error instanceof Error ? error.message : String(error)).replace(/^Validation failed for component /, "") };
  }
  return { component: kept, ...(unknown.length === 0 ? {} : { ignored: unknown }) };
};
