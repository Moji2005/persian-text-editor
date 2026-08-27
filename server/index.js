import 'dotenv/config'
import express from 'express'
import helmet from 'helmet'
import { rateLimit } from 'express-rate-limit'
import { z } from 'zod'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const app = express()
const port = Number(process.env.PORT) || 3001

app.use(helmet())
app.use(express.json({ limit: '32kb' }))
app.use('/api', rateLimit({
  windowMs: 60_000,
  limit: 12,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { error: 'تعداد درخواست‌ها زیاد است؛ یک دقیقه دیگر تلاش کنید.' },
}))

const instructions = {
  proofread: 'فقط غلط‌های تایپی، املایی، فاصله‌گذاری، نشانه‌گذاری و دستور زبان را با توجه به بافت جمله اصلاح کن و معنا و لحن را تغییر نده. نمونه: «سبلام مت علی هسنم» باید به «سلام، من علی هستم.» تبدیل شود.',
  formal: 'متن را رسمی، محترمانه و حرفه‌ای بازنویسی کن.',
  friendly: 'متن را صمیمی، طبیعی و روان بازنویسی کن.',
  concise: 'متن را کوتاه و شفاف کن و اطلاعات اصلی را حفظ کن.',
  fluent: 'متن را روان‌تر، خوش‌خوان‌تر و منسجم‌تر بازنویسی کن.',
}

const rewriteSchema = z.object({
  text: z.string().trim().min(3).max(5000),
  mode: z.enum(['proofread', 'formal', 'friendly', 'concise', 'fluent']),
})

app.get('/api/health', (_request, response) => response.json({ ok: true }))

app.post('/api/rewrite', async (request, response) => {
  const input = rewriteSchema.safeParse(request.body)
  if (!input.success) return response.status(400).json({ error: 'متن یا نوع ویرایش معتبر نیست.' })
  if (!process.env.OPENROUTER_API_KEY) return response.status(503).json({ error: 'کلید جدید OpenRouter هنوز در فایل .env وارد نشده است.' })

  const { text, mode } = input.data
  try {
    const models = [
      process.env.OPENROUTER_MODEL || 'minimax/minimax-m2.7:free',
      'inclusionai/ling-3.0-flash-fin:free',
      'liquid/lfm-2.5-2.6b:free',
    ]

    for (const model of [...new Set(models)]) {
      const apiResponse = await fetch('https://openrouter.ai/api/v1/chat/completions', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${process.env.OPENROUTER_API_KEY}`,
          'Content-Type': 'application/json',
          'HTTP-Referer': 'http://localhost:5173',
          'X-Title': 'Virastar',
        },
        body: JSON.stringify({
          model,
          temperature: 0.15,
          max_tokens: 900,
          messages: [
            { role: 'system', content: 'تو یک ویراستار دقیق فارسی هستی. فقط متن نهایی را بدون مقدمه، توضیح، نقل‌قول یا قالب‌بندی اضافه برگردان. زبان ورودی را حفظ کن.' },
            { role: 'user', content: `${instructions[mode]}\n\nمتن:\n${text}` },
          ],
        }),
      })
      const data = await apiResponse.json()
      if (apiResponse.status === 401) return response.status(401).json({ error: 'کلید OpenRouter نامعتبر است.' })

      const result = data?.choices?.[0]?.message?.content?.trim()
      if (apiResponse.ok && result) return response.json({ result })

      console.warn('Model unavailable:', model, apiResponse.status, data?.error?.message || 'empty response')
    }

    return response.status(502).json({ error: 'مدل‌های رایگان در حال حاضر شلوغ‌اند؛ کمی بعد دوباره تلاش کنید.' })
  } catch (error) {
    console.error('Rewrite error:', error)
    return response.status(500).json({ error: 'خطایی در پردازش متن رخ داد.' })
  }
})

const serverDirectory = path.dirname(fileURLToPath(import.meta.url))
const distDirectory = path.resolve(serverDirectory, '../dist')
app.use(express.static(distDirectory))
app.get(/^(?!\/api).*/, (_request, response) => response.sendFile(path.join(distDirectory, 'index.html')))

app.listen(port, () => console.log(`Text editor: http://localhost:${port}`))
