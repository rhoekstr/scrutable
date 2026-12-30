/*! Includes the Inter font. Copyright 2016 The Inter Project Authors (https://github.com/rsms/inter), SIL Open Font License 1.1. The license is in inter-license.txt. */
// Inter, built into the library. Nothing has to be fetched, so it works offline and under strict security rules.
import inter from "@fontsource-variable/inter/files/inter-latin-wght-normal.woff2";
import { INTER } from "./theme.ts";

let ready: Promise<void> | undefined;
/** Adds Inter to the page once, before anything is measured. If it can't load, the reader's own font is used. */
export const loadFont = () => ready ??= new FontFace(INTER, Uint8Array.from(atob(inter), c => c.charCodeAt(0)), { weight: "100 900" })
  .load().then(face => { document.fonts.add(face); }, () => {});
