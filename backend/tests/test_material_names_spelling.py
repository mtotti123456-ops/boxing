# Read-only regression: material name spelling fixes (نقه→دفعه, كلايجر→كلوجر, فيبرتك→فيرتكال, شطاطه→شناطه)
import os
import pytest
import requests

BASE_URL = os.environ.get("EXPO_PUBLIC_BACKEND_URL", os.environ.get("EXPO_BACKEND_URL", "")).rstrip("/")

EXPECTED_NAMES = [
    "سبليتر", "شريطي 8M", "شريطي 100M", "شريطي 150M", "دفعه 12F", "دفعه 24F",
    "دفعه 36F", "دفعه 48F", "مني كلوجر", "كلوجر", "كلوجر فيرتكال",
    "هوك", "بليت", "شناطه حديد",
]
BAD = ["نقه", "كلايجر", "فيبرتك", "شطاط"]
TOTALS = {"BOX4": 12, "BOX11": 27, "BOX12": 44, "BOX13": 9, "BOX14": 12,
          "BOX25": 18, "BOX29": 360, "BOX30": 31, "XOX54": 396}


@pytest.fixture(scope="module")
def boxes():
    assert BASE_URL
    r = requests.get(f"{BASE_URL}/api/boxes", params={"role": "manager"}, timeout=20)
    assert r.status_code == 200
    data = r.json()
    return data if isinstance(data, list) else data.get("boxes", [])


@pytest.fixture(scope="module")
def details(boxes):
    out = {}
    for b in boxes:
        r = requests.get(f"{BASE_URL}/api/boxes/{b['id']}", params={"role": "manager"}, timeout=20)
        assert r.status_code == 200
        out[b["name"]] = r.json()
    return out


def _mats(d):
    return {m["name"]: m for m in d["materials"]}


# Materials master list: exact names + order
def test_materials_list():
    r = requests.get(f"{BASE_URL}/api/materials", timeout=20)
    assert r.status_code == 200
    names = [m["name"] for m in r.json()]
    assert names == EXPECTED_NAMES


# Boxes: 14 materials each, exact names, no duplicates, no bad strings
def test_box_material_names(details):
    assert len(details) == 9
    for name, d in details.items():
        names = [m["name"] for m in d["materials"]]
        assert len(names) == 14, (name, names)
        assert len(set(names)) == 14, name
        assert sorted(names) == sorted(EXPECTED_NAMES), (name, names)
        assert names == EXPECTED_NAMES, (name, names)
        for n in names:
            assert not any(b in n for b in BAD)


# Boxes: totals unchanged
def test_box_totals(details):
    got = {n: sum(m["qty"] for m in d["materials"]) for n, d in details.items()}
    assert got == TOTALS


# Specific quantities/notes
def test_specific_values(details):
    b29 = _mats(details["BOX29"])
    assert b29["دفعه 24F"]["qty"] == 295
    x = _mats(details["XOX54"])
    assert x["دفعه 48F"]["qty"] == 350
    assert x["كلوجر فيرتكال"]["qty"] == 15 and "سكيوره" in x["كلوجر فيرتكال"]["note"]
    assert x["شناطه حديد"]["qty"] == 2
    b11 = _mats(details["BOX11"])
    assert b11["كلوجر"]["qty"] == 10
    assert b11["مني كلوجر"]["qty"] == 1
    assert b11["شناطه حديد"]["qty"] == 1
    assert b11["بليت"]["qty"] == 13 and b11["بليت"]["note"] == "قديم 10 / جديد 3"


# Search with corrected names
def test_search_dafaa():
    r = requests.get(f"{BASE_URL}/api/search", params={"role": "manager", "q": "دفعه"}, timeout=20)
    assert r.status_code == 200
    mats = {row["material"] for row in r.json()}
    assert mats == {"دفعه 12F", "دفعه 24F", "دفعه 36F", "دفعه 48F"}
    assert len(r.json()) == 36


def test_search_klojer():
    r = requests.get(f"{BASE_URL}/api/search", params={"role": "manager", "q": "كلوجر"}, timeout=20)
    assert r.status_code == 200
    assert {row["material"] for row in r.json()} == {"مني كلوجر", "كلوجر", "كلوجر فيرتكال"}


@pytest.mark.parametrize("q", ["نقه", "كلايجر", "فيبرتك", "شطاطه"])
def test_search_old_empty(q):
    r = requests.get(f"{BASE_URL}/api/search", params={"role": "manager", "q": q}, timeout=20)
    assert r.status_code == 200
    assert r.json() == []


# History has no old names
def test_history_clean():
    r = requests.get(f"{BASE_URL}/api/history", params={"role": "manager", "limit": 500}, timeout=20)
    assert r.status_code == 200
    for h in r.json():
        assert not any(b in h["material"] for b in BAD), h
