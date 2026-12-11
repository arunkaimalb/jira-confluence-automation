# Module 15 Completion Report

## Script Metadata
- Filename: tools/check_walkthroughs.py
- Language: Python 3
- Purpose: Recursively scans a directory for `walkthrough.md` files and checks that each has a Summary and a Quiz heading (ignoring headings inside code fences). Prints OK/MISSING per file and exits 1 if any are missing. With `--fix` it appends stub headings for missing sections.

## Script Contents
```python
#!/usr/bin/env python3
"""Bulk-check walkthrough.md files for required Summary and Quiz sections."""

import argparse
import re
import sys
from pathlib import Path

HEADING = re.compile(r"^\s{0,3}#{1,6}\s+(.*?)\s*#*\s*$")


def headings(text: str) -> list[str]:
    """Return lowercase heading titles, ignoring fenced code blocks."""
    titles, in_fence = [], False
    for line in text.splitlines():
        if line.lstrip().startswith(("```", "~~~")):
            in_fence = not in_fence
            continue
        match = None if in_fence else HEADING.match(line)
        if match:
            titles.append(match.group(1).strip().lower())
    return titles


def missing_sections(text: str, required: list[str]) -> list[str]:
    titles = headings(text)
    return [s for s in required if not any(s.lower() in t for t in titles)]


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("root", nargs="?", default="modules", help="directory to scan (default: modules)")
    parser.add_argument("--filename", default="walkthrough.md", help="file name to look for (default: walkthrough.md)")
    parser.add_argument("--sections", default="Summary,Quiz", help="comma-separated required headings (default: Summary,Quiz)")
    parser.add_argument("--fix", action="store_true", help="append a stub heading for each missing section")
    args = parser.parse_args()

    root = Path(args.root)
    if not root.is_dir():
        print(f"error: {root} is not a directory", file=sys.stderr)
        return 2

    required = [s.strip() for s in args.sections.split(",") if s.strip()]
    files = sorted(root.rglob(args.filename))
    failures = 0
    for path in files:
        text = path.read_text(encoding="utf-8")
        missing = missing_sections(text, required)
        if not missing:
            print(f"OK       {path}")
            continue
        failures += 1
        print(f"MISSING  {path}: {', '.join(missing)}")
        if args.fix:
            stubs = "".join(f"\n## {s}\n\nTODO\n" for s in missing)
            path.write_text(text.rstrip("\n") + "\n" + stubs, encoding="utf-8")
            print(f"         fixed: appended {', '.join(missing)}")

    print(f"\nChecked {len(files)} file(s); {failures} with missing sections.")
    return 1 if failures and not args.fix else 0


if __name__ == "__main__":
    sys.exit(main())
```

## Parameters
| Parameter | Description | Default |
|-----------|-------------|---------|
| root (positional) | Directory to scan recursively | modules |
| --filename | File name to look for | walkthrough.md |
| --sections | Comma-separated required headings | Summary,Quiz |
| --fix | Append a stub heading for each missing section | off (read-only) |

## Test Run Output
Test files in `work/test-modules/`: module-01 has both sections, module-02 lacks Quiz, module-03 lacks Summary, module-04 has the headings only inside a code fence.

```text
$ python3 tools/check_walkthroughs.py work/test-modules
OK       work/test-modules/module-01/walkthrough.md
MISSING  work/test-modules/module-02/walkthrough.md: Quiz
MISSING  work/test-modules/module-03/walkthrough.md: Summary
MISSING  work/test-modules/module-04/walkthrough.md: Summary, Quiz

Checked 4 file(s); 3 with missing sections.
exit code: 1
```
