# FinSight AI

**Financial planning and research for an automotive supplier** · German interface · English documentation

What would happen if sales fell 5% and energy costs rose 20%? In this example, EBITDA would fall from **€1.136 million to €800,000**. Lost sales account for €260,000 of the decline, compared with €76,000 from energy. The first question for management is how much of the order book is secure.

![FinSight AI dashboard showing the 2027 base case and the EBITDA bridge](docs/dashboard.png)

## Try it locally

Download the repository ZIP, extract it and open a terminal in the folder containing [FinSight_Studio.py](FinSight_Studio.py). The app uses Python's standard library. Python 3.13 is recommended.

**Windows**

```powershell
py -3.13 FinSight_Studio.py
```

**macOS or Linux**

```sh
python3 FinSight_Studio.py
```

The browser opens a local address. Keep the terminal open while using the app. Press Ctrl+C to stop it. Scenario planning works without an API key.

1. Select **Basis** and follow the EBITDA bridge from 2026 to 2027.
2. Open **Sensitivitätsanalyse**. Increase the energy assumption by 10 percentage points. EBITDA falls by €40,000.
3. Switch to **Szenarioanalyse** to compare outcomes. Use **Finanzberichte** to export a CSV or print to PDF.

## What changes profitability?

The fictional supplier earns 80% of its revenue in Germany. The three plans use independent assumptions for revenue, materials, payroll, energy and other operating costs.

| EUR | 2026 reference | Optimistic | Base | Pessimistic |
|---|---:|---:|---:|---:|
| Revenue | 5,000,000 | 5,400,000 | 5,200,000 | 4,800,000 |
| Operating costs | 4,000,000 | 3,908,000 | 4,064,000 | 4,346,000 |
| EBITDA | 1,000,000 | 1,492,000 | 1,136,000 | 454,000 |
| EBITDA margin | 20.00% | 27.63% | 21.85% | 9.46% |

The base case adds €200,000 in revenue. Materials and payroll each absorb €36,000, other costs absorb €12,000 and energy saves €20,000. The remaining **€136,000** lifts the margin by 1.85 percentage points.

![Comparison of three planning scenarios](docs/scenarios.png)

[Reproduce the calculations and stress test](examples/analysis.md) · [Download the input and result table](examples/scenarios.csv)

## How it works

The browser calculates each line item from its 2026 value and the chosen growth rate. Costs exclude depreciation and amortization. EBITDA equals revenue less operating costs. The margin divides EBITDA by revenue. These hypothetical cases carry no assigned probabilities.

![Sensitivity analysis for a ten percentage point energy shock](docs/sensitivity.png)

### Optional AI assistant

The local Python service sends a request to an authenticated n8n Cloud chat when you ask for AI assistance. **Dashboard Analysis** includes the selected plan. **Financial Research** uses a separate conversation and omits the supplier data. A structured reply can populate comparison cards. Review every source, reporting period and consolidation scope before using a result.

```mermaid
flowchart LR
  A[Assumptions] --> B[Browser calculations]
  B --> C[Dashboard and exports]
  B --> D[Plan question]
  D --> F[Local Python service]
  E[Research question] --> F
  F --> G[n8n agent]
  G --> H[Calculator]
  G --> I[Firecrawl search]
```

See the [n8n setup guide](workflow/README.md) and [credential-free template](workflow/FinSight.json). The template reconstructs the workflow from the project design. Its live integration still needs testing after import.

Use sample data. Requests can consume credits and may be logged by your providers. Keep webhook URLs and credentials private. Windows users can optionally save the chat login in Credential Manager. On shared machines, disable saving and close the app after the demo. The Real Madrid profile can load a crest from Wikimedia.

## Project notes

Built by **Mohammed Amine Smali** as an AI-assisted finance and controlling project. The local app embeds its fonts, icon notices, JavaScript and CSS. Run the independent [calculation checks](examples/check.py) with `python examples/check.py`.
