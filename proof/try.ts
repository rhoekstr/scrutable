// An empty page that tests fill with their own small tables.
import * as scrutable from "../src/index.ts";
declare global { interface Window { scrutable: typeof scrutable } }
window.scrutable = scrutable;
