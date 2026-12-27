# FinSight AI 3.2

**Interactive financial planning and company research** · German and English interface · English documentation

What happens to profit if energy costs rise? In this fictional supplier’s 2027 base case, changing the energy assumption from −5% to +5% reduces EBITDA by **€40,000**. Adjust the assumptions to see which changes matter most.

![FinSight AI 2.0 showing the base scenario, margin and EBITDA bridge](docs/v2-dashboard.png)

[Open the public dashboard](https://finsight-amine.medoamins03.chatgpt.site)

## New in 3.2

Switch between German and English using the globe menu. The dashboard, scenario comparison and market views now adapt to smaller screens. The local edition also includes a refreshed news layout.

## Chart controls and local news

Hover over a chart to highlight a series or click to pin it. The updated interface also adds a new assistant icon and revised navigation. In the local Python edition, opening Market Intelligence requests economic news from a fixed list of RSS feeds. Filter by region and topic. Only feed URLs are sent to the local reader. No workbook or login is sent to publishers. Feed availability varies. Labels are rule-based. The static demo leaves live news disabled.

## Two editions

- **Local edition** runs on your computer. Connect your own analysis service for AI chat and company research. Credentials are not bundled.
- [**Public demo ZIP**](https://github.com/medamines3/FinSight-AI/raw/refs/heads/main/FinSight_Public_3_2.zip) is ready for static hosting. Serve the extracted folder over HTTP. It runs entirely in the browser. Excel import, scenarios and reporting work locally. AI buttons display an availability notice in German or English. No AI service is connected.
- Use the **language menu** to switch languages. Screenshots below show the earlier 2.0 design.

## Run the dashboard locally

[Download FinSight_AI_3_2.py](https://github.com/medamines3/FinSight-AI/raw/refs/heads/main/FinSight_AI_3_2.py) and open a terminal in the download folder. The single file includes the interface. Python 3.13 is recommended. No npm installation or AI account is needed for local planning.

| Platform | Command |
| --- | --- |
| Windows | `py -3.13 FinSight_AI_3_2.py` |
| macOS / Linux | `python3 FinSight_AI_3_2.py` |

Your browser opens a local address. Keep the terminal open. Press Ctrl+C to stop the server. [Version 1](FinSight_Studio.py) remains available.

## Try it in three steps

1. Open **Szenarioanalyse** and compare the 2027 scenarios. The 2028 projection repeats the selected growth assumptions for another year.
2. Select **Excel importieren** and load [sample input](examples/import.csv) or use the Excel template in the dialog. Check the five amounts before applying them. With the sample, 2027 base revenue becomes €6,240,000 and EBITDA becomes €2,176,000. If the sheet has no company name, the dashboard uses the file name. Use **×** beside the file to clear the import, company name and logo and zero the figures. **Zurücksetzen** sets the assumptions to 0% while keeping the imported amounts.
3. Explore **Sensitivitätsanalyse**, then open **Finanzberichte** to export CSV or print to PDF.

| 2027 demo | Revenue | Operating costs | EBITDA | Margin |
| --- | ---: | ---: | ---: | ---: |
| Optimistic | €5,400,000 | €3,908,000 | €1,492,000 | 27.63% |
| Base | €5,200,000 | €4,064,000 | €1,136,000 | 21.85% |
| Pessimistic | €4,800,000 | €4,346,000 | €454,000 | 9.46% |

[Scenario comparison](docs/v2-szenarien.png) · [Sensitivity analysis](docs/v2-sensitivitaet.png) · [Financial reports](docs/v2-berichte.png) · [Worked example](examples/analysis.md)

## Optional AI connection

In **KI-Assistent**, open **Verbindung konfigurieren**. Supply your own n8n Cloud production chat URL and dedicated Basic Auth credentials. Dashboard questions include financial inputs. Use **Gesendete Daten prüfen** to review them before sending. Research results depend on the connected workflow and available sources.

The [workflow guide](workflow/README.md) includes an earlier starter template. It does not reproduce the live extraction helper or include credentials. Local tests simulated the AI response. Provider costs and data retention depend on your setup.

Use trusted sample workbooks. Do not send confidential records or commit credentials. Verify periods, units and sources before relying on AI output. This is a portfolio prototype.

## Development

- [React and TypeScript interface](app/src) · [Financial calculations](app/src/lib/finance.ts) · [Python server](app/FinSight_AI_2_0.py)
- From the repository root, run `node tests/finance.mjs` with Node 24 and `python examples/check.py` to check the scenarios.
- To rebuild, enter `app` and run `npm ci --legacy-peer-deps`, then `npm run build`. Run `python FinSight_AI_2_0.py` there to serve the new build. Running `python pack.py` in that directory updates the standalone file and the four earlier download links for compatibility.
- To build the public demo, run `npm run build:public` inside `app`. Serve only the contents of `app/dist-public/` on a static host. Never expose the local Python server to the internet.

Created by Mohammed Amine Smali.
