const modes = {
  proofread: 'فقط غلط‌های تایپی، املایی، فاصله‌گذاری، نشانه‌گذاری و دستور زبان را با توجه به بافت جمله اصلاح کن و معنا و لحن را تغییر نده. نمونه: «سبلام مت علی هسنم» باید به «سلام، من علی هستم.» تبدیل شود.',
  formal: 'متن را رسمی، محترمانه و حرفه‌ای بازنویسی کن.',
  friendly: 'متن را صمیمی، طبیعی و روان بازنویسی کن.',
  concise: 'متن را کوتاه و شفاف کن و اطلاعات اصلی را حفظ کن.',
  fluent: 'متن را روان‌تر، خوش‌خوان‌تر و منسجم‌تر بازنویسی کن.',
}

const recentRequests = new Map()
const maxRequestsPerMinute = 8

function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=UTF-8' },
  })
}

function isRateLimited(request) {
  const ip = request.headers.get('CF-Connecting-IP') || 'unknown'
  const now = Date.now()
  const requests = (recentRequests.get(ip) || []).filter((time) => now - time < 60_000)
  requests.push(now)
  recentRequests.set(ip, requests)
  return requests.length > maxRequestsPerMinute
}

export async function onRequestPost(context) {
  if (isRateLimited(context.request)) return json({ error: 'تعداد درخواست‌ها زیاد است؛ یک دقیقه دیگر تلاش کنید.' }, 429)

  let input
  try {
    input = await context.request.json()
  } catch {
    return json({ error: 'درخواست معتبر نیست.' }, 400)
  }

  const text = typeof input?.text === 'string' ? input.text.trim() : ''
  const mode = input?.mode
  if (text.length < 3 || text.length > 5000 || !(mode in modes)) return json({ error: 'متن یا نوع ویرایش معتبر نیست.' }, 400)
  if (!context.env.OPENROUTER_API_KEY) return json({ error: 'سرویس موقتاً پیکربندی نشده است.' }, 503)

  const models = [context.env.OPENROUTER_MODEL || 'minimax/minimax-m2.7:free', 'inclusionai/ling-3.0-flash-fin:free', 'liquid/lfm-2.5-2.6b:free']
  try {
    for (const model of [...new Set(models)]) {
      const apiResponse = await fetch('https://openrouter.ai/api/v1/chat/completions', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${context.env.OPENROUTER_API_KEY}`,
          'Content-Type': 'application/json',
          'HTTP-Referer': new URL(context.request.url).origin,
          'X-Title': 'Persian Text Editor',
        },
        body: JSON.stringify({
          model,
          temperature: 0.15,
          max_tokens: 900,
          messages: [
            { role: 'system', content: 'تو یک ویراستار دقیق فارسی هستی. فقط متن نهایی را بدون مقدمه، توضیح، نقل‌قول یا قالب‌بندی اضافه برگردان. زبان ورودی را حفظ کن.' },
            { role: 'user', content: `${modes[mode]}\n\nمتن:\n${text}` },
          ],
        }),
      })
      const data = await apiResponse.json()
      const result = data?.choices?.[0]?.message?.content?.trim()
      if (apiResponse.ok && result) return json({ result })
      if (apiResponse.status === 401) return json({ error: 'کلید سرویس نامعتبر است.' }, 401)
    }
    return json({ error: 'سرویس ویرایش موقتاً شلوغ است؛ کمی بعد دوباره تلاش کنید.' }, 502)
  } catch (error) {
    console.error('Rewrite error:', error)
    return json({ error: 'خطایی در پردازش متن رخ داد.' }, 500)
  }
}
