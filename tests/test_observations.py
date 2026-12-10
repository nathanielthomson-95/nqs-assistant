"""Tests for /observations router and promote-to-reflection."""
from __future__ import annotations


def _payload(**overrides) -> dict:
    p = {
        "body": "Three children built a block tower for 30 minutes before snack.",
        "author": "Nathan T.",
        "observed_on": "2026-12-10",
        "children": ["Ellie", "Mia", "Theo"],
        "duration_minutes": 30,
        "setting": "block area",
    }
    p.update(overrides)
    return p


# --- CRUD ---

def test_create_with_full_payload(client):
    r = client.post("/observations", json=_payload())
    assert r.status_code == 201
    body = r.json()
    assert body["id"] > 0
    assert body["body"].startswith("Three children")
    assert body["children"] == ["Ellie", "Mia", "Theo"]
    assert body["duration_minutes"] == 30
    assert body["setting"] == "block area"


def test_create_with_minimum_fields(client):
    r = client.post("/observations", json={"body": "Quick note.", "author": "Nathan T."})
    assert r.status_code == 201
    body = r.json()
    # observed_on defaults to today when unset
    assert body["observed_on"]
    assert body["children"] == []
    assert body["duration_minutes"] is None
    assert body["setting"] is None


def test_list_newest_first_by_observed_on(client):
    client.post("/observations", json=_payload(body="Oldest", observed_on="2026-11-01"))
    client.post("/observations", json=_payload(body="Middle", observed_on="2026-11-20"))
    client.post("/observations", json=_payload(body="Newest", observed_on="2026-12-05"))
    rows = client.get("/observations").json()
    bodies = [r["body"] for r in rows]
    assert bodies[:3] == ["Newest", "Middle", "Oldest"]


def test_filter_by_child(client):
    client.post("/observations", json=_payload(body="With Mia", children=["Mia"]))
    client.post("/observations", json=_payload(body="Without her", children=["Theo"]))
    rows = client.get("/observations?child=Mia").json()
    assert [r["body"] for r in rows] == ["With Mia"]


def test_patch_updates_fields(client):
    created = client.post("/observations", json=_payload()).json()
    r = client.patch(f"/observations/{created['id']}", json={"duration_minutes": 45, "setting": "sandpit"})
    assert r.status_code == 200
    body = r.json()
    assert body["duration_minutes"] == 45
    assert body["setting"] == "sandpit"


def test_get_404(client):
    r = client.get("/observations/999999")
    assert r.status_code == 404


def test_delete_removes(client):
    created = client.post("/observations", json=_payload()).json()
    assert client.delete(f"/observations/{created['id']}").status_code == 204
    assert client.get(f"/observations/{created['id']}").status_code == 404


def test_duration_rejects_out_of_range(client):
    r = client.post("/observations", json=_payload(duration_minutes=-5))
    assert r.status_code == 422
    r = client.post("/observations", json=_payload(duration_minutes=10000))
    assert r.status_code == 422


# --- Promote ---

def test_promote_creates_new_reflection_with_observation_body(client):
    obs = client.post(
        "/observations",
        json=_payload(body="Rich block play with Ellie, Mia and Theo for 30 min."),
    ).json()
    r = client.post(f"/observations/{obs['id']}/promote", json={})
    assert r.status_code == 201
    reflection = r.json()
    assert reflection["body"] == obs["body"]
    assert reflection["children"] == obs["children"]
    assert reflection["author"] == obs["author"]
    assert reflection["reflected_on"] == obs["observed_on"]
    assert reflection["kind"] == "individual"  # default
    assert reflection["promoted_from_observation_id"] == obs["id"]


def test_promote_accepts_title_and_kind_overrides(client):
    obs = client.post("/observations", json=_payload()).json()
    r = client.post(
        f"/observations/{obs['id']}/promote",
        json={"title": "Team reflection on block play", "kind": "team"},
    )
    assert r.status_code == 201
    reflection = r.json()
    assert reflection["title"] == "Team reflection on block play"
    assert reflection["kind"] == "team"


def test_promote_does_not_delete_observation(client):
    obs = client.post("/observations", json=_payload()).json()
    client.post(f"/observations/{obs['id']}/promote", json={})
    # Observation is still readable afterwards
    r = client.get(f"/observations/{obs['id']}")
    assert r.status_code == 200


def test_promote_unknown_observation_returns_404(client):
    r = client.post("/observations/999999/promote", json={})
    assert r.status_code == 404
