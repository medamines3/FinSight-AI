# Connect FinSight to n8n Cloud

[FinSight.json](FinSight.json) is an inactive reconstruction of the six-node design. It contains no account bindings, production URL or saved executions. It uses an HTTP Request tool for Firecrawl Search. Node versions, model availability and settings may differ in your workspace. The file has been checked for valid JSON and internal links. A live n8n import and provider calls are still to be verified.

1. In a new n8n workflow, import the JSON file. Keep the workflow unpublished during setup.
2. Open **Chat Trigger**. Select **Embedded Chat**, **Basic Auth** and a dedicated chat credential. Use the last node's response. Leave streaming off.
3. Connect **OpenAI Chat Model** to your own credential and select a tool-capable model available to you.
4. Open **Firecrawl Search**. Create a Header Auth credential using the header name `Authorization` and value `Bearer YOUR_FIRECRAWL_KEY`. Store the actual value only in the credential editor. The search tool sends a public query to Firecrawl and limits results to three.
5. Check the prompt and connections. Test with sample data. Publish only after authentication is configured. Copy the production Chat URL from the trigger.
6. In FinSight, open **KI-Assistent → n8n verbinden**. Supply that URL and the chat credentials. The app expects an HTTPS address on an n8n Cloud subdomain with a path matching `/webhook/<id>/chat`. The app does not need your n8n account password or provider keys.

## Acceptance checks

- Ask for 100 plus 7 using Calculator. Confirm 107 and inspect the Calculator call in the execution log.
- Run the [stress test](../examples/analysis.md). Confirm €800,000 EBITDA and 16.19% margin.
- Start a separate research chat and check the Firecrawl query and linked evidence. Search snippets may omit tables. Missing data should remain blank.
- If the output is plain text, the research view still displays it. The optional final FINJSON line supplies the metric cards.
- A 401 indicates that the chat login needs review. For 404 check the production URL and workflow status. On timeout, check executions before retrying.

Use only public search terms and illustrative financial inputs. Check retention settings before using real data. Do not commit credentials, execution logs or raw private workflow exports.
