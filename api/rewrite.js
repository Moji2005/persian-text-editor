import { z } from 'zod'

const recentRequests = new Map()
const windowMs = 60_000
const maxRequests = 8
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

function isRateLimited(request) {
  const client = request.headers['x-forwarded-for']?.split(',')[0]?.trim() || 'unknown'
  const now = Date.now()
  const requests = (recentRequests.get(client) || []).filter((time) => now - time < windowMs)
  requests.push(now)
  recentRequests.set(client, requests)
  return requests.length > maxRequests
}

export default async function handler(request, response) {
  if (request.method !== 'POST') return response.status(405).json({ error: 'Method not allowed' })
  if (isRateLimited(request)) return response.status(429).json({ error: 'تعداد درخواست‌ها زیاد است؛ یک دقیقه دیگر تلاش کنید.' })

  const input = rewriteSchema.safeParse(request.body)
  if (!input.success) return response.status(400).json({ error: 'متن یا نوع ویرایش معتبر نیست.' })
  if (!process.env.OPENROUTER_API_KEY) return response.status(503).json({ error: 'سرویس موقتاً پیکربندی نشده است.' })

  const { text, mode } = input.data
  const models = [
    process.env.OPENROUTER_MODEL || 'minimax/minimax-m2.7:free',
    'inclusionai/ling-3.0-flash-fin:free',
    'liquid/lfm-2.5-2.6b:free',
  ]

  try {
    for (const model of [...new Set(models)]) {
      const apiResponse = await fetch('https://openrouter.ai/api/v1/chat/completions', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${process.env.OPENROUTER_API_KEY}`,
          'Content-Type': 'application/json',
          'HTTP-Referer': request.headers.origin || 'https://example.com',
          'X-Title': 'Persian Text Editor',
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
      const result = data?.choices?.[0]?.message?.content?.trim()
      if (apiResponse.ok && result) return response.status(200).json({ result })
      if (apiResponse.status === 401) return response.status(401).json({ error: 'کلید سرویس نامعتبر است.' })
    }
    return response.status(502).json({ error: 'سرویس ویرایش موقتاً شلوغ است؛ کمی بعد دوباره تلاش کنید.' })
  } catch (error) {
    console.error('Rewrite error:', error)
    return response.status(500).json({ error: 'خطایی در پردازش متن رخ داد.' })
  }
}
