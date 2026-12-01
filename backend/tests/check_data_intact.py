# Read-only data integrity check: box totals + master code (run: python check_data_intact.py)
import os
import requests

BASE = os.environ.get("EXPO_PUBLIC_BACKEND_URL", "").rstrip("/")
EXPECTED = {"BOX4": 12, "BOX11": 27, "BOX12": 44, "BOX13": 9, "BOX14": 12, "BOX25": 18, "BOX29": 360, "BOX30": 31, "XOX54": 396}

boxes = requests.get(f"{BASE}/api/boxes?role=manager", timeout=20).json()
print("count", len(boxes))
ok = len(boxes) == 9
for b in boxes:
    total = b.get("total")
    if total is None:
        total = sum(m.get("quantity", 0) for m in b.get("materials", []))
    exp = EXPECTED.get(b.get("name"))
    flag = "OK" if exp == total else "MISMATCH"
    if flag != "OK":
        ok = False
    print(b.get("name"), b.get("id"), total, "expected", exp, flag)
for code, want in (("9999", 200), ("8888", 403)):
    r = requests.post(f"{BASE}/api/auth/master", json={"code": code}, timeout=20)
    print("master", code, r.status_code, "expected", want)
    ok = ok and r.status_code == want
print("ALL_OK" if ok else "PROBLEM")
