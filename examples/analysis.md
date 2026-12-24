# Controller's walkthrough

## 1. Reconcile the base case

All amounts are EUR. Multiply each 2026 value by one plus its growth rate.

| Item | 2026 | Change | 2027 | EBITDA impact |
|---|---:|---:|---:|---:|
| Revenue | 5,000,000 | +4% | 5,200,000 | +200,000 |
| Materials | 1,800,000 | +2% | 1,836,000 | −36,000 |
| Payroll | 1,200,000 | +3% | 1,236,000 | −36,000 |
| Energy | 400,000 | −5% | 380,000 | +20,000 |
| Other | 600,000 | +2% | 612,000 | −12,000 |

EBITDA rises by €136,000. A positive contribution from energy is a saving.

## 2. Change one assumption

In **Sensitivitätsanalyse**, move energy from −5% to +5% relative to 2026. The 10 percentage point change adds €40,000 to planned energy costs. EBITDA becomes €1,096,000 and the margin becomes 21.08%.

## 3. Stress two drivers

In **Dashboard Analysis**, select the unchanged base plan and ask the following question.

> Senke den Planumsatz um 5 % und erhöhe die geplanten Energiekosten um 20 %. Halte alle anderen Kosten konstant. Berechne EBITDA, Marge und den Beitrag beider Faktoren. Keine Websuche.

The stress percentages apply to the **2027 plan**. Sales fall to €4,940,000 and energy rises to €456,000. Costs total €4,140,000. EBITDA is €800,000 and margin is 16.19%. Compare that with the €1,136,000 base plan. In practice, lower volumes might reduce materials consumption. Holding costs fixed isolates the two shocks.

## 4. Check an external company

Open **Financial Research** and try this question.

> Vergleiche die letzten beiden Konzernabschlüsse des FC Bayern München. Zeige Umsatz, EBITDA und Jahresüberschuss mit direkten Quellen und Seitenzahlen. Trenne Konzern und Einzelabschluss.

Check that both periods cover the same reporting entity. If only parent-company depreciation is available, leave consolidated EBIT blank. Verify the source files and review the tool calls in n8n before relying on the answer.
