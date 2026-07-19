from __future__ import annotations

import logging

import discord
from discord import app_commands
from discord.ext import commands

from pickl_bot.api.client import PicklApiClient, PicklApiError
from pickl_bot.config import BotConfig
from pickl_bot.health import HealthServer
from pickl_bot.responses import respond_private_error
from pickl_bot.ui.inhouse import InhouseActionButton

LOGGER = logging.getLogger("pickl_bot")
EXTENSIONS = (
    "pickl_bot.cogs.setup",
    "pickl_bot.cogs.inhouse",
    "pickl_bot.cogs.profile",
)


class PicklCommandTree(app_commands.CommandTree[commands.Bot]):
    async def on_error(
        self,
        interaction: discord.Interaction,
        error: app_commands.AppCommandError,
    ) -> None:
        original = error.original if isinstance(error, app_commands.CommandInvokeError) else error
        if isinstance(original, PicklApiError):
            await respond_private_error(interaction, original)
            return
        LOGGER.error(
            "Application command failed",
            extra={
                "command": interaction.command.name if interaction.command else "unknown",
                "error_type": type(original).__name__,
            },
        )
        await respond_private_error(interaction, "The command could not be completed.")


class PicklBot(commands.Bot):
    def __init__(self, config: BotConfig) -> None:
        intents = discord.Intents.none()
        intents.guilds = True
        super().__init__(
            command_prefix=commands.when_mentioned,
            intents=intents,
            allowed_mentions=discord.AllowedMentions.none(),
            tree_cls=PicklCommandTree,
            help_command=None,
        )
        self.config = config
        self.api = PicklApiClient(
            config.api_base_url,
            config.internal_api_secret.get_secret_value(),
        )
        self.health = HealthServer(
            host=config.health_host,
            port=config.health_port,
            gateway_ready=self.is_ready,
            api_ready=self.api.api_reachable,
        )

    async def setup_hook(self) -> None:
        for extension in EXTENSIONS:
            await self.load_extension(extension)
        self.add_dynamic_items(InhouseActionButton)
        await self.health.start()

    async def on_ready(self) -> None:
        LOGGER.info(
            "Gateway ready", extra={"application_user_id": str(self.user.id if self.user else 0)}
        )

    async def close(self) -> None:
        await self.health.close()
        await self.api.close()
        await super().close()


def main() -> None:
    config = BotConfig.from_env()
    logging.basicConfig(
        level=getattr(logging, config.log_level),
        format="%(asctime)s %(levelname)s %(name)s %(message)s",
    )
    bot = PicklBot(config)
    bot.run(config.discord_bot_token.get_secret_value(), log_handler=None)


if __name__ == "__main__":
    main()
