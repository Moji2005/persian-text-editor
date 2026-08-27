import { useEffect, useState } from 'react'
import './App.css'

const modes = [
  ['proofread', '✓', 'غلط‌گیری', 'اصلاح املاء و نگارش'],
  ['formal', '◆', 'رسمی', 'بیانی حرفه‌ای و محترمانه'],
  ['friendly', '☺', 'صمیمی', 'لحنی طبیعی و دوستانه'],
  ['concise', '↘', 'خلاصه', 'متنی کوتاه و شفاف'],
  ['fluent', '≈', 'روان', 'جمله‌هایی خوش‌خوان‌تر'],
]
const example = 'سلام وقت بخیر من میخواستم در مورد جلسه فردا ازتون سوال کنم و بدونم ساعت چند باید بیام ممنون میشم اطلاع بدید'
function App() {
  const [theme, setTheme] = useState(() => localStorage.getItem('moji-theme') || 'light')
  const [text, setText] = useState('')
  const [result, setResult] = useState('')
  const [mode, setMode] = useState('proofread')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [copied, setCopied] = useState(false)
  const activeMode = modes.find(([id]) => id === mode)

  useEffect(() => {
    localStorage.setItem('moji-theme', theme)
  }, [theme])

  async function rewrite() {
    if (text.trim().length < 3 || loading) return
    setLoading(true); setError(''); setResult('')
    try {
      const response = await fetch('/api/rewrite', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text, mode }),
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'ارتباط با سرویس هوش مصنوعی برقرار نشد.')
      setResult(data.result)
    } catch (requestError) {
      setError(requestError?.message || 'ارتباط با سرویس هوش مصنوعی برقرار نشد.')
    }
    finally { setLoading(false) }
  }

  async function copyResult() {
    await navigator.clipboard.writeText(result); setCopied(true)
    window.setTimeout(() => setCopied(false), 1800)
  }

  return (
    <div className="site-shell" data-theme={theme}>
      <header className="navbar">
        <a className="brand" href="#top" aria-label="Moji">
          <svg className="brand-mark" viewBox="0 0 48 48" aria-hidden="true">
            <rect width="48" height="48" rx="15" fill="currentColor" />
            <path d="M12 33V15h5.6l6.4 9.8 6.4-9.8H36v18h-5v-10l-5.1 7.6h-3.8L17 23v10h-5Z" fill="white" />
            <circle cx="37" cy="12" r="4" fill="#E7B959" />
          </svg>
          <span className="brand-copy"><p>ویرایشگر متن</p></span>
        </a>
        <div className="header-actions">
          <a className="privacy-link" href="/privacy.html">حریم خصوصی</a>
          <button
            aria-label={theme === 'dark' ? 'فعال‌کردن حالت روشن' : 'فعال‌کردن حالت تیره'}
            className="theme-toggle"
            onClick={() => setTheme((currentTheme) => currentTheme === 'dark' ? 'light' : 'dark')}
            title={theme === 'dark' ? 'حالت روشن' : 'حالت تیره'}
            type="button"
          >
            <span aria-hidden="true">{theme === 'dark' ? '☀' : '☾'}</span>
            {theme === 'dark' ? 'روشن' : 'تیره'}
          </button>
        </div>
      </header>
      <main id="top">
        <section className="workspace" aria-label="ویرایشگر متن">
          <div className="mode-bar">
            <div className="mode-intro"><span className="mode-title">نوع ویرایش</span><small>{activeMode?.[3]}</small></div>
            <div className="modes">
              {modes.map(([id, icon, label]) => (
                <button aria-pressed={mode === id} className={mode === id ? 'mode active' : 'mode'} key={id} onClick={() => setMode(id)} type="button">
                  <span>{icon}</span>{label}
                </button>
              ))}
            </div>
          </div>
          <div className="editors">
            <div className="editor input-editor">
              <div className="editor-header"><strong>متن شما</strong><button className="text-button" onClick={() => setText(example)} type="button">استفاده از نمونه</button></div>
              <textarea autoFocus maxLength="5000" onChange={(e) => setText(e.target.value)} placeholder="متنت را اینجا بنویس یا جای‌گذاری کن…" value={text} />
              <div className="editor-footer"><span>{text.length.toLocaleString('fa-IR')} / ۵٬۰۰۰ نویسه</span>{text && <button className="clear" onClick={() => { setText(''); setResult('') }} type="button">پاک کردن</button>}</div>
            </div>
            <div className="editor result-editor">
              <div className="editor-header"><strong>نسخهٔ ویرایش‌شده</strong>{result && <button className="copy" onClick={copyResult} type="button">{copied ? 'کپی شد ✓' : 'کپی متن'}</button>}</div>
              <div className={`result ${!result ? 'empty' : ''}`}>
                {loading ? <div className="loading"><span /><span /><span /><small>در حال پرداخت متن…</small></div> : result || <div className="empty-state"><div>✦</div><p>نسخهٔ بهتر متن شما<br />اینجا نمایش داده می‌شود.</p></div>}
              </div>
              <div className="editor-footer result-footer"><span>{result ? `${result.length.toLocaleString('fa-IR')} نویسه` : 'آماده برای ویرایش'}</span></div>
            </div>
          </div>
          {error && <div className="error" role="alert">{error}</div>}
          <div className="action-row">
            <button className="rewrite-button" disabled={text.trim().length < 3 || loading} onClick={rewrite} type="button"><span>✦</span>{loading ? 'کمی صبر کنید…' : 'متن را بهتر کن'}</button>
            <span>تا ۵٬۰۰۰ نویسه در هر درخواست</span>
          </div>
        </section>
      </main>
    </div>
  )
}

export default App
