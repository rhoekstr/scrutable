// An empty page that tests fill with their own small tables.
import * as all from "../src/parts/all.ts";
import { builder } from "../src/parts/builder.ts";
import { readRows } from "../src/parts/read.ts";
import { usStates } from "../src/places/us-states.ts";
const scrutable = { ...all, builder, readRows, usStates };
declare global { interface Window { scrutable: typeof scrutable } }
window.scrutable = scrutable;
