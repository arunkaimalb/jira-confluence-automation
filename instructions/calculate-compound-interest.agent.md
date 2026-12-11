- Use `./tools/compound_interest.py` when the user asks to calculate compound interest, a future investment or savings value, or the interest earned on a principal.
- Do not use it for simple interest, loan amortization or regular contributions — the tool covers a single lump-sum principal only.
- Collect four inputs; ask the user for any that are missing, never guess them:
  + `principal` — initial amount, not negative.
  + `annual_rate` — annual interest rate in percent (`5` means 5%, not `0.05`); convert if the user gives a decimal or a "percent" wording.
  + `compounds_per_year` — positive integer: `1` annually, `4` quarterly, `12` monthly, `365` daily.
  + `years` — total duration in years, decimals allowed (`0.5` for six months); convert months to years first.
- Invoke from the workspace root: `python3 tools/compound_interest.py <principal> <annual_rate> <compounds_per_year> <years>`.
  + Example: `python3 tools/compound_interest.py 10000 5 12 10`.
  + Pass plain numbers only — no currency symbols or thousands separators.
- Output is two lines on stdout, exit code `0`:
  + `Final amount: 16,470.09`
  + `Interest earned: 6,470.09`
- On invalid input the tool prints `compound_interest: <reason>` to stderr and exits `2` — fix the argument or ask the user for a valid value, then rerun.
- Always run the tool; never calculate the result by hand.
- Present results:
  + State the inputs used in one line, for example `10,000 at 5% a year, compounded monthly for 10 years`.
  + Give the final amount and the interest earned, as printed by the tool.
  + Keep the currency the user mentioned; if none, show plain numbers.
  + Add no commentary or financial advice unless asked.
- To change the calculation, edit `./tools/compound_interest.py` and keep this file in sync.
