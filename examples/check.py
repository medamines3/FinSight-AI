"""Reconcile the example table using only the Python standard library."""
import csv
from pathlib import Path

with Path(__file__).with_name("scenarios.csv").open(encoding="utf-8") as source:
    rows = list(csv.DictReader(source))
assert len(rows) == 6
for row in rows:
    costs = sum(int(row[key]) for key in ("materials", "payroll", "energy", "other"))
    revenue = int(row["revenue"])
    profit = revenue - costs
    assert costs == int(row["costs"]), row["case"]
    assert profit == int(row["ebitda"]), row["case"]
    assert round(100 * profit / revenue, 2) == float(row["margin_pct"]), row["case"]
print("All six cases reconcile.")
