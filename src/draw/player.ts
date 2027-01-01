// The play button on charts over time. It goes through the dates one at a time, and every chart follows.
import { button, html, set, svg } from "./dom.ts";
import { icon } from "./tools.ts";

const PLAY = "M8 5.5v13l10.5-6.5z", PAUSE = "M8.5 6v12M15.5 6v12", NEXT = "M6.5 5.5v13l9-6.5zM18.5 6v12", ALL = "M6.5 6.5l11 11M17.5 6.5l-11 11";
const picture = (d: string) => icon(svg("path", { d }));

/** In milliseconds: how long all of the dates should take, and the longest and shortest time on each one. Nothing changes more than 3 times a second, which WCAG 2.3.1 calls safe. */
const WHOLE = 24_000, SLOWEST = 900, FASTEST = 350;

export type Needs = {
  /** The dates to go through, and the one showing now. */
  dates(): string[];
  now(): string | undefined;
  /** What each step is, such as "quarter". */
  step(): string;
  /** Shows one date, or all of them again. */
  go(date?: string): Promise<void>;
  /** True when people want less movement. Then each press goes to the next date, and nothing plays by itself. */
  isStill(): boolean;
  /** Playing started or stopped. */
  changed(isPlaying: boolean): void;
};

export class Player {
  private needs: Needs;
  private sets: { all: HTMLElement; play: HTMLButtonElement; stop: HTMLButtonElement; title(): string }[] = [];
  private turn = 0;
  isPlaying = false;

  constructor(needs: Needs) { this.needs = needs; }
  /** How many milliseconds each date shows. */
  get pace() { return Math.min(SLOWEST, Math.max(FASTEST, WHOLE / this.needs.dates().length)); }

  /** The buttons for one chart. They all do the same thing. `words` says the date, just before them. */
  buttonsFor(title: () => string, words: HTMLElement) {
    const play: HTMLButtonElement = button(() => this.press(), { class: "icon" });
    const stop = button(() => { this.pause(); play.focus({ preventScroll: true }); this.go(); }, { class: "icon", title: "Show all dates", "aria-label": `Show all dates: ${title()}` }, picture(ALL));
    const all = html("div", { class: "player" }, words, stop, play);
    this.sets.push({ all, play, stop, title });
    return all;
  }

  /** For a chart that's gone. */
  forget(card: Element) { this.sets = this.sets.filter(s => !card.contains(s.all)); this.leave(); }
  /** After a card closes. Without a button that people can see, they couldn't stop it, or bring back the other dates. */
  leave() { if ((this.isPlaying || this.needs.now() !== undefined) && !this.sets.some(s => s.all.checkVisibility())) { this.pause(); void this.go(); } }

  /** Puts every button in step with what's showing. */
  update() {
    const { isPlaying } = this, dates = this.needs.dates(), now = this.needs.now(), isStill = this.needs.isStill(), isLast = now === dates.at(-1);
    if (isPlaying && isStill) { this.pause(); return; } // It comes back here, when it isn't playing.
    const word = isPlaying ? "Pause" : !isStill ? "Play" : isLast ? "Show all dates" : now ? `Next ${this.needs.step()}` : "Go through the dates";
    for (const { all, play, stop, title } of this.sets) {
      all.hidden = dates.length < 2;
      if (now === undefined && stop.matches(":focus")) play.focus({ preventScroll: true });
      stop.hidden = now === undefined;
      set(play, "aria-label", `${word}: ${title()}`); // Its title can follow the filters.
      if (play.title === word) continue;
      play.title = word;
      play.replaceChildren(picture(isPlaying ? PAUSE : isStill ? NEXT : PLAY));
    }
  }

  pause() {
    const wasPlaying = this.isPlaying;
    this.stop();
    if (wasPlaying) this.needs.changed(false);
  }
  /** Without a word, so a message about what went wrong stays in the status line. */
  private stop() { this.turn++; this.isPlaying = false; this.update(); }

  private press() {
    if (this.isPlaying) this.pause();
    else if (this.needs.isStill()) this.go(this.next);
    else void this.play();
  }
  /** The date after this one. There isn't one after the last. */
  private get next(): string | undefined { const dates = this.needs.dates(); return dates[dates.indexOf(this.needs.now()!) + 1]; }
  /** If something goes wrong, the status line has already said so. */
  private go(date?: string) { return this.needs.go(date).catch(() => this.stop()); }

  private async play() {
    const turn = ++this.turn;
    this.isPlaying = true;
    this.update(); this.needs.changed(true);
    // From the last date, it starts over.
    for (let date: string | undefined = this.next ?? this.needs.dates()[0]; date; date = this.next) {
      await this.go(date);
      // Counted from when it shows, so a slow step never brings the next one closer.
      await new Promise(done => setTimeout(done, this.pace));
      if (turn !== this.turn) return;
    }
    this.pause();
    void this.go(); // Nobody is left looking at one date without having asked for it.
  }
}
