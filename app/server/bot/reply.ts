import type { Context } from 'grammy'

const TG_MAX = 4000 // Telegram caps a message at 4096 chars

/** Reply in several messages when the text is long, splitting on line boundaries. */
export async function replyLong(ctx: Context, body: string): Promise<void> {
  let chunk = ''
  for (const line of body.split('\n')) {
    if (chunk && chunk.length + line.length + 1 > TG_MAX) {
      await ctx.reply(chunk)
      chunk = ''
    }
    chunk += (chunk ? '\n' : '') + line
  }
  if (chunk) await ctx.reply(chunk)
}
