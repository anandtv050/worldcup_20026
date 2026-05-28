import redis.asyncio as redis
from app.config import get_settings

settings = get_settings()

redis_client: redis.Redis = redis.from_url(
    settings.REDIS_URL,
    encoding="utf-8",
    decode_responses=True,
    max_connections=50,
)


async def get_redis() -> redis.Redis:
    return redis_client
