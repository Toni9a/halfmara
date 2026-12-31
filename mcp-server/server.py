"""MCP access to The Full Week: public profiles, and optional private reads and add-only gym logging."""
import os
import logging
import re
from typing import Annotated
from datetime import date, timedelta

import httpx
from trends import compute_trends
from fastmcp import FastMCP
from pydantic import BaseModel, Field

API = "https://the-full-week.vercel.app"
mcp = FastMCP(
    name="tonihealth-mcp",
    instructions=(
        "Explore The Full Week's opt-in public training profiles. Use search_profiles "
        "to find a person's slug, then get_profile for their public weekly plan, "
        "progress, exercises and recent runs. Data reflects only what people have "
        "chosen to share publicly. Weekly and run totals are limited to recent data."
    ),
)
logging.getLogger("httpx").setLevel(logging.WARNING)
logging.getLogger("httpcore").setLevel(logging.WARNING)
http = httpx.AsyncClient(base_url=API, timeout=20, follow_redirects=False)
READ_ONLY = {"readOnlyHint": True, "openWorldHint": True}


@mcp.tool(annotations=READ_ONLY)
async def search_profiles(
    query: Annotated[str | None, Field(description="Name or profile slug to search, case-insensitively. Omit to list public profiles.", max_length=100)] = None,
    limit: Annotated[int, Field(description="Maximum number of profiles to return.", ge=1, le=100)] = 25,
) -> dict:
    """Find public training profiles by name or slug."""
    response = await http.get("/api/public/profiles")
    response.raise_for_status()
    profiles = response.json()["profiles"]
    if query and query.strip():
        term = query.strip().casefold()
        profiles = [p for p in profiles if term in p["name"].casefold() or term in p["slug"].casefold()]
    return {"total": len(profiles), "profiles": profiles[:limit]}


@mcp.tool(annotations=READ_ONLY)
async def get_profile(
    slug: Annotated[str, Field(description="Public profile slug from search_profiles.", min_length=1, max_length=100)],
) -> dict:
    """Get an opt-in public profile's current plan, recent weekly progress, exercise progression and runs."""
    if not re.fullmatch(r"[a-zA-Z0-9-]+", slug):
        raise ValueError("Invalid profile slug. Use a slug returned by search_profiles.")
    response = await http.get(f"/api/public/profiles/{slug}")
    if response.status_code == 404:
        return {"error": "Public profile not found."}
    response.raise_for_status()
    return response.json()


SECRET_PATH = os.environ.get("MCP_SECRET_PATH", "")
DATA_TOKEN = os.environ.get("FULLWEEK_DATA_TOKEN", "")
LOG_TOKEN = os.environ.get("FULLWEEK_LOG_TOKEN", "").strip()
if LOG_TOKEN and not SECRET_PATH:
    raise ValueError("FULLWEEK_LOG_TOKEN must never be set on the public server")
if SECRET_PATH:
    if not re.fullmatch(r"/mcp-[A-Za-z0-9_-]{32,}", SECRET_PATH):
        raise ValueError("MCP_SECRET_PATH must be /mcp- followed by at least 32 URL-safe characters")
    if not DATA_TOKEN:
        raise ValueError("FULLWEEK_DATA_TOKEN is required when MCP_SECRET_PATH is set")

    async def private_feed(
        section: str, start: str | None, end: str | None, limit: int = 200, exercise: str | None = None,
    ) -> dict:
        for value in (start, end):
            if value:
                try:
                    if date.fromisoformat(value).isoformat() != value:
                        raise ValueError()
                except ValueError:
                    raise ValueError("Dates must be YYYY-MM-DD") from None
        if start and end and start > end:
            raise ValueError("from_date must be on or before to_date")
        params = {"section": section, "limit": limit}
        if start: params["from"] = start
        if end: params["to"] = end
        if exercise: params["exercise"] = exercise
        try:
            response = await http.get(
                "/api/chatgpt-data",
                params=params,
                headers={"Authorization": f"Bearer {DATA_TOKEN}"},
            )
            response.raise_for_status()
        except httpx.HTTPError:
            raise RuntimeError("Private feed unavailable or access revoked") from None
        return response.json()

    @mcp.tool(annotations=READ_ONLY)
    async def get_my_health(from_date: Annotated[str | None, Field(description="First date inclusive, YYYY-MM-DD")] = None, to_date: Annotated[str | None, Field(description="Last date inclusive, YYYY-MM-DD")] = None) -> dict:
        """Get private daily weight, heart rate, body fat and active calories where recorded."""
        return await private_feed("health", from_date, to_date)

    @mcp.tool(annotations=READ_ONLY)
    async def get_my_food(from_date: Annotated[str | None, Field(description="First date inclusive, YYYY-MM-DD")] = None, to_date: Annotated[str | None, Field(description="Last date inclusive, YYYY-MM-DD")] = None) -> dict:
        """Get private daily food calories and macronutrients."""
        return await private_feed("food", from_date, to_date)

    @mcp.tool(annotations=READ_ONLY)
    async def get_my_runs(from_date: Annotated[str | None, Field(description="First date inclusive, YYYY-MM-DD")] = None, to_date: Annotated[str | None, Field(description="Last date inclusive, YYYY-MM-DD")] = None, limit: Annotated[int, Field(ge=1, le=500, description="Maximum workouts to return")] = 200) -> dict:
        """Get imported runs with available heart-rate data and split logs."""
        return await private_feed("runs", from_date, to_date, limit)

    @mcp.tool(annotations=READ_ONLY)
    async def get_my_workouts(
        from_date: Annotated[str | None, Field(description="First date inclusive, YYYY-MM-DD")] = None,
        to_date: Annotated[str | None, Field(description="Last date inclusive, YYYY-MM-DD")] = None,
        limit: Annotated[int, Field(ge=1, le=500, description="Maximum workouts to return")] = 200,
    ) -> dict:
        """Get activity history across all workout types, including runs, gym sessions, and football."""
        return await private_feed("workouts", from_date, to_date, limit)

    @mcp.tool(annotations=READ_ONLY)
    async def get_my_strength(
        from_date: Annotated[str | None, Field(description="First recorded week start, inclusive, YYYY-MM-DD")] = None,
        to_date: Annotated[str | None, Field(description="Last recorded week start, inclusive, YYYY-MM-DD")] = None,
        exercise: Annotated[str | None, Field(max_length=100, description="Optional exercise name or muscle search")] = None,
    ) -> dict:
        """Get gym exercise history, including recorded individual set values where available."""
        return await private_feed("strength", from_date, to_date, exercise=exercise)

    @mcp.tool(annotations=READ_ONLY)
    async def get_my_run_trends(
        weeks: Annotated[int, Field(ge=1, le=52, description="Weeks of volume and rolling load to return")] = 12,
        months: Annotated[int, Field(ge=1, le=24, description="Months of summary, pace-at-heart-rate and drift to return")] = 6,
    ) -> dict:
        """Get running trends: weekly km with rolling 7/28-day load and acute:chronic ratio, monthly totals, flat-equivalent pace at heart-rate bands, cardiac drift, threshold estimate and hill cost. Same methods as Toni's Strava cardiac-analysis workbook."""
        data = await private_feed("runs", None, None, 500)
        return compute_trends(data.get("runs") or [], date.today(), weeks, months)

    @mcp.tool(annotations=READ_ONLY)
    async def get_my_week(week_start: Annotated[str, Field(description="Monday of the week, YYYY-MM-DD")]) -> dict:
        """Get one week's training, exercise logs, workouts, health and nutrition."""
        try:
            start = date.fromisoformat(week_start)
            if start.isoformat() != week_start or start.weekday() != 0: raise ValueError()
        except ValueError:
            raise ValueError("week_start must be a Monday in YYYY-MM-DD format") from None
        return await private_feed("all", week_start, (start + timedelta(days=6)).isoformat())

    if LOG_TOKEN:
        class GymSet(BaseModel):
            model_config = {"extra": "forbid"}
            reps: Annotated[int, Field(ge=1, le=200, description="Reps done")]
            kg: Annotated[float | None, Field(ge=0, le=500, description="Weight in kg. Leave out for exercises logged in reps only.")] = None

        @mcp.tool(annotations={"readOnlyHint": False, "destructiveHint": False, "idempotentHint": True, "openWorldHint": False})
        async def log_my_sets(
            date_done: Annotated[str, Field(description="Date the sets were done, YYYY-MM-DD, UK time. Today or the last 7 days only.")],
            exercise: Annotated[str, Field(min_length=1, max_length=100, description="Exercise name as it appears in the week's plan, or an id from a previous reply's choices")],
            sets: Annotated[list[GymSet], Field(min_length=1, max_length=6, description="The sets in the order they were done")],
            first_set: Annotated[int, Field(ge=1, le=6, description="Number of the first set sent. Use 1 unless earlier sets of this exercise are already logged.")] = 1,
        ) -> dict:
            """Add gym sets the user says they did to their own training log. Only use this when the user asks for sets to be logged, with the numbers they gave. It can only add: sets already logged are never changed or deleted, and then nothing is saved. If the name is unclear, it saves nothing and returns choices; ask the user when it is not obvious which one they mean."""
            payload = {
                "date": date_done, "exercise": exercise, "firstSet": first_set,
                "sets": [item.model_dump(exclude_none=True) for item in sets],
            }
            try:
                response = await http.post("/api/gym-log", json=payload, headers={"Authorization": f"Bearer {LOG_TOKEN}"})
                result = response.json()
            except (httpx.HTTPError, ValueError):
                raise RuntimeError("No clear answer from The Full Week. Check get_my_strength before trying again.") from None
            if response.status_code == 404:
                raise RuntimeError("Gym logging is turned off, or its key was replaced")
            if response.status_code not in (200, 400, 409):
                raise RuntimeError("The Full Week could not save the sets. Check get_my_strength before trying again.")
            return result

if __name__ == "__main__":
    mcp.run(transport="http", host="0.0.0.0", port=int(os.environ.get("PORT", 8000)), path=SECRET_PATH or "/mcp", show_banner=False, log_level="WARNING", uvicorn_config={"access_log": False})
