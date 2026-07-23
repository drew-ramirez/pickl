from __future__ import annotations

import argparse
import asyncio

import discord

from pickl_bot.bot import PicklBot
from pickl_bot.config import BotConfig


def arguments() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Synchronize PickL Discord commands")
    parser.add_argument("--mode", choices=("guild", "global"))
    parser.add_argument("--guild-id", type=int)
    return parser.parse_args()


async def synchronize(config: BotConfig, mode: str, guild_id: int | None) -> int:
    bot = PicklBot(config)
    try:
        await bot.login(config.discord_bot_token.get_secret_value())
        if mode == "guild":
            if not guild_id:
                raise ValueError("A development guild id is required for guild synchronization")
            guild = discord.Object(id=guild_id)
            bot.tree.copy_global_to(guild=guild)
            commands = await bot.tree.sync(guild=guild)
        else:
            commands = await bot.tree.sync()
        return len(commands)
    finally:
        await bot.close()


def main() -> None:
    args = arguments()
    config = BotConfig.from_env()
    mode = args.mode or (config.sync_mode if config.sync_mode != "none" else None)
    if mode is None:
        raise SystemExit("Set --mode guild|global or DISCORD_SYNC_MODE")
    guild_id = args.guild_id or config.development_guild_id
    count = asyncio.run(synchronize(config, mode, guild_id))
    print(f"Synchronized {count} command(s) in {mode} mode.")


if __name__ == "__main__":
    main()
