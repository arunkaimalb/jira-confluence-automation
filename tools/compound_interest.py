"""Calculate compound interest: A = P * (1 + r/n) ** (n*t).

CLI: python tools/compound_interest.py PRINCIPAL ANNUAL_RATE COMPOUNDS_PER_YEAR YEARS
ANNUAL_RATE is a percentage (5 means 5%).
"""

from __future__ import annotations

import argparse


def compound_interest(
    principal: float, annual_rate: float, compounds_per_year: int, years: float
) -> tuple[float, float]:
    """Return (final_amount, interest_earned).

    annual_rate is a percentage; compounds_per_year must be a positive integer.
    """
    if principal < 0:
        raise ValueError("principal must not be negative")
    if annual_rate < 0:
        raise ValueError("annual rate must not be negative")
    if compounds_per_year < 1:
        raise ValueError("compounds per year must be at least 1")
    if years < 0:
        raise ValueError("years must not be negative")
    rate = annual_rate / 100
    amount = principal * (1 + rate / compounds_per_year) ** (compounds_per_year * years)
    return amount, amount - principal


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("principal", type=float, help="initial amount")
    parser.add_argument("annual_rate", type=float, help="annual interest rate in percent (5 = 5%%)")
    parser.add_argument("compounds_per_year", type=int, help="compounding periods per year (12 = monthly)")
    parser.add_argument("years", type=float, help="total duration in years")
    args = parser.parse_args(argv)
    try:
        amount, interest = compound_interest(
            args.principal, args.annual_rate, args.compounds_per_year, args.years
        )
    except ValueError as error:
        parser.exit(2, f"compound_interest: {error}\n")
    print(f"Final amount: {amount:,.2f}")
    print(f"Interest earned: {interest:,.2f}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
