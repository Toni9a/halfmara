# tonihealth-mcp

A Streamable HTTP MCP server for The Full Week. Everything is read-only except `log_my_sets`, which only adds gym sets and is off unless its own key is set. Public mode reads profiles whose owners have enabled sharing. Private mode also reads the connected account's daily health, nutrition, workouts, and weekly training from an authenticated feed.

The profile response contains at most 16 recent weeks, 12 exercise series and 30 recent runs; its totals cover those returned records, not necessarily all-time activity. The directory's counts have different coverage, matching the public website.

## Local use

Deploy the Next.js public API routes first. Then:

```sh
cd mcp-server
python3.12 -m venv .venv
.venv/bin/pip install -r requirements.txt
.venv/bin/python server.py
```

The endpoint is `http://localhost:8000/mcp`. To test tools locally:

```sh
PATH=".venv/bin:$PATH" fastmcp call server.py search_profiles
PATH=".venv/bin:$PATH" fastmcp call server.py get_profile slug=example
```

## Public mode on Cloud Run

To run a separate public-profile connector from this directory:

```sh
gcloud run deploy tonihealth-public-mcp --source . --project tonihealth-mcp --region us-central1 --allow-unauthenticated --max-instances 1 --quiet
```

Connect the resulting service URL with `/mcp` appended as a custom MCP connector. Cloud Run deployments are manual. `--max-instances 1` limits concurrency scaling, but does not guarantee a spending cap; configure a billing budget separately. Add authentication before introducing write tools, and never add API keys to this unauthenticated service.

## Private health tools

The deployed private connector uses Cloud Run service `tonihealth-mcp` in the separate Google Cloud project `tonihealth-mcp`, region `us-central1`. It has a one-instance maximum and a £2 monthly budget alert. The private connector URL is in the Mac’s project-local `shortcuts/ToniHealth MCP connector URL.txt` file.

The private tools cover daily health and nutrition, runs with recorded splits, workouts across activity types, and strength history with individual set values where recorded. Use `get_my_strength` with an optional exercise search or `get_my_week` for a specific training week. `get_my_run_trends` (trends.py) computes weekly km with rolling 7/28-day load and acute:chronic ratio, monthly totals, flat-equivalent pace at heart-rate bands, cardiac drift, a threshold estimate and hill cost, using the methods of the Sep 2026 Strava cardiac-analysis workbook.

Laptop uploads: `/api/health/history` also accepts a bearer token whose sha256 is in the Vercel env `ARCHIVE_UPLOAD_TOKEN_SHA256` (account `ARCHIVE_UPLOAD_USER`). The raw token is Secret Manager `fullweek-archive-token` in project `tonihealth-mcp`; `~/healthview/tools/push_runs_to_fullweek.py` uses it. Revoke by removing the env var and redeploying.

Set `MCP_SECRET_PATH` to `/mcp-` followed by at least 32 random URL-safe characters, and `FULLWEEK_DATA_TOKEN` to a revocable Full Week read-only data token. Both are required to enable the private tools. If the path is absent, private tools are not registered and the public server uses `/mcp`. When enabled, the secret path is a bearer credential: anyone with the full URL can retrieve the connected account's private data. Keep it out of chats, logs and browser history, rotate it if exposed, and revoke the Full Week data token when necessary. This is not OAuth or per-user access control. Protect the path in provider and proxy logs. This project excludes requests containing the secret connector path from the Cloud Logging default sink. Existing read-only feed links also gain access to the newly added health data; revoke and reissue them if needed.

Use Secret Manager-backed Cloud Run environment variables, not plain environment variables. After creating secrets and granting the Cloud Run runtime service account Secret Manager Secret Accessor, a deployment can refer to them by name:

```sh
gcloud run deploy tonihealth-mcp --source . --project tonihealth-mcp --region us-central1 --allow-unauthenticated --max-instances 1 --set-secrets 'MCP_SECRET_PATH=fullweek-mcp-path:latest,FULLWEEK_DATA_TOKEN=fullweek-data-token:latest'
```

The connector URL is the Cloud Run service URL followed by the secret path. Before enabling connector traffic, verify that the default path returns 404 and that all private tools work through the secret path.

### Gym logging

`log_my_sets` posts to `/api/gym-log` with `FULLWEEK_LOG_TOKEN`, a separate key made in Full Week under **Share → Create Gym Log Key**. It can only add sets dated today or in the last 7 days. A set that is already saved is never changed or deleted, the key reads nothing except the sets of the exercise it just logged, and the read-only link and MCP token cannot write. Turn it off in the same menu.

Anyone with the secret connector URL can use this tool, so a leaked URL would also let them add recent sets. Never set the key on the public service; the server refuses to start if you do.

Copy the key in Share, then store it without printing it, let the runtime account read it and redeploy with it added to `--set-secrets`:

```sh
pbpaste | gcloud secrets create fullweek-log-token --project tonihealth-mcp --replication-policy automatic --data-file=-
```

`FULLWEEK_LOG_TOKEN=fullweek-log-token:latest` is the extra entry.

### Secret setup example

Use private local files for the two values, with permissions restricting access to your account. In Full Week, open **Share → Create MCP Token → Copy MCP Token**. The dedicated token can be revoked from the same menu without interrupting an existing read-only link. Generate a random secret path, save it to the other file, and never publish either file. Replace the placeholders below with those file paths; the command output must not include their contents.

```sh
gcloud secrets create fullweek-mcp-path --project tonihealth-mcp --replication-policy automatic --data-file /path/to/private-path-file
gcloud secrets create fullweek-data-token --project tonihealth-mcp --replication-policy automatic --data-file /path/to/private-token-file
```

If secrets already exist, add new versions instead of recreating them:

```sh
gcloud secrets versions add fullweek-mcp-path --project tonihealth-mcp --data-file /path/to/private-path-file
gcloud secrets versions add fullweek-data-token --project tonihealth-mcp --data-file /path/to/private-token-file
```

Grant the Cloud Run runtime service account `roles/secretmanager.secretAccessor` on each secret, then deploy using the `--set-secrets` command above. For an existing service, `gcloud run services describe tonihealth-mcp --project tonihealth-mcp --region us-central1 --format='value(spec.template.spec.serviceAccountName)'` identifies its runtime account. For a new service, select and configure a service account first. Secret Manager access and provider request logging must be checked before exposing the connector. Rotate both the path and the Full Week read-only token if the connector URL is exposed.
