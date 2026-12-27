export default function AiCoachDrawer() {
  return (
    <>
        {/* ================= BENZOFURY AI COACH (VOICE + TEXT) ================= */}
        <button id="ai-fab" className="ai-fab" type="button" title="Open Benzofury AI Coach (text & voice)">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round"><path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z" /><path d="M19 10v2a7 7 0 0 1-14 0v-2" /><line x1="12" y1="19" x2="12" y2="22" /></svg>
          <span>AI Coach</span>
        </button>

        <section id="ai-drawer" className="ai-drawer" aria-label="Benzofury AI Coach">
          <header className="ai-head">
            <div className="ai-head-left">
              <span className="ai-title">BENZOFURY AI</span>
              <span id="ai-mode-badge" className="ai-mode-badge">Offline</span>
            </div>
            <div className="ai-head-actions">
              <button id="ai-tts-toggle" className="ai-icon-btn" type="button" title="Toggle spoken voice replies" aria-label="Toggle voice replies">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" /><path d="M15.54 8.46a5 5 0 0 1 0 7.07" /><path d="M19.07 4.93a10 10 0 0 1 0 14.14" /></svg>
              </button>
              <button id="ai-clear-btn" className="ai-icon-btn" type="button" title="Clear chat" aria-label="Clear chat">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><polyline points="3 6 5 6 21 6" /><path d="M19 6l-1 14H6L5 6" /><path d="M10 11v6M14 11v6" /></svg>
              </button>
              <button id="ai-close-btn" className="ai-icon-btn" type="button" title="Close AI Coach" aria-label="Close AI Coach">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" /></svg>
              </button>
            </div>
          </header>

          <div className="ai-chips">
            <button className="ai-chip" type="button" data-prompt="Best XI">Best XI</button>
            <button className="ai-chip" type="button" data-prompt="Best lineup vs Jager">Vs Jager</button>
            <button className="ai-chip" type="button" data-prompt="Spot weaknesses and give suggestions">Suggestions</button>
            <button className="ai-chip" type="button" data-prompt="Who is injured?">Fitness</button>
            <button className="ai-chip" type="button" data-prompt="help">Commands</button>
          </div>

          <div id="ai-messages" className="ai-messages"></div>
          <div id="ai-status-bar" className="ai-status-bar">Listening... speak your command</div>

          <form id="ai-form" className="ai-form">
            <button id="ai-mic-btn" className="ai-mic-btn" type="button" title="Speak command" aria-label="Voice input">
              <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round"><path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z" /><path d="M19 10v2a7 7 0 0 1-14 0v-2" /><line x1="12" y1="19" x2="12" y2="22" /></svg>
            </button>
            <input id="ai-input" className="ai-input" type="text" placeholder="Type or tap mic to speak..." autoComplete="off" />
            <button id="ai-send-btn" className="ai-send-btn" type="submit">Send</button>
          </form>
        </section>
    </>
  );
}
