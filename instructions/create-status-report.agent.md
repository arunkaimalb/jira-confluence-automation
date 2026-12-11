---
description: Generate a concise weekly status report in Markdown.
---

# Create Weekly Status Report

Generate a weekly status report from the provided Jira data and notes.

## Format

- Output Markdown only.
- Use bullet points only. No paragraphs, tables, or numbered lists.
- Maximum 20 lines in total, including headings.

## Sections

Include exactly these sections, in this order:

1. `## Accomplishments` - work completed this week.
2. `## Blockers` - issues preventing progress. Write `- None` if there are no blockers.
3. `## Next Week` - planned work for the coming week.

## Style

- Use a professional tone.
- Write short, factual bullets. Include ticket keys (for example, `PROJ-123`) where available.
- No fluff words. Avoid filler and intensifiers such as "very", "really", "just", "basically", "great", "exciting", "successfully".
- Do not add an introduction, summary, or closing remarks.
