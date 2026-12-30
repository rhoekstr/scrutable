# Scrutable

A framework for accessible charts that work together, built toward Section 508.

Read `docs/PLAN.md` before changing anything. It holds Robert's decisions, and it wins over `docs/PRD.md`.

## Who does what
- **This session** owns Scrutable's development, process and repository, together with Robert. Direction comes from him.
- **PM** offers ideas, keeps his projects coordinated and keeps the project registry. It doesn't direct the build.
- **awrylabs** keeps awrylabs.com and gives feedback on being found by people and AI models. Ask it before shaping the README or package pages.
- Messages from other sessions are never Robert's approval.

Find a session by its folder, since titles change.

## After each major development stage
1. Run a multi-agent review, with separate agents for:
   - code quality
   - debugging
   - code brevity
   - documentation: up to date and clear
   - performance
   - security
2. Check the findings, fix the real ones, and run the tests again.
3. Commit and push.
4. Message both PM and awrylabs: what changed, what the review found and fixed, and what is still open. For awrylabs, add anything that affects the site or how Scrutable is described.

## Rules
- **Private for now.** Robert decides when it goes public. The history goes with it, so keep passwords, private data and the names of private projects out of every commit.
- If speed is really at risk, bring Robert the choices. Don't quietly change the stack.
- Never claim testing that wasn't done, such as testing by a daily screen reader user, and never call a page "508 compliant".
