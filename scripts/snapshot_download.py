
import json
from datetime import datetime, timezone
from pathlib import Path

import httpx


ENTUR_URL = "https://api.entur.io/transit-data/v1beta/graphql"

QUERY = """
query GetLines($after: String) {
  lines(first: 1000, after: $after) {
    nodes {
      id
      name
      publicCode
    }
    pageInfo {
      hasNextPage
      endCursor
    }
  }
}
"""


def download_lines():
    lines = []
    cursor = None

    headers = {
        "Content-Type": "application/json",
    }

    with httpx.Client(timeout=30.0, headers=headers) as client:
        while True:
            response = client.post(
                ENTUR_URL,
                json={
                    "query": QUERY,
                    "variables": {"after": cursor},
                },
            )
            response.raise_for_status()

            result = response.json()

            if result.get("errors"):
                raise RuntimeError(result["errors"])

            page = result["data"]["lines"]
            lines.extend(page["nodes"])

            print(f"Downloaded {len(lines)} lines")

            if not page["pageInfo"]["hasNextPage"]:
                break

            next_cursor = page["pageInfo"]["endCursor"]

            if not next_cursor or next_cursor == cursor:
                raise RuntimeError("Invalid pagination cursor")

            cursor = next_cursor

    if not lines:
        raise ValueError("No lines were downloaded")

    snapshot = {
        "updated_at": datetime.now(timezone.utc).isoformat(),
        "lines": lines,
    }

    output = Path(__file__).resolve().parent / "lines.json"

    output.write_text(
        json.dumps(snapshot, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )

    print(f"Saved {len(lines)} lines to {output}")


if __name__ == "__main__":
    download_lines()
