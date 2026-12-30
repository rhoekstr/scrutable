# First stages

Updated December 29, 2026, with Robert's answers. [PRD.md](PRD.md) is where the idea started. **Where the two differ, this file wins.**

## Robert's decisions, December 29

- **Speed is a goal, not a strict rule.** If rendering is really at risk, bring him the choices for changing the stack. Indexes and similar ideas are welcome.
- **The test laptop is an estimate:** half the speed of his M4 Mac. So 300 ms there means 150 ms here.
- **Add data up on the way in.** Scrutable looks at the views that are configured, and keeps only what they need, to cut load time.
- **Overlapping categories are broken down by intersection,** such as "Safety and Training together".
- **Keyboard use, not arrow keys.** Everything can be reached and used by keyboard, with ordinary controls.
- **The donut is a design concept.** None of its colors are fixed.
- **A dedicated 508 checker is built in, and it fixes what it can.** When something misses the standard, Scrutable nudges it until it passes, without asking anyone to step in.
- **Testing with a daily screen reader user comes in a later version.** Until then, nothing may claim it was done.
- **Private for now.** He plans to make it public once there's a solid draft, and he decides when. The history goes with it, so nothing private goes into a commit.

## Still to discuss

**Hidden small counts.** Public data often says "fewer than 5" to protect people. A total that includes one is only a minimum, and linked filters can narrow a table down to one person. Robert agrees that it needs an answer. Until then, Scrutable treats these as missing, and says when a total has missing parts.

**Smaller questions:** whether picking "Safety" means anyone in Safety (assumed yes), whether the first four charts are right (assumed yes), and the license.

## Step 1: Prove it

Can it be fast enough on a slower computer, and can linked charts be clear and usable without a mouse?

### Speed
- **Keep only what the views use.** Drop unused columns, then add up rows that match on everything that's left.
- **Sort by date once.** A date filter then becomes a start and an end, and "the latest month" becomes one short stretch of rows.
- **Mark which filters each row fails.** Changing one filter rewrites only its own mark.
- **Skip views that can't have changed,** such as the chart that was just clicked.
- **Count in a background worker,** or in the page where workers aren't allowed.

### 508 checker
- **One list of colors** feeds both the drawing and the checking, so they can't drift apart.
- **Fix before drawing.** A color that misses its contrast keeps its hue and gets darker or lighter until it passes.
- **Then check the real page:** names, contrast, tables, headings, keyboard reach, focus and target size.
- **Report three results:** passed, fixed, or needs a person. It never says a page is "508 compliant", because no automatic check can know that.

### Linked charts
- A trend, bars, a number and a date filter, with a real table for each chart.
- Bars and line labels are ordinary buttons. One message says what each filter did.

### It passes when

| Test | Passes if |
| --- | --- |
| **Speed** | On Robert's Mac, 95 of 100 filter changes on 5 million rows and 8 views finish within 150 ms. The slowest is reported too |
| **Everyday speed** | The same with 100,000 rows, within 50 ms |
| **Keyboard** | Every task works without a mouse, and focus is always visible |
| **508 checker** | Bad colors are fixed, and planted problems are caught. An outside checker, axe, finds nothing either |
| **Security** | It runs under strict security rules, with nothing blocked |
| **Jupyter** | It works in a notebook, with or without the worker |
| **Numbers** | Every total matches DuckDB |

## Step 2: The table

Step 1 uses the final shapes of the table, the question and the answer, but fills in only `sum`, `last` and rates. Step 2 adds:

- `lowest`, `highest`, `average` and `none`, with a rule for every pair of across and over time.
- Comparisons with an earlier period, and fiscal years.
- The rest of the format codes, and an error message for everything the table can't answer.
- Whatever is decided about hidden small counts.
