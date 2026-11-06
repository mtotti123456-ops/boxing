import os, asyncio, json
from motor.motor_asyncio import AsyncIOMotorClient
from dotenv import load_dotenv
load_dotenv('/app/backend/.env')
BAD = ["نقه", "كلايجر", "فيبرتك", "شطاط"]

async def main():
    db = AsyncIOMotorClient(os.environ['MONGO_URL'])[os.environ['DB_NAME']]
    for coll in await db.list_collection_names():
        n = 0
        async for d in db[coll].find({}):
            s = json.dumps(d, default=str, ensure_ascii=False)
            if any(b in s for b in BAD):
                n += 1
                print("BAD in", coll, s[:300])
        print(coll, "docs:", await db[coll].count_documents({}), "bad:", n)
    print("boxes deleted:", await db.boxes.count_documents({"deleted_at": {"$ne": None}}))
    print("history:", await db.history.count_documents({}))

asyncio.run(main())
