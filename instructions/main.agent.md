# Instructions Catalog

Each entry below is an instruction file with a one-line description. Optional sub-fields after `+`:
- **Keywords** — trigger words/phrases: if user's request matches, load this instruction.
- **Target** — file glob pattern: if current file or context matches, consider this instruction relevant.
- **Exceptions** — edge cases or clarifications that don't fit in the one-liner.

---

- [`./instructions/creating-instructions/SKILL.md`](./creating-instructions/SKILL.md) — Create, update, and organize tool-agnostic instructions and set up IDE entry points for Copilot, Cursor, or Claude Code.
  + Keywords: create instruction, update instruction, capture workflow, bootstrap instructions, instruction catalog
- [`./instructions/calculate-compound-interest.agent.md`](./calculate-compound-interest.agent.md) — Calculate compound interest with `tools/compound_interest.py`: when to use it, how to invoke it, how to present the final amount and interest earned.
  + Keywords: compound interest, interest earned, future value, investment growth, savings, principal, annual rate
  + Exceptions: not for simple interest, loans, or recurring contributions
- [`./instructions/create-status-report.agent.md`](./create-status-report.agent.md) — Generate a concise weekly status report in Markdown from Jira data and notes.
  + Keywords: status report, weekly report, accomplishments, blockers, next week, Jira summary
  + Target: `project-jira-automation/data/**`
