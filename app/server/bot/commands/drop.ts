import type { Context } from 'grammy'
import { DROP_MESSAGE } from '~/config/life-content'

export async function dropCommand(ctx: Context) {
  await ctx.reply(DROP_MESSAGE, { parse_mode: 'HTML' })
}
