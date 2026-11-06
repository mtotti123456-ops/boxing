import asyncio
import hmac
import logging
import os
import re
from contextlib import suppress
from datetime import datetime, timezone
from pathlib import Path
from typing import Annotated, Any, List, Literal, Optional

from bson import ObjectId
from dotenv import load_dotenv
from fastapi import FastAPI, APIRouter, HTTPException, Query
from motor.motor_asyncio import AsyncIOMotorClient
from pydantic import BaseModel, BeforeValidator, Field
from pymongo import ASCENDING, DESCENDING, IndexModel
from starlette.middleware.cors import CORSMiddleware

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

MANAGER_PASSWORD = os.environ['MANAGER_PASSWORD']
TECHNICIANS = [t.strip() for t in os.environ['TECHNICIANS'].split(',') if t.strip()]
# Initial manager master code (stored in the DB on first start; the manager can change it in the app).
DEFAULT_MASTER_CODE = os.environ['DEFAULT_MASTER_CODE']

DEFAULT_MATERIALS = [
    "سبليتر", "شريطي 8M", "شريطي 100M", "شريطي 150M", "دفعه 12F", "دفعه 24F",
    "دفعه 36F", "دفعه 48F", "مني كلوجر", "كلوجر", "كلوجر فيرتكال",
    "هوك", "بليت", "شناطه حديد",
]

# Spelling fixes for material names (applied to stored data on startup).
NAME_FIXES = [
    ("نقه", "دفعه"),
    ("كلايجر", "كلوجر"),
    ("فيبرتك", "فيرتكال"),
    ("شطاطة", "شناطه"),
    ("شطاطه", "شناطه"),
]


def fix_material_name(name: str) -> str:
    for old, new in NAME_FIXES:
        name = name.replace(old, new)
    return name


def auto_code(box_name: str) -> str:
    """Automatic box passcode: the box number written twice (BOX29 -> 2929, BOX7 -> 77)."""
    digits = "".join(re.findall(r"\d+", box_name))
    return digits * 2 if digits else box_name.upper()

BOX_PALETTE = ["#F59E0B", "#38BDF8", "#34D399", "#F472B6", "#A78BFA", "#FB7185", "#4ADE80", "#FACC15", "#22D3EE"]
BOX_ICONS = ["cube", "hardware-chip", "server", "layers", "grid", "archive", "file-tray-full", "desktop", "flash"]

# (name, code, {material: (qty, note)})
SEED_BOXES: List[tuple[str, str, dict]] = [
    ("BOX4", "4", {
        "شريطي 8M": (2, ""), "شريطي 150M": (1, ""), "مني كلوجر": (3, ""),
        "كلوجر": (4, ""), "بليت": (2, "قديم 1 / جديد 1"),
    }),
    ("BOX11", "11", {
        "شريطي 8M": (2, ""), "مني كلوجر": (1, ""), "كلوجر": (10, ""),
        "بليت": (13, "قديم 10 / جديد 3"), "شناطه حديد": (1, ""),
    }),
    ("BOX12", "12", {
        "سبليتر": (3, ""), "مني كلوجر": (3, ""), "كلوجر فيرتكال": (1, ""),
        "هوك": (10, ""), "بليت": (27, "قديم 27"),
    }),
    ("BOX13", "13", {
        "مني كلوجر": (2, ""), "كلوجر": (4, ""), "شناطه حديد": (3, ""),
    }),
    ("BOX14", "14", {
        "شريطي 8M": (2, ""), "شريطي 150M": (1, ""), "مني كلوجر": (3, ""),
        "كلوجر": (4, ""), "بليت": (2, "قديم 1 / جديد 1"),
    }),
    ("BOX25", "25", {
        "شريطي 8M": (6, ""), "مني كلوجر": (1, ""), "كلوجر": (6, ""),
        "كلوجر فيرتكال": (1, "سكيوره"), "هوك": (1, ""), "بليت": (3, "قديم 1 / جديد 2"),
    }),
    ("BOX29", "29", {
        "شريطي 8M": (52, ""), "دفعه 24F": (295, ""), "كلوجر": (6, ""),
        "كلوجر فيرتكال": (1, ""), "هوك": (2, ""), "بليت": (4, "جديد 4"),
    }),
    ("BOX30", "30", {
        "شريطي 8M": (1, ""), "كلوجر": (3, ""), "بليت": (27, ""),
    }),
    ("XOX54", "54", {
        "سبليتر": (5, ""), "شريطي 8M": (2, ""), "شريطي 100M": (3, ""), "دفعه 48F": (350, ""),
        "مني كلوجر": (1, ""), "كلوجر": (11, ""), "كلوجر فيرتكال": (15, "سكيوره"),
        "هوك": (4, ""), "بليت": (3, "قديم 1 / جديد 2"), "شناطه حديد": (2, ""),
    }),
]

# One entry per collection: every field a route filters, sorts or dedupes on. Add the index in the same edit as the query.
INDEXES: dict[str, list[IndexModel]] = {
    "boxes": [
        IndexModel([("name", ASCENDING)], name="name", unique=True),
        IndexModel([("sort_order", ASCENDING)], name="sort_order_asc"),
    ],
    "history": [
        IndexModel([("created_at", DESCENDING)], name="created_at_desc"),
        IndexModel([("box_name", ASCENDING)], name="box_name_asc"),
    ],
    "materials": [
        IndexModel([("name", ASCENDING)], name="name", unique=True),
    ],
    "login_events": [
        IndexModel([("at", DESCENDING)], name="at_desc"),
    ],
    "settings": [
        IndexModel([("key", ASCENDING)], name="key", unique=True),
    ],
}


async def ensure_indexes() -> None:
    for collection, models in INDEXES.items():
        for model in models:  # one at a time so a bad spec skips only itself
            try:
                await db[collection].create_indexes([model])
            except Exception as exc:  # never block boot on an index; the log line names what to fix
                logging.getLogger(__name__).error("ensure_indexes(%s.%s): %s", collection, model.document["name"], exc)


def now_utc() -> datetime:
    return datetime.now(timezone.utc)


# ---------------------------------------------------------------------------
# MongoDB adherence: PyObjectId + BaseDocument (maps _id -> id, never leaks BSON)
# ---------------------------------------------------------------------------

def _object_id_str(v: Any) -> str:
    if isinstance(v, ObjectId):
        return str(v)
    if isinstance(v, str) and ObjectId.is_valid(v):
        return v
    raise ValueError("Invalid ObjectId")


PyObjectId = Annotated[str, BeforeValidator(_object_id_str)]


class BaseDocument(BaseModel):
    id: Optional[PyObjectId] = Field(default=None, alias="_id")
    model_config = {"populate_by_name": True}

    def to_mongo(self) -> dict:
        data = self.model_dump(by_alias=True)
        if data.get("_id") is None:
            data.pop("_id", None)
        return data

    @classmethod
    def from_mongo(cls, doc: Optional[dict]):
        if doc is None:
            return None
        doc = dict(doc)
        if "_id" in doc:
            doc["id"] = str(doc["_id"])
            doc.pop("_id")
        return cls.model_validate(doc)


class MaterialQty(BaseModel):
    name: str
    qty: int = 0
    note: str = ""


class BoxDocument(BaseDocument):
    name: str
    code: str = ""
    color: str = "#38BDF8"
    icon: str = "cube"
    assigned: List[str] = Field(default_factory=list)
    materials: List[MaterialQty] = Field(default_factory=list)
    sort_order: int = 0
    deleted_at: Optional[datetime] = None


class HistoryDocument(BaseDocument):
    box_name: str
    user: str
    role: str
    material: str
    action: str  # add | sub | set
    delta: int
    before: int
    after: int
    created_at: datetime = Field(default_factory=now_utc)


class MaterialMasterDocument(BaseDocument):
    name: str
    created_at: datetime = Field(default_factory=now_utc)


# ---------------------------------------------------------------------------
# Request bodies
# ---------------------------------------------------------------------------

class LoginRequest(BaseModel):
    role: str
    name: str = ""
    pin: Optional[str] = None


class BoxCreateRequest(BaseModel):
    name: str = Field(max_length=40)


class BoxUpdateRequest(BaseModel):
    name: Optional[str] = Field(default=None, max_length=40)
    assigned: Optional[List[str]] = None


class QtyRequest(BaseModel):
    material: str
    action: Literal["inc", "dec", "set"]
    value: int = Field(default=1, le=1_000_000)
    user: str
    role: str
    code: str = Field(default="", max_length=20)


class VerifyCodeRequest(BaseModel):
    code: str = Field(max_length=20)


class MasterCodeRequest(BaseModel):
    current: str = Field(max_length=20)
    new: str = Field(max_length=20)


class MaterialCreateRequest(BaseModel):
    name: str


# ---------------------------------------------------------------------------
# Serializers (plain JSON only — no raw Mongo documents)
# ---------------------------------------------------------------------------

def box_out(doc: BoxDocument) -> dict:
    return {
        "id": doc.id,
        "name": doc.name,
        # Passcodes are never sent to the app.
        "color": doc.color,
        "icon": doc.icon,
        "assigned": doc.assigned,
        "total": sum(m.qty for m in doc.materials),
    }


def box_detail_out(doc: BoxDocument) -> dict:
    data = box_out(doc)
    data["materials"] = [m.model_dump() for m in doc.materials]
    return data


async def get_box_or_404(box_id: str) -> BoxDocument:
    if not ObjectId.is_valid(box_id):
        raise HTTPException(status_code=404, detail="الصندوق غير موجود")
    raw = await db.boxes.find_one({"_id": ObjectId(box_id), "deleted_at": None})
    doc = BoxDocument.from_mongo(raw)
    if doc is None:
        raise HTTPException(status_code=404, detail="الصندوق غير موجود")
    return doc


async def migrate_material_names() -> None:
    """Idempotent spelling fix for stored material names (boxes, master list,
    history). Rows that end up with the same name are merged (qty summed),
    keeping the position of the first one."""
    log = logging.getLogger(__name__)

    # Boxes
    async for raw in db.boxes.find({}):
        doc = BoxDocument.from_mongo(raw)
        merged: dict[str, MaterialQty] = {}
        for m in doc.materials:
            new_name = fix_material_name(m.name)
            if new_name in merged:
                target = merged[new_name]
                target.qty += m.qty
                if m.note and m.note not in target.note:
                    target.note = f"{target.note} / {m.note}" if target.note else m.note
            else:
                merged[new_name] = MaterialQty(name=new_name, qty=m.qty, note=m.note)
        new_list = list(merged.values())
        if [m.model_dump() for m in new_list] != [m.model_dump() for m in doc.materials]:
            await db.boxes.update_one(
                {"_id": raw["_id"]},
                {"$set": {"materials": [m.model_dump() for m in new_list]}},
            )
            log.info("migrate_material_names: fixed %s", doc.name)

    # Master materials list
    master = await db.materials.find().sort("created_at", ASCENDING).to_list(1000)
    seen: set[str] = set()
    for row in master:
        new_name = fix_material_name(row["name"])
        if new_name in seen:
            await db.materials.delete_one({"_id": row["_id"]})
            continue
        seen.add(new_name)
        if new_name != row["name"]:
            # A later duplicate may already hold the new name; drop it so this
            # row (earlier position) keeps it without hitting the unique index.
            await db.materials.delete_many({"name": new_name, "_id": {"$ne": row["_id"]}})
            await db.materials.update_one({"_id": row["_id"]}, {"$set": {"name": new_name}})

    # History
    for old_name in await db.history.distinct("material"):
        new_name = fix_material_name(old_name)
        if new_name != old_name:
            await db.history.update_many({"material": old_name}, {"$set": {"material": new_name}})


async def get_master_code() -> str:
    row = await db.settings.find_one({"key": "master_code"})
    return row["value"] if row else DEFAULT_MASTER_CODE


def code_matches(entered: str, expected: str) -> bool:
    return bool(entered) and hmac.compare_digest(entered.encode(), expected.encode())


async def code_ok(doc: "BoxDocument", entered: str) -> bool:
    entered = entered.strip()
    return code_matches(entered, doc.code) or code_matches(entered, await get_master_code())


async def migrate_box_codes() -> None:
    """Idempotent: every box code is its number written twice; ensure the master code exists."""
    async for raw in db.boxes.find({}, {"name": 1, "code": 1}):
        code = auto_code(raw["name"])
        if raw.get("code") != code:
            await db.boxes.update_one({"_id": raw["_id"]}, {"$set": {"code": code}})
    await db.settings.update_one(
        {"key": "master_code"},
        {"$setOnInsert": {"key": "master_code", "value": DEFAULT_MASTER_CODE}},
        upsert=True,
    )


async def startup_data() -> None:
    await migrate_material_names()
    await seed_if_empty()
    await migrate_box_codes()


async def seed_if_empty() -> None:
    if await db.materials.count_documents({}) == 0:
        await db.materials.insert_many(
            [MaterialMasterDocument(name=m).to_mongo() for m in DEFAULT_MATERIALS]
        )
    if await db.boxes.count_documents({}) == 0:
        docs = []
        for i, (name, code, items) in enumerate(SEED_BOXES):
            materials = [
                MaterialQty(name=m, qty=items.get(m, (0, ""))[0], note=items.get(m, (0, ""))[1])
                for m in DEFAULT_MATERIALS
            ]
            docs.append(
                BoxDocument(
                    name=name,
                    code=auto_code(name),
                    color=BOX_PALETTE[i % len(BOX_PALETTE)],
                    icon=BOX_ICONS[i % len(BOX_ICONS)],
                    assigned=list(TECHNICIANS),
                    materials=materials,
                    sort_order=i,
                ).to_mongo()
            )
        await db.boxes.insert_many(docs)
        logging.getLogger(__name__).info("seeded %s boxes", len(docs))


# Create the main app without a prefix
app = FastAPI()

# Probe endpoint for the deployer and pod health checks: root-level (not /api), no DB call.
@app.get("/health", include_in_schema=False)
@app.head("/health", include_in_schema=False)
async def health():
    return {"status": "ok"}


# Create a router with the /api prefix
api_router = APIRouter(prefix="/api")


# ---------------------------------------------------------------------------
# Auth (lightweight role gate: manager PIN + technician name allowlist)
# ---------------------------------------------------------------------------

@api_router.post("/auth/login")
async def login(body: LoginRequest):
    role = body.role.strip()
    if role == "manager":
        if not body.pin or not hmac.compare_digest(body.pin.strip(), MANAGER_PASSWORD):
            raise HTTPException(status_code=401, detail="الرمز السري غير صحيح")
        name = "المدير"
    elif role == "technician":
        # Technicians no longer pick a name: they choose a box on the login screen.
        name = "فني"
    else:
        raise HTTPException(status_code=400, detail="دور غير صحيح")
    try:
        await db.login_events.insert_one({"name": name, "role": role, "at": now_utc()})
    except Exception:
        pass
    return {"name": name, "role": role}


@api_router.get("/technicians")
async def list_technicians():
    return {"technicians": TECHNICIANS}


# ---------------------------------------------------------------------------
# Boxes
# ---------------------------------------------------------------------------

@api_router.get("/boxes")
async def list_boxes(role: str = "manager", name: str = ""):
    q: dict = {"deleted_at": None}
    raw_boxes = await db.boxes.find(q).sort("sort_order", ASCENDING).to_list(200)
    return [box_out(BoxDocument.from_mongo(b)) for b in raw_boxes]


@api_router.post("/boxes")
async def create_box(body: BoxCreateRequest):
    name = body.name.strip().upper()
    if not name:
        raise HTTPException(status_code=400, detail="اسم الصندوق مطلوب")
    if await db.boxes.find_one({"name": name, "deleted_at": None}):
        raise HTTPException(status_code=400, detail="الصندوق موجود بالفعل")
    count = await db.boxes.count_documents({})
    last = await db.boxes.find_one({"deleted_at": None}, sort=[("sort_order", DESCENDING)])
    sort_order = (last["sort_order"] + 1) if last and last.get("sort_order") is not None else count
    code = auto_code(name)
    master = await db.materials.find().sort("created_at", ASCENDING).to_list(500)
    doc = BoxDocument(
        name=name,
        code=code,
        color=BOX_PALETTE[count % len(BOX_PALETTE)],
        icon=BOX_ICONS[count % len(BOX_ICONS)],
        assigned=list(TECHNICIANS),
        materials=[MaterialQty(name=m["name"]) for m in master],
        sort_order=sort_order,
    )
    res = await db.boxes.insert_one(doc.to_mongo())
    doc.id = str(res.inserted_id)
    return box_out(doc)


@api_router.patch("/boxes/{box_id}")
async def update_box(box_id: str, body: BoxUpdateRequest):
    doc = await get_box_or_404(box_id)
    updates: dict = {}
    if body.name is not None:
        name = body.name.strip().upper()
        if not name:
            raise HTTPException(status_code=400, detail="اسم الصندوق مطلوب")
        clash = await db.boxes.find_one({"name": name, "deleted_at": None, "_id": {"$ne": ObjectId(doc.id)}})
        if clash:
            raise HTTPException(status_code=400, detail="الاسم مستخدم من صندوق آخر")
        updates["name"] = name
        updates["code"] = auto_code(name)
    if body.assigned is not None:
        updates["assigned"] = [a for a in body.assigned if a in TECHNICIANS]
    if updates:
        await db.boxes.update_one({"_id": ObjectId(doc.id)}, {"$set": updates})
    fresh = await get_box_or_404(box_id)
    return box_out(fresh)


@api_router.get("/boxes/{box_id}")
async def box_detail(box_id: str, role: str = "manager", name: str = "", code: str = ""):
    doc = await get_box_or_404(box_id)
    if role not in ("manager", "technician"):
        raise HTTPException(status_code=403, detail="دور غير صحيح")
    return box_detail_out(doc)


@api_router.post("/auth/master")
async def verify_master(body: VerifyCodeRequest):
    """Manager Mode: the master code unlocks editing of every box for the session."""
    if not code_matches(body.code.strip(), await get_master_code()):
        raise HTTPException(status_code=403, detail="الرمز خطأ")
    return {"ok": True, "name": "المدير", "role": "manager"}


@api_router.post("/boxes/{box_id}/verify-code")
async def verify_box_code(box_id: str, body: VerifyCodeRequest):
    doc = await get_box_or_404(box_id)
    if not await code_ok(doc, body.code):
        raise HTTPException(status_code=403, detail="الرمز خطأ")
    return {"ok": True}


@api_router.put("/settings/master-code")
async def change_master_code(body: MasterCodeRequest, role: str = "manager"):
    if role != "manager":
        raise HTTPException(status_code=403, detail="للمدير فقط")
    if not code_matches(body.current.strip(), await get_master_code()):
        raise HTTPException(status_code=403, detail="الرمز الحالي خطأ")
    new = body.new.strip()
    if not re.fullmatch(r"\d{4,8}", new):
        raise HTTPException(status_code=400, detail="الرمز الجديد يجب أن يكون من 4 إلى 8 أرقام")
    await db.settings.update_one({"key": "master_code"}, {"$set": {"value": new}}, upsert=True)
    return {"ok": True}


@api_router.post("/boxes/{box_id}/qty")
async def change_qty(box_id: str, body: QtyRequest):
    doc = await get_box_or_404(box_id)
    user = body.user.strip()
    if body.role not in ("manager", "technician"):
        raise HTTPException(status_code=403, detail="دور غير صحيح")
    # Every add / remove / edit needs the box code (number twice) or the master code.
    if not await code_ok(doc, body.code):
        raise HTTPException(status_code=403, detail="الرمز خطأ")

    idx = next((i for i, m in enumerate(doc.materials) if m.name == body.material), None)
    if idx is None:
        raise HTTPException(status_code=404, detail="المادة غير موجودة")
    material = doc.materials[idx]
    old = material.qty

    if body.action == "set":
        if body.value < 0:
            raise HTTPException(status_code=400, detail="قيمة غير صحيحة")
        new = body.value
    elif body.action == "inc":
        if body.value < 1:
            raise HTTPException(status_code=400, detail="قيمة غير صحيحة")
        new = old + body.value
    else:  # dec
        if body.value < 1:
            raise HTTPException(status_code=400, detail="قيمة غير صحيحة")
        new = max(0, old - body.value)

    total = sum(m.qty for m in doc.materials) - old + new
    if new == old:
        return {"changed": False, "qty": old, "total": total}

    await db.boxes.update_one(
        {"_id": ObjectId(doc.id)},
        {"$set": {f"materials.{idx}.qty": new, "updated_at": now_utc()}},
    )
    action = "set" if body.action == "set" else ("add" if new > old else "sub")
    await db.history.insert_one(
        HistoryDocument(
            box_name=doc.name, user=user, role=body.role, material=material.name,
            action=action, delta=new - old, before=old, after=new,
        ).to_mongo()
    )
    return {"changed": True, "qty": new, "total": total}


# ---------------------------------------------------------------------------
# Manager tools: search, history, material types
# ---------------------------------------------------------------------------

@api_router.get("/search")
async def search_materials(role: str = "manager", q: str = ""):
    if role != "manager":
        raise HTTPException(status_code=403, detail="للمدير فقط")
    needle = q.strip().lower()
    if not needle:
        return []
    master = await db.materials.find().sort("created_at", ASCENDING).to_list(500)
    matches = {m["name"] for m in master if needle in m["name"].lower()}
    if not matches:
        return []
    raw_boxes = await db.boxes.find({"deleted_at": None}).sort("sort_order", ASCENDING).to_list(200)
    rows = []
    for b in raw_boxes:
        doc = BoxDocument.from_mongo(b)
        for m in doc.materials:
            if m.name in matches:
                rows.append({"box_name": doc.name, "box_color": doc.color, "material": m.name, "qty": m.qty})
    return rows


@api_router.get("/history")
async def get_history(role: str = "manager", box_name: str = "", limit: int = Query(200, ge=1, le=500)):
    if role != "manager":
        raise HTTPException(status_code=403, detail="للمدير فقط")
    q: dict = {} if not box_name else {"box_name": box_name}
    rows = await db.history.find(q).sort("created_at", DESCENDING).limit(limit).to_list(limit)
    out = []
    for r in rows:
        h = HistoryDocument.from_mongo(r)
        if h is None:
            continue
        out.append({
            "id": h.id,
            "box_name": h.box_name,
            "user": h.user,
            "role": h.role,
            "material": h.material,
            "action": h.action,
            "delta": h.delta,
            "before": h.before,
            "after": h.after,
            "created_at": h.created_at.isoformat(),
        })
    return out


@api_router.get("/materials")
async def list_materials():
    rows = await db.materials.find().sort("created_at", ASCENDING).to_list(500)
    return [{"name": r["name"]} for r in rows]


@api_router.post("/materials")
async def create_material(body: MaterialCreateRequest):
    name = body.name.strip()
    if not name:
        raise HTTPException(status_code=400, detail="اسم المادة مطلوب")
    if await db.materials.find_one({"name": name}):
        raise HTTPException(status_code=400, detail="المادة موجودة بالفعل")
    await db.materials.insert_one(MaterialMasterDocument(name=name).to_mongo())
    await db.boxes.update_many(
        {"deleted_at": None},
        {"$push": {"materials": MaterialQty(name=name).model_dump()}},
    )
    return {"ok": True}


# Include the router in the main app
app.include_router(api_router)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)


@app.on_event("startup")
async def start_index_build():
    app.state.index_task = asyncio.create_task(ensure_indexes())  # background: a big index build must not block boot
    app.state.seed_task = asyncio.create_task(startup_data())


@app.on_event("shutdown")
async def shutdown_db_client():
    app.state.index_task.cancel()  # stop a build still running before its client closes
    with suppress(asyncio.CancelledError):
        await app.state.index_task
    client.close()
