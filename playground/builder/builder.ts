// The builder's own page, with every chart and the shapes of US states and counties.
import "../../src/parts/all.ts";
import { builder } from "../../src/parts/builder.ts";
import { usStates } from "../../src/places/us-states.ts";
import { SAMPLES } from "./samples.ts";

const place = document.getElementById("builder")!;
place.textContent = "Loading the builder.";
const { usCounties } = await import("../us-counties.js" as string) as typeof import("../../src/places/us-counties.ts");
place.textContent = "";
await builder(place, { places: { usStates, usCounties }, samples: SAMPLES, worker: "../scrutable-worker.js" });
