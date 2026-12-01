import type { Context } from 'grammy'
import { MVD_MESSAGE } from '~/config/life-content'

export async function mvdCommand(ctx: Context) {
  await ctx.reply(MVD_MESSAGE, { parse_mode: 'HTML' })
}
