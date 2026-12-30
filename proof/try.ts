// An empty page that tests fill with their own small tables.
import * as all from "../src/index.ts";
import { usStates } from "../src/places/us-states.ts";
const scrutable = { ...all, usStates };
declare global { interface Window { scrutable: typeof scrutable } }
window.scrutable = scrutable;
