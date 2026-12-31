// The smallest possible notebook widget, to prove that Scrutable runs there. The real Python package is step 5.
import { dashboard, table, type DashboardSpec, type Input, type TableSpec } from "../src/parts/all.ts";

type Sent = { spec: TableSpec; columns: Input; dashboard: Omit<DashboardSpec, "table"> };
export default {
  async render({ model, el }: { model: { get(name: "sent"): Sent }; el: HTMLElement }) {
    const { spec, columns, dashboard: settings } = model.get("sent");
    const board = await dashboard(el, { ...settings, table: table(spec, columns) });
    return () => board.remove();
  },
};
