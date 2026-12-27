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
