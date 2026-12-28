import pytest

from test_flag_update import create_flag


@pytest.mark.asyncio
async def test_flag_history_filters_and_pagination(client):
    _, project, key = await create_flag(client, "History")
    for env, percentage in [("dev", 25), ("prod", 50)]:
        response = await client.patch(
            f"/api/v1/flags/{key}/environments/{env}",
            params={"project_id": project}, json={"percentage": percentage},
        )
        assert response.status_code == 200
    params = {"project_id": project, "flag_only": "true", "env": "dev",
              "action": "rollout.percentage_updated"}
    response = await client.get("/api/v1/audit", params=params)
    assert response.status_code == 200
    rows = response.json()
    assert len(rows) == 1
    assert rows[0]["env"] == "dev"
    assert rows[0]["before"]["percentage"] == 0
    assert rows[0]["after"]["percentage"] == 25
    assert rows[0]["flag_id"]
    assert (await client.get("/api/v1/audit", params={**params, "flag_id": rows[0]["flag_id"]})).json() == rows
    assert (await client.get("/api/v1/audit", params={**params, "offset": 1})).json() == []
    assert (await client.get("/api/v1/audit", params={**params, "limit": 201})).status_code == 422
