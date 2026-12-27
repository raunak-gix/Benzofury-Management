export default function AuthOverlay() {
  return (
    <>
        {/* Auth Overlay (Register / Sign In Gate) */}
        <div id="auth-overlay" className="auth-overlay" role="dialog" aria-modal="true" aria-labelledby="auth-title">
          <div className="auth-card">
            <div className="auth-header">
              <div className="crest-wrap">
                <img src="benzofury-logo.png" alt="Benzofury FC Logo" className="club-logo-img" />
              </div>
              <div>
                <h2 id="auth-title" className="auth-title">Benzofury FC</h2>
                <p id="auth-sub" className="auth-sub">Checking account status...</p>
              </div>
            </div>

            <div id="auth-file-notice" className="auth-notice">
              Opened directly as a file. Start <code>server.py</code> and open <strong>http://127.0.0.1:8000</strong> to enable shared login and cross-user stage saving.
            </div>

            <div className="auth-tabs" role="tablist">
              <button id="auth-tab-register" className="auth-tab" type="button" role="tab">Register</button>
              <button id="auth-tab-login" className="auth-tab" type="button" role="tab">Sign In</button>
            </div>

            <form id="auth-form" className="auth-form">
              <div className="auth-field">
                <label htmlFor="auth-username">Username</label>
                <input id="auth-username" className="auth-input" name="username" type="text" required minLength={2} maxLength={24} autoComplete="username" placeholder="e.g. Coach Argha" />
              </div>
              <div className="auth-field">
                <label htmlFor="auth-password">Password</label>
                <input id="auth-password" className="auth-input" name="password" type="password" required minLength={4} autoComplete="new-password" placeholder="At least 4 characters" />
              </div>
              <div id="auth-confirm-wrap" className="auth-field">
                <label htmlFor="auth-confirm">Confirm Password</label>
                <input id="auth-confirm" className="auth-input" name="confirm" type="password" minLength={4} autoComplete="new-password" placeholder="Re-enter password" />
              </div>
              <label className="auth-check">
                <input id="auth-remember" type="checkbox" defaultChecked />
                <span>Keep me signed in on this browser</span>
              </label>
              <div id="auth-error" className="auth-error" role="alert"></div>
              <button id="auth-submit" className="auth-submit" type="submit">Create Account &amp; Open Board</button>
            </form>

            <div id="auth-google-wrap" className="auth-google-wrap" aria-hidden="true">
              <div className="auth-divider"><span>or</span></div>
              <div id="auth-google-btn" className="auth-google-btn"></div>
              <button id="auth-google-app-btn" className="auth-google-app-btn" type="button">
                <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
                  <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/>
                  <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3l5.7-5.7C34 6.1 29.3 4 24 4c-7.7 0-14.3 4.3-17.7 10.7z"/>
                  <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/>
                  <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/>
                </svg>
                <span>Continue with Google</span>
              </button>
              <p id="auth-google-note" className="auth-google-note"></p>
            </div>

            <p className="auth-footer">
              Credentials are saved securely in the cloud database. Every change is preserved so the next user starts right from the last saved stage.
            </p>
          </div>
        </div>
    </>
  );
}
