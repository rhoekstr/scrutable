// A whole dashboard from JSON, such as one that a server or an AI model wrote. The JSON is in dashboard.json.
// If the JSON can ask for a chart outside the main import, such as a gauge, import that here too. For a map, add its shapes here: view.places = usStates.
import { dashboard, SpecError, type DashboardSpec } from "@awrylabs/scrutable";
import described from "./dashboard.json" with { type: "json" };

export async function show(element: HTMLElement) {
  try { return await dashboard(element, described as DashboardSpec); }
  catch (error) {
    if (error instanceof SpecError) element.textContent = error.message; // It says what's wrong and what to write, so it can go back to whoever wrote the JSON.
    throw error;
  }
}
